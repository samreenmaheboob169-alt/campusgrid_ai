import io
import sqlite3
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_green_audit_pdf(conn: sqlite3.Connection, period_label: str = "Monthly") -> bytes:
    """Generate a real CampusGrid AI Green Audit PDF report using ReportLab."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, title="CampusGrid AI Green Audit Report")
    styles = getSampleStyleSheet()

    settings_rows = conn.execute("SELECT key, value FROM settings").fetchall()
    settings = {r["key"]: r["value"] for r in settings_rows}
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))
    co2_source = settings.get("co2_source", "CEA India Grid Emission Factor")
    co2_period = settings.get("co2_applicable_period", "FY 2025-26")
    tariff = float(settings.get("tariff_inr_per_kwh", "8.20"))

    savings = conn.execute(
        """SELECT COALESCE(SUM(estimated_kwh), 0) AS total_kwh,
                  COALESCE(SUM(cost_saved_inr), 0) AS total_inr,
                  COALESCE(SUM(co2_saved_kg), 0) AS total_co2,
                  COUNT(*) AS verified_count
           FROM energy_savings"""
    ).fetchone()

    nilm = conn.execute(
        """SELECT COALESCE(AVG(ac_w), 0) AS ac_w,
                  COALESCE(AVG(lights_w), 0) AS lights_w,
                  COALESCE(AVG(lab_w), 0) AS lab_w,
                  COALESCE(AVG(pumps_w), 0) AS pumps_w
           FROM nilm_readings"""
    ).fetchone()

    solar = conn.execute(
        """SELECT COALESCE(AVG(solar_generation_kw), 0) AS avg_solar_kw,
                  COALESCE(AVG(building_demand_kw), 0) AS avg_demand_kw,
                  COALESCE(AVG(solar_share_pct), 0) AS avg_share_pct
           FROM solar_readings"""
    ).fetchone()

    alert_counts = conn.execute(
        """SELECT status, COUNT(*) AS cnt FROM alerts GROUP BY status"""
    ).fetchall()

    story = []
    story.append(Paragraph("<b>CampusGrid AI — Green Audit &amp; Energy Savings Report</b>", styles["Title"]))
    story.append(Paragraph(f"Report Scope: {period_label} | Generated: {datetime.now().strftime('%Y-%m-%d %H:%M IST')}", styles["Normal"]))
    story.append(Spacer(1, 10))
    story.append(Paragraph(
        "<i>Notice: Prototype metrics include simulated meter/sensor readings, simulated appliance switching, and estimated savings labeled accordingly.</i>",
        styles["Italic"],
    ))
    story.append(Spacer(1, 14))

    story.append(Paragraph("<b>1. Executive Sustainability Summary (Verified Post-Action)</b>", styles["Heading2"]))
    summary_data = [
        ["Metric", "Value", "Notes"],
        ["Estimated Energy Saved", f"{savings['total_kwh']:.2f} kWh", f"Across {savings['verified_count']} verified interventions"],
        ["Estimated Cost Saved", f"INR {savings['total_inr']:.2f}", f"Tariff: INR {tariff:.2f}/kWh"],
        ["Estimated CO2 Avoided", f"{savings['total_co2']:.2f} kg CO2", f"Factor: {co2_factor:.2f} kg CO2/kWh"],
        ["Average Solar Coverage", f"{solar['avg_share_pct']:.1f}%", f"Avg Solar {solar['avg_solar_kw']:.2f} kW / Demand {solar['avg_demand_kw']:.2f} kW"],
    ]
    t1 = Table(summary_data, colWidths=[160, 120, 200])
    t1.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f766e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(t1)
    story.append(Spacer(1, 14))

    story.append(Paragraph("<b>2. Four-Category NILM Load Disaggregation (Mean Power)</b>", styles["Heading2"]))
    nilm_data = [
        ["Appliance Category", "Mean Power (W)", "Share (%)"],
    ]
    total_w = max(1.0, nilm["ac_w"] + nilm["lights_w"] + nilm["lab_w"] + nilm["pumps_w"])
    for label, val in [
        ("Air Conditioners", nilm["ac_w"]),
        ("Lights & Fans", nilm["lights_w"]),
        ("Laboratory Equipment", nilm["lab_w"]),
        ("Water Pumps", nilm["pumps_w"]),
    ]:
        nilm_data.append([label, f"{val:.1f} W", f"{(val / total_w) * 100:.1f}%"])
    t2 = Table(nilm_data, colWidths=[180, 150, 150])
    t2.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(t2)
    story.append(Spacer(1, 14))

    story.append(Paragraph("<b>3. Alert Resolution &amp; Safety Audit Summary</b>", styles["Heading2"]))
    alert_data = [["Alert Status", "Count"]] + [[r["status"], str(r["cnt"])] for r in alert_counts]
    t3 = Table(alert_data, colWidths=[240, 240])
    t3.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(t3)
    story.append(Spacer(1, 14))

    story.append(Paragraph("<b>4. Emissions Factor &amp; Methodology Disclosure</b>", styles["Heading2"]))
    story.append(Paragraph(
        f"Configurable Emissions Factor: <b>{co2_factor:.2f} kg CO2 per kWh</b>.<br/>"
        f"Source: {co2_source}.<br/>"
        f"Applicable Period: {co2_period}.<br/>"
        "Safety Compliance: All automated waste flags incorporate multi-signal occupancy verification "
        "(timetable, presence sensor, aggregate Wi-Fi count, QR checkout, and staff confirmation). "
        "No equipment shutdown is performed solely on zero Wi-Fi counts.",
        styles["Normal"],
    ))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
