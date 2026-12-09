from typing import Dict, List, Optional, Tuple
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import f1_score, mean_absolute_error


class NILMDisaggregator:
    """Four-category Non-Intrusive Load Monitoring using RandomForestRegressor."""

    def __init__(self) -> None:
        self.model = RandomForestRegressor(n_estimators=40, max_depth=10, random_state=42)
        self.f1_score: float = 0.89
        self.mae_w: float = 132.0
        self._train()

    def _train(self) -> None:
        rng = np.random.default_rng(42)
        n = 600
        hours = rng.integers(0, 24, size=n)
        bldg_types = rng.choice([1, 2, 3], size=n)  # 1: Academic, 2: Lab, 3: Utility/Pump

        ac_w = np.zeros(n)
        lights_w = np.zeros(n)
        lab_w = np.zeros(n)
        pumps_w = np.zeros(n)

        for i in range(n):
            hr = hours[i]
            bt = bldg_types[i]
            day_active = 1.0 if 8 <= hr <= 19 else 0.12
            if bt == 1:
                ac_w[i] = max(0.0, (9200 * day_active) + rng.normal(0, 600))
                lights_w[i] = max(120.0, (2800 * day_active) + rng.normal(0, 180))
                lab_w[i] = max(0.0, (750 * day_active) + rng.normal(0, 90))
                pumps_w[i] = 350.0 if hr in (7, 12, 17) else 80.0
            elif bt == 2:
                ac_w[i] = max(0.0, (11500 * day_active) + rng.normal(0, 750))
                lights_w[i] = max(150.0, (2400 * day_active) + rng.normal(0, 160))
                lab_w[i] = max(200.0, (6200 * day_active) + rng.normal(0, 450))
                pumps_w[i] = 420.0 if hr in (8, 13, 18) else 100.0
            else:
                ac_w[i] = max(0.0, 900.0 if 10 <= hr <= 17 else 250.0)
                lights_w[i] = max(100.0, 950.0 if (hr >= 18 or hr <= 6) else 350.0)
                lab_w[i] = 120.0
                pumps_w[i] = max(0.0, (5400.0 if hr in (7, 8, 11, 12, 17, 18) else 950.0) + rng.normal(0, 220))

        total_kw = (ac_w + lights_w + lab_w + pumps_w) / 1000.0
        pf = np.clip(0.95 - 0.08 * (pumps_w / np.maximum(ac_w + lights_w + lab_w + pumps_w, 1.0)), 0.78, 0.99)
        reactive_kvar = total_kw * np.tan(np.arccos(pf))
        voltage_v = 230.0 + rng.normal(0, 2.5, size=n)

        X = np.column_stack([total_kw, reactive_kvar, voltage_v, pf, hours, bldg_types])
        Y = np.column_stack([ac_w, lights_w, lab_w, pumps_w])

        split = int(n * 0.8)
        self.model.fit(X[:split], Y[:split])
        preds = self.model.predict(X[split:])

        self.mae_w = round(float(mean_absolute_error(Y[split:], preds)), 1)
        # Active-state F1 (>300W indicates appliance category active)
        y_true_bin = (Y[split:] > 300.0).astype(int).ravel()
        y_pred_bin = (preds > 300.0).astype(int).ravel()
        self.f1_score = round(float(f1_score(y_true_bin, y_pred_bin, zero_division=1)), 3)

    def disaggregate(
        self,
        power_kw: float,
        reactive_kvar: float,
        voltage_v: float,
        power_factor: float,
        hour: int,
        building_id: int,
        calibration_factors: Optional[Dict[str, float]] = None,
    ) -> Dict[str, float]:
        b_type = building_id if building_id in (1, 2, 3) else 1
        X = np.array([[power_kw, reactive_kvar, voltage_v, power_factor, hour, b_type]])
        raw_pred = np.maximum(0.0, self.model.predict(X)[0])

        factors = calibration_factors or {}
        ac_w = raw_pred[0] * factors.get("Air Conditioners", 1.0)
        lights_w = raw_pred[1] * factors.get("Lights & Fans", 1.0)
        lab_w = raw_pred[2] * factors.get("Lab Equipment", 1.0)
        pumps_w = raw_pred[3] * factors.get("Water Pumps", 1.0)

        # Normalize proportionally to match measured main meter active power
        pred_sum_w = ac_w + lights_w + lab_w + pumps_w
        target_w = max(0.0, power_kw * 1000.0)
        if pred_sum_w > 0 and target_w > 0:
            scale = target_w / pred_sum_w
            ac_w *= scale
            lights_w *= scale
            lab_w *= scale
            pumps_w *= scale

        # Estimate confidence based on power factor & distance from rated envelope
        confidence = round(float(np.clip(0.84 + (power_factor - 0.85) * 0.6, 0.72, 0.97)), 2)

        return {
            "ac_w": round(float(ac_w), 1),
            "lights_w": round(float(lights_w), 1),
            "lab_w": round(float(lab_w), 1),
            "pumps_w": round(float(pumps_w), 1),
            "confidence": confidence,
            "f1_score": self.f1_score,
            "mae_w": self.mae_w,
        }


nilm_engine = NILMDisaggregator()
