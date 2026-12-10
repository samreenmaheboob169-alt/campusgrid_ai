import hashlib
import hmac
import json
import base64
import time
from typing import Dict, List, Optional
from fastapi import Depends, HTTPException, Header

SECRET_KEY = "campusgrid-ai-prototype-secret-key-v2"

ROLES = [
    "Principal / Admin",
    "Estate / Maintenance Engineer",
    "Faculty / Class Representative",
    "Pump Operator",
    "Green Club / NAAC Team",
]

ROLE_PERMISSIONS: Dict[str, List[str]] = {
    "Principal / Admin": [
        "view_dashboard", "view_energy", "calibrate_nilm", "view_classrooms",
        "qr_checkout", "manual_occupancy", "view_notifications", "acknowledge_alert",
        "verify_and_act", "request_shutdown", "view_forecasting", "view_solar_pumps",
        "acknowledge_pump_fault", "view_reports", "export_pdf", "manage_users", "manage_settings",
        "run_demo",
    ],
    "Estate / Maintenance Engineer": [
        "view_dashboard", "view_energy", "calibrate_nilm", "view_classrooms",
        "manual_occupancy", "view_notifications", "acknowledge_alert",
        "verify_and_act", "request_shutdown", "view_forecasting", "view_solar_pumps",
        "acknowledge_pump_fault", "view_reports", "run_demo",
    ],
    "Faculty / Class Representative": [
        "view_dashboard", "view_classrooms", "qr_checkout", "manual_occupancy",
        "view_notifications", "acknowledge_alert", "run_demo",
    ],
    "Pump Operator": [
        "view_dashboard", "view_notifications", "acknowledge_alert",
        "view_solar_pumps", "acknowledge_pump_fault", "view_forecasting", "run_demo",
    ],
    "Green Club / NAAC Team": [
        "view_dashboard", "view_energy", "view_forecasting", "view_solar_pumps",
        "view_reports", "export_pdf", "run_demo",
    ],
}


def hash_password(password: str) -> str:
    return hashlib.sha256(f"cg_{password}".encode("utf-8")).hexdigest()


def verify_password(password: str, password_hash: str) -> bool:
    return hmac.compare_digest(hash_password(password), password_hash)


def validate_strong_password(password: str) -> None:
    """Enforce >=8 chars with upper, lower, digit, and special character."""
    missing = []
    if len(password) < 8:
        missing.append("at least 8 characters")
    if not any(c.isupper() for c in password):
        missing.append("1 uppercase letter")
    if not any(c.islower() for c in password):
        missing.append("1 lowercase letter")
    if not any(c.isdigit() for c in password):
        missing.append("1 number")
    if not any(not c.isalnum() and not c.isspace() for c in password):
        missing.append("1 special character")
    if missing:
        raise HTTPException(
            status_code=400,
            detail="Password must contain " + ", ".join(missing) + ".",
        )


def create_token(user_id: int, email: str, role: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "role": role,
        "exp": int(time.time()) + 86400 * 7,
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8")).decode("utf-8")
    sig = hmac.new(SECRET_KEY.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def decode_token(token: str) -> Optional[dict]:
    try:
        raw, sig = token.split(".", 1)
        expected = hmac.new(SECRET_KEY.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        payload = json.loads(base64.urlsafe_b64decode(raw.encode("utf-8")).decode("utf-8"))
        if payload.get("exp", 0) < time.time():
            return None
        return payload
    except Exception:
        return None


def get_permissions_for_role(role: str) -> List[str]:
    return ROLE_PERMISSIONS.get(role, [])


def has_permission(role: str, permission: str) -> bool:
    return permission in ROLE_PERMISSIONS.get(role, [])


def require_auth(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization.replace("Bearer ", "", 1).strip()
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session token")
    return payload


def require_permission(permission: str):
    def dependency(user=Depends(require_auth)):
        if not has_permission(user["role"], permission):
            raise HTTPException(
                status_code=403,
                detail=f"Role '{user['role']}' lacks permission '{permission}'",
            )
        return user
    return dependency
