import json
import sqlite3
from datetime import datetime, timedelta
from typing import Dict, Optional

from backend.services.translations import format_notification


def _get_setting(conn: sqlite3.Connection, key: str, default: str) -> str:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def create_or_group_alert(
    conn: sqlite3.Connection,
    room_id: Optional[int],
    building_id: int,
    alert_type: str,
    category: str,
    priority: str,
    detected_appliances: str,
    est_waste_kw: float,
    reason_code: str,
    recommended_action_code: str,
    evidence_snapshot: Dict,
) -> Dict:
    """
    Create a new alert or group repeated alerts within the configured cooldown period.
    Assigns responsible user for the room/building and emits localized notifications.
    """
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")
    cooldown_min = int(float(_get_setting(conn, "alert_cooldown_minutes", "15")))

    # Check active alert in cooldown window for same room & type
    existing = conn.execute(
        """SELECT * FROM alerts
           WHERE room_id IS ? AND alert_type = ?
             AND status IN ('New', 'Sent', 'Acknowledged', 'Under verification', 'Escalated')
           ORDER BY alert_id DESC LIMIT 1""",
        (room_id, alert_type),
    ).fetchone()

    if existing and existing["cooldown_until"]:
        try:
            cd_dt = datetime.fromisoformat(existing["cooldown_until"])
            if now < cd_dt:
                new_count = existing["occurrence_count"] + 1
                conn.execute(
                    """UPDATE alerts
                       SET occurrence_count = ?, est_waste_kw = ?, evidence_snapshot_json = ?
                       WHERE alert_id = ?""",
                    (new_count, est_waste_kw, json.dumps(evidence_snapshot), existing["alert_id"]),
                )
                conn.commit()
                return {"alert_id": existing["alert_id"], "grouped": True, "occurrence_count": new_count}
        except ValueError:
            pass

    # Find assigned responsible user
    assigned_user = None
    if room_id is not None:
        if alert_type == "pump_dry_run":
            assigned_user = conn.execute(
                """SELECT u.user_id, u.name, u.language FROM room_assignments ra
                   JOIN users u ON u.user_id = ra.user_id
                   WHERE ra.room_id = ? AND u.is_active = 1
                   ORDER BY CASE WHEN u.role = 'Pump Operator' THEN 0 ELSE 1 END LIMIT 1""",
                (room_id,),
            ).fetchone()
        else:
            assigned_user = conn.execute(
                """SELECT u.user_id, u.name, u.language FROM room_assignments ra
                   JOIN users u ON u.user_id = ra.user_id
                   WHERE ra.room_id = ? AND u.is_active = 1
                   ORDER BY CASE WHEN u.role = 'Estate / Maintenance Engineer' THEN 0 ELSE 1 END LIMIT 1""",
                (room_id,),
            ).fetchone()

    if not assigned_user:
        fallback_role = "Pump Operator" if alert_type == "pump_dry_run" else "Estate / Maintenance Engineer"
        assigned_user = conn.execute(
            "SELECT user_id, name, language FROM users WHERE role = ? AND is_active = 1 LIMIT 1",
            (fallback_role,),
        ).fetchone()
    if not assigned_user:
        assigned_user = conn.execute("SELECT user_id, name, language FROM users WHERE is_active = 1 LIMIT 1").fetchone()

    assigned_user_id = assigned_user["user_id"] if assigned_user else None
    assigned_lang = assigned_user["language"] if assigned_user else "en"

    cooldown_until = (now + timedelta(minutes=cooldown_min)).isoformat(timespec="seconds")

    cur = conn.execute(
        """INSERT INTO alerts
           (room_id, building_id, alert_type, category, priority, status, detected_appliances,
            est_waste_kw, reason_code, recommended_action_code, assigned_user_id,
            evidence_snapshot_json, cooldown_until, occurrence_count, created_at)
           VALUES (?, ?, ?, ?, ?, 'Sent', ?, ?, ?, ?, ?, ?, ?, 1, ?)""",
        (
            room_id, building_id, alert_type, category, priority, detected_appliances,
            round(est_waste_kw, 2), reason_code, recommended_action_code, assigned_user_id,
            json.dumps(evidence_snapshot), cooldown_until, now_iso,
        ),
    )
    alert_id = cur.lastrowid

    bldg = conn.execute("SELECT building_name FROM buildings WHERE building_id = ?", (building_id,)).fetchone()
    bldg_name = bldg["building_name"] if bldg else f"Building #{building_id}"
    room_row = conn.execute("SELECT room_number FROM rooms WHERE room_id = ?", (room_id,)).fetchone() if room_id else None
    room_name = room_row["room_number"] if room_row else "Campus Utility"

    # Emit notifications in the assigned user's selected language (not inferred from role)
    if assigned_user_id:
        loc = format_notification(alert_type, assigned_lang, bldg_name, room_name, detected_appliances, est_waste_kw, reason_code)
        channels = ["in_app"]
        if _get_setting(conn, "web_push_enabled", "1") == "1":
            channels.append("web_push")
        if _get_setting(conn, "email_sms_enabled", "1") == "1" and priority in ("High", "Critical"):
            channels.append("email_sms")

        for ch in channels:
            conn.execute(
                """INSERT INTO notifications (alert_id, user_id, channel, language, title, message, delivery_status, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, 'delivered', ?)""",
                (alert_id, assigned_user_id, ch, assigned_lang, loc["title"], loc["message"], now_iso),
            )

    conn.commit()
    return {
        "alert_id": alert_id,
        "grouped": False,
        "assigned_user_id": assigned_user_id,
        "language": assigned_lang,
    }
