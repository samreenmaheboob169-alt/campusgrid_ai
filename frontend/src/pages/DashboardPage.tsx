import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Cpu,
  Leaf,
  MapPin,
  QrCode,
  ShieldCheck,
  Sun,
  Wifi,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useLanguage } from '../i18n/LanguageContext';
import { CommandCenterPayload } from '../utils/pdfAudit';
import { DigitalSmartMeter } from '../components/DigitalSmartMeter';
import { DeviceControlGrid } from '../components/DeviceControlGrid';
import { SankeyEnergyFlow } from '../components/SankeyEnergyFlow';
import { ApplianceCostWasteTable } from '../components/ApplianceCostWasteTable';
import { VoiceAlertButton } from '../components/VoiceAlertButton';

export const DashboardPage: React.FC = () => {
  const { t } = useLanguage();
  const [data, setData] = useState<CommandCenterPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchCommandCenter = useCallback(() => {
    apiRequest<CommandCenterPayload>('/api/command-center')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchCommandCenter();
    const timer = setInterval(fetchCommandCenter, 10000);
    return () => clearInterval(timer);
  }, [fetchCommandCenter]);

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm font-semibold text-[#2563EB]">
        {t('common.loading')}
      </div>
    );
  }

  const solarSlots = [
    { time: '06:00–09:00', label: 'Morning Off-Peak', status: 'Grid Low Tariff', color: 'bg-blue-100 text-[#2563EB]' },
    { time: '11:30–13:30', label: 'Optimal Solar Pump Window', status: 'Recommended (100% PV)', color: 'bg-amber-100 text-[#D97706] ring-2 ring-[#F59E0B]' },
    { time: '14:00–17:00', label: 'Afternoon Solar Taper', status: 'Partial PV Share', color: 'bg-emerald-100 text-[#10B981]' },
    { time: '18:00–22:00', label: 'Peak Evening Tariff (₹9.50)', status: 'Avoid Heavy Pumps', color: 'bg-red-100 text-[#EF4444]' },
  ];

  return (
    <div className="space-y-6 text-[#0F172A]">
      {/* Bright Executive Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2563EB]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
            Smart Campus Daylight • Live Single-Meter NILM Command Center
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0F172A]">
            {t('dashboard.title')}
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/campus-map"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 shadow-2xs hover:bg-emerald-100"
          >
            <MapPin className="h-3.5 w-3.5 text-[#10B981]" />
            Live Campus Map
          </Link>
          <Link
            to="/classrooms"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-2xs hover:bg-slate-50"
          >
            <QrCode className="h-3.5 w-3.5 text-[#2563EB]" />
            Print Room QRs &amp; Occupancy
          </Link>
          <Link
            to="/notifications"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
          >
            Alert Queue ({data.kpis.active_alerts_count})
          </Link>
        </div>
      </div>

      {/* 1. Prominent Digital Smart Building Meter & Buzzer Overload Monitor */}
      <DigitalSmartMeter
        liveKw={data.meter_telemetry.live_kw}
        odometerKwh={data.meter_telemetry.odometer_kwh}
        gridVoltageV={data.meter_telemetry.grid_voltage_v}
        frequencyHz={data.meter_telemetry.frequency_hz}
        powerFactor={data.meter_telemetry.power_factor}
        solarInputKw={data.meter_telemetry.solar_input_kw}
        solarCoveragePct={data.meter_telemetry.solar_coverage_pct}
        safeLimitKw={data.meter_telemetry.safe_limit_kw}
      />

      {/* 2. Top 4 Daylight KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#2563EB] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Live Building Load</span>
            <Zap className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#0F172A]">
            {data.kpis.live_building_load_kw.toFixed(2)} kW
          </div>
          <div className="mt-1 font-mono-num text-[11px] text-slate-500">
            Today consumed: {data.kpis.total_kwh_today.toFixed(1)} kWh
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#F59E0B] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Rooftop Solar Savings</span>
            <Sun className="h-4 w-4 text-[#F59E0B]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#0F172A]">
            ₹{data.kpis.solar_saved_today_inr.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 font-mono-num text-[11px] font-semibold text-[#D97706]">
            {data.kpis.solar_coverage_pct.toFixed(1)}% coverage • {data.kpis.solar_kwh_today.toFixed(1)} kWh
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#EF4444] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Active Classroom &amp; Fault Alerts</span>
            <AlertTriangle className="h-4 w-4 text-[#EF4444]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#EF4444]">
            {data.kpis.active_alerts_count}
          </div>
          <div className="mt-1 truncate text-[11px] text-slate-600">
            {data.kpis.active_alert_rooms.length > 0
              ? `Active: ${data.kpis.active_alert_rooms.join(', ')}`
              : 'All rooms operating efficiently'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] border-t-4 border-t-[#10B981] bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>SDG 7 &amp; 13 Carbon Offset</span>
            <Leaf className="h-4 w-4 text-[#10B981]" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-[#10B981]">
            {data.kpis.sdg13_co2_saved_kg.toFixed(2)} kg CO₂
          </div>
          <div className="mt-1 font-mono-num text-[11px] text-slate-500">
            {data.kpis.sdg7_kwh_saved.toFixed(1)} kWh • ₹{data.kpis.sdg_cost_saved_inr.toFixed(2)} verified
          </div>
        </div>
      </div>

      {/* 3. Vibrant 4-Card Electricity-Consuming Devices Grid & Live Controls */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#0F172A]">
            Live Campus Electricity-Consuming Devices &amp; Controls
          </h2>
          <span className="text-xs text-slate-500">
            Direct feeder switches, LH-204 fan mitigation &amp; Pump House auto-controller
          </span>
        </div>
        <DeviceControlGrid data={data} onRefresh={fetchCommandCenter} />
      </div>

      {/* 4. Live Appliance Consumption, Cost & Wasted Cost (₹) Breakdown + Projections */}
      <ApplianceCostWasteTable data={data} />

      {/* 5. Interactive Sankey Flow + Live Classroom Waste Feed */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <SankeyEnergyFlow
            totalKw={data.totals.live_kw}
            solarKw={data.telemetry_pill.solar_kw}
            breakdown={data.appliance_breakdown}
          />
        </div>

        <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A]">Live Classroom Waste &amp; Alert Feed</h2>
              <p className="text-[11px] text-slate-500">Multilingual notifications &amp; staff verification queue</p>
            </div>
            <Link to="/notifications" className="text-xs font-bold text-[#2563EB] hover:underline">
              All Alerts →
            </Link>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto max-h-72 pr-1">
            {data.active_alerts.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-6 text-center text-xs font-medium text-emerald-700">
                No active waste alerts right now. All rooms verified.
              </div>
            ) : (
              data.active_alerts.map((al) => (
                <div
                  key={al.alert_id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3 transition hover:border-red-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
                        <span className="text-xs font-bold text-[#0F172A]">
                          {al.room_number || al.building_name}
                        </span>
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-[#EF4444]">
                          {al.priority}
                        </span>
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-[#2563EB]">
                          {al.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700">
                        {al.detected_appliances} •{' '}
                        <span className="font-mono-num font-bold text-[#EF4444]">{al.est_waste_kw} kW</span>
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        Assigned: {al.assigned_name || 'Estate Engineer'} ({(al.assigned_language || 'en').toUpperCase()})
                      </p>
                    </div>
                    <Link
                      to={`/alerts/${al.alert_id}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-700"
                    >
                      Verify <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                  <div className="mt-2">
                    <VoiceAlertButton
                      text={`Alert in ${al.room_number || al.building_name}: ${al.detected_appliances} running at ${al.est_waste_kw} kilowatts.`}
                      lang={(al.assigned_language as any) || 'en'}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 6. Rooftop Solar & Pump Schedule Timeline + Classroom QR Occupancy + AI Benchmarks */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Rooftop Solar & Pump Schedule Timeline */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
              <Sun className="h-4 w-4 text-[#F59E0B]" />
              Rooftop Solar &amp; Pump Schedule Timeline
            </h2>
            <Link to="/solar-pumps" className="text-[11px] font-bold text-[#2563EB] hover:underline">
              Full Schedule →
            </Link>
          </div>
          <div className="space-y-2">
            {solarSlots.map((slot) => (
              <div
                key={slot.time}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-mono-num font-bold text-[#0F172A]">{slot.time}</div>
                  <div className="text-[11px] text-slate-600">{slot.label}</div>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${slot.color}`}>
                  {slot.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Classroom QR Check-Out & Wi-Fi Occupancy Summary */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
              <Wifi className="h-4 w-4 text-[#10B981]" />
              Classroom QR &amp; Wi-Fi Summary
            </h2>
            <Link to="/classrooms" className="text-[11px] font-bold text-[#2563EB] hover:underline">
              Print QRs →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {data.occupancy_tracker.slice(0, 6).map((rm) => (
              <Link
                key={rm.room_id}
                to={`/checkout/${rm.room_id}`}
                className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] px-2.5 py-2 text-xs transition hover:border-[#2563EB]"
              >
                <div>
                  <div className="font-bold text-[#0F172A]">{rm.room_number}</div>
                  <div className="font-mono-num text-[10px] text-slate-500">
                    Wi-Fi: {rm.wifi_count ?? '-'} • {rm.qr_status}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    rm.occupancy_state === 'Occupied'
                      ? 'bg-emerald-100 text-[#10B981]'
                      : rm.occupancy_state === 'Empty'
                      ? 'bg-red-100 text-[#EF4444]'
                      : 'bg-amber-100 text-[#D97706]'
                  }`}
                >
                  {rm.occupancy_state}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* AI Validation Proof Badges */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm lg:col-span-3">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
            <Cpu className="h-4 w-4 text-[#2563EB]" />
            AI Model Accuracy
          </h2>
          <div className="mt-3 space-y-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#10B981]">
                <span>NILM Accuracy (F1-Score)</span>
                <ShieldCheck className="h-3.5 w-3.5" />
              </div>
              <div className="font-mono-num mt-1 text-xl font-extrabold text-[#0F172A]">
                {data.ai_benchmarks.nilm_accuracy_pct}%
              </div>
              <div className="text-[11px] text-slate-600">MAE: {data.ai_benchmarks.nilm_mae_w} W</div>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
              <div className="text-[11px] font-bold text-[#2563EB]">Next-Day Forecast (MAPE)</div>
              <div className="font-mono-num mt-1 text-xl font-extrabold text-[#0F172A]">
                {data.ai_benchmarks.forecast_mape_pct}%
              </div>
              <div className="text-[11px] text-slate-600">RMSE: {data.ai_benchmarks.forecast_rmse_kwh} kWh</div>
            </div>
          </div>
        </div>
      </div>

      {/* 7. Live Engineer Action & Audit Log ("Control Operations Log") */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A]">
              <ClipboardList className="h-4 w-4 text-[#2563EB]" />
              Control Operations Log
            </h2>
            <p className="text-xs text-slate-500">
              Audit trail of every relay switch, pump controller update, and attender dispatch (included in PDF Audit)
            </p>
          </div>
          <span className="rounded-full bg-[#F4F7FB] px-3 py-1 font-mono-num text-[11px] font-bold text-slate-600 border border-[#E2E8F0]">
            {data.control_operations_log.length} Recorded Events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-slate-500">
                <th className="pb-2.5 font-bold">Time</th>
                <th className="pb-2.5 font-bold">Engineer Name</th>
                <th className="pb-2.5 font-bold">Target Room / Circuit</th>
                <th className="pb-2.5 font-bold">Action</th>
                <th className="pb-2.5 font-bold">kW Reduced</th>
                <th className="pb-2.5 font-bold">₹ Saved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.control_operations_log.map((op) => (
                <tr key={op.op_id} className="hover:bg-[#F4F7FB]">
                  <td className="py-2.5 pr-3 font-mono-num text-slate-600">
                    {op.timestamp.replace('T', ' ')}
                  </td>
                  <td className="py-2.5 pr-3 font-bold text-[#0F172A]">{op.engineer_name}</td>
                  <td className="py-2.5 pr-3 font-medium text-slate-700">{op.target_circuit}</td>
                  <td className="py-2.5 pr-3 text-slate-700">{op.action}</td>
                  <td className="py-2.5 pr-3 font-mono-num font-bold text-[#2563EB]">
                    {op.kw_reduced > 0 ? `-${op.kw_reduced.toFixed(2)} kW` : '0.00 kW'}
                  </td>
                  <td className="py-2.5 font-mono-num font-bold text-[#10B981]">
                    {op.cost_saved_inr > 0 ? `₹${op.cost_saved_inr.toFixed(2)}` : '₹0.00'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
