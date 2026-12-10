import json
import os
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List

from auth import hash_password

_LOCAL_DB_DIR = Path(__file__).resolve().parent
if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV") or not os.access(str(_LOCAL_DB_DIR), os.W_OK):
    DB_PATH = Path("/tmp/campusgrid.db")
else:
    DB_PATH = _LOCAL_DB_DIR / "campusgrid.db"

_DB_INITIALIZED = False


def _raw_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def get_connection() -> sqlite3.Connection:
    if not _DB_INITIALIZED or not DB_PATH.exists():
        init_db()
    return _raw_connection()


def init_db() -> None:
    global _DB_INITIALIZED
    conn = _raw_connection()
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            user_id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            language TEXT NOT NULL DEFAULT 'en',
            language_selected INTEGER NOT NULL DEFAULT 0,
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS buildings (
            building_id INTEGER PRIMARY KEY AUTOINCREMENT,
            building_name TEXT NOT NULL,
            code TEXT NOT NULL UNIQUE,
            floors INTEGER NOT NULL DEFAULT 3,
            meter_id TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS rooms (
            room_id INTEGER PRIMARY KEY AUTOINCREMENT,
            building_id INTEGER NOT NULL,
            room_number TEXT NOT NULL,
            floor INTEGER NOT NULL DEFAULT 1,
            room_type TEXT NOT NULL,
            rated_ac_w REAL NOT NULL DEFAULT 3000,
            rated_lights_w REAL NOT NULL DEFAULT 600,
            rated_lab_w REAL NOT NULL DEFAULT 0,
            has_mmwave INTEGER NOT NULL DEFAULT 0,
            has_wifi_ap INTEGER NOT NULL DEFAULT 1,
            has_controller INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS room_assignments (
            assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            room_id INTEGER NOT NULL,
            responsibility TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS timetable (
            timetable_id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_id INTEGER NOT NULL,
            day_of_week TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            course_name TEXT NOT NULL,
            class_status TEXT NOT NULL DEFAULT 'scheduled',
            FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS meter_readings (
            reading_id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            building_id INTEGER NOT NULL,
            power_kw REAL NOT NULL,
            reactive_kvar REAL NOT NULL,
            voltage_v REAL NOT NULL,
            power_factor REAL NOT NULL,
            source TEXT NOT NULL DEFAULT 'simulated',
            quality TEXT NOT NULL DEFAULT 'good',
            freshness_sec INTEGER NOT NULL DEFAULT 2,
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS nilm_readings (
            nilm_id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            building_id INTEGER NOT NULL,
            ac_w REAL NOT NULL,
            lights_w REAL NOT NULL,
            lab_w REAL NOT NULL,
            pumps_w REAL NOT NULL,
            confidence REAL NOT NULL,
            f1_score REAL NOT NULL DEFAULT 0.88,
            mae_w REAL NOT NULL DEFAULT 142.0,
            source TEXT NOT NULL DEFAULT 'simulated',
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS occupancy_events (
            event_id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_id INTEGER NOT NULL,
            timestamp TEXT NOT NULL,
            timetable_active INTEGER NOT NULL DEFAULT 0,
            sensor_status TEXT NOT NULL DEFAULT 'unavailable',
            wifi_count INTEGER,
            qr_status TEXT NOT NULL DEFAULT 'none',
            manual_override TEXT NOT NULL DEFAULT 'none',
            occupancy_state TEXT NOT NULL,
            confidence REAL NOT NULL,
            appliances_on_json TEXT NOT NULL,
            est_power_w REAL NOT NULL DEFAULT 0,
            evidence_json TEXT NOT NULL,
            is_simulated INTEGER NOT NULL DEFAULT 1,
            FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS alerts (
            alert_id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_id INTEGER,
            building_id INTEGER NOT NULL,
            alert_type TEXT NOT NULL,
            category TEXT NOT NULL,
            priority TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'New',
            detected_appliances TEXT NOT NULL,
            est_waste_kw REAL NOT NULL DEFAULT 0,
            reason_code TEXT NOT NULL,
            recommended_action_code TEXT NOT NULL,
            assigned_user_id INTEGER,
            evidence_snapshot_json TEXT NOT NULL,
            cooldown_until TEXT,
            occurrence_count INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            acknowledged_at TEXT,
            resolved_at TEXT,
            FOREIGN KEY (room_id) REFERENCES rooms(room_id) ON DELETE SET NULL,
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE,
            FOREIGN KEY (assigned_user_id) REFERENCES users(user_id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
            notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            channel TEXT NOT NULL DEFAULT 'in_app',
            language TEXT NOT NULL DEFAULT 'en',
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            delivery_status TEXT NOT NULL DEFAULT 'delivered',
            created_at TEXT NOT NULL,
            FOREIGN KEY (alert_id) REFERENCES alerts(alert_id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS actions (
            action_id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            room_state_verified TEXT NOT NULL,
            action_taken TEXT NOT NULL,
            notes TEXT,
            controller_requested INTEGER NOT NULL DEFAULT 0,
            controller_confirmed INTEGER NOT NULL DEFAULT 0,
            is_simulated INTEGER NOT NULL DEFAULT 1,
            timestamp TEXT NOT NULL,
            FOREIGN KEY (alert_id) REFERENCES alerts(alert_id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS energy_savings (
            saving_id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_id INTEGER NOT NULL,
            baseline_kw REAL NOT NULL,
            post_action_kw REAL NOT NULL,
            estimated_kwh REAL NOT NULL,
            cost_saved_inr REAL NOT NULL,
            co2_saved_kg REAL NOT NULL,
            emissions_factor REAL NOT NULL DEFAULT 0.71,
            verified_at TEXT NOT NULL,
            FOREIGN KEY (alert_id) REFERENCES alerts(alert_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS solar_readings (
            solar_id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            building_id INTEGER NOT NULL,
            solar_generation_kw REAL NOT NULL,
            building_demand_kw REAL NOT NULL,
            solar_share_pct REAL NOT NULL,
            grid_import_kw REAL NOT NULL,
            source TEXT NOT NULL DEFAULT 'simulated',
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS pump_readings (
            pump_id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            pump_name TEXT NOT NULL,
            building_id INTEGER NOT NULL,
            pump_power_kw REAL NOT NULL,
            rated_power_kw REAL NOT NULL,
            voltage_v REAL NOT NULL,
            runtime_min INTEGER NOT NULL,
            virtual_tank_pct REAL NOT NULL,
            pump_status TEXT NOT NULL,
            anomaly_score REAL NOT NULL DEFAULT 0.0,
            source TEXT NOT NULL DEFAULT 'simulated',
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS forecasts (
            forecast_id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            building_id INTEGER NOT NULL,
            horizon_hour INTEGER NOT NULL,
            predicted_kwh REAL NOT NULL,
            actual_kwh REAL,
            weather_temp_c REAL NOT NULL,
            day_type TEXT NOT NULL,
            exam_flag INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS calibration_records (
            calibration_id INTEGER PRIMARY KEY AUTOINCREMENT,
            building_id INTEGER NOT NULL,
            category TEXT NOT NULL,
            submeter_kw REAL NOT NULL,
            nilm_estimated_kw REAL NOT NULL,
            correction_factor REAL NOT NULL,
            notes TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (building_id) REFERENCES buildings(building_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS control_operations_log (
            op_id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            engineer_name TEXT NOT NULL,
            target_circuit TEXT NOT NULL,
            action TEXT NOT NULL,
            kw_reduced REAL NOT NULL DEFAULT 0.0,
            cost_saved_inr REAL NOT NULL DEFAULT 0.0,
            mode TEXT NOT NULL DEFAULT 'simulated'
        );
        """
    )
    conn.commit()

    # Check if already seeded
    existing = cur.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if existing == 0:
        _seed_data(conn)
    from services.campus_map import ensure_campus_map_buildings
    ensure_campus_map_buildings(conn)
    conn.close()
    _DB_INITIALIZED = True


def _seed_data(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")

    # 1. Settings
    default_settings = {
        "co2_factor_kg_per_kwh": "0.71",
        "co2_source": "CEA India Grid Emission Factor (Baseline v19.0 / CampusGrid PRD v2.0)",
        "co2_applicable_period": "FY 2025-26",
        "tariff_inr_per_kwh": "8.00",
        "peak_tariff_inr_per_kwh": "9.50",
        "solar_tariff_inr_per_kwh": "0.00",
        "alert_cooldown_minutes": "15",
        "empty_confidence_threshold": "0.72",
        "pump_dry_run_min_minutes": "10",
        "pump_dry_run_drop_pct": "35.0",
        "voltage_fluctuation_guard_v": "25.0",
        "voice_alerts_enabled": "1",
        "email_sms_enabled": "1",
        "web_push_enabled": "1",
        "data_mode": "simulated",
        "registration_policy": "allow_self_register",
        "mqtt_broker_status": "simulated_bridge_active",
        "ac_feeder_on": "1",
        "lights_feeder_on": "1",
        "lab_feeder_on": "1",
        "sump_pump_mode": "SOLAR-AUTO",
        "borewell_pump_mode": "START",
        "dry_run_protection": "1",
        "under_voltage_protection": "1",
        "safe_limit_kw": "50.0",
        "meter_odometer_kwh": "48291.4",
    }
    for k, v in default_settings.items():
        cur.execute("INSERT INTO settings (key, value) VALUES (?, ?)", (k, v))

    # 2. Users (language intentionally independent of role)
    users = [
        ("Dr. Kavitha Rao", "principal@campusgrid.edu", hash_password("demo123"), "Principal / Admin", "en", 1),
        ("Ramesh Gowda", "estate@campusgrid.edu", hash_password("demo123"), "Estate / Maintenance Engineer", "kn", 1),
        ("Prof. Ananya Sharma", "faculty@campusgrid.edu", hash_password("demo123"), "Faculty / Class Representative", "hi", 1),
        ("Suresh Naik", "pump@campusgrid.edu", hash_password("demo123"), "Pump Operator", "kn", 1),
        ("Meera Nair", "greenclub@campusgrid.edu", hash_password("demo123"), "Green Club / NAAC Team", "en", 1),
        ("Vikram Deshmukh", "vikram.eng@campusgrid.edu", hash_password("demo123"), "Estate / Maintenance Engineer", "hi", 1),
    ]
    for u in users:
        cur.execute(
            """INSERT INTO users (name, email, password_hash, role, language, language_selected, is_active, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 1, ?)""",
            (*u, now_iso),
        )

    # 3. Buildings
    buildings = [
        ("Academic Block A (Main)", "BLKA", 3, "SM-BLKA-01"),
        ("Science & Engineering Lab Block", "LABB", 2, "SM-LABB-02"),
        ("Hostel & Utility Pump House", "UTIL", 2, "SM-UTIL-03"),
    ]
    for b in buildings:
        cur.execute(
            "INSERT INTO buildings (building_name, code, floors, meter_id) VALUES (?, ?, ?, ?)",
            b,
        )

    # 4. Rooms
    rooms = [
        (1, "LH-101", 1, "Lecture Hall", 3200, 580, 0, 1, 1, 1),
        (1, "LH-102", 1, "Lecture Hall", 3000, 540, 0, 0, 1, 0),
        (1, "LH-204", 2, "Smart Classroom", 3400, 620, 0, 1, 1, 1),
        (1, "LH-301", 3, "Seminar Hall", 4800, 820, 0, 1, 1, 1),
        (1, "SEM-205", 2, "Tutorial Room", 0, 420, 0, 0, 1, 0),
        (2, "LAB-101", 1, "Electronics & IoT Lab", 3200, 680, 4600, 1, 1, 1),
        (2, "LAB-202", 2, "Computing Lab", 4800, 740, 6200, 1, 1, 1),
        (2, "LAB-204", 2, "Physics Optics Lab", 2800, 520, 3100, 0, 1, 0),
        (3, "PUMP-A", 0, "Main Sump Pump Station", 0, 180, 0, 0, 0, 1),
        (3, "PUMP-B", 0, "Overhead Tank Booster", 0, 150, 0, 0, 0, 1),
    ]
    for r in rooms:
        cur.execute(
            """INSERT INTO rooms
               (building_id, room_number, floor, room_type, rated_ac_w, rated_lights_w, rated_lab_w, has_mmwave, has_wifi_ap, has_controller)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            r,
        )

    # 5. Room Assignments
    assignments = [
        (2, 1, "Primary Electrical Maintenance"),
        (2, 2, "Primary Electrical Maintenance"),
        (2, 3, "Primary Electrical Maintenance"),
        (6, 4, "Block A Fl-3 Maintenance"),
        (6, 6, "Lab Block Maintenance"),
        (6, 7, "Lab Block Maintenance"),
        (3, 1, "Faculty Lead - CS101"),
        (3, 3, "Faculty Lead - AI204"),
        (4, 9, "Pump Operator"),
        (4, 10, "Pump Operator"),
    ]
    for a in assignments:
        cur.execute(
            "INSERT INTO room_assignments (user_id, room_id, responsibility) VALUES (?, ?, ?)",
            a,
        )

    # 6. Timetable
    tt = [
        (1, "Mon-Fri", "09:00", "11:00", "CS101 - Smart Systems", "in_session"),
        (1, "Mon-Fri", "11:15", "13:15", "EE202 - Power Electronics", "scheduled"),
        (2, "Mon-Fri", "10:00", "12:00", "MA104 - Linear Algebra", "in_session"),
        (3, "Mon-Fri", "08:30", "10:30", "AI204 - Machine Learning", "ended"),
        (4, "Mon-Fri", "14:00", "16:00", "Guest Seminar Series", "gap"),
        (6, "Mon-Fri", "09:30", "12:30", "EC301 - Embedded IoT Lab", "in_session"),
        (7, "Mon-Fri", "10:00", "13:00", "CS305 - Deep Learning Lab", "ended"),
        (8, "Mon-Fri", "11:00", "13:00", "PH201 - Optics Experiment", "gap"),
    ]
    for row in tt:
        cur.execute(
            "INSERT INTO timetable (room_id, day_of_week, start_time, end_time, course_name, class_status) VALUES (?, ?, ?, ?, ?, ?)",
            row,
        )

    # 7. Meter Readings + NILM Readings + Solar Readings (last 24 hours per core building)
    import math
    for b_id, base_scale in [(1, 0.48), (2, 0.52), (3, 0.34)]:
        for h in range(24):
            ts = (now - timedelta(hours=23 - h)).replace(minute=0, second=0, microsecond=0).isoformat()
            hour_of_day = (now - timedelta(hours=23 - h)).hour
            day_factor = max(0.18, math.sin(max(0, (hour_of_day - 6) / 14.0) * math.pi)) if 6 <= hour_of_day <= 21 else 0.22

            ac_w = round((9500 * day_factor * base_scale) + (400 if b_id == 1 and hour_of_day > 17 else 0), 1)
            lights_w = round(2900 * day_factor * (1.1 if b_id == 1 else 0.9), 1)
            lab_w = round((5200 * day_factor if b_id == 2 else 900 * day_factor), 1)
            pumps_w = round((5600 if b_id == 3 and hour_of_day in (7, 8, 11, 12, 17, 18) else (850 if b_id == 3 else 400)), 1)

            total_kw = round((ac_w + lights_w + lab_w + pumps_w) / 1000.0, 2)
            pf = round(0.92 - (0.04 if pumps_w > 2000 else 0.0), 3)
            reactive_kvar = round(total_kw * math.tan(math.acos(pf)), 2)
            voltage_v = round(230.0 + math.sin(h) * 2.8, 1)

            cur.execute(
                """INSERT INTO meter_readings
                   (timestamp, building_id, power_kw, reactive_kvar, voltage_v, power_factor, source, quality, freshness_sec)
                   VALUES (?, ?, ?, ?, ?, ?, 'simulated', 'good', ?)""",
                (ts, b_id, total_kw, reactive_kvar, voltage_v, pf, 2 if h == 23 else 3600),
            )
            cur.execute(
                """INSERT INTO nilm_readings
                   (timestamp, building_id, ac_w, lights_w, lab_w, pumps_w, confidence, f1_score, mae_w, source)
                   VALUES (?, ?, ?, ?, ?, ?, ?, 0.89, 134.5, 'simulated')""",
                (ts, b_id, ac_w, lights_w, lab_w, pumps_w, round(0.87 + (h % 4) * 0.02, 2)),
            )

            # Solar generation (60 kWp campus rooftop split across core inverter meters)
            solar_curve = max(0.0, math.sin(((hour_of_day - 6) / 12.0) * math.pi)) if 6 <= hour_of_day <= 18 else 0.0
            solar_kw = round(38.0 * base_scale * solar_curve, 2)
            solar_share = round(min(100.0, (solar_kw / max(total_kw, 0.1)) * 100.0), 1)
            grid_import = round(max(0.0, total_kw - solar_kw), 2)
            cur.execute(
                """INSERT INTO solar_readings
                   (timestamp, building_id, solar_generation_kw, building_demand_kw, solar_share_pct, grid_import_kw, source)
                   VALUES (?, ?, ?, ?, ?, ?, 'simulated')""",
                (ts, b_id, solar_kw, total_kw, solar_share, grid_import),
            )

    # 8. Occupancy Events (Current snapshot for all 8 classrooms + 2 pump rooms)
    occ_seeds = [
        (1, 1, "motion_detected", 44, "active", "none", "Occupied", 0.96, ["Lights", "Fans", "AC-1"], 2420.0,
         {"timetable": "Class CS101 active", "sensor": "mmWave presence confirmed (44%)", "wifi_aggregate": 44, "qr_checkout": "Not scanned", "rule": "Multi-signal occupancy confirmed"}),
        (2, 1, "unavailable", 29, "none", "none", "Occupied", 0.84, ["Lights", "Fans"], 540.0,
         {"timetable": "Class MA104 active", "sensor": "No mmWave installed", "wifi_aggregate": 29, "qr_checkout": "Not scanned", "rule": "Timetable + Wi-Fi confirm occupied"}),
        (3, 0, "no_presence", 0, "checked_out", "none", "Empty", 0.94, ["AC-1", "AC-2", "Lights", "Fans"], 3680.0,
         {"timetable": "Class AI204 ended 18m ago", "sensor": "mmWave clear for 16m", "wifi_aggregate": 0, "qr_checkout": "Faculty QR checkout recorded", "rule": "4 independent signals confirm empty while NILM shows 3.68 kW"}),
        (4, 0, "no_motion", 2, "none", "none", "Uncertain", 0.52, ["Lights"], 410.0,
         {"timetable": "Gap period", "sensor": "mmWave brief stationary trace", "wifi_aggregate": 2, "qr_checkout": "Not scanned", "rule": "Conflicting evidence (Wi-Fi=2, no QR checkout) -> marked Uncertain per safety rule"}),
        (5, 0, "unavailable", 0, "none", "none", "Uncertain", 0.41, ["Fans"], 180.0,
         {"timetable": "No scheduled class", "sensor": "No presence sensor", "wifi_aggregate": 0, "qr_checkout": "Not scanned", "rule": "Safety rule: Zero Wi-Fi alone cannot prove room empty -> marked Uncertain"}),
        (6, 1, "motion_detected", 31, "active", "none", "Occupied", 0.95, ["AC-1", "Lights", "Oscilloscopes"], 5480.0,
         {"timetable": "EC301 Lab active", "sensor": "mmWave presence confirmed", "wifi_aggregate": 31, "qr_checkout": "Not scanned", "rule": "Lab actively occupied"}),
        (7, 0, "no_presence", 0, "checked_out", "none", "Empty", 0.91, ["AC-1", "AC-2", "Workstations"], 4120.0,
         {"timetable": "CS305 Lab ended 25m ago", "sensor": "mmWave clear for 22m", "wifi_aggregate": 0, "qr_checkout": "Class Rep QR checkout", "rule": "Confirmed empty with active AC & workstations"}),
        (8, 0, "unavailable", 14, "none", "none", "Occupied", 0.78, ["Lights", "Optics Bench"], 1640.0,
         {"timetable": "Gap / project hours", "sensor": "No presence sensor", "wifi_aggregate": 14, "qr_checkout": "None", "rule": "Aggregate Wi-Fi indicates research group present"}),
    ]
    for o in occ_seeds:
        cur.execute(
            """INSERT INTO occupancy_events
               (room_id, timestamp, timetable_active, sensor_status, wifi_count, qr_status, manual_override, occupancy_state, confidence, appliances_on_json, est_power_w, evidence_json, is_simulated)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)""",
            (o[0], now_iso, o[1], o[2], o[3], o[4], o[5], o[6], o[7], json.dumps(o[8]), o[9], json.dumps(o[10])),
        )

    # 9. Pump Readings
    pump_seeds = [
        ((now - timedelta(minutes=30)).isoformat(timespec="seconds"), "Pump-A (Sump 7.5HP)", 3, 5.42, 5.6, 229.4, 24, 62.0, "normal", 0.08),
        (now_iso, "Pump-A (Sump 7.5HP)", 3, 5.38, 5.6, 230.1, 35, 68.0, "normal", 0.06),
        ((now - timedelta(minutes=15)).isoformat(timespec="seconds"), "Pump-B (Booster 5.5HP)", 3, 2.38, 4.1, 228.5, 14, 34.0, "dry_run_suspected", 0.89),
        (now_iso, "Pump-B (Booster 5.5HP)", 3, 2.31, 4.1, 228.8, 16, 34.0, "dry_run_suspected", 0.92),
    ]
    for p in pump_seeds:
        cur.execute(
            """INSERT INTO pump_readings
               (timestamp, pump_name, building_id, pump_power_kw, rated_power_kw, voltage_v, runtime_min, virtual_tank_pct, pump_status, anomaly_score, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated')""",
            p,
        )

    # 10. Alerts + Multilingual Notifications + Actions + Savings
    alert_seeds = [
        (
            3, 1, "empty_room_waste", "HVAC & Lighting", "High", "New",
            "AC-1, AC-2, Lights, Fans", 3.68, "empty_room_active_load", "verify_and_switch_off",
            2,
            {"timetable": "Ended 18m ago", "mmwave": "No presence (16m)", "wifi_count": 0, "qr_checkout": "Checked out", "nilm_kw": 3.68},
            (now + timedelta(minutes=15)).isoformat(timespec="seconds"),
            1, (now - timedelta(minutes=6)).isoformat(timespec="seconds"), None, None,
        ),
        (
            7, 2, "empty_room_waste", "HVAC & Lab Equipment", "High", "Acknowledged",
            "AC-1, AC-2, Lab Workstations", 4.12, "empty_room_active_load", "verify_and_switch_off",
            6,
            {"timetable": "Ended 25m ago", "mmwave": "No presence (22m)", "wifi_count": 0, "qr_checkout": "Checked out", "nilm_kw": 4.12},
            (now + timedelta(minutes=10)).isoformat(timespec="seconds"),
            2, (now - timedelta(minutes=28)).isoformat(timespec="seconds"), (now - timedelta(minutes=21)).isoformat(timespec="seconds"), None,
        ),
        (
            10, 3, "pump_dry_run", "Water Pump Fault", "Critical", "Sent",
            "Pump-B (Booster 5.5HP)", 2.31, "pump_dry_run_underload", "inspect_pump_suction",
            4,
            {"runtime_min": 16, "actual_kw": 2.31, "rated_kw": 4.10, "drop_pct": 43.7, "voltage_v": 228.8, "voltage_stable": True},
            (now + timedelta(minutes=15)).isoformat(timespec="seconds"),
            1, (now - timedelta(minutes=4)).isoformat(timespec="seconds"), None, None,
        ),
        (
            1, 1, "empty_room_waste", "Lighting & HVAC", "Medium", "Resolved",
            "AC-1, Lights", 2.15, "empty_room_active_load", "verify_and_switch_off",
            2,
            {"timetable": "Ended", "mmwave": "No presence", "wifi_count": 0, "qr_checkout": "Checked out", "nilm_kw": 2.15},
            None,
            1, (now - timedelta(hours=5)).isoformat(timespec="seconds"), (now - timedelta(hours=4, minutes=55)).isoformat(timespec="seconds"),
            (now - timedelta(hours=4, minutes=48)).isoformat(timespec="seconds"),
        ),
        (
            4, 1, "empty_room_waste", "HVAC", "High", "Resolved",
            "AC-1, AC-2, AC-3", 4.65, "empty_room_active_load", "verify_and_switch_off",
            2,
            {"timetable": "Seminar ended", "mmwave": "No presence", "wifi_count": 0, "qr_checkout": "Manual checkout", "nilm_kw": 4.65},
            None,
            1, (now - timedelta(days=1, hours=3)).isoformat(timespec="seconds"), (now - timedelta(days=1, hours=2, minutes=54)).isoformat(timespec="seconds"),
            (now - timedelta(days=1, hours=2, minutes=40)).isoformat(timespec="seconds"),
        ),
        (
            2, 1, "empty_room_waste", "Lights & Fans", "Low", "False alarm",
            "Lights, Fans", 0.54, "gap_period_low_wifi", "verify_room_occupancy",
            2,
            {"timetable": "Gap", "mmwave": "Unavailable", "wifi_count": 1, "qr_checkout": "None", "nilm_kw": 0.54},
            None,
            1, (now - timedelta(days=1, hours=6)).isoformat(timespec="seconds"), (now - timedelta(days=1, hours=5, minutes=55)).isoformat(timespec="seconds"),
            (now - timedelta(days=1, hours=5, minutes=50)).isoformat(timespec="seconds"),
        ),
    ]

    for a in alert_seeds:
        cur.execute(
            """INSERT INTO alerts
               (room_id, building_id, alert_type, category, priority, status, detected_appliances, est_waste_kw,
                reason_code, recommended_action_code, assigned_user_id, evidence_snapshot_json, cooldown_until,
                occurrence_count, created_at, acknowledged_at, resolved_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], json.dumps(a[11]), a[12], a[13], a[14], a[15], a[16]),
        )

    # Seed notifications for first 3 active alerts in user's preferred language
    notifs = [
        (1, 2, "in_app", "kn", "ಖಾಲಿ ತರಗತಿಯಲ್ಲಿ ವಿದ್ಯುತ್ ವ್ಯರ್ಥ: LH-204",
         "ಶೈಕ್ಷಣಿಕ ಬ್ಲಾಕ್ A - ಕೊಠಡಿ LH-204 ಖಾಲಿಯಾಗಿದೆ ಆದರೆ AC-1, AC-2, ದೀಪಗಳು (3.68 kW) ಚಾಲನೆಯಲ್ಲಿವೆ. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಆಫ್ ಮಾಡಿ.", "delivered", (now - timedelta(minutes=6)).isoformat(timespec="seconds")),
        (1, 2, "web_push", "kn", "Push: LH-204 ವಿದ್ಯುತ್ ಎಚ್ಚರಿಕೆ",
         "LH-204 ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ (3.68 kW)", "delivered", (now - timedelta(minutes=6)).isoformat(timespec="seconds")),
        (2, 6, "in_app", "hi", "खाली लैब में बिजली की बर्बादी: LAB-202",
         "लैब ब्लॉक - कमरा LAB-202 खाली है लेकिन AC-1, AC-2, वर्कस्टेशन (4.12 kW) चालू हैं। कृपया जांचें और बंद करें।", "delivered", (now - timedelta(minutes=28)).isoformat(timespec="seconds")),
        (3, 4, "in_app", "kn", "ಪಂಪ್ ಡ್ರೈ-ರನ್ ದೋಷ: PUMP-B",
         "ಪಂಪ್-B 16 ನಿಮಿಷಗಳಿಂದ ರೇಟೆಡ್ ಶಕ್ತಿಗಿಂತ 43.7% ಕಡಿಮೆ ವಿದ್ಯುತ್ ಬಳಸುತ್ತಿದೆ (ವೋಲ್ಟೇಜ್ ಸ್ಥಿರವಾಗಿದೆ). ತಕ್ಷಣ ಪರಿಶೀಲಿಸಿ!", "delivered", (now - timedelta(minutes=4)).isoformat(timespec="seconds")),
    ]
    for n in notifs:
        cur.execute(
            """INSERT INTO notifications (alert_id, user_id, channel, language, title, message, delivery_status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            n,
        )

    # Seed Actions & Verified Energy Savings for resolved alerts 4 and 5
    cur.execute(
        """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, controller_requested, controller_confirmed, is_simulated, timestamp)
           VALUES (4, 2, 'Empty', 'Switched off AC-1 and classroom lights via simulated relay', 'Confirmed room empty after lecture', 1, 1, 1, ?)""",
        ((now - timedelta(hours=4, minutes=49)).isoformat(timespec="seconds"),),
    )
    cur.execute(
        """INSERT INTO energy_savings (alert_id, baseline_kw, post_action_kw, estimated_kwh, cost_saved_inr, co2_saved_kg, emissions_factor, verified_at)
           VALUES (4, 2.35, 0.20, 6.45, 52.89, 4.58, 0.71, ?)""",
        ((now - timedelta(hours=4, minutes=48)).isoformat(timespec="seconds"),),
    )
    cur.execute(
        """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, controller_requested, controller_confirmed, is_simulated, timestamp)
           VALUES (5, 2, 'Empty', 'Manually turned off 3 ACs in Seminar Hall LH-301', 'Verified after guest lecture ended', 0, 0, 1, ?)""",
        ((now - timedelta(days=1, hours=2, minutes=42)).isoformat(timespec="seconds"),),
    )
    cur.execute(
        """INSERT INTO energy_savings (alert_id, baseline_kw, post_action_kw, estimated_kwh, cost_saved_inr, co2_saved_kg, emissions_factor, verified_at)
           VALUES (5, 4.85, 0.20, 13.95, 114.39, 9.90, 0.71, ?)""",
        ((now - timedelta(days=1, hours=2, minutes=40)).isoformat(timespec="seconds"),),
    )
    cur.execute(
        """INSERT INTO actions (alert_id, user_id, room_state_verified, action_taken, notes, controller_requested, controller_confirmed, is_simulated, timestamp)
           VALUES (6, 2, 'Occupied', 'Marked room Occupied — 1 research scholar present quietly', 'Prevented unsafe shutdown', 0, 0, 1, ?)""",
        ((now - timedelta(days=1, hours=5, minutes=50)).isoformat(timespec="seconds"),),
    )

    # 11. 24-hour Forecasts
    for h in range(24):
        target_ts = (now + timedelta(hours=h)).replace(minute=0, second=0, microsecond=0)
        hr = target_ts.hour
        curve = max(0.22, math.sin(max(0, (hr - 6) / 14.0) * math.pi)) if 6 <= hr <= 21 else 0.24
        pred_kwh = round(42.5 * curve + 6.0, 2)
        actual_kwh = round(pred_kwh * (1.0 + math.sin(h * 1.7) * 0.055), 2) if h < 12 else None
        cur.execute(
            """INSERT INTO forecasts (timestamp, building_id, horizon_hour, predicted_kwh, actual_kwh, weather_temp_c, day_type, exam_flag)
               VALUES (?, 1, ?, ?, ?, ?, ?, 0)""",
            (target_ts.isoformat(timespec="seconds"), h + 1, pred_kwh, actual_kwh, round(24.0 + 7.5 * curve, 1),
             "Weekend" if target_ts.weekday() >= 5 else "Weekday"),
        )

    # 12. Initial Calibration record
    cur.execute(
        """INSERT INTO calibration_records (building_id, category, submeter_kw, nilm_estimated_kw, correction_factor, notes, created_at)
           VALUES (1, 'Air Conditioners', 9.20, 8.95, 1.028, 'Temporary clamp-meter calibration on Block A HVAC feeder', ?)""",
        (now_iso,),
    )

    # 13. Initial Control Operations Log
    cur.execute(
        """INSERT INTO control_operations_log (timestamp, engineer_name, target_circuit, action, kw_reduced, cost_saved_inr, mode)
           VALUES (?, 'Ramesh Gowda', 'LH-101 • HVAC & Lights', 'Relay Cutoff Confirmed (Post-Lecture)', 2.15, 52.89, 'simulated'),
                  (?, 'Ramesh Gowda', 'LH-301 • Seminar Hall ACs', 'Attender Physical Switch-Off Verified', 4.65, 114.39, 'manual'),
                  (?, 'Suresh Naik', 'Pump House • Sump Pump #1', 'Switched to SOLAR-AUTO (11:30–13:30)', 0.00, 56.10, 'solar_auto')""",
        (
            (now - timedelta(hours=4, minutes=48)).isoformat(timespec="seconds"),
            (now - timedelta(days=1, hours=2, minutes=40)).isoformat(timespec="seconds"),
            (now - timedelta(hours=1, minutes=20)).isoformat(timespec="seconds"),
        ),
    )

    conn.commit()
