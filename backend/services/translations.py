from typing import Dict


NOTIFICATION_TEMPLATES: Dict[str, Dict[str, Dict[str, str]]] = {
    "empty_room_waste": {
        "en": {
            "title": "Empty Classroom Energy Waste: {room}",
            "message": "{building} - Room {room} appears unoccupied while {appliances} remain ON ({kw:.2f} kW). Reason: {reason}. Please verify room occupancy and switch off unused appliances.",
        },
        "kn": {
            "title": "ಖಾಲಿ ತರಗತಿಯಲ್ಲಿ ವಿದ್ಯುತ್ ವ್ಯರ್ಥ: {room}",
            "message": "{building} - ಕೊಠಡಿ {room} ಖಾಲಿಯಾಗಿದೆ ಆದರೆ {appliances} ಇನ್ನೂ ಚಾಲನೆಯಲ್ಲಿವೆ ({kw:.2f} kW). ಕಾರಣ: {reason}. ದಯವಿಟ್ಟು ಕೊಠಡಿಯನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಅನಗತ್ಯ ಉಪಕರಣಗಳನ್ನು ಆಫ್ ಮಾಡಿ.",
        },
        "hi": {
            "title": "खाली कक्षा में बिजली की बर्बादी: {room}",
            "message": "{building} - कमरा {room} खाली प्रतीत होता है लेकिन {appliances} अभी भी चालू हैं ({kw:.2f} kW)। कारण: {reason}। कृपया कमरे की जांच करें और अनावश्यक उपकरण बंद करें।",
        },
    },
    "pump_dry_run": {
        "en": {
            "title": "Critical Pump Dry-Run Fault: {room}",
            "message": "{building} - {appliances} is drawing {kw:.2f} kW (30-50% below rated load) with stable voltage. Please inspect pump suction and water level immediately.",
        },
        "kn": {
            "title": "ಗಂಭೀರ ಪಂಪ್ ಡ್ರೈ-ರನ್ ದೋಷ: {room}",
            "message": "{building} - {appliances} ಸ್ಥಿರ ವೋಲ್ಟೇಜ್‌ನಲ್ಲಿ ರೇಟೆಡ್ ಶಕ್ತಿಗಿಂತ 30-50% ಕಡಿಮೆ ({kw:.2f} kW) ವಿದ್ಯುತ್ ಬಳಸುತ್ತಿದೆ. ದಯವಿಟ್ಟು ತಕ್ಷಣ ಪಂಪ್ ಮತ್ತು ನೀರಿನ ಮಟ್ಟವನ್ನು ಪರಿಶೀಲಿಸಿ.",
        },
        "hi": {
            "title": "गंभीर पंप ड्राई-रन दोष: {room}",
            "message": "{building} - {appliances} स्थिर वोल्टेज पर निर्धारित क्षमता से 30-50% कम ({kw:.2f} kW) बिजली ले रहा है। कृपया तुरंत पंप और पानी के स्तर की जांच करें।",
        },
    },
    "solar_pump_window": {
        "en": {
            "title": "Solar Pump Schedule Recommended: {room}",
            "message": "High rooftop solar generation detected ({kw:.2f} kW). Recommended pump window: 11:00 - 13:30 to maximize solar utilization and reduce grid cost.",
        },
        "kn": {
            "title": "ಸೌರಶಕ್ತಿ ಪಂಪ್ ವೇಳಾಪಟ್ಟಿ ಶಿಫಾರಸು: {room}",
            "message": "ಹೆಚ್ಚಿನ ಮೇಲ್ಛಾವಣಿ ಸೌರ ವಿದ್ಯುತ್ ಉತ್ಪಾದನೆ ({kw:.2f} kW) ಲಭ್ಯವಿದೆ. ವಿದ್ಯುತ್ ವೆಚ್ಚ ಉಳಿಸಲು 11:00 - 13:30 ಸಮಯದಲ್ಲಿ ಪಂಪ್ ಚಲಾಯಿಸಿ.",
        },
        "hi": {
            "title": "सोलर पंप शेड्यूल सुझाव: {room}",
            "message": "उच्च रूफटॉप सोलर उत्पादन ({kw:.2f} kW) उपलब्ध है। ग्रिड लागत बचाने के लिए 11:00 - 13:30 के बीच पंप चलाने की सिफारिश की जाती है।",
        },
    },
}


REASON_LABELS: Dict[str, Dict[str, str]] = {
    "empty_room_active_load": {
        "en": "Class ended / QR checkout recorded, presence clear, Wi-Fi = 0",
        "kn": "ತರಗತಿ ಮುಗಿದಿದೆ / QR ಚೆಕ್-ಔಟ್ ದಾಖಲಾಗಿದೆ, ಹಾಜರಾತಿ ಇಲ್ಲ, Wi-Fi = 0",
        "hi": "कक्षा समाप्त / QR चेकआउट दर्ज, उपस्थिति नहीं, Wi-Fi = 0",
    },
    "pump_dry_run_underload": {
        "en": "Pump ON > 10 min drawing 30-50% below rated signature",
        "kn": "ಪಂಪ್ 10 ನಿಮಿಷಕ್ಕಿಂತ ಹೆಚ್ಚು ಕಾಲ ರೇಟೆಡ್ ಶಕ್ತಿಗಿಂತ 30-50% ಕಡಿಮೆ ಬಳಸುತ್ತಿದೆ",
        "hi": "पंप 10 मिनट से अधिक समय तक निर्धारित लोड से 30-50% कम बिजली ले रहा है",
    },
    "solar_window_opportunity": {
        "en": "Peak solar surplus aligns with low tank reserve",
        "kn": "ಗರಿಷ್ಠ ಸೌರಶಕ್ತಿ ಮತ್ತು ಕಡಿಮೆ ಟ್ಯಾಂಕ್ ಮಟ್ಟ",
        "hi": "अधिकतम सोलर उत्पादन और कम टैंक स्तर",
    },
}


def format_notification(alert_type: str, lang: str, building: str, room: str, appliances: str, kw: float, reason_code: str) -> Dict[str, str]:
    safe_lang = lang if lang in ("en", "kn", "hi") else "en"
    tpl = NOTIFICATION_TEMPLATES.get(alert_type, NOTIFICATION_TEMPLATES["empty_room_waste"])[safe_lang]
    reason_text = REASON_LABELS.get(reason_code, REASON_LABELS["empty_room_active_load"])[safe_lang]
    return {
        "title": tpl["title"].format(room=room),
        "message": tpl["message"].format(
            building=building,
            room=room,
            appliances=appliances,
            kw=kw,
            reason=reason_text,
        ),
    }
