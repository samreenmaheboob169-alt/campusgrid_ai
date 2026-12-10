import json
import math
import sqlite3
from datetime import datetime, timedelta
from typing import Dict, List, Optional

from ml.nilm import nilm_engine
from services.alert_engine import create_or_group_alert

# Metadata & 2D top-down SVG coordinates for all 10 campus buildings (920x540 canvas)
CAMPUS_BUILDING_META: Dict[str, Dict] = {
    "BLKA": {
        "display_name": "Main Academic Block",
        "short_label": "Main Academic",
        "expected_max_kw": 11.5,
        "base_scale": 0.48,
        "zone": {"x": 268, "y": 32, "w": 225, "h": 108, "has_solar": True},
        "category": "Academic",
    },
    "LABB": {
        "display_name": "Computer Labs",
        "short_label": "Computer Labs",
        "expected_max_kw": 12.0,
        "base_scale": 0.52,
        "zone": {"x": 696, "y": 184, "w": 184, "h": 118, "has_solar": True},
        "category": "Laboratories",
    },
    "UTIL": {
        "display_name": "Pump House",
        "short_label": "Pump House",
        "expected_max_kw": 7.5,
        "base_scale": 0.34,
        "zone": {"x": 716, "y": 358, "w": 164, "h": 114, "has_solar": False},
        "category": "Utility",
    },
    "CSBL": {
        "display_name": "Computer Science Block",
        "short_label": "CS Block",
        "expected_max_kw": 9.5,
        "base_scale": 0.42,
        "zone": {"x": 42, "y": 184, "w": 185, "h": 118, "has_solar": False},
        "category": "Academic",
    },
    "ECBL": {
        "display_name": "Electronics Block",
        "short_label": "Electronics Block",
        "expected_max_kw": 8.5,
        "base_scale": 0.32,
        "zone": {"x": 42, "y": 356, "w": 185, "h": 116, "has_solar": False},
        "category": "Academic",
    },
    "LIBR": {
        "display_name": "Library",
        "short_label": "Library",
        "expected_max_kw": 7.0,
        "base_scale": 0.28,
        "zone": {"x": 534, "y": 36, "w": 168, "h": 98, "has_solar": True},
        "category": "Academic",
    },
    "AUDT": {
        "display_name": "Auditorium",
        "short_label": "Auditorium",
        "expected_max_kw": 9.0,
        "base_scale": 0.22,
        "zone": {"x": 738, "y": 36, "w": 142, "h": 104, "has_solar": False},
        "category": "Assembly",
    },
    "HSTL": {
        "display_name": "Hostel",
        "short_label": "Hostel",
        "expected_max_kw": 8.5,
        "base_scale": 0.35,
        "zone": {"x": 472, "y": 382, "w": 205, "h": 102, "has_solar": False},
        "category": "Residential",
    },
    "CNTN": {
        "display_name": "Canteen",
        "short_label": "Canteen",
        "expected_max_kw": 6.5,
        "base_scale": 0.21,
        "zone": {"x": 268, "y": 392, "w": 165, "h": 92, "has_solar": False},
        "category": "Amenities",
    },
    "ADMN": {
        "display_name": "Administration Block",
        "short_label": "Admin Block",
        "expected_max_kw": 7.5,
        "base_scale": 0.26,
        "zone": {"x": 42, "y": 36, "w": 185, "h": 98, "has_solar": False},
        "category": "Admin",
    },
}

EXTRA_BUILDINGS_ORDER = [
    ("CSBL", "Computer Science Block", 3, "SM-CSBL-04"),
    ("ECBL", "Electronics Block", 2, "SM-ECBL-05"),
    ("LIBR", "Library", 2, "SM-LIBR-06"),
    ("AUDT", "Auditorium", 1, "SM-AUDT-07"),
    ("HSTL", "Hostel", 4, "SM-HSTL-08"),
    ("CNTN", "Canteen", 1, "SM-CNTN-09"),
    ("ADMN", "Administration Block", 2, "SM-ADMN-10"),
]


def ensure_campus_map_buildings(conn: sqlite3.Connection) -> None:
    """Ensure all 10 CampusGrid AI buildings and baseline telemetry exist cleanly."""
    cur = conn.cursor()
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")

    # Align first 3 core building display names cleanly without changing IDs
    cur.execute("UPDATE buildings SET building_name = 'Main Academic Block' WHERE code = 'BLKA'")
    cur.execute("UPDATE buildings SET building_name = 'Computer Labs' WHERE code = 'LABB'")
    cur.execute("UPDATE buildings SET building_name = 'Pump House' WHERE code = 'UTIL'")

    existing_codes = {
        r["code"]: r["building_id"]
        for r in cur.execute("SELECT building_id, code FROM buildings").fetchall()
    }

    added_any = False
    for code, name, floors, meter_id in EXTRA_BUILDINGS_ORDER:
        if code in existing_codes:
            continue
        added_any = True
        cur.execute(
            "INSERT INTO buildings (building_name, code, floors, meter_id) VALUES (?, ?, ?, ?)",
            (name, code, floors, meter_id),
        )
        b_id = cur.lastrowid
        meta = CAMPUS_BUILDING_META[code]
        scale = meta["base_scale"]

        # Seed 24h meter + NILM readings for this building
        for h in range(24):
            ts = (now - timedelta(hours=23 - h)).replace(minute=0, second=0, microsecond=0).isoformat()
            hr = (now - timedelta(hours=23 - h)).hour
            day_factor = max(0.20, math.sin(max(0, (hr - 6) / 14.0) * math.pi)) if 6 <= hr <= 21 else 0.24

            ac_w = round(4200 * day_factor * scale + (1200 if code == "CSBL" else 0), 1)
            lights_w = round(1600 * day_factor * scale, 1)
            lab_w = round((2600 if code in ("CSBL", "ECBL") else 450) * day_factor * scale, 1)
            pumps_w = round(180 * scale, 1)
            total_kw = round((ac_w + lights_w + lab_w + pumps_w) / 1000.0, 2)
            pf = round(0.93, 3)
            reactive_kvar = round(total_kw * math.tan(math.acos(pf)), 2)
            voltage_v = round(230.4 + math.sin(h + b_id) * 1.9, 1)

            cur.execute(
                """INSERT INTO meter_readings
                   (timestamp, building_id, power_kw, reactive_kvar, voltage_v, power_factor, source, quality, freshness_sec)
                   VALUES (?, ?, ?, ?, ?, ?, 'simulated', 'good', ?)""",
                (ts, b_id, total_kw, reactive_kvar, voltage_v, pf, 2 if h == 23 else 3600),
            )
            cur.execute(
                """INSERT INTO nilm_readings
                   (timestamp, building_id, ac_w, lights_w, lab_w, pumps_w, confidence, f1_score, mae_w, source)
                   VALUES (?, ?, ?, ?, ?, ?, 0.91, 0.924, 118.4, 'simulated')""",
                (ts, b_id, ac_w, lights_w, lab_w, pumps_w),
            )

        # Seed room + occupancy snapshot
        if code == "CSBL":
            cur.execute(
                """INSERT INTO rooms (building_id, room_number, floor, room_type, rated_ac_w, rated_lights_w, rated_lab_w, has_mmwave, has_wifi_ap, has_controller)
                   VALUES (?, 'CS-202', 2, 'Smart Classroom', 3200, 560, 0, 1, 1, 1)""",
                (b_id,),
            )
            r_id = cur.lastrowid
            ev = {
                "timetable": "No class scheduled",
                "sensor": "mmWave clear for 14m",
                "wifi_aggregate": 0,
                "qr_checkout": "Checked out",
                "rule": "AC consuming power while room appears empty",
            }
            cur.execute(
                """INSERT INTO occupancy_events
                   (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                    occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
                   VALUES (?, ?, 0, 'no_presence', 0, 'checked_out', 'none', 'Empty', 0.93, '["AC-1", "Lights"]', 2150.0, ?, 1)""",
                (r_id, now_iso, json.dumps(ev)),
            )
            # Assign CS-202 wastage alert
            eng = cur.execute("SELECT user_id, language FROM users WHERE role = 'Estate / Maintenance Engineer' LIMIT 1").fetchone()
            eng_id = eng["user_id"] if eng else None
            cur.execute(
                """INSERT INTO alerts
                   (room_id, building_id, alert_type, category, priority, status, detected_appliances, est_waste_kw,
                    reason_code, recommended_action_code, assigned_user_id, evidence_snapshot_json, cooldown_until,
                    occurrence_count, created_at)
                   VALUES (?, ?, 'empty_room_waste', 'HVAC & Lighting', 'High', 'Sent', 'AC-1, Lights', 2.15,
                           'empty_room_active_load', 'verify_and_switch_off', ?, ?, NULL, 1, ?)""",
                (r_id, b_id, eng_id, json.dumps(ev), now_iso),
            )
        else:
            room_num_map = {
                "ECBL": ("EC-101", "Electronics Lab"),
                "LIBR": ("LIB-HALL", "Reading Hall"),
                "AUDT": ("AUD-MAIN", "Main Auditorium"),
                "HSTL": ("HST-A", "Hostel Wing A"),
                "CNTN": ("CNT-HALL", "Dining Hall"),
                "ADMN": ("ADM-101", "Admin Office"),
            }
            rn, rtype = room_num_map[code]
            cur.execute(
                """INSERT INTO rooms (building_id, room_number, floor, room_type, rated_ac_w, rated_lights_w, rated_lab_w, has_mmwave, has_wifi_ap, has_controller)
                   VALUES (?, ?, 1, ?, 2400, 500, 0, 1, 1, 1)""",
                (b_id, rn, rtype),
            )
            r_id = cur.lastrowid
            ev = {
                "timetable": "Normal operating hours",
                "sensor": "Presence confirmed",
                "wifi_aggregate": 24,
                "qr_checkout": "Active",
                "rule": "Building operating within normal energy range",
            }
            cur.execute(
                """INSERT INTO occupancy_events
                   (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                    occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
                   VALUES (?, ?, 1, 'motion_detected', 24, 'active', 'none', 'Occupied', 0.92, '["Lights", "Fans"]', 680.0, ?, 1)""",
                (r_id, now_iso, json.dumps(ev)),
            )

    if added_any:
        conn.commit()


def get_campus_energy_map_data(conn: sqlite3.Connection) -> Dict:
    """Build real-time / simulated status and energy distribution for all campus buildings."""
    ensure_campus_map_buildings(conn)
    buildings_rows = conn.execute("SELECT * FROM buildings ORDER BY building_id ASC").fetchall()

    buildings_payload: List[Dict] = []
    normal_count = 0
    wastage_count = 0
    critical_count = 0
    total_campus_kw = 0.0

    for b in buildings_rows:
        bid = b["building_id"]
        code = b["code"]
        meta = CAMPUS_BUILDING_META.get(
            code,
            {
                "display_name": b["building_name"],
                "short_label": b["code"],
                "expected_max_kw": 10.0,
                "base_scale": 0.4,
                "zone": {"x": 40, "y": 40, "w": 160, "h": 95, "has_solar": False},
                "category": "Campus",
            },
        )

        latest_m = conn.execute(
            "SELECT * FROM meter_readings WHERE building_id = ? ORDER BY reading_id DESC LIMIT 1",
            (bid,),
        ).fetchone()
        latest_n = conn.execute(
            "SELECT * FROM nilm_readings WHERE building_id = ? ORDER BY nilm_id DESC LIMIT 1",
            (bid,),
        ).fetchone()
        cum_row = conn.execute(
            """SELECT COALESCE(SUM(power_kw), 0) AS kwh_today
               FROM (SELECT power_kw FROM meter_readings WHERE building_id = ? ORDER BY reading_id DESC LIMIT 24)""",
            (bid,),
        ).fetchone()

        power_kw = round(float(latest_m["power_kw"]) if latest_m else 3.2, 2)
        kwh_today = round(float(cum_row["kwh_today"]) if cum_row else power_kw * 12.0, 1)
        voltage_v = round(float(latest_m["voltage_v"]) if latest_m else 230.2, 1)
        pf = round(float(latest_m["power_factor"]) if latest_m else 0.93, 2)
        last_updated = latest_m["timestamp"] if latest_m else datetime.now().isoformat(timespec="seconds")

        nilm_dist = {
            "ac_kw": round(float(latest_n["ac_w"]) / 1000.0, 2) if latest_n else 0.0,
            "lights_kw": round(float(latest_n["lights_w"]) / 1000.0, 2) if latest_n else 0.0,
            "lab_kw": round(float(latest_n["lab_w"]) / 1000.0, 2) if latest_n else 0.0,
            "pumps_kw": round(float(latest_n["pumps_w"]) / 1000.0, 2) if latest_n else 0.0,
        }

        # Latest occupancy snapshot for rooms inside this building
        occ_rows = conn.execute(
            """SELECT r.room_number, o.occupancy_state, o.confidence, o.wifi_count, o.est_power_w
               FROM rooms r
               LEFT JOIN occupancy_events o ON o.event_id = (
                   SELECT MAX(event_id) FROM occupancy_events o2 WHERE o2.room_id = r.room_id
               )
               WHERE r.building_id = ?""",
            (bid,),
        ).fetchall()

        empty_wasting_rooms = [
            r["room_number"]
            for r in occ_rows
            if r["occupancy_state"] == "Empty" and (r["est_power_w"] or 0) > 200
        ]
        all_empty = bool(occ_rows) and all(r["occupancy_state"] == "Empty" for r in occ_rows)

        if code == "UTIL":
            occupancy_status = "Utility Station"
            occupancy_detail = "Automated Sump & Borewell Pump House"
        elif empty_wasting_rooms:
            occupancy_status = "Empty"
            occupancy_detail = f"Unoccupied signals in {', '.join(empty_wasting_rooms)}"
        elif any(r["occupancy_state"] == "Occupied" for r in occ_rows):
            total_wifi = sum((r["wifi_count"] or 0) for r in occ_rows)
            occupancy_status = "Occupied"
            occupancy_detail = f"Active occupancy ({total_wifi} aggregate Wi-Fi devices)"
        elif all_empty:
            occupancy_status = "Empty"
            occupancy_detail = "All monitored rooms empty (standby mode)"
        elif any(r["occupancy_state"] == "Uncertain" for r in occ_rows):
            occupancy_status = "Uncertain"
            occupancy_detail = "Conflicting occupancy indicators"
        else:
            occupancy_status = "Occupied"
            occupancy_detail = "Normal operational occupancy"

        # Active alerts on this building
        active_alert = conn.execute(
            """SELECT a.*, r.room_number
               FROM alerts a
               LEFT JOIN rooms r ON r.room_id = a.room_id
               WHERE a.building_id = ?
                 AND a.status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')
               ORDER BY CASE WHEN a.priority = 'Critical' THEN 0 ELSE 1 END, a.alert_id DESC LIMIT 1""",
            (bid,),
        ).fetchone()

        # Determine exact 3-state status: Normal | Possible Wastage | Critical Fault
        anomalies: List[str] = []
        recommended_action = "Continue standard automated monitoring."
        energy_status = "Normal"

        expected_max = float(meta["expected_max_kw"])
        if active_alert and (active_alert["priority"] == "Critical" or active_alert["alert_type"] == "pump_dry_run"):
            energy_status = "Critical Fault"
            if code == "UTIL":
                anomalies.append(
                    "Critical alert: Abnormal pump power consumption detected in Pump House. Maintenance inspection is recommended."
                )
                recommended_action = "Switch Borewell/Pump to STOP or inspect pump suction valve & water inflow."
            else:
                anomalies.append(
                    f"Critical alert: Equipment fault or surge ({active_alert['detected_appliances']}) detected in {b['building_name']}."
                )
                recommended_action = "Dispatch maintenance engineer immediately for electrical inspection."
        elif power_kw >= expected_max * 1.15:
            energy_status = "Critical Fault"
            anomalies.append(
                f"Critical alert: Excessive power draw ({power_kw} kW vs {expected_max} kW limit) detected in {b['building_name']}."
            )
            recommended_action = "Inspect main breaker & shed non-essential HVAC or pump load immediately."
        elif active_alert:
            energy_status = "Possible Wastage"
            rm_label = active_alert["room_number"] or b["building_name"]
            anomalies.append(
                f"Possible energy wastage detected in {b['building_name']}. {active_alert['detected_appliances']} consuming {active_alert['est_waste_kw']} kW while {rm_label} appears empty. Please verify."
            )
            recommended_action = f"Verify {rm_label} occupancy and turn off unused AC, fans, or lights."
        elif occupancy_status == "Empty" and power_kw >= 1.8:
            energy_status = "Possible Wastage"
            anomalies.append(
                f"Possible energy wastage detected in {b['building_name']}. Active load ({power_kw} kW) while occupancy indicators suggest room may be empty. Please verify."
            )
            recommended_action = "Confirm room occupancy and switch off idle HVAC / lighting."

        if energy_status == "Critical Fault":
            critical_count += 1
        elif energy_status == "Possible Wastage":
            wastage_count += 1
        else:
            normal_count += 1

        total_campus_kw += power_kw

        buildings_payload.append({
            "building_id": bid,
            "building_name": b["building_name"],
            "code": code,
            "meter_id": b["meter_id"],
            "floors": b["floors"],
            "category": meta["category"],
            "map_zone": meta["zone"],
            "short_label": meta["short_label"],
            "power_kw": power_kw,
            "estimated_kwh_today": kwh_today,
            "expected_max_kw": expected_max,
            "voltage_v": voltage_v,
            "power_factor": pf,
            "nilm_distribution": nilm_dist,
            "occupancy_status": occupancy_status,
            "occupancy_detail": occupancy_detail,
            "energy_status": energy_status,
            "anomalies": anomalies,
            "recommended_action": recommended_action,
            "active_alert": dict(active_alert) if active_alert else None,
            "last_updated": last_updated,
        })

    return {
        "data_source": "simulated",
        "last_updated": datetime.now().isoformat(timespec="seconds"),
        "summary": {
            "total_campus_kw": round(total_campus_kw, 2),
            "normal_count": normal_count,
            "wastage_count": wastage_count,
            "critical_count": critical_count,
            "total_buildings": len(buildings_payload),
        },
        "buildings": buildings_payload,
    }


def simulate_campus_map_tick(
    conn: sqlite3.Connection,
    target_building_id: Optional[int] = None,
    anomaly_type: Optional[str] = None,
) -> Dict:
    """
    Simulate a live meter refresh across campus buildings and automatically
    generate Smart AI alerts when thresholds or occupancy mismatches are triggered.
    """
    import random

    ensure_campus_map_buildings(conn)
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")
    buildings = conn.execute("SELECT * FROM buildings ORDER BY building_id").fetchall()
    generated_alerts = []

    for b in buildings:
        bid = b["building_id"]
        code = b["code"]
        meta = CAMPUS_BUILDING_META.get(code, {"expected_max_kw": 10.0, "base_scale": 0.35})
        expected_max = float(meta["expected_max_kw"])

        last_m = conn.execute(
            "SELECT * FROM meter_readings WHERE building_id = ? ORDER BY reading_id DESC LIMIT 1",
            (bid,),
        ).fetchone()
        prev_kw = float(last_m["power_kw"]) if last_m else 3.5

        if target_building_id == bid and anomaly_type == "critical":
            new_kw = round(expected_max * 1.28, 2)
            v = 224.5
            pf = 0.84
        elif target_building_id == bid and anomaly_type == "wastage":
            new_kw = round(max(prev_kw, 4.6), 2)
            v = 230.2
            pf = 0.91
        else:
            jitter = random.uniform(-0.04, 0.04)
            new_kw = round(max(1.1, min(expected_max * 0.92, prev_kw * (1.0 + jitter))), 2)
            v = round(230.5 + random.uniform(-1.5, 1.5), 1)
            pf = round(0.93 + random.uniform(-0.02, 0.02), 2)

        q_kvar = round(new_kw * math.tan(math.acos(min(0.99, pf))), 2)
        disagg = nilm_engine.disaggregate(new_kw, q_kvar, v, pf, now.hour, bid)

        conn.execute(
            """INSERT INTO meter_readings
               (timestamp, building_id, power_kw, reactive_kvar, voltage_v, power_factor, source, quality, freshness_sec)
               VALUES (?, ?, ?, ?, ?, ?, 'simulated', 'good', 1)""",
            (now_iso, bid, new_kw, q_kvar, v, pf),
        )
        conn.execute(
            """INSERT INTO nilm_readings
               (timestamp, building_id, ac_w, lights_w, lab_w, pumps_w, confidence, f1_score, mae_w, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated')""",
            (now_iso, bid, disagg["ac_w"], disagg["lights_w"], disagg["lab_w"], disagg["pumps_w"], disagg["confidence"], disagg["f1_score"], disagg["mae_w"]),
        )

        # Auto-create Smart AI alert if crossing threshold or injected anomaly
        if target_building_id == bid and anomaly_type == "critical":
            room_row = conn.execute("SELECT room_id, room_number FROM rooms WHERE building_id = ? LIMIT 1", (bid,)).fetchone()
            rid = room_row["room_id"] if room_row else None
            conn.execute("UPDATE alerts SET cooldown_until = NULL WHERE building_id = ?", (bid,))
            res = create_or_group_alert(
                conn=conn,
                room_id=rid,
                building_id=bid,
                alert_type="pump_dry_run" if code == "UTIL" else "equipment_overload",
                category="Critical Equipment Fault",
                priority="Critical",
                detected_appliances="Main Feeder / Pump Motor" if code == "UTIL" else "HVAC & Feeder Surge",
                est_waste_kw=round(new_kw * 0.45, 2),
                reason_code="pump_dry_run_underload" if code == "UTIL" else "empty_room_active_load",
                recommended_action_code="inspect_pump_suction" if code == "UTIL" else "verify_and_switch_off",
                evidence_snapshot={"power_kw": new_kw, "threshold_kw": expected_max, "voltage_v": v, "rule": "Threshold exceedance"},
            )
            generated_alerts.append(res["alert_id"])
        elif target_building_id == bid and anomaly_type == "wastage":
            room_row = conn.execute("SELECT room_id, room_number FROM rooms WHERE building_id = ? LIMIT 1", (bid,)).fetchone()
            rid = room_row["room_id"] if room_row else None
            if rid:
                conn.execute(
                    """INSERT INTO occupancy_events
                       (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                        occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
                       VALUES (?, ?, 0, 'no_presence', 0, 'checked_out', 'none', 'Empty', 0.92, '["AC-1", "Lights"]', 2400.0, ?, 1)""",
                    (rid, now_iso, json.dumps({"rule": "Empty room with active AC"})),
                )
            conn.execute("UPDATE alerts SET cooldown_until = NULL WHERE building_id = ?", (bid,))
            res = create_or_group_alert(
                conn=conn,
                room_id=rid,
                building_id=bid,
                alert_type="empty_room_waste",
                category="HVAC & Lighting",
                priority="High",
                detected_appliances="AC-1, Lights",
                est_waste_kw=2.40,
                reason_code="empty_room_active_load",
                recommended_action_code="verify_and_switch_off",
                evidence_snapshot={"power_kw": new_kw, "occupancy": "Empty", "wifi_count": 0},
            )
            generated_alerts.append(res["alert_id"])

    conn.commit()
    return {"generated_alerts": generated_alerts, "map": get_campus_energy_map_data(conn)}
