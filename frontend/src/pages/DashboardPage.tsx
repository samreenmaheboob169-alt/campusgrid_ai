import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Droplets,
  Leaf,
  QrCode,
  ShieldCheck,
  Sun,
  Wifi,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useLanguage } from '../i18n/LanguageContext';
import { CommandCenterPayload } from '../utils/pdfAudit';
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
      <div className="flex h-64 items-center justify-center text-sm text-cyan-300">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="space-y-6 text-slate-100">
      {/* Executive Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
            Live Building Telemetry • Single-Meter NILM Command Center
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">
            {t('dashboard.title')}
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/classrooms"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500/40 hover:bg-slate-800"
          >
            <QrCode className="h-3.5 w-3.5 text-cyan-400" />
            Print Room QRs &amp; Occupancy
          </Link>
          <Link
            to="/notifications"
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            Alert Queue ({data.kpis.active_alerts_count})
          </Link>
        </div>
      </div>

      {/* Top Row: 4 Glowing KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-cyan-500/30 bg-[#0B1120]/90 p-5 shadow-[0_0_24px_rgba(34,211,238,0.08)]">
          <div className="flex items-center justify-between text-xs font-semibold text-cyan-300">
            <span>Live Building Load</span>
            <Zap className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-white">
            {data.kpis.live_building_load_kw.toFixed(2)} <span className="text-base text-cyan-300">kW</span>
          </div>
          <div className="mt-1.5 font-mono-num text-xs text-slate-400">
            Today cumulative: {data.kpis.total_kwh_today.toFixed(1)} kWh
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-[#0B1120]/90 p-5 shadow-[0_0_24px_rgba(245,158,11,0.08)]">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
            <span>Rooftop Solar Coverage</span>
            <Sun className="h-4 w-4 text-amber-400" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-white">
            {data.kpis.solar_coverage_pct.toFixed(1)}
            <span className="text-base text-amber-300">%</span>
          </div>
          <div className="mt-1.5 font-mono-num text-xs text-emerald-300">
            Solar yield today: ₹{data.kpis.solar_saved_today_inr.toLocaleString('en-IN')} saved
          </div>
        </div>

        <div className="rounded-2xl border border-rose-500/35 bg-[#0B1120]/90 p-5 shadow-[0_0_24px_rgba(244,63,94,0.1)]">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-300">
            <span>Active Classroom &amp; Fault Alerts</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-rose-400">
            {data.kpis.active_alerts_count}
          </div>
          <div className="mt-1.5 truncate text-xs text-slate-300">
            {data.kpis.active_alert_rooms.length > 0
              ? `Rooms: ${data.kpis.active_alert_rooms.join(', ')}`
              : 'All rooms operating normally'}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-[#0B1120]/90 p-5 shadow-[0_0_24px_rgba(16,185,129,0.08)]">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-300">
            <span>SDG 13 Carbon Prevented</span>
            <Leaf className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-emerald-400">
            {data.kpis.sdg13_co2_saved_kg.toFixed(2)} <span className="text-base">kg CO₂</span>
          </div>
          <div className="mt-1.5 font-mono-num text-xs text-slate-400">
            SDG 7: {data.kpis.sdg7_kwh_saved.toFixed(1)} kWh • ₹{data.kpis.sdg_cost_saved_inr.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Center Split: Interactive Sankey Flow (Left) + Live Classroom Waste & Notification Feed (Right) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <SankeyEnergyFlow
            totalKw={data.totals.live_kw}
            solarKw={data.telemetry_pill.solar_kw}
            breakdown={data.appliance_breakdown}
          />
        </div>

        <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Live Classroom Waste &amp; Notification Feed</h2>
              <p className="text-[11px] text-slate-400">Closed-loop multi-signal alerts &amp; verification status</p>
            </div>
            <Link to="/notifications" className="text-xs font-semibold text-cyan-300 hover:underline">
              All Alerts →
            </Link>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto max-h-72 pr-1">
            {data.active_alerts.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
                No active waste alerts right now. All classrooms verified.
              </div>
            ) : (
              data.active_alerts.map((al) => (
                <div
                  key={al.alert_id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 transition hover:border-rose-500/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                        <span className="text-xs font-bold text-white">
                          {al.room_number || al.building_name}
                        </span>
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                          {al.priority}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                          {al.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">
                        {al.detected_appliances} •{' '}
                        <span className="font-mono-num font-bold text-rose-400">{al.est_waste_kw} kW</span>
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        Assigned: {al.assigned_name || 'Estate Engineer'} ({(al.assigned_language || 'en').toUpperCase()})
                      </p>
                    </div>
                    <Link
                      to={`/alerts/${al.alert_id}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25"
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

      {/* Live Appliance Consumption, Cost & Waste Estimator + Monthly/Annual Loss Projection */}
      <ApplianceCostWasteTable data={data} />

      {/* Bottom Row: Virtual Tank + Solar Scheduler | Wi-Fi + QR Occupancy | AI Proof Badges */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Virtual Water Tank + Solar Pump Scheduler */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Droplets className="h-4 w-4 text-cyan-400" />
              Virtual Tank &amp; Solar Pump Scheduler
            </h2>
            <Link to="/solar-pumps" className="text-[11px] font-semibold text-cyan-300 hover:underline">
              Details →
            </Link>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <div className="relative h-24 w-14 overflow-hidden rounded-xl border border-cyan-500/40 bg-slate-950">
              <div
                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-cyan-500 to-teal-400 transition-all"
                style={{ height: `${data.pump_solar.virtual_tank_pct}%` }}
              />
              <div className="relative z-10 flex h-full items-center justify-center font-mono-num text-xs font-extrabold text-white drop-shadow">
                {data.pump_solar.virtual_tank_pct}%
              </div>
            </div>
            <div className="flex-1 space-y-1.5 text-xs">
              <div className="font-semibold text-emerald-300">
                Optimal Solar Window: {data.pump_solar.optimal_window}
              </div>
              <div className="text-slate-300">{data.pump_solar.tank_status}</div>
              <div className="text-[11px] text-slate-400">
                Avoid 6:00 PM – 10:00 PM peak tariff (₹{data.tariff_engine.peak_evening_rate_inr.toFixed(2)}/kWh)
              </div>
            </div>
          </div>
        </div>

        {/* Ground-Floor Wi-Fi + QR Occupancy Tracker */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Wifi className="h-4 w-4 text-emerald-400" />
              Classroom Wi-Fi &amp; QR Occupancy Tracker
            </h2>
            <Link to="/classrooms" className="text-[11px] font-semibold text-cyan-300 hover:underline">
              QR Manager →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {data.occupancy_tracker.slice(0, 6).map((rm) => (
              <Link
                key={rm.room_id}
                to={`/checkout/${rm.room_id}`}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs transition hover:border-cyan-500/40"
              >
                <div>
                  <div className="font-bold text-white">{rm.room_number}</div>
                  <div className="font-mono-num text-[10px] text-slate-400">
                    Wi-Fi: {rm.wifi_count ?? '-'} • {rm.qr_status}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    rm.occupancy_state === 'Occupied'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : rm.occupancy_state === 'Empty'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {rm.occupancy_state}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* AI Accuracy & Forecast Proof Badges */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-lg lg:col-span-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Cpu className="h-4 w-4 text-indigo-400" />
            AI Validation Benchmarks
          </h2>
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
                <span>NILM Accuracy (F1-Score)</span>
                <ShieldCheck className="h-3.5 w-3.5" />
              </div>
              <div className="font-mono-num mt-1 text-xl font-extrabold text-white">
                {data.ai_benchmarks.nilm_accuracy_pct}%{' '}
                <span className="text-xs font-normal text-slate-400">(MAE {data.ai_benchmarks.nilm_mae_w} W)</span>
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/30 p-3">
              <div className="text-[11px] font-semibold text-cyan-300">Next-Day Forecast Error (MAPE)</div>
              <div className="font-mono-num mt-1 text-xl font-extrabold text-white">
                {data.ai_benchmarks.forecast_mape_pct}%{' '}
                <span className="text-xs font-normal text-slate-400">(RMSE {data.ai_benchmarks.forecast_rmse_kwh} kWh)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
