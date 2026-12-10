import io
import sqlite3
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from ml.forecasting import demand_forecaster
from ml.nilm import nilm_engine
from services.tariff_estimator import compute_tariff_and_waste_summary


def generate_green_audit_pdf(conn: sqlite3.Connection, period_label: str = "Monthly") -> bytes:
    """Generate CampusGrid_NAAC_Energy_Audit.pdf using ReportLab with full ToU tariff & waste table."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, title="CampusGrid NAAC Energy Audit Report")
    styles = getSampleStyleSheet()

    settings_rows = conn.execute("SELECT key, value FROM settings").fetchall()
    settings = {r["key"]: r["value"] for r in settings_rows}
    co2_factor = float(settings.get("co2_factor_kg_per_kwh", "0.71"))
    co2_source = settings.get("co2_source", "CEA India Grid Emission Factor")
    co2_period = settings.get("co2_applicable_period", "FY 2025-26")

    estimator = compute_tariff_and_waste_summary(conn, settings)
    savings = conn.execute(
        """SELECT COALESCE(SUM(estimated_kwh), 0) AS total_kwh,
                  COALESCE(SUM(cost_saved_inr), 0) AS total_inr,
                  COALESCE(SUM(co2_saved_kg), 0) AS total_co2,
                  COUNT(*) AS verified_count
           FROM energy_savings"""
    ).fetchone()

    forecast_eval = demand_forecaster.predict_24h(datetime.now())

    story = []
    story.append(Paragraph("<b>CampusGrid AI — NAAC &amp; Institutional Energy Audit Report</b>", styles["Title"]))
    story.append(
        Paragraph(
            f"Institution: CampusGrid Smart Engineering Campus | Audit Scope: {period_label} | Date: {datetime.now().strftime('%d %b %Y, %H:%M IST')}",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 12))

    story.append(Paragraph("<b>1. Executive Energy, Solar &amp; SDG Impact Summary</b>", styles["Heading2"]))
    summary_data = [
        ["Metric", "Value", "Benchmark / Basis"],
        ["Total Campus Consumption Today", f"{estimator['totals']['kwh_today']:.1f} kWh", f"Live Load: {estimator['totals']['live_kw']:.2f} kW"],
        ["Rooftop Solar Savings Today", f"INR {estimator['solar_metrics']['solar_saved_today_inr']:.2f}", f"Solar Yield: {estimator['solar_metrics']['solar_kwh_today']:.1f} kWh ({estimator['solar_metrics']['avg_solar_share_pct']:.1f}% avg coverage)"],
        ["SDG 7 Verified Energy Saved", f"{savings['total_kwh']:.2f} kWh", f"{savings['verified_count']} closed-loop actions (INR {savings['total_inr']:.2f})"],
        ["SDG 13 Carbon Offset (CO2 Saved)", f"{savings['total_co2']:.2f} kg CO2", f"Factor: {co2_factor:.2f} kg CO2/kWh ({co2_period})"],
        ["NILM Disaggregation Accuracy", f"F1-Score: {nilm_engine.f1_score:.3f} ({nilm_engine.f1_score*100:.1f}%)", f"MAE: {nilm_engine.mae_w:.1f} W"],
        ["Next-Day Demand Forecast Error", f"MAPE: {forecast_eval['mape_pct']:.2f}%", f"RMSE: {forecast_eval['rmse_kwh']:.2f} kWh"],
    ]
    t1 = Table(summary_data, colWidths=[175, 130, 175])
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

    story.append(Paragraph("<b>2. Appliance-Wise Consumption, Cost &amp; Waste Breakdown</b>", styles["Heading2"]))
    app_data = [["Appliance Category", "Live kW (%)", "Today kWh", "Burn INR/hr", "Cost Today (INR)", "Waste (kWh / INR)"]]
    for row in estimator["appliance_breakdown"]:
        app_data.append([
            row["category"],
            f"{row['live_kw']:.2f} kW ({row['share_pct']:.1f}%)",
            f"{row['cumulative_kwh_today']:.1f}",
            f"INR {row['burn_rate_inr_hr']:.2f}",
            f"INR {row['total_cost_today_inr']:.2f}",
            f"{row['wasted_kwh_today']:.1f} kWh / INR {row['wasted_inr_today']:.2f}",
        ])
    t2 = Table(app_data, colWidths=[105, 78, 58, 65, 78, 96])
    t2.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(t2)
    story.append(Spacer(1, 14))

    lp = estimator["loss_projection"]
    story.append(Paragraph("<b>3. Projected Waste Loss &amp; Methodology Disclosure</b>", styles["Heading2"]))
    story.append(Paragraph(
        f"Detected Daily Waste: <b>{lp['daily_waste_kwh']:.2f} kWh (INR {lp['daily_waste_inr']:.2f}, {lp['co2_wasted_today_kg']:.2f} kg CO2)</b>.<br/>"
        f"Projected Monthly Waste (26 operating days): <b>INR {lp['projected_monthly_waste_inr']:.2f}</b>.<br/>"
        f"Projected Annual Waste (300 operating days): <b>INR {lp['projected_annual_waste_inr']:.2f}</b> ({lp['projected_annual_co2_wasted_kg']:.1f} kg CO2/yr).<br/>"
        f"Tariff Engine: Standard INR {estimator['tariff_engine']['standard_rate_inr']:.2f}/kWh | Peak Evening (18:00-22:00) INR {estimator['tariff_engine']['peak_evening_rate_inr']:.2f}/kWh | Solar Offset INR {estimator['tariff_engine']['solar_offset_rate_inr']:.2f}/kWh.<br/>"
        f"Emissions Source: {co2_source} ({co2_period}).",
        styles["Normal"],
    ))
    story.append(Spacer(1, 12))

    ops = conn.execute(
        "SELECT timestamp, engineer_name, target_circuit, action, kw_reduced, cost_saved_inr FROM control_operations_log ORDER BY op_id DESC LIMIT 12"
    ).fetchall()
    if ops:
        story.append(Paragraph("<b>4. Engineer Control Operations Audit Log</b>", styles["Heading2"]))
        op_data = [["Time", "Engineer", "Target Room / Circuit", "Action", "kW Reduced", "INR Saved"]]
        for op in ops:
            op_data.append([
                op["timestamp"].replace("T", " "),
                op["engineer_name"],
                op["target_circuit"],
                op["action"],
                f"{op['kw_reduced']:.2f} kW",
                f"INR {op['cost_saved_inr']:.2f}",
            ])
        t3 = Table(op_data, colWidths=[82, 72, 95, 130, 50, 51])
        t3.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563eb")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ("PADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(t3)

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
