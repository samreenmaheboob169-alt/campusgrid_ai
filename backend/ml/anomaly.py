from typing import Dict
import numpy as np
from sklearn.ensemble import IsolationForest


class AnomalyDetector:
    """Combines IsolationForest scoring with validated safety & pump dry-run rules."""

    def __init__(self) -> None:
        self.iso = IsolationForest(contamination=0.08, random_state=42)
        rng = np.random.default_rng(7)
        # Normal operational vectors: [power_ratio_to_rated, occupancy_flag(0/1), voltage_deviation]
        normal = np.column_stack([
            rng.uniform(0.55, 1.05, 250),
            rng.choice([0, 1], 250, p=[0.2, 0.8]),
            rng.normal(0.0, 4.0, 250),
        ])
        self.iso.fit(normal)

    def evaluate_room_waste(
        self,
        occupancy_state: str,
        occupancy_confidence: float,
        est_power_w: float,
        rated_total_w: float,
    ) -> Dict:
        """Flag empty-room wastage only when room is reliably Empty and active load >= 250W."""
        ratio = est_power_w / max(rated_total_w, 500.0)
        occ_num = 1.0 if occupancy_state == "Occupied" else 0.0
        raw_score = float(self.iso.decision_function([[ratio, occ_num, 0.0]])[0])
        anomaly_score = round(float(np.clip(0.5 - raw_score, 0.0, 1.0)), 2)

        is_waste = occupancy_state == "Empty" and occupancy_confidence >= 0.70 and est_power_w >= 250.0
        return {
            "is_waste_detected": is_waste,
            "anomaly_score": max(anomaly_score, 0.85 if is_waste else anomaly_score),
            "priority": "High" if est_power_w >= 2000 else ("Medium" if est_power_w >= 600 else "Low"),
            "suppressed_reason": (
                None
                if is_waste
                else (
                    "Safety guard: room marked Uncertain, verification required before alert"
                    if occupancy_state == "Uncertain"
                    else "Normal consumption"
                )
            ),
        }

    def evaluate_pump_fault(
        self,
        pump_power_kw: float,
        rated_power_kw: float,
        runtime_min: int,
        voltage_v: float,
        min_runtime_min: int = 10,
        drop_pct_threshold: float = 35.0,
        voltage_guard_v: float = 25.0,
    ) -> Dict:
        """
        Detect possible pump dry-running:
        Rule: ON > 10 min drawing ~30-50% less power than rated load signature,
        while accounting for severe voltage fluctuations to suppress false alarms.
        """
        nominal_v = 230.0
        v_dev = abs(voltage_v - nominal_v)
        drop_pct = ((rated_power_kw - pump_power_kw) / max(rated_power_kw, 0.1)) * 100.0

        is_voltage_unstable = v_dev >= voltage_guard_v
        is_underload = 28.0 <= drop_pct <= 58.0 and drop_pct >= drop_pct_threshold
        is_sustained = runtime_min > min_runtime_min and pump_power_kw > 0.3

        fault = is_sustained and is_underload and not is_voltage_unstable

        if fault:
            status = "dry_run_suspected"
            score = round(min(0.97, 0.72 + (drop_pct - 30.0) * 0.01), 2)
            note = f"Pump running {runtime_min}m at {drop_pct:.1f}% below rated {rated_power_kw:.1f} kW with stable voltage ({voltage_v:.1f}V)."
        elif is_sustained and is_underload and is_voltage_unstable:
            status = "voltage_sag_warning"
            score = 0.38
            note = f"Power drop ({drop_pct:.1f}%) suppressed from dry-run alarm due to severe voltage fluctuation ({voltage_v:.1f}V)."
        else:
            status = "normal"
            score = 0.09
            note = "Operating within normal rated signature."

        return {
            "is_fault": fault,
            "pump_status": status,
            "drop_pct": round(drop_pct, 1),
            "voltage_stable": not is_voltage_unstable,
            "anomaly_score": score,
            "note": note,
        }


anomaly_detector = AnomalyDetector()
