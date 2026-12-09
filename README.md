# CampusGrid AI — Smart Campus Energy Intelligence Platform

> **Detect Waste. Alert People. Save Energy.**  
> Closed-loop campus energy management built from PRD v2.0 (PS1 – Appliance Energy Use from a Single Meter).

## Core Closed-Loop Workflow
`Detect → Notify → Verify → Act → Measure savings`

## Features Implemented
1. **Multilingual Welcome & Persistent Switcher (`EN | ಕನ್ನಡ | हिन्दी`)**: Language is explicitly chosen by the user and never inferred from job role. Includes optional browser Web Speech API voice alerts.
2. **Role-Based Access Control (5 Roles)**: Principal / Admin, Estate / Maintenance Engineer, Faculty / Class Representative, Pump Operator, and Green Club / NAAC Team.
3. **Single-Meter 4-Category NILM (`backend/ml/nilm.py`)**: `RandomForestRegressor` disaggregating total active power into Air Conditioners, Lights & Fans, Laboratory Equipment, and Water Pumps with sub-meter calibration and historical CSV ingestion.
4. **Multi-Signal Classroom Occupancy & Safety Rules (`backend/ml/occupancy.py`)**: Combines timetable, mmWave/PIR presence sensor, aggregate anonymous Wi-Fi counts (zero student GPS/MAC tracking), class-end QR checkout, and staff confirmation. Enforces the safety rule: missing or conflicting signals mark rooms as `Uncertain` rather than `Empty`.
5. **Multilingual Alert Lifecycle & Meter Verification (`backend/services/alert_engine.py`)**: Cooldown grouping, delivery logs, staff verification, optional simulated controller shutdown (only confirmed after controller signal), and post-action kWh / ₹ / CO2 savings verification.
6. **24-Hour Demand Forecasting (`backend/ml/forecasting.py`)**: `GradientBoostingRegressor` factoring weekday/weekend, holidays, exam schedules, and temperature with live MAPE & RMSE calculation.
7. **Solar Intelligence & Pump Diagnostics (`backend/ml/solar_scheduler.py`, `backend/ml/anomaly.py`)**: Solar vs. grid share, virtual tank estimate, pump dry-run detection (ON >10m at 30–50% underload with voltage-sag guard), and tariff-aware pumping windows.
8. **Green Audit PDF Export (`backend/services/pdf_report.py`)**: ReportLab PDF export disclosing the configurable `0.71 kg CO2/kWh` emissions factor, source, and applicable period.

## Quick Start

```powershell
# 1. Start the FastAPI backend + compiled React web app on port 8000
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000` in your browser.

### Optional Development Mode (Hot Reload)
```powershell
# Terminal 1 (Backend API)
python -m uvicorn backend.main:app --reload --port 8000

# Terminal 2 (Vite React Dev Server with /api proxy)
cd frontend
npm run dev
```

## Demo Accounts (Password: `demo123`)
- `principal@campusgrid.edu` — Principal / Admin (English)
- `estate@campusgrid.edu` — Estate / Maintenance Engineer (Kannada)
- `faculty@campusgrid.edu` — Faculty / Class Representative (Hindi)
- `pump@campusgrid.edu` — Pump Operator (Kannada)
- `greenclub@campusgrid.edu` — Green Club / NAAC Team (English)

> **Prototype Disclaimer**: Simulated sensor readings, simulated switching, and estimated savings are explicitly labeled throughout the UI and reports.
