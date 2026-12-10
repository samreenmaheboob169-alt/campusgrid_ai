from datetime import datetime
import sqlite3
from typing import Dict, List


def compute_tariff_and_waste_summary(conn: sqlite3.Connection, settings: Dict[str, str]) -> Dict:
    """
    Karnataka Institutional Time-of-Use (ToU) Tariff Engine +
    4-Category Appliance Consumption, Cost & Waste Estimator +
    Monthly & Annual Loss Projection (respecting live feeder & pump states).
    """
    standard_rate = float(settings.get("tariff_inr_per_kwh", "8.00"))
    peak_rate = float(settings.get("peak_tariff_inr_per_kwh", "9.50"))
    solar_rate = float(settings.get("solar_tariff_inr_per_kwh", "0.00"))
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))

    ac_on = settings.get("ac_feeder_on", "1") == "1"
    lights_on = settings.get("lights_feeder_on", "1") == "1"
    lab_on = settings.get("lab_feeder_on", "1") == "1"
    sump_mode = settings.get("sump_pump_mode", "SOLAR-AUTO")
    borewell_mode = settings.get("borewell_pump_mode", "START")

    now = datetime.now()
    hr = now.hour
    is_peak_evening = 18 <= hr < 22
    active_grid_rate = peak_rate if is_peak_evening else standard_rate
    tariff_period = (
        "Peak Evening (18:00–22:00)"
        if is_peak_evening
        else ("Solar Window (10:00–16:00)" if 10 <= hr < 16 else "Standard Institutional")
    )

    latest_nilm = conn.execute(
        """SELECT COALESCE(SUM(ac_w), 0) AS ac_w,
                  COALESCE(SUM(lights_w), 0) AS lights_w,
                  COALESCE(SUM(lab_w), 0) AS lab_w,
                  COALESCE(SUM(pumps_w), 0) AS pumps_w,
                  COALESCE(AVG(confidence), 0.92) AS confidence,
                  COALESCE(AVG(f1_score), 0.924) AS f1_score,
                  COALESCE(AVG(mae_w), 118.4) AS mae_w
           FROM nilm_readings n
           WHERE n.nilm_id IN (SELECT MAX(nilm_id) FROM nilm_readings GROUP BY building_id)"""
    ).fetchone()

    cum_nilm = conn.execute(
        """SELECT COALESCE(SUM(ac_w), 0) / 1000.0 AS ac_kwh,
                  COALESCE(SUM(lights_w), 0) / 1000.0 AS lights_kwh,
                  COALESCE(SUM(lab_w), 0) / 1000.0 AS lab_kwh,
                  COALESCE(SUM(pumps_w), 0) / 1000.0 AS pumps_kwh
           FROM (
               SELECT ac_w, lights_w, lab_w, pumps_w
               FROM nilm_readings
               ORDER BY nilm_id DESC LIMIT 240
           )"""
    ).fetchone()

    latest_solar = conn.execute(
        """SELECT COALESCE(SUM(solar_generation_kw), 0) AS live_solar_kw,
                  COALESCE(SUM(building_demand_kw), 0) AS live_demand_kw
           FROM solar_readings s
           WHERE s.solar_id IN (SELECT MAX(solar_id) FROM solar_readings GROUP BY building_id)"""
    ).fetchone()
    daily_solar = conn.execute(
        """SELECT COALESCE(SUM(solar_generation_kw), 0) AS solar_kwh_today,
                  COALESCE(AVG(solar_share_pct), 38.0) AS avg_solar_share_pct
           FROM (
               SELECT solar_generation_kw, solar_share_pct
               FROM solar_readings
               ORDER BY solar_id DESC LIMIT 72
           )"""
    ).fetchone()

    live_solar_kw = round(float(latest_solar["live_solar_kw"] or 0.0), 2)

    raw_ac_kw = round(float(latest_nilm["ac_w"] or 0.0) / 1000.0, 2)
    raw_lights_kw = round(float(latest_nilm["lights_w"] or 0.0) / 1000.0, 2)
    raw_lab_kw = round(float(latest_nilm["lab_w"] or 0.0) / 1000.0, 2)

    # Pump power reflects Sump Pump #1 & Borewell Pump #2 modes
    pump_kw_calc = 0.0
    if sump_mode == "START" or (sump_mode == "SOLAR-AUTO" and live_solar_kw >= 12.0):
        pump_kw_calc += 3.8
    if borewell_mode == "START" or (borewell_mode == "SOLAR-AUTO" and live_solar_kw >= 18.0):
        pump_kw_calc += 2.31
    if sump_mode == "STOP" and borewell_mode == "STOP":
        pump_kw_calc = 0.0

    live_ac_kw = raw_ac_kw if ac_on else 0.0
    live_lights_kw = raw_lights_kw if lights_on else 0.0
    live_lab_kw = raw_lab_kw if lab_on else 0.0
    live_pumps_kw = round(pump_kw_calc, 2)

    total_live_kw = round(live_ac_kw + live_lights_kw + live_lab_kw + live_pumps_kw, 2)
    denom_kw = max(0.1, total_live_kw)

    solar_coverage_pct = round(min(100.0, (live_solar_kw / denom_kw) * 100.0), 1)
    effective_grid_rate = round(
        active_grid_rate * (1.0 - solar_coverage_pct / 100.0) + solar_rate * (solar_coverage_pct / 100.0),
        2,
    )
    solar_kwh_today = round(float(daily_solar["solar_kwh_today"] or 0.0), 1)
    solar_saved_today_inr = round(solar_kwh_today * standard_rate, 2)

    active_alerts = conn.execute(
        """SELECT a.*, r.room_number, b.building_name
           FROM alerts a
           JOIN buildings b ON b.building_id = a.building_id
           LEFT JOIN rooms r ON r.room_id = a.room_id
           WHERE a.status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')
           ORDER BY a.alert_id DESC"""
    ).fetchall()

    waste_by_cat = {
        "Air Conditioners": {"kw": 0.0, "kwh": 0.0, "details": []},
        "Fans & Lights": {"kw": 0.0, "kwh": 0.0, "details": []},
        "Lab Equipment": {"kw": 0.0, "kwh": 0.0, "details": []},
        "Water Pumps": {"kw": 0.0, "kwh": 0.0, "details": []},
    }

    for al in active_alerts:
        w_kw = float(al["est_waste_kw"] or 0.0)
        loc = al["room_number"] or al["building_name"]
        apps = (al["detected_appliances"] or "").lower()
        if al["alert_type"] == "pump_dry_run" or "pump" in apps:
            if borewell_mode != "STOP" or sump_mode != "STOP":
                waste_by_cat["Water Pumps"]["kw"] += w_kw
                waste_by_cat["Water Pumps"]["kwh"] += round(w_kw * 1.5, 2)
                waste_by_cat["Water Pumps"]["details"].append(
                    f"{loc}: dry-run motor wasting ₹{round(w_kw * active_grid_rate, 2):.2f}/hr"
                )
        elif "workstation" in apps or "lab" in apps or "oscilloscope" in apps:
            if ac_on:
                ac_part = round(w_kw * 0.55, 2)
                waste_by_cat["Air Conditioners"]["kw"] += ac_part
                waste_by_cat["Air Conditioners"]["kwh"] += round(ac_part * 2.0, 2)
                waste_by_cat["Air Conditioners"]["details"].append(
                    f"{loc}: empty-room AC wasting ₹{round(ac_part * active_grid_rate, 2):.2f}/hr"
                )
            if lab_on:
                lab_part = round(w_kw * 0.45, 2)
                waste_by_cat["Lab Equipment"]["kw"] += lab_part
                waste_by_cat["Lab Equipment"]["kwh"] += round(lab_part * 2.0, 2)
                waste_by_cat["Lab Equipment"]["details"].append(
                    f"{loc}: idle workstations wasting ₹{round(lab_part * active_grid_rate, 2):.2f}/hr"
                )
        else:
            has_ac = "ac" in apps
            has_lights = "light" in apps or "fan" in apps
            if has_ac and has_lights:
                if ac_on:
                    ac_part = round(w_kw * 0.72, 2)
                    waste_by_cat["Air Conditioners"]["kw"] += ac_part
                    waste_by_cat["Air Conditioners"]["kwh"] += round(ac_part * 2.0, 2)
                    waste_by_cat["Air Conditioners"]["details"].append(
                        f"{loc}: ACs running empty wasting ₹{round(ac_part * active_grid_rate, 2):.2f}/hr"
                    )
                if lights_on:
                    lt_part = round(w_kw * 0.28, 2)
                    waste_by_cat["Fans & Lights"]["kw"] += lt_part
                    waste_by_cat["Fans & Lights"]["kwh"] += round(lt_part * 2.0, 2)
                    waste_by_cat["Fans & Lights"]["details"].append(
                        f"Alert: In {loc}, fans & lights running (₹{round(lt_part * active_grid_rate, 2):.2f}/hr)"
                    )
            elif has_ac and ac_on:
                waste_by_cat["Air Conditioners"]["kw"] += w_kw
                waste_by_cat["Air Conditioners"]["kwh"] += round(w_kw * 2.0, 2)
                waste_by_cat["Air Conditioners"]["details"].append(
                    f"{loc}: AC running empty wasting ₹{round(w_kw * active_grid_rate, 2):.2f}/hr"
                )
            elif lights_on:
                waste_by_cat["Fans & Lights"]["kw"] += w_kw
                waste_by_cat["Fans & Lights"]["kwh"] += round(w_kw * 2.0, 2)
                waste_by_cat["Fans & Lights"]["details"].append(
                    f"Alert: In {loc}, 2 fans / lights running (₹{round(w_kw * active_grid_rate, 2):.2f}/hr)"
                )

    categories = [
        ("Air Conditioners", live_ac_kw, round(float(cum_nilm["ac_kwh"] or 0.0), 1), "#2563EB"),
        ("Fans & Lights", live_lights_kw, round(float(cum_nilm["lights_kwh"] or 0.0), 1), "#F59E0B"),
        ("Lab Equipment", live_lab_kw, round(float(cum_nilm["lab_kwh"] or 0.0), 1), "#6366F1"),
        ("Water Pumps", live_pumps_kw, round(float(cum_nilm["pumps_kwh"] or 0.0), 1), "#10B981"),
    ]

    breakdown: List[Dict] = []
    total_kwh_today = 0.0
    total_cost_today = 0.0
    total_wasted_kwh_today = 0.0
    total_wasted_inr_today = 0.0

    for name, live_kw, kwh_today, color in categories:
        share_pct = round((live_kw / denom_kw) * 100.0, 1) if total_live_kw > 0 else 0.0
        burn_rate = round(live_kw * active_grid_rate, 2)
        cost_today = round(kwh_today * effective_grid_rate, 2)

        w_info = waste_by_cat[name]
        wasted_kw = round(w_info["kw"], 2)
        wasted_kwh = round(w_info["kwh"], 2)
        wasted_inr = round(wasted_kwh * active_grid_rate, 2)
        waste_rate_hr = round(wasted_kw * active_grid_rate, 2)

        total_kwh_today += kwh_today
        total_cost_today += cost_today
        total_wasted_kwh_today += wasted_kwh
        total_wasted_inr_today += wasted_inr

        breakdown.append({
            "category": name,
            "color": color,
            "live_kw": live_kw,
            "share_pct": share_pct,
            "cumulative_kwh_today": kwh_today,
            "burn_rate_inr_hr": burn_rate,
            "total_cost_today_inr": cost_today,
            "wasted_kw": wasted_kw,
            "wasted_kwh_today": wasted_kwh,
            "wasted_inr_today": wasted_inr,
            "waste_rate_inr_hr": waste_rate_hr,
            "waste_detail": " • ".join(w_info["details"]) if w_info["details"] else "Operating normally — ₹0.00/hr waste",
        })

    projected_monthly_waste_inr = round(total_wasted_inr_today * 26, 2)
    projected_annual_waste_inr = round(total_wasted_inr_today * 300, 2)
    co2_wasted_today_kg = round(total_wasted_kwh_today * co2_factor, 2)
    projected_annual_co2_wasted_kg = round(co2_wasted_today_kg * 300, 1)

    return {
        "tariff_engine": {
            "standard_rate_inr": standard_rate,
            "peak_evening_rate_inr": peak_rate,
            "solar_offset_rate_inr": solar_rate,
            "active_grid_rate_inr": active_grid_rate,
            "effective_blended_rate_inr": effective_grid_rate,
            "tariff_period": tariff_period,
            "is_peak_evening": is_peak_evening,
        },
        "solar_metrics": {
            "live_solar_kw": live_solar_kw,
            "solar_coverage_pct": solar_coverage_pct,
            "solar_kwh_today": solar_kwh_today,
            "solar_saved_today_inr": solar_saved_today_inr,
            "avg_solar_share_pct": round(float(daily_solar["avg_solar_share_pct"] or 38.0), 1),
        },
        "totals": {
            "live_kw": total_live_kw,
            "kwh_today": round(total_kwh_today, 1),
            "cost_today_inr": round(total_cost_today, 2),
            "wasted_kwh_today": round(total_wasted_kwh_today, 2),
            "wasted_inr_today": round(total_wasted_inr_today, 2),
        },
        "loss_projection": {
            "daily_waste_kwh": round(total_wasted_kwh_today, 2),
            "daily_waste_inr": round(total_wasted_inr_today, 2),
            "projected_monthly_waste_inr": projected_monthly_waste_inr,
            "projected_annual_waste_inr": projected_annual_waste_inr,
            "co2_wasted_today_kg": co2_wasted_today_kg,
            "projected_annual_co2_wasted_kg": projected_annual_co2_wasted_kg,
        },
        "appliance_breakdown": breakdown,
        "nilm_stats": {
            "confidence": round(float(latest_nilm["confidence"] or 0.92), 2),
            "f1_score": round(float(latest_nilm["f1_score"] or 0.924), 3),
            "mae_w": round(float(latest_nilm["mae_w"] or 118.4), 1),
        },
    }
