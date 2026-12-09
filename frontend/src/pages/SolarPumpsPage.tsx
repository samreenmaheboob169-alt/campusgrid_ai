import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Droplets, Gauge, Sun } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { useAuth } from '../api/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';

interface SolarPumpData {
  solar_series: Array<{ hour_label: string; solar_kw: number; demand_kw: number; grid_kw: number }>;
  pumps: Array<{
    pump_id: number;
    pump_name: string;
    pump_power_kw: number;
    rated_power_kw: number;
    voltage_v: number;
    runtime_min: number;
    virtual_tank_pct: number;
    pump_status: string;
    anomaly_score: number;
  }>;
  schedule: {
    solar_generation_kw: number;
    building_demand_kw: number;
    solar_share_pct: number;
    grid_import_kw: number;
    solar_export_kw: number;
    virtual_tank_pct: number;
    tank_status: string;
    recommended_windows: Array<{
      window: string;
      priority: string;
      reason: string;
      estimated_cost_saved_inr: number;
      solar_utilization_pct: number;
    }>;
  };
  rules: { dry_run_min_minutes: number; dry_run_drop_pct: number; voltage_fluctuation_guard_v: number };
}

export const SolarPumpsPage: React.FC = () => {
  const { t } = useLanguage();
  const { hasPermission } = useAuth();
  const [data, setData] = useState<SolarPumpData | null>(null);
  const [ackNote, setAckNote] = useState('Checked suction valve and restored water inflow');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(() => {
    apiRequest<SolarPumpData>('/api/solar-pumps').then(setData);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAckFault = async (pumpName: string) => {
    await apiRequest('/api/solar-pumps/acknowledge', {
      method: 'POST',
      body: JSON.stringify({ pump_name: pumpName, maintenance_note: ackNote }),
    });
    setFeedback(`Fault acknowledged & maintenance logged for ${pumpName}.`);
    loadData();
  };

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">{t('common.loading')}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">{t('solar.title')}</h1>
        <p className="text-xs text-slate-500">{t('solar.subtitle')}</p>
      </div>

      {feedback ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      ) : null}

      {/* Solar + Virtual Tank Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Rooftop Solar Generation</span>
            <Sun className="h-4 w-4 text-amber-500" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-amber-600">
            {data.schedule.solar_generation_kw} kW
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Solar coverage: {data.schedule.solar_share_pct}%</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Grid Import vs Demand</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900">
            {data.schedule.grid_import_kw} kW
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Building demand: {data.schedule.building_demand_kw} kW
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t('solar.virtualTank')}</span>
            <Droplets className="h-4 w-4 text-sky-600" />
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-sky-700">
            {data.schedule.virtual_tank_pct}%
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-sky-500" style={{ width: `${data.schedule.virtual_tank_pct}%` }} />
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{data.schedule.tank_status}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Dry-Run Guard Rule</span>
            <Gauge className="h-4 w-4 text-teal-600" />
          </div>
          <div className="font-mono-num mt-1.5 text-sm font-bold text-slate-900">
            &gt;{data.rules.dry_run_min_minutes}m &amp; -{data.rules.dry_run_drop_pct}% load
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Voltage sag guard: ±{data.rules.voltage_fluctuation_guard_v}V
          </div>
        </div>
      </div>

      {/* Solar vs Demand Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-bold text-slate-900">Solar Generation vs. Total Campus Demand (24h)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.solar_series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="hour_label" tick={{ fontSize: 11 }} stroke="#64748b" />
              <YAxis tick={{ fontSize: 11 }} stroke="#64748b" unit=" kW" />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="demand_kw" name="Total Demand (kW)" stroke="#0f172a" fill="#e2e8f0" />
              <Area type="monotone" dataKey="solar_kw" name="Rooftop Solar (kW)" stroke="#d97706" fill="#fef3c7" />
              <Area type="monotone" dataKey="grid_kw" name="Grid Import (kW)" stroke="#0284c7" fill="#bae6fd" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Pump Diagnostics + Solar Operating Windows */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-6">
          <h2 className="text-sm font-bold text-slate-900">{t('solar.pumpFaultTitle')}</h2>
          {data.pumps.map((p) => {
            const isFault = p.pump_status === 'dry_run_suspected';
            const dropPct = (((p.rated_power_kw - p.pump_power_kw) / Math.max(p.rated_power_kw, 0.1)) * 100).toFixed(1);
            return (
              <div
                key={p.pump_id}
                className={`rounded-2xl border p-5 ${
                  isFault ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{p.pump_name}</h3>
                    <p className="text-xs text-slate-500">
                      Runtime: {p.runtime_min} min • Voltage: {p.voltage_v} V • Tank: {p.virtual_tank_pct}%
                    </p>
                  </div>
                  {isFault ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold text-white">
                      <AlertTriangle className="h-3.5 w-3.5" /> Dry-Run Suspected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Normal
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-white p-3 text-xs border border-slate-100">
                  <div>
                    <div className="text-[10px] text-slate-500">Actual Power</div>
                    <div className="font-mono-num font-bold text-slate-900">{p.pump_power_kw} kW</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Rated Load</div>
                    <div className="font-mono-num font-bold text-slate-900">{p.rated_power_kw} kW</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Deviation</div>
                    <div className={`font-mono-num font-bold ${isFault ? 'text-rose-600' : 'text-emerald-700'}`}>
                      -{dropPct}%
                    </div>
                  </div>
                </div>

                {isFault && hasPermission('acknowledge_pump_fault') ? (
                  <div className="mt-3 space-y-2 border-t border-rose-200 pt-3">
                    <input
                      type="text"
                      value={ackNote}
                      onChange={(e) => setAckNote(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAckFault(p.pump_name)}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      {t('solar.ackFault')}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="space-y-4 lg:col-span-6">
          <h2 className="text-sm font-bold text-slate-900">{t('solar.recommendations')}</h2>
          <div className="space-y-3">
            {data.schedule.recommended_windows.map((w) => (
              <div key={w.window} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{w.window}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      w.priority.includes('Avoid')
                        ? 'bg-rose-100 text-rose-800'
                        : w.priority.includes('Recommended')
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {w.priority}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{w.reason}</p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Solar Share: {w.solar_utilization_pct}%</span>
                  <span className="font-mono-num font-bold text-teal-700">
                    Est. Savings: ₹{w.estimated_cost_saved_inr}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
