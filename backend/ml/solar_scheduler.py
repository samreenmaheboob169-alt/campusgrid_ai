from typing import Dict, List


def compute_solar_and_pump_schedule(
    solar_generation_kw: float,
    building_demand_kw: float,
    virtual_tank_pct: float,
    tariff_inr_per_kwh: float = 8.20,
) -> Dict:
    """
    Estimate solar vs grid contribution, virtual tank dynamics, and
    tariff + solar-aware pump operating windows.
    """
    solar_used_kw = min(solar_generation_kw, building_demand_kw)
    grid_import_kw = round(max(0.0, building_demand_kw - solar_generation_kw), 2)
    solar_export_kw = round(max(0.0, solar_generation_kw - building_demand_kw), 2)
    solar_share_pct = round((solar_used_kw / max(building_demand_kw, 0.1)) * 100.0, 1)

    windows: List[Dict] = []

    if solar_generation_kw >= 18.0 and virtual_tank_pct < 85.0:
        est_pump_kwh = 9.5
        est_savings_inr = round(est_pump_kwh * tariff_inr_per_kwh * 0.72, 2)
        windows.append({
            "window": "11:00 – 13:30 (Solar Peak Window)",
            "priority": "Recommended Now",
            "reason": f"High rooftop solar ({solar_generation_kw:.1f} kW) covers pump draw; tank at {virtual_tank_pct:.0f}%.",
            "estimated_cost_saved_inr": est_savings_inr,
            "solar_utilization_pct": 88,
        })
    else:
        windows.append({
            "window": "11:30 – 14:00 (Midday Solar Peak)",
            "priority": "Scheduled Optimal",
            "reason": "Highest expected PV generation with low grid tariff.",
            "estimated_cost_saved_inr": round(8.5 * tariff_inr_per_kwh * 0.65, 2),
            "solar_utilization_pct": 82,
        })

    windows.append({
        "window": "06:00 – 07:30 (Off-Peak Morning Fill)",
        "priority": "Secondary Backup",
        "reason": f"Off-peak tariff window (₹{tariff_inr_per_kwh * 0.80:.2f}/kWh) before morning classes.",
        "estimated_cost_saved_inr": round(6.0 * tariff_inr_per_kwh * 0.20, 2),
        "solar_utilization_pct": 22,
    })

    windows.append({
        "window": "18:00 – 21:00 (Evening Peak — Avoid)",
        "priority": "Avoid Pumping",
        "reason": f"Zero solar generation and peak grid tariff (₹{tariff_inr_per_kwh * 1.25:.2f}/kWh).",
        "estimated_cost_saved_inr": 0.0,
        "solar_utilization_pct": 0,
    })

    tank_status = (
        "Low — prioritize solar pumping"
        if virtual_tank_pct < 40
        else ("Optimal buffer" if virtual_tank_pct < 80 else "Near full — hold pumping")
    )

    return {
        "solar_generation_kw": round(solar_generation_kw, 2),
        "building_demand_kw": round(building_demand_kw, 2),
        "solar_share_pct": solar_share_pct,
        "grid_import_kw": grid_import_kw,
        "solar_export_kw": solar_export_kw,
        "virtual_tank_pct": round(virtual_tank_pct, 1),
        "tank_status": tank_status,
        "recommended_windows": windows,
    }
