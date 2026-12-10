import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { apiRequest } from '../api/client';

export interface CommandCenterPayload {
  telemetry_pill: {
    grid_voltage_v: number;
    solar_kw: number;
    total_load_kw: number;
    tariff_period: string;
    active_grid_rate_inr: number;
  };
  kpis: {
    live_building_load_kw: number;
    total_kwh_today: number;
    solar_coverage_pct: number;
    solar_saved_today_inr: number;
    solar_kwh_today: number;
    active_alerts_count: number;
    active_alert_rooms: string[];
    sdg13_co2_saved_kg: number;
    sdg7_kwh_saved: number;
    sdg_cost_saved_inr: number;
    co2_factor: number;
  };
  tariff_engine: {
    standard_rate_inr: number;
    peak_evening_rate_inr: number;
    solar_offset_rate_inr: number;
    active_grid_rate_inr: number;
    effective_blended_rate_inr: number;
    tariff_period: string;
    is_peak_evening: boolean;
  };
  appliance_breakdown: Array<{
    category: string;
    color: string;
    live_kw: number;
    share_pct: number;
    cumulative_kwh_today: number;
    burn_rate_inr_hr: number;
    total_cost_today_inr: number;
    wasted_kw: number;
    wasted_kwh_today: number;
    wasted_inr_today: number;
    waste_rate_inr_hr: number;
    waste_detail: string;
  }>;
  totals: {
    live_kw: number;
    kwh_today: number;
    cost_today_inr: number;
    wasted_kwh_today: number;
    wasted_inr_today: number;
  };
  loss_projection: {
    daily_waste_kwh: number;
    daily_waste_inr: number;
    projected_monthly_waste_inr: number;
    projected_annual_waste_inr: number;
    co2_wasted_today_kg: number;
    projected_annual_co2_wasted_kg: number;
  };
  active_alerts: Array<any>;
  notifications_feed: Array<any>;
  pump_solar: {
    virtual_tank_pct: number;
    tank_status: string;
    optimal_window: string;
    windows: Array<any>;
    pumps: Array<any>;
  };
  occupancy_tracker: Array<{
    room_id: number;
    room_number: string;
    floor: number;
    room_type: string;
    building_name: string;
    occupancy_state: string;
    confidence: number;
    wifi_count: number | null;
    qr_status: string;
    est_power_w: number;
    appliances_on: string[];
  }>;
  ai_benchmarks: {
    nilm_f1_score: number;
    nilm_accuracy_pct: number;
    nilm_mae_w: number;
    forecast_mape_pct: number;
    forecast_rmse_kwh: number;
  };
}

export async function generateAndDownloadAuditPdf(existingData?: CommandCenterPayload): Promise<void> {
  const data = existingData || (await apiRequest<CommandCenterPayload>('/api/command-center'));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  // Header Banner
  doc.setFillColor(11, 17, 32);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(34, 211, 238);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('CampusGrid AI — NAAC Energy & Carbon Audit', 14, 15);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Campus Smart Engineering Institution | Single-Meter NILM & Energy Intelligence', 14, 22);
  doc.text(`Audit Generated: ${nowStr}   |   Emission Factor: ${data.kpis.co2_factor} kg CO2/kWh`, 14, 28);

  // Section 1: Executive KPIs
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Executive Energy, Solar & SDG Summary', 14, 44);

  autoTable(doc, {
    startY: 48,
    head: [['Audit Metric', 'Measured / Estimated Value', 'Benchmark & Details']],
    body: [
      [
        'Total Campus kWh Consumed (Today)',
        `${data.totals.kwh_today.toFixed(1)} kWh`,
        `Live Load: ${data.kpis.live_building_load_kw.toFixed(2)} kW | Grid Voltage: ${data.telemetry_pill.grid_voltage_v} V`,
      ],
      [
        'Rooftop Solar Savings (INR)',
        `INR ${data.kpis.solar_saved_today_inr.toFixed(2)}`,
        `Solar Yield: ${data.kpis.solar_kwh_today.toFixed(1)} kWh (${data.kpis.solar_coverage_pct.toFixed(1)}% live coverage)`,
      ],
      [
        'SDG 7 Clean Energy Verified Saved',
        `${data.kpis.sdg7_kwh_saved.toFixed(2)} kWh`,
        `Verified Financial Savings: INR ${data.kpis.sdg_cost_saved_inr.toFixed(2)}`,
      ],
      [
        'SDG 13 Carbon Offset (CO2 Saved)',
        `${data.kpis.sdg13_co2_saved_kg.toFixed(2)} kg CO2`,
        `CEA Grid Factor: ${data.kpis.co2_factor.toFixed(2)} kg CO2 per kWh`,
      ],
      [
        'NILM Disaggregation Accuracy',
        `F1-Score: ${data.ai_benchmarks.nilm_f1_score.toFixed(3)} (${data.ai_benchmarks.nilm_accuracy_pct.toFixed(1)}%)`,
        `Mean Absolute Error (MAE): ${data.ai_benchmarks.nilm_mae_w.toFixed(1)} W`,
      ],
      [
        'Next-Day Demand Forecast Error',
        `MAPE: ${data.ai_benchmarks.forecast_mape_pct.toFixed(2)}%`,
        `RMSE: ${data.ai_benchmarks.forecast_rmse_kwh.toFixed(2)} kWh`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 3 },
  });

  // Section 2: Appliance-Wise Power, Cost & Waste Breakdown
  const afterSummaryY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Appliance-Wise Consumption, Tariff Cost & Waste Breakdown', 14, afterSummaryY);

  autoTable(doc, {
    startY: afterSummaryY + 4,
    head: [['Category', 'Live kW (%)', 'Today kWh', 'Burn (INR/hr)', 'Cost Today', 'Wasted kWh / INR']],
    body: data.appliance_breakdown.map((row) => [
      row.category,
      `${row.live_kw.toFixed(2)} kW (${row.share_pct.toFixed(1)}%)`,
      `${row.cumulative_kwh_today.toFixed(1)} kWh`,
      `INR ${row.burn_rate_inr_hr.toFixed(2)}`,
      `INR ${row.total_cost_today_inr.toFixed(2)}`,
      `${row.wasted_kwh_today.toFixed(1)} kWh / INR ${row.wasted_inr_today.toFixed(2)}`,
    ]),
    foot: [
      [
        'Campus Total',
        `${data.totals.live_kw.toFixed(2)} kW (100%)`,
        `${data.totals.kwh_today.toFixed(1)} kWh`,
        '-',
        `INR ${data.totals.cost_today_inr.toFixed(2)}`,
        `${data.totals.wasted_kwh_today.toFixed(1)} kWh / INR ${data.totals.wasted_inr_today.toFixed(2)}`,
      ],
    ],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.8 },
  });

  // Section 3: Monthly & Annual Waste Projection + Tariff Basis
  const afterAppY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Monthly & Annual Loss Projection + Karnataka ToU Tariff Basis', 14, afterAppY);

  autoTable(doc, {
    startY: afterAppY + 4,
    head: [['Projection / Tariff Parameter', 'Value']],
    body: [
      ['Detected Waste Today', `${data.loss_projection.daily_waste_kwh.toFixed(2)} kWh | INR ${data.loss_projection.daily_waste_inr.toFixed(2)} | ${data.loss_projection.co2_wasted_today_kg.toFixed(2)} kg CO2`],
      ['Projected Monthly Waste (26 operating days)', `INR ${data.loss_projection.projected_monthly_waste_inr.toFixed(2)}`],
      ['Projected Annual Waste (300 operating days)', `INR ${data.loss_projection.projected_annual_waste_inr.toFixed(2)} (${data.loss_projection.projected_annual_co2_wasted_kg.toFixed(1)} kg CO2/yr)`],
      [
        'Karnataka Institutional ToU Tariffs',
        `Standard: INR ${data.tariff_engine.standard_rate_inr.toFixed(2)}/kWh | Peak Evening (6–10 PM): INR ${data.tariff_engine.peak_evening_rate_inr.toFixed(2)}/kWh | Rooftop Solar: INR ${data.tariff_engine.solar_offset_rate_inr.toFixed(2)}/kWh`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [180, 83, 9], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.2, cellPadding: 2.8 },
  });

  doc.save('CampusGrid_NAAC_Energy_Audit.pdf');
}
