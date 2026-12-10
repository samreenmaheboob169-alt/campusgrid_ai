import csv
import io
import json
import sqlite3
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional

_BACKEND_DIR = str(Path(__file__).resolve().parent)
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from auth import (
    ROLES,
    create_token,
    get_permissions_for_role,
    hash_password,
    require_auth,
    require_permission,
    validate_strong_password,
    verify_password,
)
from database import get_connection, init_db
from ml.anomaly import anomaly_detector
from ml.forecasting import demand_forecaster
from ml.nilm import nilm_engine
from ml.occupancy import estimate_room_occupancy
from ml.solar_scheduler import compute_solar_and_pump_schedule
from schemas import (
    AlertStatusUpdateRequest,
    BuildingCreateRequest,
    CalibrationRequest,
    CampusMapResolveRequest,
    CampusMapTickRequest,
    CorrectiveActionRequest,
    CsvUploadRequest,
    DemoScenarioRequest,
    FanMitigationRequest,
    FeederControlRequest,
    LanguageUpdateRequest,
    LoginRequest,
    ManualOccupancyRequest,
    ProtectionControlRequest,
    PumpAcknowledgeRequest,
    PumpControlRequest,
    QrCheckoutRequest,
    RegisterRequest,
    RoomCreateRequest,
    SettingsUpdateRequest,
    SimulatedReadingRequest,
    UserCreateRequest,
    UserUpdateRequest,
)
from services.alert_engine import create_or_group_alert
from services.campus_map import CAMPUS_BUILDING_META, get_campus_energy_map_data, simulate_campus_map_tick
from services.pdf_report import generate_green_audit_pdf
from services.tariff_estimator import compute_tariff_and_waste_summary

app = FastAPI(title="CampusGrid AI API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


def _get_settings_dict(conn: sqlite3.Connection) -> Dict[str, str]:
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    return {r["key"]: r["value"] for r in rows}


def _get_calibration_factors(conn: sqlite3.Connection, building_id: int) -> Dict[str, float]:
    rows = conn.execute(
        """SELECT category, correction_factor FROM calibration_records
           WHERE building_id = ? ORDER BY calibration_id ASC""",
        (building_id,),
    ).fetchall()
    return {r["category"]: float(r["correction_factor"]) for r in rows}


@app.get("/api/health")
def health():
    return {"status": "ok", "platform": "CampusGrid AI", "version": "2.0.0"}


# ---------------------------------------------------------------------------
# Authentication & User Session
# ---------------------------------------------------------------------------
@app.post("/api/auth/login")
def login(req: LoginRequest):
    conn = get_connection()
    user = conn.execute("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (req.email.strip(),)).fetchone()
    conn.close()
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user["is_active"]:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    token = create_token(user["user_id"], user["email"], user["role"])
    return {
        "token": token,
        "user": {
            "user_id": user["user_id"],
            "name": user["name"],
            "email": user["email"],
            "role": user["role"],
            "language": user["language"],
            "language_selected": bool(user["language_selected"]),
            "permissions": get_permissions_for_role(user["role"]),
        },
    }


@app.post("/api/auth/register")
def register(req: RegisterRequest):
    if req.role not in ROLES:
        raise HTTPException(status_code=400, detail="Unsupported role selected")
    if req.language not in ("en", "kn", "hi"):
        raise HTTPException(status_code=400, detail="Language must be en, kn, or hi")
    validate_strong_password(req.password)

    conn = get_connection()
    settings = _get_settings_dict(conn)
    if settings.get("registration_policy", "allow_self_register") == "admin_only":
        conn.close()
        raise HTTPException(status_code=403, detail="Self-registration is disabled by Campus Admin policy")

    existing = conn.execute("SELECT user_id FROM users WHERE LOWER(email) = LOWER(?)", (req.email.strip(),)).fetchone()
    if existing:
        conn.close()
        raise HTTPException(status_code=409, detail="Email already registered")

    now_iso = datetime.now().isoformat(timespec="seconds")
    cur = conn.execute(
        """INSERT INTO users (name, email, password_hash, role, language, language_selected, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, 1, 1, ?)""",
        (req.name.strip(), req.email.strip(), hash_password(req.password), req.role, req.language, now_iso),
    )
    user_id = cur.lastrowid
    conn.commit()
    conn.close()

    token = create_token(user_id, req.email.strip(), req.role)
    return {
        "token": token,
        "user": {
            "user_id": user_id,
            "name": req.name.strip(),
            "email": req.email.strip(),
            "role": req.role,
            "language": req.language,
            "language_selected": True,
            "permissions": get_permissions_for_role(req.role),
        },
    }


@app.get("/api/auth/me")
def get_me(auth_user=Depends(require_auth)):
    conn = get_connection()
    user = conn.execute("SELECT * FROM users WHERE user_id = ?", (auth_user["user_id"],)).fetchone()
    conn.close()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {
        "user_id": user["user_id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "language": user["language"],
        "language_selected": bool(user["language_selected"]),
        "permissions": get_permissions_for_role(user["role"]),
    }


@app.patch("/api/auth/language")
def update_my_language(req: LanguageUpdateRequest, auth_user=Depends(require_auth)):
    if req.language not in ("en", "kn", "hi"):
        raise HTTPException(status_code=400, detail="Unsupported language")
    conn = get_connection()
    conn.execute(
        "UPDATE users SET language = ?, language_selected = 1 WHERE user_id = ?",
        (req.language, auth_user["user_id"]),
    )
    conn.commit()
    conn.close()
    return {"language": req.language, "language_selected": True}


# ---------------------------------------------------------------------------
# Dashboard Summary
# ---------------------------------------------------------------------------
@app.get("/api/dashboard/summary")
def dashboard_summary(auth_user=Depends(require_auth)):
    conn = get_connection()
    settings = _get_settings_dict(conn)
    tariff = float(settings.get("tariff_inr_per_kwh", "8.20"))
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))

    # Latest meter readings per building
    latest_meters = conn.execute(
        """SELECT b.building_id, b.building_name, b.code, b.meter_id,
                  m.power_kw, m.voltage_v, m.power_factor, m.timestamp, m.source, m.freshness_sec
           FROM buildings b
           JOIN meter_readings m ON m.reading_id = (
               SELECT reading_id FROM meter_readings m2
               WHERE m2.building_id = b.building_id
               ORDER BY m2.reading_id DESC LIMIT 1
           )"""
    ).fetchall()

    total_load_kw = round(sum(r["power_kw"] for r in latest_meters), 2)
    hourly_cost_inr = round(total_load_kw * tariff, 2)

    # Latest NILM aggregated across buildings
    latest_nilm = conn.execute(
        """SELECT COALESCE(SUM(ac_w), 0) AS ac_w,
                  COALESCE(SUM(lights_w), 0) AS lights_w,
                  COALESCE(SUM(lab_w), 0) AS lab_w,
                  COALESCE(SUM(pumps_w), 0) AS pumps_w,
                  COALESCE(AVG(confidence), 0.88) AS confidence
           FROM nilm_readings n
           WHERE n.nilm_id IN (
               SELECT MAX(nilm_id) FROM nilm_readings GROUP BY building_id
           )"""
    ).fetchone()

    # Latest solar generation across campus
    latest_solar = conn.execute(
        """SELECT COALESCE(SUM(solar_generation_kw), 0) AS solar_kw,
                  COALESCE(SUM(building_demand_kw), 0) AS demand_kw
           FROM solar_readings s
           WHERE s.solar_id IN (
               SELECT MAX(solar_id) FROM solar_readings GROUP BY building_id
           )"""
    ).fetchone()
    solar_kw = round(latest_solar["solar_kw"], 2)
    solar_coverage_pct = round(min(100.0, (solar_kw / max(total_load_kw, 0.1)) * 100.0), 1)

    active_alerts = conn.execute(
        """SELECT COUNT(*) FROM alerts
           WHERE status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')"""
    ).fetchone()[0]

    savings = conn.execute(
        """SELECT COALESCE(SUM(estimated_kwh), 0) AS kwh,
                  COALESCE(SUM(cost_saved_inr), 0) AS inr,
                  COALESCE(SUM(co2_saved_kg), 0) AS co2
           FROM energy_savings"""
    ).fetchone()

    recent_alerts = conn.execute(
        """SELECT a.*, b.building_name, r.room_number, u.name AS assigned_name
           FROM alerts a
           JOIN buildings b ON b.building_id = a.building_id
           LEFT JOIN rooms r ON r.room_id = a.room_id
           LEFT JOIN users u ON u.user_id = a.assigned_user_id
           ORDER BY a.alert_id DESC LIMIT 6"""
    ).fetchall()

    # Hourly trend across campus (last 12 hours)
    trend_rows = conn.execute(
        """SELECT substr(timestamp, 12, 5) AS hour_label,
                  ROUND(SUM(power_kw), 2) AS total_kw
           FROM meter_readings
           GROUP BY substr(timestamp, 1, 13)
           ORDER BY timestamp DESC LIMIT 12"""
    ).fetchall()
    trend = list(reversed([dict(r) for r in trend_rows]))

    room_states = conn.execute(
        """SELECT occupancy_state, COUNT(*) AS cnt
           FROM occupancy_events o
           WHERE o.event_id IN (SELECT MAX(event_id) FROM occupancy_events GROUP BY room_id)
           GROUP BY occupancy_state"""
    ).fetchall()

    conn.close()
    return {
        "simulation_mode": settings.get("data_mode", "simulated"),
        "kpis": {
            "total_load_kw": total_load_kw,
            "hourly_cost_inr": hourly_cost_inr,
            "active_alerts": active_alerts,
            "solar_kw": solar_kw,
            "solar_coverage_pct": solar_coverage_pct,
            "co2_saved_kg": round(savings["co2"], 2),
            "kwh_saved": round(savings["kwh"], 2),
            "cost_saved_inr": round(savings["inr"], 2),
            "co2_factor": co2_factor,
        },
        "nilm_snapshot": dict(latest_nilm),
        "buildings": [dict(r) for r in latest_meters],
        "room_states": {r["occupancy_state"]: r["cnt"] for r in room_states},
        "recent_alerts": [dict(a) for a in recent_alerts],
        "load_trend": trend,
    }


# ---------------------------------------------------------------------------
# Energy Monitoring & NILM
# ---------------------------------------------------------------------------
@app.get("/api/energy/overview")
def energy_overview(building_id: Optional[int] = None, auth_user=Depends(require_auth)):
    conn = get_connection()
    buildings = [dict(b) for b in conn.execute("SELECT * FROM buildings").fetchall()]
    selected_b = building_id or (buildings[0]["building_id"] if buildings else 1)

    meters = [
        dict(r)
        for r in conn.execute(
            """SELECT * FROM meter_readings WHERE building_id = ?
               ORDER BY reading_id DESC LIMIT 24""",
            (selected_b,),
        ).fetchall()
    ]
    meters.reverse()

    nilm = [
        dict(r)
        for r in conn.execute(
            """SELECT * FROM nilm_readings WHERE building_id = ?
               ORDER BY nilm_id DESC LIMIT 24""",
            (selected_b,),
        ).fetchall()
    ]
    nilm.reverse()

    calibrations = [
        dict(r)
        for r in conn.execute(
            """SELECT * FROM calibration_records WHERE building_id = ?
               ORDER BY calibration_id DESC LIMIT 10""",
            (selected_b,),
        ).fetchall()
    ]

    latest_m = meters[-1] if meters else {}
    latest_n = nilm[-1] if nilm else {}
    cum_ac_kwh = round(sum(r["ac_w"] for r in nilm) / 1000.0, 2)
    cum_lights_kwh = round(sum(r["lights_w"] for r in nilm) / 1000.0, 2)
    cum_lab_kwh = round(sum(r["lab_w"] for r in nilm) / 1000.0, 2)
    cum_pumps_kwh = round(sum(r["pumps_w"] for r in nilm) / 1000.0, 2)

    conn.close()
    return {
        "buildings": buildings,
        "selected_building_id": selected_b,
        "latest_meter": latest_m,
        "latest_nilm": latest_n,
        "cumulative_kwh": {
            "ac": cum_ac_kwh,
            "lights": cum_lights_kwh,
            "lab": cum_lab_kwh,
            "pumps": cum_pumps_kwh,
        },
        "history": [
            {
                "timestamp": m["timestamp"][11:16],
                "power_kw": m["power_kw"],
                "voltage_v": m["voltage_v"],
                "power_factor": m["power_factor"],
                "ac_kw": round((n["ac_w"] if n else 0) / 1000.0, 2),
                "lights_kw": round((n["lights_w"] if n else 0) / 1000.0, 2),
                "lab_kw": round((n["lab_w"] if n else 0) / 1000.0, 2),
                "pumps_kw": round((n["pumps_w"] if n else 0) / 1000.0, 2),
            }
            for m, n in zip(meters, nilm)
        ],
        "calibrations": calibrations,
        "model_metrics": {
            "algorithm": "RandomForest NILM Disaggregator (4-Class)",
            "f1_score": nilm_engine.f1_score,
            "mae_w": nilm_engine.mae_w,
        },
    }


@app.post("/api/energy/simulate")
def ingest_simulated_reading(req: SimulatedReadingRequest, auth_user=Depends(require_auth)):
    conn = get_connection()
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")
    factors = _get_calibration_factors(conn, req.building_id)
    disagg = nilm_engine.disaggregate(
        req.power_kw, req.reactive_kvar, req.voltage_v, req.power_factor, now.hour, req.building_id, factors
    )

    conn.execute(
        """INSERT INTO meter_readings
           (timestamp, building_id, power_kw, reactive_kvar, voltage_v, power_factor, source, quality, freshness_sec)
           VALUES (?, ?, ?, ?, ?, ?, 'simulated', 'good', 1)""",
        (now_iso, req.building_id, req.power_kw, req.reactive_kvar, req.voltage_v, req.power_factor),
    )
    conn.execute(
        """INSERT INTO nilm_readings
           (timestamp, building_id, ac_w, lights_w, lab_w, pumps_w, confidence, f1_score, mae_w, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated')""",
        (
            now_iso, req.building_id, disagg["ac_w"], disagg["lights_w"], disagg["lab_w"],
            disagg["pumps_w"], disagg["confidence"], disagg["f1_score"], disagg["mae_w"],
        ),
    )
    conn.commit()
    conn.close()
    return {"status": "ingested", "source": "simulated", "nilm": disagg}


@app.post("/api/energy/upload-csv")
def upload_csv_readings(req: CsvUploadRequest, auth_user=Depends(require_auth)):
    conn = get_connection()
    factors = _get_calibration_factors(conn, req.building_id)
    reader = csv.DictReader(io.StringIO(req.csv_content.strip()))
    inserted = 0
    for row in reader:
        try:
            ts = row.get("timestamp") or datetime.now().isoformat(timespec="seconds")
            p_kw = float(row.get("power_kw") or row.get("active_power_kw") or 12.0)
            q_kvar = float(row.get("reactive_kvar") or round(p_kw * 0.35, 2))
            v = float(row.get("voltage_v") or 230.0)
            pf = float(row.get("power_factor") or 0.92)
            hr = datetime.fromisoformat(ts[:19]).hour if len(ts) >= 13 else datetime.now().hour
        except Exception:
            continue

        disagg = nilm_engine.disaggregate(p_kw, q_kvar, v, pf, hr, req.building_id, factors)
        conn.execute(
            """INSERT INTO meter_readings
               (timestamp, building_id, power_kw, reactive_kvar, voltage_v, power_factor, source, quality, freshness_sec)
               VALUES (?, ?, ?, ?, ?, ?, 'historical_csv', 'validated', 0)""",
            (ts, req.building_id, p_kw, q_kvar, v, pf),
        )
        conn.execute(
            """INSERT INTO nilm_readings
               (timestamp, building_id, ac_w, lights_w, lab_w, pumps_w, confidence, f1_score, mae_w, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'historical_csv')""",
            (
                ts, req.building_id, disagg["ac_w"], disagg["lights_w"], disagg["lab_w"],
                disagg["pumps_w"], disagg["confidence"], disagg["f1_score"], disagg["mae_w"],
            ),
        )
        inserted += 1

    conn.commit()
    conn.close()
    if inserted == 0:
        raise HTTPException(status_code=400, detail="No valid CSV rows parsed (expected columns: timestamp, power_kw, reactive_kvar, voltage_v, power_factor)")
    return {"status": "imported", "filename": req.filename, "rows_processed": inserted}


@app.post("/api/energy/calibrate")
def calibrate_nilm(req: CalibrationRequest, auth_user=Depends(require_permission("calibrate_nilm"))):
    if req.nilm_estimated_kw <= 0 or req.submeter_kw < 0:
        raise HTTPException(status_code=400, detail="Calibration power values must be positive")
    factor = round(req.submeter_kw / req.nilm_estimated_kw, 3)
    now_iso = datetime.now().isoformat(timespec="seconds")
    conn = get_connection()
    conn.execute(
        """INSERT INTO calibration_records (building_id, category, submeter_kw, nilm_estimated_kw, correction_factor, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (req.building_id, req.category, req.submeter_kw, req.nilm_estimated_kw, factor, req.notes or "Sub-meter calibration", now_iso),
    )
    conn.commit()
    conn.close()
    return {"status": "calibrated", "correction_factor": factor}


# ---------------------------------------------------------------------------
# Classroom Occupancy & Waste Detection
# ---------------------------------------------------------------------------
@app.get("/api/classrooms")
def list_classrooms(building_id: Optional[int] = None, auth_user=Depends(require_auth)):
    conn = get_connection()
    query = """
        SELECT r.*, b.building_name, b.code AS building_code,
               o.occupancy_state, o.confidence, o.timetable_active, o.sensor_status,
               o.wifi_count, o.qr_status, o.manual_override, o.appliances_on_json,
               o.est_power_w, o.evidence_json, o.timestamp AS last_evaluated, o.is_simulated,
               EXISTS(SELECT 1 FROM room_assignments ra WHERE ra.room_id = r.room_id AND ra.user_id = ?) AS assigned_to_me
        FROM rooms r
        JOIN buildings b ON b.building_id = r.building_id
        LEFT JOIN occupancy_events o ON o.event_id = (
            SELECT MAX(event_id) FROM occupancy_events o2 WHERE o2.room_id = r.room_id
        )
        WHERE r.room_type NOT LIKE '%Pump%' AND r.room_number NOT LIKE 'PUMP-%'
    """
    params: list = [auth_user["user_id"]]
    if building_id:
        query += " AND r.building_id = ?"
        params.append(building_id)
    query += " ORDER BY b.building_id, r.floor, r.room_number"

    rows = conn.execute(query, params).fetchall()
    buildings = [dict(b) for b in conn.execute("SELECT * FROM buildings").fetchall()]

    classrooms = []
    for row in rows:
        d = dict(row)
        d["appliances_on"] = json.loads(d.pop("appliances_on_json") or "[]")
        d["evidence"] = json.loads(d.pop("evidence_json") or "{}")
        # Check open alert on this room
        open_alert = conn.execute(
            """SELECT alert_id, status, priority FROM alerts
               WHERE room_id = ? AND status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')
               ORDER BY alert_id DESC LIMIT 1""",
            (d["room_id"],),
        ).fetchone()
        d["active_alert"] = dict(open_alert) if open_alert else None
        classrooms.append(d)

    conn.close()
    return {"classrooms": classrooms, "buildings": buildings}


@app.post("/api/classrooms/qr-checkout")
def submit_qr_checkout(req: QrCheckoutRequest, auth_user=Depends(require_permission("qr_checkout"))):
    conn = get_connection()
    settings = _get_settings_dict(conn)
    thresh = float(settings.get("empty_confidence_threshold", "0.72"))

    room = conn.execute("SELECT * FROM rooms WHERE room_id = ?", (req.room_id,)).fetchone()
    if not room:
        conn.close()
        raise HTTPException(status_code=404, detail="Room not found")

    last_evt = conn.execute(
        "SELECT * FROM occupancy_events WHERE room_id = ? ORDER BY event_id DESC LIMIT 1",
        (req.room_id,),
    ).fetchone()

    appliances = json.loads(last_evt["appliances_on_json"]) if last_evt else ["Lights", "Fans"]
    est_power_w = last_evt["est_power_w"] if last_evt else 620.0
    # When QR checkout happens in demo, if presence/wifi indicate clear, re-evaluate multi-signal occupancy
    sensor_status = "no_presence" if room["has_mmwave"] else "unavailable"
    wifi_count = 0

    occ = estimate_room_occupancy(
        timetable_active=False,
        sensor_status=sensor_status,
        wifi_count=wifi_count,
        qr_status="checked_out",
        manual_override="none",
        empty_confidence_threshold=thresh,
    )

    now_iso = datetime.now().isoformat(timespec="seconds")
    evidence = {
        "timetable": "Class ended (QR checkout submitted)",
        "sensor": "mmWave clear" if room["has_mmwave"] else "No presence sensor",
        "wifi_aggregate": wifi_count,
        "qr_checkout": f"Checked out by {req.checked_out_by or auth_user['email']}",
        "rule": occ["reason"],
    }
    conn.execute(
        """INSERT INTO occupancy_events
           (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
            occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
           VALUES (?, ?, 0, ?, ?, 'checked_out', 'none', ?, ?, ?, ?, ?, 1)""",
        (req.room_id, now_iso, sensor_status, wifi_count, occ["occupancy_state"], occ["confidence"],
         json.dumps(appliances), est_power_w, json.dumps(evidence)),
    )
    conn.commit()

    waste = anomaly_detector.evaluate_room_waste(
        occ["occupancy_state"], occ["confidence"], est_power_w,
        room["rated_ac_w"] + room["rated_lights_w"] + room["rated_lab_w"],
    )
    alert_res = None
    if waste["is_waste_detected"]:
        alert_res = create_or_group_alert(
            conn=conn,
            room_id=req.room_id,
            building_id=room["building_id"],
            alert_type="empty_room_waste",
            category="HVAC & Lighting",
            priority=waste["priority"],
            detected_appliances=", ".join(appliances),
            est_waste_kw=round(est_power_w / 1000.0, 2),
            reason_code="empty_room_active_load",
            recommended_action_code="verify_and_switch_off",
            evidence_snapshot=evidence,
        )
    conn.close()
    return {"occupancy": occ, "waste_check": waste, "alert": alert_res}


@app.post("/api/classrooms/manual-override")
def manual_occupancy_override(req: ManualOccupancyRequest, auth_user=Depends(require_permission("manual_occupancy"))):
    if req.occupancy_state not in ("Occupied", "Empty", "Clear"):
        raise HTTPException(status_code=400, detail="occupancy_state must be Occupied, Empty, or Clear")
    conn = get_connection()
    room = conn.execute("SELECT * FROM rooms WHERE room_id = ?", (req.room_id,)).fetchone()
    if not room:
        conn.close()
        raise HTTPException(status_code=404, detail="Room not found")

    last_evt = conn.execute(
        "SELECT * FROM occupancy_events WHERE room_id = ? ORDER BY event_id DESC LIMIT 1",
        (req.room_id,),
    ).fetchone()
    appliances = json.loads(last_evt["appliances_on_json"]) if last_evt else ["Lights"]
    est_power_w = last_evt["est_power_w"] if last_evt else 500.0
    now_iso = datetime.now().isoformat(timespec="seconds")

    override_val = "none" if req.occupancy_state == "Clear" else req.occupancy_state
    occ = estimate_room_occupancy(
        timetable_active=bool(last_evt["timetable_active"]) if last_evt else False,
        sensor_status=last_evt["sensor_status"] if last_evt else "unavailable",
        wifi_count=last_evt["wifi_count"] if last_evt else None,
        qr_status=last_evt["qr_status"] if last_evt else "none",
        manual_override=override_val,
    )
    evidence = {
        "manual_override": f"Confirmed {req.occupancy_state} by {auth_user['email']}",
        "rule": occ["reason"],
    }
    conn.execute(
        """INSERT INTO occupancy_events
           (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
            occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)""",
        (
            req.room_id, now_iso,
            last_evt["timetable_active"] if last_evt else 0,
            last_evt["sensor_status"] if last_evt else "unavailable",
            last_evt["wifi_count"] if last_evt else None,
            last_evt["qr_status"] if last_evt else "none",
            override_val,
            occ["occupancy_state"], occ["confidence"], json.dumps(appliances), est_power_w, json.dumps(evidence),
        ),
    )

    # If marked Occupied, mark any open empty-room alert on that room as False alarm to prevent unsafe shutdown
    if req.occupancy_state == "Occupied":
        open_alerts = conn.execute(
            """SELECT alert_id FROM alerts
               WHERE room_id = ? AND alert_type = 'empty_room_waste'
                 AND status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')""",
            (req.room_id,),
        ).fetchall()
        for oa in open_alerts:
            conn.execute(
                "UPDATE alerts SET status = 'False alarm', resolved_at = ? WHERE alert_id = ?",
                (now_iso, oa["alert_id"]),
            )
            conn.execute(
                """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, is_simulated, timestamp)
                   VALUES (?, ?, 'Occupied', 'Manual occupancy override — prevented unsafe shutdown', 'Marked occupied from Classroom Monitoring', 1, ?)""",
                (oa["alert_id"], auth_user["user_id"], now_iso),
            )

    conn.commit()
    conn.close()
    return {"status": "updated", "occupancy": occ}


# ---------------------------------------------------------------------------
# Alerts, Notifications & Closed-Loop Corrective Verification
# ---------------------------------------------------------------------------
@app.get("/api/alerts")
def list_alerts(status: Optional[str] = None, auth_user=Depends(require_auth)):
    conn = get_connection()
    q = """
        SELECT a.*, b.building_name, r.room_number, r.has_controller, u.name AS assigned_name, u.language AS assigned_language
        FROM alerts a
        JOIN buildings b ON b.building_id = a.building_id
        LEFT JOIN rooms r ON r.room_id = a.room_id
        LEFT JOIN users u ON u.user_id = a.assigned_user_id
    """
    params = []
    if status and status != "All":
        q += " WHERE a.status = ?"
        params.append(status)
    q += " ORDER BY a.alert_id DESC"
    rows = conn.execute(q, params).fetchall()
    conn.close()
    result = []
    for r in rows:
        d = dict(r)
        d["evidence_snapshot"] = json.loads(d.pop("evidence_snapshot_json") or "{}")
        result.append(d)
    return {"alerts": result}


@app.get("/api/notifications")
def list_notifications(auth_user=Depends(require_auth)):
    conn = get_connection()
    rows = conn.execute(
        """SELECT n.*, a.status AS alert_status, a.priority, a.est_waste_kw, a.detected_appliances,
                  b.building_name, r.room_number, u.name AS recipient_name
           FROM notifications n
           JOIN alerts a ON a.alert_id = n.alert_id
           JOIN buildings b ON b.building_id = a.building_id
           LEFT JOIN rooms r ON r.room_id = a.room_id
           JOIN users u ON u.user_id = n.user_id
           ORDER BY n.notification_id DESC LIMIT 40"""
    ).fetchall()
    conn.close()
    return {"notifications": [dict(r) for r in rows]}


@app.get("/api/alerts/{alert_id}")
def get_alert_detail(alert_id: int, auth_user=Depends(require_auth)):
    conn = get_connection()
    alert = conn.execute(
        """SELECT a.*, b.building_name, r.room_number, r.floor, r.room_type, r.has_mmwave, r.has_controller,
                  u.name AS assigned_name, u.role AS assigned_role, u.language AS assigned_language
           FROM alerts a
           JOIN buildings b ON b.building_id = a.building_id
           LEFT JOIN rooms r ON r.room_id = a.room_id
           LEFT JOIN users u ON u.user_id = a.assigned_user_id
           WHERE a.alert_id = ?""",
        (alert_id,),
    ).fetchone()
    if not alert:
        conn.close()
        raise HTTPException(status_code=404, detail="Alert not found")

    notifs = [
        dict(n)
        for n in conn.execute(
            "SELECT * FROM notifications WHERE alert_id = ? ORDER BY notification_id DESC",
            (alert_id,),
        ).fetchall()
    ]
    actions = [
        dict(act)
        for act in conn.execute(
            """SELECT ac.*, u.name AS actor_name, u.role AS actor_role
               FROM actions ac JOIN users u ON u.user_id = ac.user_id
               WHERE ac.alert_id = ? ORDER BY ac.action_id DESC""",
            (alert_id,),
        ).fetchall()
    ]
    savings = conn.execute("SELECT * FROM energy_savings WHERE alert_id = ?", (alert_id,)).fetchone()
    conn.close()

    d = dict(alert)
    d["evidence_snapshot"] = json.loads(d.pop("evidence_snapshot_json") or "{}")
    return {
        "alert": d,
        "notifications": notifs,
        "actions": actions,
        "savings": dict(savings) if savings else None,
    }


@app.patch("/api/alerts/{alert_id}/status")
def update_alert_status(alert_id: int, req: AlertStatusUpdateRequest, auth_user=Depends(require_permission("acknowledge_alert"))):
    valid_statuses = ("Acknowledged", "Under verification", "Escalated", "False alarm")
    if req.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Status must be one of {valid_statuses}")
    conn = get_connection()
    alert = conn.execute("SELECT * FROM alerts WHERE alert_id = ?", (alert_id,)).fetchone()
    if not alert:
        conn.close()
        raise HTTPException(status_code=404, detail="Alert not found")

    now_iso = datetime.now().isoformat(timespec="seconds")
    ack_ts = alert["acknowledged_at"] or (now_iso if req.status == "Acknowledged" else None)
    res_ts = now_iso if req.status == "False alarm" else alert["resolved_at"]

    conn.execute(
        "UPDATE alerts SET status = ?, acknowledged_at = ?, resolved_at = ? WHERE alert_id = ?",
        (req.status, ack_ts, res_ts, alert_id),
    )
    conn.execute(
        """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, is_simulated, timestamp)
           VALUES (?, ?, ?, ?, ?, 1, ?)""",
        (
            alert_id,
            auth_user["user_id"],
            "Occupied" if req.status == "False alarm" else "Inspection Required",
            f"Alert marked {req.status}",
            req.reason or "",
            now_iso,
        ),
    )
    conn.commit()
    conn.close()
    return {"status": req.status, "alert_id": alert_id}


@app.post("/api/alerts/{alert_id}/action")
def submit_corrective_action(alert_id: int, req: CorrectiveActionRequest, auth_user=Depends(require_permission("verify_and_act"))):
    conn = get_connection()
    alert = conn.execute(
        """SELECT a.*, r.has_controller FROM alerts a
           LEFT JOIN rooms r ON r.room_id = a.room_id
           WHERE a.alert_id = ?""",
        (alert_id,),
    ).fetchone()
    if not alert:
        conn.close()
        raise HTTPException(status_code=404, detail="Alert not found")

    # Safety Rule check
    if req.request_controller_shutdown:
        if "request_shutdown" not in get_permissions_for_role(auth_user["role"]):
            conn.close()
            raise HTTPException(status_code=403, detail="Role is not authorized to request appliance shutdown")
        if req.room_state_verified != "Empty":
            conn.close()
            raise HTTPException(
                status_code=400,
                detail="Safety rule violation: Staff must verify room is 'Empty' before requesting controller shutdown.",
            )
        if not alert["has_controller"]:
            conn.close()
            raise HTTPException(
                status_code=400,
                detail="No compatible AC/relay controller installed in this room. Perform manual switch-off.",
            )

    now_iso = datetime.now().isoformat(timespec="seconds")
    settings = _get_settings_dict(conn)
    tariff = float(settings.get("tariff_inr_per_kwh", "8.20"))
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))

    if req.room_state_verified == "Occupied":
        conn.execute(
            "UPDATE alerts SET status = 'False alarm', acknowledged_at = COALESCE(acknowledged_at, ?), resolved_at = ? WHERE alert_id = ?",
            (now_iso, now_iso, alert_id),
        )
        conn.execute(
            """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, controller_requested, controller_confirmed, is_simulated, timestamp)
               VALUES (?, ?, 'Occupied', ?, ?, 0, 0, 1, ?)""",
            (alert_id, auth_user["user_id"], req.action_taken, req.notes or "Marked occupied during verification", now_iso),
        )
        conn.commit()
        conn.close()
        return {"alert_status": "False alarm", "savings_verified": False}

    if req.request_controller_shutdown and not req.controller_confirmed:
        # Safety rule: Do not report successful shutdown until controller confirms!
        conn.execute(
            "UPDATE alerts SET status = 'Action taken', acknowledged_at = COALESCE(acknowledged_at, ?) WHERE alert_id = ?",
            (now_iso, alert_id),
        )
        conn.execute(
            """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, controller_requested, controller_confirmed, is_simulated, timestamp)
               VALUES (?, ?, ?, ?, ?, 1, 0, 1, ?)""",
            (alert_id, auth_user["user_id"], req.room_state_verified, f"[SIMULATED] Shutdown requested: {req.action_taken}", req.notes or "Awaiting controller confirmation", now_iso),
        )
        conn.commit()
        conn.close()
        return {"alert_status": "Action taken", "controller_confirmed": False, "savings_verified": False}

    # Physical action recorded OR simulated controller confirmed -> verify post-action meter reading drop & savings
    baseline_kw = round(max(alert["est_waste_kw"] + 0.25, 0.5), 2)
    post_action_kw = 0.22
    dropped_kw = round(max(0.2, baseline_kw - post_action_kw), 2)
    # Estimate 2.5 hours of avoided waste window
    est_kwh = round(dropped_kw * 2.5, 2)
    cost_saved = round(est_kwh * tariff, 2)
    co2_saved = round(est_kwh * co2_factor, 2)

    action_label = (
        f"[SIMULATED CONTROLLER CONFIRMED] {req.action_taken}"
        if req.request_controller_shutdown
        else req.action_taken
    )

    conn.execute(
        "UPDATE alerts SET status = 'Resolved', acknowledged_at = COALESCE(acknowledged_at, ?), resolved_at = ? WHERE alert_id = ?",
        (now_iso, now_iso, alert_id),
    )
    conn.execute(
        """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, controller_requested, controller_confirmed, is_simulated, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)""",
        (
            alert_id, auth_user["user_id"], req.room_state_verified, action_label, req.notes or "",
            1 if req.request_controller_shutdown else 0,
            1 if req.controller_confirmed else 0,
            now_iso,
        ),
    )

    # Record post-action drop in meter_readings & occupancy_events
    latest_m = conn.execute(
        "SELECT * FROM meter_readings WHERE building_id = ? ORDER BY reading_id DESC LIMIT 1",
        (alert["building_id"],),
    ).fetchone()
    if latest_m:
        new_kw = round(max(1.2, latest_m["power_kw"] - dropped_kw), 2)
        conn.execute(
            """INSERT INTO meter_readings
               (timestamp, building_id, power_kw, reactive_kvar, voltage_v, power_factor, source, quality, freshness_sec)
               VALUES (?, ?, ?, ?, ?, ?, 'simulated', 'verified_post_action', 1)""",
            (now_iso, alert["building_id"], new_kw, round(new_kw * 0.34, 2), latest_m["voltage_v"], latest_m["power_factor"]),
        )
        disagg = nilm_engine.disaggregate(new_kw, new_kw * 0.34, latest_m["voltage_v"], latest_m["power_factor"], datetime.now().hour, alert["building_id"])
        conn.execute(
            """INSERT INTO nilm_readings
               (timestamp, building_id, ac_w, lights_w, lab_w, pumps_w, confidence, f1_score, mae_w, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated')""",
            (now_iso, alert["building_id"], disagg["ac_w"], disagg["lights_w"], disagg["lab_w"], disagg["pumps_w"], disagg["confidence"], disagg["f1_score"], disagg["mae_w"]),
        )

    if alert["room_id"]:
        conn.execute(
            """INSERT INTO occupancy_events
               (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
               VALUES (?, ?, 0, 'no_presence', 0, 'checked_out', 'Empty', 'Empty', 0.98, '[]', 0, ?, 1)""",
            (alert["room_id"], now_iso, json.dumps({"rule": f"Corrective action verified by {auth_user['email']}"})),
        )

    existing_sav = conn.execute("SELECT saving_id FROM energy_savings WHERE alert_id = ?", (alert_id,)).fetchone()
    if not existing_sav:
        conn.execute(
            """INSERT INTO energy_savings (alert_id, baseline_kw, post_action_kw, estimated_kwh, cost_saved_inr, co2_saved_kg, emissions_factor, verified_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (alert_id, baseline_kw, post_action_kw, est_kwh, cost_saved, co2_saved, co2_factor, now_iso),
        )

    conn.commit()
    conn.close()
    return {
        "alert_status": "Resolved",
        "savings_verified": True,
        "savings": {
            "baseline_kw": baseline_kw,
            "post_action_kw": post_action_kw,
            "estimated_kwh": est_kwh,
            "cost_saved_inr": cost_saved,
            "co2_saved_kg": co2_saved,
            "emissions_factor": co2_factor,
        },
    }


# ---------------------------------------------------------------------------
# Next-Day Demand Forecasting
# ---------------------------------------------------------------------------
@app.get("/api/forecasting")
def get_forecasting(
    is_weekend: bool = Query(default=False),
    is_holiday: bool = Query(default=False),
    is_exam: bool = Query(default=False),
    temp_offset: float = Query(default=0.0),
    auth_user=Depends(require_auth),
):
    res = demand_forecaster.predict_24h(
        start_time=datetime.now(),
        is_weekend=is_weekend,
        is_holiday=is_holiday,
        is_exam=is_exam,
        temp_offset_c=temp_offset,
    )
    return res


# ---------------------------------------------------------------------------
# Solar Intelligence & Pump Management
# ---------------------------------------------------------------------------
@app.get("/api/solar-pumps")
def get_solar_and_pumps(auth_user=Depends(require_auth)):
    conn = get_connection()
    settings = _get_settings_dict(conn)
    tariff = float(settings.get("tariff_inr_per_kwh", "8.20"))

    # Aggregate 24h solar vs building demand by hour
    solar_series = [
        dict(r)
        for r in conn.execute(
            """SELECT substr(timestamp, 12, 5) AS hour_label,
                      ROUND(SUM(solar_generation_kw), 2) AS solar_kw,
                      ROUND(SUM(building_demand_kw), 2) AS demand_kw,
                      ROUND(SUM(grid_import_kw), 2) AS grid_kw
               FROM solar_readings
               GROUP BY substr(timestamp, 1, 13)
               ORDER BY timestamp DESC LIMIT 24"""
        ).fetchall()
    ]
    solar_series.reverse()

    latest_solar = solar_series[-1] if solar_series else {"solar_kw": 24.5, "demand_kw": 36.2, "grid_kw": 11.7}

    pumps = [
        dict(p)
        for p in conn.execute(
            """SELECT * FROM pump_readings p
               WHERE p.pump_id IN (SELECT MAX(pump_id) FROM pump_readings GROUP BY pump_name)
               ORDER BY pump_name"""
        ).fetchall()
    ]

    min_tank = min((p["virtual_tank_pct"] for p in pumps), default=45.0)
    schedule = compute_solar_and_pump_schedule(
        solar_generation_kw=latest_solar["solar_kw"],
        building_demand_kw=latest_solar["demand_kw"],
        virtual_tank_pct=min_tank,
        tariff_inr_per_kwh=tariff,
    )

    pump_alerts = [
        dict(a)
        for a in conn.execute(
            """SELECT a.*, r.room_number FROM alerts a
               LEFT JOIN rooms r ON r.room_id = a.room_id
               WHERE a.alert_type = 'pump_dry_run'
               ORDER BY a.alert_id DESC LIMIT 5"""
        ).fetchall()
    ]
    conn.close()
    return {
        "solar_series": solar_series,
        "pumps": pumps,
        "schedule": schedule,
        "pump_alerts": pump_alerts,
        "rules": {
            "dry_run_min_minutes": float(settings.get("pump_dry_run_min_minutes", "10")),
            "dry_run_drop_pct": float(settings.get("pump_dry_run_drop_pct", "35.0")),
            "voltage_fluctuation_guard_v": float(settings.get("voltage_fluctuation_guard_v", "25.0")),
        },
    }


@app.post("/api/solar-pumps/acknowledge")
def acknowledge_pump_fault(req: PumpAcknowledgeRequest, auth_user=Depends(require_permission("acknowledge_pump_fault"))):
    conn = get_connection()
    now_iso = datetime.now().isoformat(timespec="seconds")
    latest = conn.execute(
        "SELECT * FROM pump_readings WHERE pump_name = ? ORDER BY pump_id DESC LIMIT 1",
        (req.pump_name,),
    ).fetchone()
    if not latest:
        conn.close()
        raise HTTPException(status_code=404, detail="Pump not found")

    conn.execute(
        """INSERT INTO pump_readings
           (timestamp, pump_name, building_id, pump_power_kw, rated_power_kw, voltage_v, runtime_min, virtual_tank_pct, pump_status, anomaly_score, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'normal', 0.05, 'simulated')""",
        (now_iso, req.pump_name, latest["building_id"], round(latest["rated_power_kw"] * 0.94, 2),
         latest["rated_power_kw"], 230.2, 5, min(92.0, latest["virtual_tank_pct"] + 8.0)),
    )
    open_pump_alerts = conn.execute(
        "SELECT alert_id FROM alerts WHERE alert_type = 'pump_dry_run' AND status != 'Resolved'"
    ).fetchall()
    for pa in open_pump_alerts:
        conn.execute(
            "UPDATE alerts SET status = 'Resolved', acknowledged_at = COALESCE(acknowledged_at, ?), resolved_at = ? WHERE alert_id = ?",
            (now_iso, now_iso, pa["alert_id"]),
        )
        conn.execute(
            """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, is_simulated, timestamp)
               VALUES (?, ?, 'Inspection Required', ?, ?, 1, ?)""",
            (pa["alert_id"], auth_user["user_id"], f"Pump fault resolved: {req.pump_name}", req.maintenance_note, now_iso),
        )
    conn.commit()
    conn.close()
    return {"status": "resolved", "pump_name": req.pump_name}


# ---------------------------------------------------------------------------
# Reports & Green Audit PDF
# ---------------------------------------------------------------------------
@app.get("/api/reports")
def get_reports(period: str = Query(default="monthly"), auth_user=Depends(require_permission("view_reports"))):
    conn = get_connection()
    settings = _get_settings_dict(conn)
    scale = 1.0 if period == "monthly" else (0.28 if period == "weekly" else 0.05)

    savings_rows = [
        dict(r)
        for r in conn.execute(
            """SELECT es.*, a.detected_appliances, a.alert_type, b.building_name, r.room_number
               FROM energy_savings es
               JOIN alerts a ON a.alert_id = es.alert_id
               JOIN buildings b ON b.building_id = a.building_id
               LEFT JOIN rooms r ON r.room_id = a.room_id
               ORDER BY es.saving_id DESC"""
        ).fetchall()
    ]
    total_kwh = round(sum(s["estimated_kwh"] for s in savings_rows), 2)
    total_inr = round(sum(s["cost_saved_inr"] for s in savings_rows), 2)
    total_co2 = round(sum(s["co2_saved_kg"] for s in savings_rows), 2)

    nilm_avg = conn.execute(
        """SELECT ROUND(AVG(ac_w)/1000.0, 2) AS ac_kw,
                  ROUND(AVG(lights_w)/1000.0, 2) AS lights_kw,
                  ROUND(AVG(lab_w)/1000.0, 2) AS lab_kw,
                  ROUND(AVG(pumps_w)/1000.0, 2) AS pumps_kw
           FROM nilm_readings"""
    ).fetchone()

    solar_avg = conn.execute(
        """SELECT ROUND(AVG(solar_share_pct), 1) AS solar_pct,
                  ROUND(SUM(solar_generation_kw), 1) AS solar_sum_kwh
           FROM solar_readings"""
    ).fetchone()

    alert_stats = [
        dict(r) for r in conn.execute("SELECT status, COUNT(*) AS count FROM alerts GROUP BY status").fetchall()
    ]
    conn.close()

    return {
        "period": period,
        "summary": {
            "estimated_kwh_saved": round(total_kwh * (1.0 if period == "daily" else (4.2 if period == "weekly" else 16.5)), 2),
            "verified_prototype_kwh": total_kwh,
            "estimated_cost_saved_inr": round(total_inr * (1.0 if period == "daily" else (4.2 if period == "weekly" else 16.5)), 2),
            "verified_prototype_inr": total_inr,
            "estimated_co2_avoided_kg": round(total_co2 * (1.0 if period == "daily" else (4.2 if period == "weekly" else 16.5)), 2),
            "verified_prototype_co2": total_co2,
            "solar_utilization_pct": solar_avg["solar_pct"] or 42.0,
            "projected_period_solar_kwh": round((solar_avg["solar_sum_kwh"] or 180.0) * (1.0 if period == "daily" else (7.0 if period == "weekly" else 30.0)) * scale, 1),
        },
        "nilm_breakdown_kw": dict(nilm_avg),
        "alert_stats": alert_stats,
        "verified_savings_log": savings_rows,
        "emissions_disclosure": {
            "factor_kg_per_kwh": float(settings.get("co2_factor_kg_per_kwh", "0.71")),
            "source": settings.get("co2_source", "CEA India Grid Emission Factor"),
            "applicable_period": settings.get("co2_applicable_period", "FY 2025-26"),
        },
    }


@app.get("/api/reports/green-audit.pdf")
def export_green_audit_pdf(period: str = Query(default="Monthly"), auth_user=Depends(require_auth)):
    conn = get_connection()
    pdf_bytes = generate_green_audit_pdf(conn, period.capitalize())
    conn.close()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="CampusGrid_NAAC_Energy_Audit.pdf"'},
    )


# ---------------------------------------------------------------------------
# User Management & RBAC (Admin)
# ---------------------------------------------------------------------------
@app.get("/api/users")
def list_users(auth_user=Depends(require_permission("manage_users"))):
    conn = get_connection()
    users = [
        dict(u)
        for u in conn.execute(
            "SELECT user_id, name, email, role, language, language_selected, is_active, created_at FROM users ORDER BY user_id"
        ).fetchall()
    ]
    for u in users:
        assigned = conn.execute(
            """SELECT ra.room_id, r.room_number FROM room_assignments ra
               JOIN rooms r ON r.room_id = ra.room_id
               WHERE ra.user_id = ?""",
            (u["user_id"],),
        ).fetchall()
        u["assigned_rooms"] = [dict(a) for a in assigned]
    rooms = [
        dict(r)
        for r in conn.execute(
            "SELECT r.room_id, r.room_number, b.building_name FROM rooms r JOIN buildings b ON b.building_id = r.building_id"
        ).fetchall()
    ]
    conn.close()
    return {"users": users, "roles": ROLES, "rooms": rooms}


@app.post("/api/users")
def create_user(req: UserCreateRequest, auth_user=Depends(require_permission("manage_users"))):
    if req.role not in ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")
    validate_strong_password(req.password)
    conn = get_connection()
    if conn.execute("SELECT user_id FROM users WHERE LOWER(email) = LOWER(?)", (req.email.strip(),)).fetchone():
        conn.close()
        raise HTTPException(status_code=409, detail="User with this email already exists")

    now_iso = datetime.now().isoformat(timespec="seconds")
    cur = conn.execute(
        """INSERT INTO users (name, email, password_hash, role, language, language_selected, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, 1, 1, ?)""",
        (req.name.strip(), req.email.strip(), hash_password(req.password), req.role, req.language, now_iso),
    )
    uid = cur.lastrowid
    for rid in req.assigned_room_ids:
        conn.execute("INSERT INTO room_assignments (user_id, room_id, responsibility) VALUES (?, ?, ?)", (uid, rid, req.role))
    conn.commit()
    conn.close()
    return {"user_id": uid, "status": "created"}


@app.patch("/api/users/{user_id}")
def update_user(user_id: int, req: UserUpdateRequest, auth_user=Depends(require_permission("manage_users"))):
    conn = get_connection()
    u = conn.execute("SELECT * FROM users WHERE user_id = ?", (user_id,)).fetchone()
    if not u:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")
    if req.role and req.role in ROLES:
        conn.execute("UPDATE users SET role = ? WHERE user_id = ?", (req.role, user_id))
    if req.language in ("en", "kn", "hi"):
        conn.execute("UPDATE users SET language = ?, language_selected = 1 WHERE user_id = ?", (req.language, user_id))
    if req.is_active is not None:
        conn.execute("UPDATE users SET is_active = ? WHERE user_id = ?", (req.is_active, user_id))
    if req.assigned_room_ids is not None:
        conn.execute("DELETE FROM room_assignments WHERE user_id = ?", (user_id,))
        role_label = req.role or u["role"]
        for rid in req.assigned_room_ids:
            conn.execute("INSERT INTO room_assignments (user_id, room_id, responsibility) VALUES (?, ?, ?)", (user_id, rid, role_label))
    conn.commit()
    conn.close()
    return {"status": "updated"}


# ---------------------------------------------------------------------------
# Settings, Infrastructure & Timetable
# ---------------------------------------------------------------------------
@app.get("/api/settings")
def get_settings(auth_user=Depends(require_auth)):
    conn = get_connection()
    settings = _get_settings_dict(conn)
    buildings = [dict(b) for b in conn.execute("SELECT * FROM buildings").fetchall()]
    rooms = [
        dict(r)
        for r in conn.execute(
            "SELECT r.*, b.building_name FROM rooms r JOIN buildings b ON b.building_id = r.building_id"
        ).fetchall()
    ]
    timetable = [
        dict(t)
        for t in conn.execute(
            "SELECT t.*, r.room_number FROM timetable t JOIN rooms r ON r.room_id = t.room_id ORDER BY t.timetable_id"
        ).fetchall()
    ]
    conn.close()
    return {"settings": settings, "buildings": buildings, "rooms": rooms, "timetable": timetable}


@app.patch("/api/settings")
def update_settings(req: SettingsUpdateRequest, auth_user=Depends(require_permission("manage_settings"))):
    conn = get_connection()
    for k, v in req.updates.items():
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (str(k), str(v)))
    conn.commit()
    conn.close()
    return {"status": "saved"}


@app.post("/api/settings/buildings")
def add_building(req: BuildingCreateRequest, auth_user=Depends(require_permission("manage_settings"))):
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO buildings (building_name, code, floors, meter_id) VALUES (?, ?, ?, ?)",
        (req.building_name, req.code.upper(), req.floors, req.meter_id),
    )
    conn.commit()
    bid = cur.lastrowid
    conn.close()
    return {"building_id": bid}


@app.post("/api/settings/rooms")
def add_room(req: RoomCreateRequest, auth_user=Depends(require_permission("manage_settings"))):
    conn = get_connection()
    cur = conn.execute(
        """INSERT INTO rooms (building_id, room_number, floor, room_type, rated_ac_w, rated_lights_w, rated_lab_w, has_mmwave, has_wifi_ap, has_controller)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)""",
        (req.building_id, req.room_number, req.floor, req.room_type, req.rated_ac_w, req.rated_lights_w, req.rated_lab_w, req.has_mmwave, req.has_controller),
    )
    rid = cur.lastrowid
    now_iso = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        """INSERT INTO occupancy_events
           (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override, occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
           VALUES (?, ?, 0, ?, 0, 'none', 'none', 'Uncertain', 0.45, '[]', 0, ?, 1)""",
        (rid, now_iso, "no_presence" if req.has_mmwave else "unavailable", json.dumps({"rule": "Newly provisioned room -> Uncertain until verified"})),
    )
    conn.commit()
    conn.close()
    return {"room_id": rid}


# ---------------------------------------------------------------------------
# Hackathon Demo Scenario Runner (Section 16)
# ---------------------------------------------------------------------------
@app.post("/api/demo/trigger")
def trigger_demo_scenario(req: DemoScenarioRequest, auth_user=Depends(require_permission("run_demo"))):
    conn = get_connection()
    now_iso = datetime.now().isoformat(timespec="seconds")

    if req.scenario == "scenario_1":
        # Normal classroom operation: LH-101 scheduled, presence detected, lights/fans ON -> Occupied, NO alert
        occ = estimate_room_occupancy(True, "motion_detected", 46, "active", "none")
        ev = {
            "timetable": "Class CS101 actively scheduled",
            "sensor": "mmWave presence confirmed (46 students)",
            "wifi_aggregate": 46,
            "qr_checkout": "Active session",
            "rule": "Scenario 1: Normal classroom operation -> Occupied (No waste alert generated)",
        }
        conn.execute(
            """INSERT INTO occupancy_events
               (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
               VALUES (1, ?, 1, 'motion_detected', 46, 'active', 'none', ?, ?, ?, 2450, ?, 1)""",
            (now_iso, occ["occupancy_state"], occ["confidence"], json.dumps(["Lights", "Fans", "AC-1"]), json.dumps(ev)),
        )
        conn.commit()
        conn.close()
        return {
            "scenario": "scenario_1",
            "title": "Scenario 1 — Normal Classroom Operation (LH-101)",
            "result": "Room marked Occupied (96% confidence). Lights & Fans ON are valid; zero waste alerts created.",
            "navigate_to": "/classrooms",
        }

    elif req.scenario == "scenario_2":
        # Empty classroom with appliances ON: LH-204 QR checked out, sensors clear, NILM detects 3.85 kW -> Alert + Notification
        occ = estimate_room_occupancy(False, "no_presence", 0, "checked_out", "none")
        ev = {
            "timetable": "Class AI204 ended",
            "sensor": "mmWave clear (no presence)",
            "wifi_aggregate": 0,
            "qr_checkout": "Class-end QR checkout recorded",
            "rule": "Scenario 2: Multi-signal empty consensus while NILM detects 3.85 kW active HVAC + Lights",
        }
        conn.execute(
            """INSERT INTO occupancy_events
               (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
               VALUES (3, ?, 0, 'no_presence', 0, 'checked_out', 'none', ?, ?, ?, 3850, ?, 1)""",
            (now_iso, occ["occupancy_state"], occ["confidence"], json.dumps(["AC-1", "AC-2", "Lights", "Fans"]), json.dumps(ev)),
        )
        # Ensure fresh alert is generated immediately (bypass cooldown for demo trigger)
        conn.execute("UPDATE alerts SET cooldown_until = NULL WHERE room_id = 3 AND alert_type = 'empty_room_waste'")
        alert_res = create_or_group_alert(
            conn=conn,
            room_id=3,
            building_id=1,
            alert_type="empty_room_waste",
            category="HVAC & Lighting",
            priority="High",
            detected_appliances="AC-1, AC-2, Lights, Fans",
            est_waste_kw=3.85,
            reason_code="empty_room_active_load",
            recommended_action_code="verify_and_switch_off",
            evidence_snapshot=ev,
        )
        conn.commit()
        conn.close()
        return {
            "scenario": "scenario_2",
            "title": "Scenario 2 — Empty Classroom With Appliances ON (LH-204)",
            "result": f"Empty-room waste detected (3.85 kW). Alert #{alert_res['alert_id']} created and multilingual notification sent!",
            "alert_id": alert_res["alert_id"],
            "navigate_to": f"/alerts/{alert_res['alert_id']}",
        }

    elif req.scenario == "scenario_3":
        # Energy optimization: Solar high (44.6 kW across campus), recommends pump window, updates dashboard
        conn.execute(
            """INSERT INTO solar_readings (timestamp, building_id, solar_generation_kw, building_demand_kw, solar_share_pct, grid_import_kw, source)
               VALUES (?, 1, 24.8, 26.2, 94.7, 1.4, 'simulated'),
                      (?, 2, 19.6, 23.4, 83.8, 3.8, 'simulated'),
                      (?, 3, 8.4, 9.2, 91.3, 0.8, 'simulated')""",
            (now_iso, now_iso, now_iso),
        )
        conn.execute(
            """INSERT INTO pump_readings
               (timestamp, pump_name, building_id, pump_power_kw, rated_power_kw, voltage_v, runtime_min, virtual_tank_pct, pump_status, anomaly_score, source)
               VALUES (?, 'Pump-A (Sump 7.5HP)', 3, 5.45, 5.6, 231.0, 12, 42.0, 'normal', 0.05, 'simulated')""",
            (now_iso,),
        )
        conn.commit()
        conn.close()
        return {
            "scenario": "scenario_3",
            "title": "Scenario 3 — Solar Peak & Pump Schedule Optimization",
            "result": "Rooftop solar surged to 52.8 kW (~90% campus coverage). Solar-aware pump operating window recommended with estimated savings!",
            "navigate_to": "/solar-pumps",
        }

    elif req.scenario == "pump_fault":
        fault = anomaly_detector.evaluate_pump_fault(2.25, 4.1, 15, 229.5)
        conn.execute(
            """INSERT INTO pump_readings
               (timestamp, pump_name, building_id, pump_power_kw, rated_power_kw, voltage_v, runtime_min, virtual_tank_pct, pump_status, anomaly_score, source)
               VALUES (?, 'Pump-B (Booster 5.5HP)', 3, 2.25, 4.1, 229.5, 15, 31.0, ?, ?, 'simulated')""",
            (now_iso, fault["pump_status"], fault["anomaly_score"]),
        )
        conn.execute("UPDATE alerts SET cooldown_until = NULL WHERE alert_type = 'pump_dry_run'")
        alert_res = create_or_group_alert(
            conn=conn,
            room_id=10,
            building_id=3,
            alert_type="pump_dry_run",
            category="Water Pump Fault",
            priority="Critical",
            detected_appliances="Pump-B (Booster 5.5HP)",
            est_waste_kw=2.25,
            reason_code="pump_dry_run_underload",
            recommended_action_code="inspect_pump_suction",
            evidence_snapshot={"runtime_min": 15, "drop_pct": fault["drop_pct"], "voltage_v": 229.5, "voltage_stable": True},
        )
        conn.commit()
        conn.close()
        return {
            "scenario": "pump_fault",
            "title": "Pump Dry-Run Anomaly Triggered (Pump-B)",
            "result": f"Dry-run signature detected ({fault['drop_pct']}% underload for 15m). Critical alert #{alert_res['alert_id']} dispatched to Pump Operator!",
            "alert_id": alert_res["alert_id"],
            "navigate_to": "/solar-pumps",
        }

    conn.close()
    raise HTTPException(status_code=400, detail="Unknown scenario")


# ---------------------------------------------------------------------------
# Executive Command Center & Live ToU Tariff / Waste Estimator
# ---------------------------------------------------------------------------
@app.get("/api/command-center")
def get_command_center(auth_user=Depends(require_auth)):
    conn = get_connection()
    settings = _get_settings_dict(conn)
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))

    latest_meters = conn.execute(
        """SELECT b.building_id, b.building_name, b.code, b.meter_id,
                  m.power_kw, m.voltage_v, m.power_factor, m.timestamp
           FROM buildings b
           JOIN meter_readings m ON m.reading_id = (
               SELECT MAX(reading_id) FROM meter_readings m2 WHERE m2.building_id = b.building_id
           )"""
    ).fetchall()
    avg_voltage_v = round(sum(m["voltage_v"] for m in latest_meters) / max(len(latest_meters), 1), 1) if latest_meters else 231.4

    estimator = compute_tariff_and_waste_summary(conn, settings)

    active_alerts = [
        dict(a)
        for a in conn.execute(
            """SELECT a.*, b.building_name, r.room_number, u.name AS assigned_name, u.language AS assigned_language
               FROM alerts a
               JOIN buildings b ON b.building_id = a.building_id
               LEFT JOIN rooms r ON r.room_id = a.room_id
               LEFT JOIN users u ON u.user_id = a.assigned_user_id
               WHERE a.status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')
               ORDER BY a.alert_id DESC LIMIT 10"""
        ).fetchall()
    ]

    recent_notifications = [
        dict(n)
        for n in conn.execute(
            """SELECT n.*, r.room_number, b.building_name, a.status AS alert_status, a.priority, a.est_waste_kw
               FROM notifications n
               JOIN alerts a ON a.alert_id = n.alert_id
               JOIN buildings b ON b.building_id = a.building_id
               LEFT JOIN rooms r ON r.room_id = a.room_id
               ORDER BY n.notification_id DESC LIMIT 8"""
        ).fetchall()
    ]

    savings = conn.execute(
        """SELECT COALESCE(SUM(estimated_kwh), 0) AS kwh,
                  COALESCE(SUM(cost_saved_inr), 0) AS inr,
                  COALESCE(SUM(co2_saved_kg), 0) AS co2
           FROM energy_savings"""
    ).fetchone()

    pumps = [
        dict(p)
        for p in conn.execute(
            """SELECT * FROM pump_readings p
               WHERE p.pump_id IN (SELECT MAX(pump_id) FROM pump_readings GROUP BY pump_name)
               ORDER BY pump_name"""
        ).fetchall()
    ]
    min_tank = min((p["virtual_tank_pct"] for p in pumps), default=52.0)
    pump_schedule = compute_solar_and_pump_schedule(
        solar_generation_kw=max(estimator["solar_metrics"]["live_solar_kw"], 24.5),
        building_demand_kw=estimator["totals"]["live_kw"],
        virtual_tank_pct=min_tank,
        tariff_inr_per_kwh=estimator["tariff_engine"]["standard_rate_inr"],
    )

    rooms = []
    for row in conn.execute(
        """SELECT r.room_id, r.room_number, r.floor, r.room_type, b.building_name,
                  o.occupancy_state, o.confidence, o.wifi_count, o.qr_status, o.est_power_w, o.appliances_on_json
           FROM rooms r
           JOIN buildings b ON b.building_id = r.building_id
           LEFT JOIN occupancy_events o ON o.event_id = (
               SELECT MAX(event_id) FROM occupancy_events o2 WHERE o2.room_id = r.room_id
           )
           WHERE r.room_type NOT LIKE '%Pump%' AND r.room_number NOT LIKE 'PUMP-%'
           ORDER BY r.floor, r.room_number"""
    ).fetchall():
        d = dict(row)
        d["appliances_on"] = json.loads(d.pop("appliances_on_json") or "[]")
        rooms.append(d)

    forecast_eval = demand_forecaster.predict_24h(datetime.now())
    avg_pf = round(sum(m["power_factor"] for m in latest_meters) / max(len(latest_meters), 1), 2) if latest_meters else 0.96
    op_logs = [
        dict(row)
        for row in conn.execute(
            "SELECT * FROM control_operations_log ORDER BY op_id DESC LIMIT 15"
        ).fetchall()
    ]
    conn.close()

    return {
        "telemetry_pill": {
            "grid_voltage_v": avg_voltage_v,
            "solar_kw": estimator["solar_metrics"]["live_solar_kw"],
            "total_load_kw": estimator["totals"]["live_kw"],
            "tariff_period": estimator["tariff_engine"]["tariff_period"],
            "active_grid_rate_inr": estimator["tariff_engine"]["active_grid_rate_inr"],
        },
        "meter_telemetry": {
            "live_kw": estimator["totals"]["live_kw"],
            "odometer_kwh": round(float(settings.get("meter_odometer_kwh", "48291.4")) + estimator["totals"]["kwh_today"] * 0.05, 1),
            "grid_voltage_v": avg_voltage_v,
            "frequency_hz": 50.0,
            "power_factor": avg_pf,
            "solar_input_kw": estimator["solar_metrics"]["live_solar_kw"],
            "solar_coverage_pct": estimator["solar_metrics"]["solar_coverage_pct"],
            "safe_limit_kw": float(settings.get("safe_limit_kw", "50.0")),
        },
        "device_controls": {
            "ac_feeder_on": settings.get("ac_feeder_on", "1") == "1",
            "lights_feeder_on": settings.get("lights_feeder_on", "1") == "1",
            "lab_feeder_on": settings.get("lab_feeder_on", "1") == "1",
            "sump_pump_mode": settings.get("sump_pump_mode", "SOLAR-AUTO"),
            "borewell_pump_mode": settings.get("borewell_pump_mode", "START"),
            "dry_run_protection": settings.get("dry_run_protection", "1") == "1",
            "under_voltage_protection": settings.get("under_voltage_protection", "1") == "1",
        },
        "control_operations_log": op_logs,
        "kpis": {
            "live_building_load_kw": estimator["totals"]["live_kw"],
            "total_kwh_today": estimator["totals"]["kwh_today"],
            "solar_coverage_pct": estimator["solar_metrics"]["solar_coverage_pct"],
            "solar_saved_today_inr": estimator["solar_metrics"]["solar_saved_today_inr"],
            "solar_kwh_today": estimator["solar_metrics"]["solar_kwh_today"],
            "active_alerts_count": len(active_alerts),
            "active_alert_rooms": [a["room_number"] or a["building_name"] for a in active_alerts[:3]],
            "sdg13_co2_saved_kg": round(float(savings["co2"] or 0.0), 2),
            "sdg7_kwh_saved": round(float(savings["kwh"] or 0.0), 2),
            "sdg_cost_saved_inr": round(float(savings["inr"] or 0.0), 2),
            "co2_factor": co2_factor,
        },
        "tariff_engine": estimator["tariff_engine"],
        "appliance_breakdown": estimator["appliance_breakdown"],
        "totals": estimator["totals"],
        "loss_projection": estimator["loss_projection"],
        "active_alerts": active_alerts,
        "notifications_feed": recent_notifications,
        "pump_solar": {
            "virtual_tank_pct": round(min_tank, 1),
            "tank_status": pump_schedule["tank_status"],
            "optimal_window": "11:30 AM – 1:30 PM",
            "windows": pump_schedule["recommended_windows"],
            "pumps": pumps,
        },
        "occupancy_tracker": rooms,
        "ai_benchmarks": {
            "nilm_f1_score": nilm_engine.f1_score,
            "nilm_accuracy_pct": round(nilm_engine.f1_score * 100.0, 1),
            "nilm_mae_w": nilm_engine.mae_w,
            "forecast_mape_pct": forecast_eval["mape_pct"],
            "forecast_rmse_kwh": forecast_eval["rmse_kwh"],
        },
        "buildings": [dict(m) for m in latest_meters],
    }


# ---------------------------------------------------------------------------
# Public Mobile QR Checkout & Closed-Loop 5-Second NILM Verification
# ---------------------------------------------------------------------------
@app.get("/api/public/rooms/{room_id}")
def get_public_room_for_qr(room_id: int):
    conn = get_connection()
    room = conn.execute(
        """SELECT r.room_id, r.room_number, r.floor, r.room_type, r.has_mmwave, b.building_name,
                  o.occupancy_state, o.confidence, o.wifi_count, o.qr_status, o.est_power_w, o.appliances_on_json
           FROM rooms r
           JOIN buildings b ON b.building_id = r.building_id
           LEFT JOIN occupancy_events o ON o.event_id = (
               SELECT MAX(event_id) FROM occupancy_events o2 WHERE o2.room_id = r.room_id
           )
           WHERE r.room_id = ?""",
        (room_id,),
    ).fetchone()
    conn.close()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    d = dict(room)
    d["appliances_on"] = json.loads(d.pop("appliances_on_json") or "[]")
    return d


@app.post("/api/public/rooms/{room_id}/checkout")
def public_mobile_checkout(room_id: int):
    conn = get_connection()
    room = conn.execute("SELECT * FROM rooms WHERE room_id = ?", (room_id,)).fetchone()
    if not room:
        conn.close()
        raise HTTPException(status_code=404, detail="Room not found")

    last_evt = conn.execute(
        "SELECT * FROM occupancy_events WHERE room_id = ? ORDER BY event_id DESC LIMIT 1",
        (room_id,),
    ).fetchone()
    appliances = json.loads(last_evt["appliances_on_json"]) if last_evt else ["2 Fans", "1 AC"]
    if not appliances:
        appliances = ["2 Fans", "1 AC"]
    est_power_w = float(last_evt["est_power_w"] if last_evt and last_evt["est_power_w"] > 0 else 1980.0)
    now_iso = datetime.now().isoformat(timespec="seconds")

    occ = estimate_room_occupancy(
        timetable_active=False,
        sensor_status="no_presence" if room["has_mmwave"] else "unavailable",
        wifi_count=0,
        qr_status="checked_out",
        manual_override="none",
    )
    evidence = {
        "timetable": "Class ended (Mobile QR checkout)",
        "sensor": "mmWave clear" if room["has_mmwave"] else "No presence sensor",
        "wifi_aggregate": 0,
        "qr_checkout": "Checked out via Room QR Mobile Page",
        "rule": "5-second post-checkout NILM load verification scheduled",
    }
    conn.execute(
        """INSERT INTO occupancy_events
           (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
            occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
           VALUES (?, ?, 0, ?, 0, 'checked_out', 'none', ?, ?, ?, ?, ?, 1)""",
        (
            room_id,
            now_iso,
            "no_presence" if room["has_mmwave"] else "unavailable",
            occ["occupancy_state"],
            occ["confidence"],
            json.dumps(appliances),
            est_power_w,
            json.dumps(evidence),
        ),
    )
    conn.commit()
    conn.close()
    return {
        "room_id": room_id,
        "room_number": room["room_number"],
        "checked_out_at": now_iso,
        "baseline_kw": round(est_power_w / 1000.0, 2),
        "verify_after_sec": 5,
        "appliances_detected": appliances,
    }


@app.post("/api/public/rooms/{room_id}/verify-nilm")
def verify_post_checkout_nilm(room_id: int):
    conn = get_connection()
    room = conn.execute(
        """SELECT r.*, b.building_name FROM rooms r
           JOIN buildings b ON b.building_id = r.building_id
           WHERE r.room_id = ?""",
        (room_id,),
    ).fetchone()
    if not room:
        conn.close()
        raise HTTPException(status_code=404, detail="Room not found")

    last_evt = conn.execute(
        "SELECT * FROM occupancy_events WHERE room_id = ? ORDER BY event_id DESC LIMIT 1",
        (room_id,),
    ).fetchone()
    appliances = json.loads(last_evt["appliances_on_json"]) if last_evt else ["2 Fans", "1 AC"]
    est_power_w = float(last_evt["est_power_w"] if last_evt else 1980.0)
    app_label = ", ".join(appliances) if appliances else "2 fans / ACs"

    if est_power_w > 250.0:
        conn.execute("UPDATE alerts SET cooldown_until = NULL WHERE room_id = ? AND alert_type = 'empty_room_waste'", (room_id,))
        ev = {
            "timetable": "Class ended (QR Checkout)",
            "sensor": "mmWave clear" if room["has_mmwave"] else "No presence sensor",
            "wifi_aggregate": 0,
            "qr_checkout": "Checked out 5s ago",
            "nilm_post_checkout_kw": round(est_power_w / 1000.0, 2),
            "rule": f"Closed-loop NILM check 5s after checkout: {app_label} still drawing {round(est_power_w / 1000.0, 2)} kW",
        }
        alert_res = create_or_group_alert(
            conn=conn,
            room_id=room_id,
            building_id=room["building_id"],
            alert_type="empty_room_waste",
            category="HVAC & Lighting",
            priority="High" if est_power_w >= 1500 else "Medium",
            detected_appliances=app_label,
            est_waste_kw=round(est_power_w / 1000.0, 2),
            reason_code="empty_room_active_load",
            recommended_action_code="verify_and_switch_off",
            evidence_snapshot=ev,
        )
        conn.commit()
        conn.close()
        return {
            "power_dropped": False,
            "still_running": True,
            "alert_id": alert_res["alert_id"],
            "est_kw": round(est_power_w / 1000.0, 2),
            "alert_message": f"Alert: In {room['room_number']}, {app_label} are still running after class checkout!",
        }

    conn.close()
    return {
        "power_dropped": True,
        "still_running": False,
        "est_kw": 0.0,
        "alert_message": f"Verified: {room['room_number']} power dropped cleanly after checkout.",
    }


# ---------------------------------------------------------------------------
# Live Feeder, Fan Mitigation, Pump House Auto-Controller & Protection Logs
# ---------------------------------------------------------------------------
@app.post("/api/controls/feeder")
def toggle_device_feeder(req: FeederControlRequest, auth_user=Depends(require_auth)):
    key_map = {
        "ac": ("ac_feeder_on", "Academic Block • Air Conditioners Feeder", 8.2),
        "lights": ("lights_feeder_on", "Classrooms • Ceiling Fans & Lights Feeder", 2.4),
        "lab": ("lab_feeder_on", "Lab Block • Equipment & Workstations Feeder", 4.6),
    }
    if req.category not in key_map or req.state not in ("ON", "OFF"):
        raise HTTPException(status_code=400, detail="Invalid feeder category or state")

    setting_key, circuit_label, est_kw = key_map[req.category]
    conn = get_connection()
    settings = _get_settings_dict(conn)
    tariff = float(settings.get("tariff_inr_per_kwh", "8.00"))
    val = "1" if req.state == "ON" else "0"
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (setting_key, val))

    now_iso = datetime.now().isoformat(timespec="seconds")
    kw_reduced = est_kw if req.state == "OFF" else 0.0
    cost_saved = round(kw_reduced * tariff * 2.0, 2)
    action_text = (
        f"[SIMULATED RELAY] Switched {req.category.upper()} Feeder {req.state}"
        if req.state == "OFF"
        else f"[SIMULATED RELAY] Restored {req.category.upper()} Feeder ON"
    )
    user_row = conn.execute("SELECT name FROM users WHERE user_id = ?", (auth_user["user_id"],)).fetchone()
    eng_name = user_row["name"] if user_row else auth_user["email"]

    conn.execute(
        """INSERT INTO control_operations_log (timestamp, engineer_name, target_circuit, action, kw_reduced, cost_saved_inr, mode)
           VALUES (?, ?, ?, ?, ?, ?, 'simulated_relay')""",
        (now_iso, eng_name, circuit_label, action_text, kw_reduced, cost_saved),
    )
    conn.commit()
    conn.close()
    return {"status": "ok", "category": req.category, "state": req.state, "kw_reduced": kw_reduced, "cost_saved_inr": cost_saved}


@app.post("/api/controls/fans-mitigation")
def mitigate_room_fans_lights(req: FanMitigationRequest, auth_user=Depends(require_auth)):
    if req.mode not in ("cutoff", "dispatch"):
        raise HTTPException(status_code=400, detail="mode must be 'cutoff' or 'dispatch'")
    conn = get_connection()
    settings = _get_settings_dict(conn)
    tariff = float(settings.get("tariff_inr_per_kwh", "8.00"))
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))
    now_iso = datetime.now().isoformat(timespec="seconds")

    user_row = conn.execute("SELECT name FROM users WHERE user_id = ?", (auth_user["user_id"],)).fetchone()
    eng_name = user_row["name"] if user_row else auth_user["email"]

    room = conn.execute("SELECT * FROM rooms WHERE room_number = ?", (req.room_number,)).fetchone()
    room_id = room["room_id"] if room else None

    # Resolve open empty-room waste alerts for target room (or any open classroom waste alert)
    open_alerts = conn.execute(
        """SELECT * FROM alerts
           WHERE alert_type = 'empty_room_waste'
             AND status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')
             AND (? IS NULL OR room_id = ?)""",
        (room_id, room_id),
    ).fetchall()

    total_kw_reduced = 0.0
    total_cost_saved = 0.0
    for al in open_alerts:
        w_kw = float(al["est_waste_kw"] or 1.45)
        est_kwh = round(w_kw * 2.0, 2)
        c_saved = round(est_kwh * tariff, 2)
        co2_saved = round(est_kwh * co2_factor, 2)
        total_kw_reduced += w_kw
        total_cost_saved += c_saved

        conn.execute(
            "UPDATE alerts SET status = 'Resolved', acknowledged_at = COALESCE(acknowledged_at, ?), resolved_at = ? WHERE alert_id = ?",
            (now_iso, now_iso, al["alert_id"]),
        )
        conn.execute(
            """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, controller_requested, controller_confirmed, is_simulated, timestamp)
               VALUES (?, ?, 'Empty', ?, 'Executed from Command Center device controls', ?, ?, 1, ?)""",
            (
                al["alert_id"],
                auth_user["user_id"],
                "Turned Fans & Lights OFF via smart relay cutoff [SIMULATED]" if req.mode == "cutoff" else "Dispatched floor attender — physical switch-off verified",
                1 if req.mode == "cutoff" else 0,
                1 if req.mode == "cutoff" else 0,
                now_iso,
            ),
        )
        if not conn.execute("SELECT saving_id FROM energy_savings WHERE alert_id = ?", (al["alert_id"],)).fetchone():
            conn.execute(
                """INSERT INTO energy_savings (alert_id, baseline_kw, post_action_kw, estimated_kwh, cost_saved_inr, co2_saved_kg, emissions_factor, verified_at)
                   VALUES (?, ?, 0.15, ?, ?, ?, ?, ?)""",
                (al["alert_id"], round(w_kw + 0.15, 2), est_kwh, c_saved, co2_saved, co2_factor, now_iso),
            )

    if room_id:
        conn.execute(
            """INSERT INTO occupancy_events
               (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
               VALUES (?, ?, 0, 'no_presence', 0, 'checked_out', 'Empty', 'Empty', 0.98, '[]', 0, ?, 1)""",
            (room_id, now_iso, json.dumps({"rule": f"Verified empty & switched off ({req.mode})"})),
        )

    if total_kw_reduced == 0.0:
        total_kw_reduced = 1.25
        total_cost_saved = round(total_kw_reduced * tariff * 2.0, 2)

    action_desc = (
        f"Turn Fans/Lights OFF [SIMULATED RELAY] ({req.room_number})"
        if req.mode == "cutoff"
        else f"Dispatched Floor Attender & Verified Switch-Off ({req.room_number})"
    )
    conn.execute(
        """INSERT INTO control_operations_log (timestamp, engineer_name, target_circuit, action, kw_reduced, cost_saved_inr, mode)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (now_iso, eng_name, f"{req.room_number} • Fans & Lights", action_desc, round(total_kw_reduced, 2), round(total_cost_saved, 2), req.mode),
    )
    conn.commit()
    conn.close()
    return {"status": "mitigated", "room": req.room_number, "kw_reduced": round(total_kw_reduced, 2), "cost_saved_inr": round(total_cost_saved, 2)}


@app.post("/api/controls/pump")
def control_pump_house(req: PumpControlRequest, auth_user=Depends(require_auth)):
    if req.pump_id not in ("sump_1", "borewell_2") or req.mode not in ("START", "STOP", "SOLAR-AUTO"):
        raise HTTPException(status_code=400, detail="Invalid pump_id or mode")
    conn = get_connection()
    settings = _get_settings_dict(conn)
    tariff = float(settings.get("tariff_inr_per_kwh", "8.00"))
    now_iso = datetime.now().isoformat(timespec="seconds")
    user_row = conn.execute("SELECT name FROM users WHERE user_id = ?", (auth_user["user_id"],)).fetchone()
    eng_name = user_row["name"] if user_row else auth_user["email"]

    key = "sump_pump_mode" if req.pump_id == "sump_1" else "borewell_pump_mode"
    label = "Pump House • Sump Pump #1" if req.pump_id == "sump_1" else "Pump House • Borewell Pump #2"
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (key, req.mode))

    kw_reduced = 3.8 if (req.pump_id == "sump_1" and req.mode == "STOP") else (2.31 if (req.pump_id == "borewell_2" and req.mode == "STOP") else 0.0)
    cost_saved = round((kw_reduced if kw_reduced > 0 else 2.8) * tariff * (1.5 if req.mode == "SOLAR-AUTO" else 1.0), 2) if req.mode != "START" else 0.0

    # If Borewell #2 is stopped or switched to SOLAR-AUTO, resolve open dry-run alert cleanly
    if req.pump_id == "borewell_2" and req.mode in ("STOP", "SOLAR-AUTO"):
        conn.execute(
            "UPDATE alerts SET status = 'Resolved', resolved_at = ? WHERE alert_type = 'pump_dry_run' AND status != 'Resolved'",
            (now_iso,),
        )

    conn.execute(
        """INSERT INTO control_operations_log (timestamp, engineer_name, target_circuit, action, kw_reduced, cost_saved_inr, mode)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (now_iso, eng_name, label, f"Pump Mode -> {req.mode}", kw_reduced, cost_saved, req.mode.lower()),
    )
    conn.commit()
    conn.close()
    return {"status": "ok", "pump_id": req.pump_id, "mode": req.mode}


@app.post("/api/controls/protection")
def update_pump_protections(req: ProtectionControlRequest, auth_user=Depends(require_auth)):
    conn = get_connection()
    now_iso = datetime.now().isoformat(timespec="seconds")
    user_row = conn.execute("SELECT name FROM users WHERE user_id = ?", (auth_user["user_id"],)).fetchone()
    eng_name = user_row["name"] if user_row else auth_user["email"]
    changes = []
    if req.dry_run_protection is not None:
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('dry_run_protection', ?)", ("1" if req.dry_run_protection else "0",))
        changes.append(f"Auto Dry-Run Cutoff {'ENABLED' if req.dry_run_protection else 'DISABLED'}")
    if req.under_voltage_protection is not None:
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('under_voltage_protection', ?)", ("1" if req.under_voltage_protection else "0",))
        changes.append(f"Under-Voltage Protection (<200V) {'ENABLED' if req.under_voltage_protection else 'DISABLED'}")
    if req.safe_limit_kw is not None:
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('safe_limit_kw', ?)", (str(req.safe_limit_kw),))
        changes.append(f"Meter Overload Limit -> {req.safe_limit_kw} kW")

    if changes:
        conn.execute(
            """INSERT INTO control_operations_log (timestamp, engineer_name, target_circuit, action, kw_reduced, cost_saved_inr, mode)
               VALUES (?, ?, 'Main Meter & Pump Protection', ?, 0.0, 0.0, 'protection')""",
            (now_iso, eng_name, "; ".join(changes)),
        )
    conn.commit()
    conn.close()
    return {"status": "updated", "changes": changes}


# ---------------------------------------------------------------------------
# Live Campus Energy Map
# ---------------------------------------------------------------------------
@app.get("/api/campus-map")
def campus_map_overview(auth_user=Depends(require_auth)):
    conn = get_connection()
    payload = get_campus_energy_map_data(conn)
    conn.close()
    return payload


@app.post("/api/campus-map/tick")
def campus_map_tick(req: CampusMapTickRequest, auth_user=Depends(require_auth)):
    conn = get_connection()
    result = simulate_campus_map_tick(conn, target_building_id=req.building_id, anomaly_type=req.anomaly_type)
    conn.close()
    return result


@app.post("/api/campus-map/buildings/{building_id}/resolve")
def campus_map_resolve_building(
    building_id: int,
    req: CampusMapResolveRequest,
    auth_user=Depends(require_permission("acknowledge_alert")),
):
    conn = get_connection()
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")
    settings = _get_settings_dict(conn)
    tariff = float(settings.get("tariff_inr_per_kwh", "8.00"))
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))

    b = conn.execute("SELECT * FROM buildings WHERE building_id = ?", (building_id,)).fetchone()
    if not b:
        conn.close()
        raise HTTPException(status_code=404, detail="Building not found")

    user_row = conn.execute("SELECT name FROM users WHERE user_id = ?", (auth_user["user_id"],)).fetchone()
    eng_name = user_row["name"] if user_row else auth_user["email"]

    open_alerts = conn.execute(
        """SELECT * FROM alerts
           WHERE building_id = ?
             AND status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')""",
        (building_id,),
    ).fetchall()

    total_kw_reduced = 0.0
    total_cost_saved = 0.0

    for al in open_alerts:
        w_kw = float(al["est_waste_kw"] or 1.8)
        est_kwh = round(w_kw * 2.0, 2)
        c_saved = round(est_kwh * tariff, 2)
        co2_saved = round(est_kwh * co2_factor, 2)
        total_kw_reduced += w_kw
        total_cost_saved += c_saved

        conn.execute(
            "UPDATE alerts SET status = 'Resolved', acknowledged_at = COALESCE(acknowledged_at, ?), resolved_at = ? WHERE alert_id = ?",
            (now_iso, now_iso, al["alert_id"]),
        )
        conn.execute(
            """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, is_simulated, timestamp)
               VALUES (?, ?, 'Empty', ?, 'Resolved from Live Campus Energy Map', 1, ?)""",
            (al["alert_id"], auth_user["user_id"], req.action_taken, now_iso),
        )
        if not conn.execute("SELECT saving_id FROM energy_savings WHERE alert_id = ?", (al["alert_id"],)).fetchone():
            conn.execute(
                """INSERT INTO energy_savings (alert_id, baseline_kw, post_action_kw, estimated_kwh, cost_saved_inr, co2_saved_kg, emissions_factor, verified_at)
                   VALUES (?, ?, 0.20, ?, ?, ?, ?, ?)""",
                (al["alert_id"], round(w_kw + 0.20, 2), est_kwh, c_saved, co2_saved, co2_factor, now_iso),
            )

    # Clear Empty-room waste flags only on rooms that had Empty state or open alerts
    alert_room_ids = {al["room_id"] for al in open_alerts if al["room_id"] is not None}
    rooms = conn.execute("SELECT room_id FROM rooms WHERE building_id = ?", (building_id,)).fetchall()
    has_occupied_room = False
    for rm in rooms:
        latest_o = conn.execute(
            "SELECT occupancy_state FROM occupancy_events WHERE room_id = ? ORDER BY event_id DESC LIMIT 1",
            (rm["room_id"],),
        ).fetchone()
        cur_state = latest_o["occupancy_state"] if latest_o else "Occupied"
        if rm["room_id"] in alert_room_ids or cur_state == "Empty":
            conn.execute(
                """INSERT INTO occupancy_events
                   (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override,
                    occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
                   VALUES (?, ?, 0, 'no_presence', 0, 'checked_out', 'Empty', 'Empty', 0.96, '[]', 0, ?, 1)""",
                (rm["room_id"], now_iso, json.dumps({"rule": "Corrective action verified from Campus Map"})),
            )
        elif cur_state == "Occupied":
            has_occupied_room = True

    # If Pump House, clear pump dry-run state
    if b["code"] == "UTIL":
        conn.execute(
            """INSERT INTO pump_readings
               (timestamp, pump_name, building_id, pump_power_kw, rated_power_kw, voltage_v, runtime_min, virtual_tank_pct, pump_status, anomaly_score, source)
               VALUES (?, 'Pump-B (Booster 5.5HP)', ?, 3.85, 4.1, 230.2, 8, 56.0, 'normal', 0.05, 'simulated')""",
            (now_iso, building_id),
        )

    # Normalize building meter reading below overload/empty-waste threshold
    meta = CAMPUS_BUILDING_META.get(b["code"], {"expected_max_kw": 10.0})
    last_m = conn.execute(
        "SELECT * FROM meter_readings WHERE building_id = ? ORDER BY reading_id DESC LIMIT 1",
        (building_id,),
    ).fetchone()
    if last_m:
        if not has_occupied_room and b["code"] != "UTIL":
            normal_kw = round(min(1.25, max(0.65, float(last_m["power_kw"]) - max(total_kw_reduced, 2.5))), 2)
        else:
            normal_kw = round(min(float(meta["expected_max_kw"]) * 0.58, max(1.6, float(last_m["power_kw"]) - max(total_kw_reduced, 1.8))), 2)
        disagg = nilm_engine.disaggregate(normal_kw, normal_kw * 0.34, 230.5, 0.94, now.hour, building_id)
        conn.execute(
            """INSERT INTO meter_readings
               (timestamp, building_id, power_kw, reactive_kvar, voltage_v, power_factor, source, quality, freshness_sec)
               VALUES (?, ?, ?, ?, 230.5, 0.94, 'simulated', 'verified_post_action', 1)""",
            (now_iso, building_id, normal_kw, round(normal_kw * 0.34, 2)),
        )
        conn.execute(
            """INSERT INTO nilm_readings
               (timestamp, building_id, ac_w, lights_w, lab_w, pumps_w, confidence, f1_score, mae_w, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated')""",
            (now_iso, building_id, disagg["ac_w"], disagg["lights_w"], disagg["lab_w"], disagg["pumps_w"], disagg["confidence"], disagg["f1_score"], disagg["mae_w"]),
        )

    conn.execute(
        """INSERT INTO control_operations_log (timestamp, engineer_name, target_circuit, action, kw_reduced, cost_saved_inr, mode)
           VALUES (?, ?, ?, ?, ?, ?, 'campus_map')""",
        (now_iso, eng_name, b["building_name"], req.action_taken, round(max(total_kw_reduced, 1.5), 2), round(total_cost_saved, 2)),
    )
    conn.commit()
    payload = get_campus_energy_map_data(conn)
    conn.close()
    return {"status": "resolved", "building": b["building_name"], "map": payload}


# ---------------------------------------------------------------------------
# Serve Compiled React Frontend SPA (when built into frontend/dist)
# ---------------------------------------------------------------------------
DIST_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if DIST_DIR.exists():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        target = DIST_DIR / full_path
        if full_path and target.exists() and target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(DIST_DIR / "index.html"))
