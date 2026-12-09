from typing import Dict, List, Optional


def estimate_room_occupancy(
    timetable_active: bool,
    sensor_status: str,
    wifi_count: Optional[int],
    qr_status: str,
    manual_override: str,
    empty_confidence_threshold: float = 0.72,
) -> Dict:
    """
    Multi-signal occupancy sensor fusion with strict safety rules:
    - Zero Wi-Fi devices, no motion, a timetable gap, or QR checkout ALONE cannot prove a room is empty.
    - Missing or conflicting evidence -> 'Uncertain' rather than 'Empty'.
    - Manual override 'Occupied' takes immediate safety precedence.
    """
    if manual_override == "Occupied":
        return {
            "occupancy_state": "Occupied",
            "confidence": 0.99,
            "reason": "Staff manual verification confirmed room is Occupied (safety override).",
            "signals_supporting_empty": 0,
            "signals_supporting_occupied": 1,
        }

    if manual_override == "Empty":
        return {
            "occupancy_state": "Empty",
            "confidence": 0.98,
            "reason": "Authorized staff physically verified room is Empty.",
            "signals_supporting_empty": 4,
            "signals_supporting_occupied": 0,
        }

    occupied_score = 0.0
    empty_score = 0.0
    occ_signals = 0
    empty_signals = 0
    evidence_notes: List[str] = []

    # 1. Timetable
    if timetable_active:
        occupied_score += 0.30
        occ_signals += 1
        evidence_notes.append("Timetable: class currently scheduled")
    else:
        empty_score += 0.22
        empty_signals += 1
        evidence_notes.append("Timetable: no active class")

    # 2. Presence sensor (mmWave / PIR)
    if sensor_status == "motion_detected":
        occupied_score += 0.42
        occ_signals += 1
        evidence_notes.append("Presence sensor: human presence detected")
    elif sensor_status == "no_presence":
        empty_score += 0.34
        empty_signals += 1
        evidence_notes.append("Presence sensor: no presence detected")
    elif sensor_status == "no_motion":
        # PIR no-motion is weaker than mmWave for still occupants
        empty_score += 0.16
        evidence_notes.append("Presence sensor: no motion (still occupant possible)")
    else:
        evidence_notes.append("Presence sensor: not installed / unavailable")

    # 3. Aggregate anonymous Wi-Fi count
    if wifi_count is not None:
        if wifi_count >= 3:
            occupied_score += 0.28
            occ_signals += 1
            evidence_notes.append(f"Aggregate Wi-Fi: {wifi_count} connected devices")
        elif wifi_count == 0:
            empty_score += 0.20
            empty_signals += 1
            evidence_notes.append("Aggregate Wi-Fi: 0 devices (cannot prove empty alone)")
        else:
            occupied_score += 0.14
            evidence_notes.append(f"Aggregate Wi-Fi: {wifi_count} devices (ambiguous)")
    else:
        evidence_notes.append("Aggregate Wi-Fi: unavailable")

    # 4. Class-end QR checkout
    if qr_status == "checked_out":
        empty_score += 0.26
        empty_signals += 1
        evidence_notes.append("QR checkout: faculty/class rep checked out")
    elif qr_status == "active":
        occupied_score += 0.20
        occ_signals += 1
        evidence_notes.append("QR status: active session")

    # Decision logic prioritizing minimizing false-empty rate
    if occ_signals >= 1 and occupied_score >= empty_score:
        conf = round(min(0.98, 0.55 + occupied_score * 0.45), 2)
        return {
            "occupancy_state": "Occupied",
            "confidence": conf,
            "reason": "; ".join(evidence_notes),
            "signals_supporting_empty": empty_signals,
            "signals_supporting_occupied": occ_signals,
        }

    # Safety rule: must have >= 2 independent empty signals, zero occupied signals, and meet threshold
    if occ_signals == 0 and empty_signals >= 3 and empty_score >= empty_confidence_threshold:
        conf = round(min(0.96, empty_score), 2)
        return {
            "occupancy_state": "Empty",
            "confidence": conf,
            "reason": "Multi-signal consensus indicates empty room: " + "; ".join(evidence_notes),
            "signals_supporting_empty": empty_signals,
            "signals_supporting_occupied": occ_signals,
        }

    # Conflicting or insufficient signals -> Uncertain
    conf = round(max(0.35, min(0.68, abs(empty_score - occupied_score) + 0.35)), 2)
    return {
        "occupancy_state": "Uncertain",
        "confidence": conf,
        "reason": "Safety rule applied (insufficient or conflicting signals -> marked Uncertain): " + "; ".join(evidence_notes),
        "signals_supporting_empty": empty_signals,
        "signals_supporting_occupied": occ_signals,
    }
