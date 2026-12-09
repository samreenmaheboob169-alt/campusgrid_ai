import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  Leaf,
  Play,
  Sun,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { useLanguage } from '../i18n/LanguageContext';
import { AlertStatusBadge, PriorityBadge } from '../components/Badges';

interface DashboardData {
  simulation_mode: string;
  kpis: {
    total_load_kw: number;
    hourly_cost_inr: number;
    active_alerts: number;
    solar_kw: number;
    solar_coverage_pct: number;
    co2_saved_kg: number;
    kwh_saved: number;
    cost_saved_inr: number;
    co2_factor: number;
  };
  nilm_snapshot: {
    ac_w: number;
    lights_w: number;
    lab_w: number;
    pumps_w: number;
    confidence: number;
  };
  buildings: Array<{
    building_id: number;
    building_name: string;
    code: string;
    meter_id: string;
    power_kw: number;
    voltage_v: number;
    power_factor: number;
    source: string;
    freshness_sec: number;
  }>;
  room_states: Record<string, number>;
  recent_alerts: Array<{
    alert_id: number;
    building_name: string;
    room_number: string | null;
    alert_type: string;
    priority: string;
    status: string;
    detected_appliances: string;
    est_waste_kw: number;
    assigned_name: string | null;
    created_at: string;
  }>;
  load_trend: Array<{ hour_label: string; total_kw: number }>;
}

export const DashboardPage: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [scenarioFeedback, setScenarioFeedback] = useState<string | null>(null);
  const [busyScenario, setBusyScenario] = useState<string | null>(null);

  const fetchSummary = useCallback(() => {
    apiRequest<DashboardData>('/api/dashboard/summary')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const runDemo = async (scenario: string) => {
    setBusyScenario(scenario);
    try {
      const res = await apiRequest<{ title: string; result: string; navigate_to?: string }>(
        '/api/demo/trigger',
        { method: 'POST', body: JSON.stringify({ scenario }) }
      );
      setScenarioFeedback(`${res.title} — ${res.result}`);
      fetchSummary();
      if (res.navigate_to && scenario === 'scenario_2') {
        setTimeout(() => navigate(res.navigate_to!), 700);
      }
    } finally {
      setBusyScenario(null);
    }
  };

  if (loading || !data) {
    return <div className="p-8 text-sm text-slate-500">{t('common.loading')}</div>;
  }

  const nilmBars = [
    { name: 'ACs', kw: Number((data.nilm_snapshot.ac_w / 1000).toFixed(2)), color: '#0284c7' },
    { name: 'Lights/Fans', kw: Number((data.nilm_snapshot.lights_w / 1000).toFixed(2)), color: '#d97706' },
    { name: 'Lab Equip', kw: Number((data.nilm_snapshot.lab_w / 1000).toFixed(2)), color: '#4f46e5' },
    { name: 'Water Pumps', kw: Number((data.nilm_snapshot.pumps_w / 1000).toFixed(2)), color: '#0d9488' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t('dashboard.title')}</h1>
          <p className="text-xs text-slate-500">
            Detect → Notify → Verify → Act → Measure Savings • Factor: {data.kpis.co2_factor} kg CO2/kWh
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/classrooms"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('nav.classrooms')} ({data.room_states.Empty || 0} Empty / {data.room_states.Uncertain || 0} Uncertain)
          </Link>
          <Link
            to="/notifications"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Bell className="h-3.5 w-3.5" />
            {t('nav.notifications')} ({data.kpis.active_alerts})
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t('dashboard.totalLoad')}</span>
            <Zap className="h-4 w-4 text-sky-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-slate-900">
            {data.kpis.total_load_kw} kW
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Across {data.buildings.length} building meters [Simulated]</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t('dashboard.hourlyCost')}</span>
            <span className="font-bold text-slate-400">₹</span>
          </div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-slate-900">
            ₹{data.kpis.hourly_cost_inr}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Saved so far: ₹{data.kpis.cost_saved_inr}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t('dashboard.activeAlerts')}</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-rose-600">
            {data.kpis.active_alerts}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Awaiting verification / resolution</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t('dashboard.solarCoverage')}</span>
            <Sun className="h-4 w-4 text-amber-500" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-amber-600">
            {data.kpis.solar_coverage_pct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{data.kpis.solar_kw} kW rooftop PV [Simulated]</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t('dashboard.co2Avoided')}</span>
            <Leaf className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-emerald-700">
            {data.kpis.co2_saved_kg} kg
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{data.kpis.kwh_saved} kWh verified saved</div>
        </div>
      </div>

      {/* Hackathon Demo Quick Triggers (Section 16) */}
      <div className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50/80 via-white to-sky-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">{t('dashboard.demoScenarios')}</h2>
            <p className="text-xs text-slate-600">
              Trigger live prototype scenarios with clearly labeled simulated readings and notifications.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'scenario_1', label: t('dashboard.scenario1') },
              { id: 'scenario_2', label: t('dashboard.scenario2') },
              { id: 'scenario_3', label: t('dashboard.scenario3') },
              { id: 'pump_fault', label: t('dashboard.scenarioPump') },
            ].map((sc) => (
              <button
                key={sc.id}
                type="button"
                disabled={busyScenario === sc.id}
                onClick={() => runDemo(sc.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 shadow-2xs hover:bg-teal-50 disabled:opacity-50"
              >
                <Play className="h-3 w-3 fill-teal-600 text-teal-600" />
                {sc.label}
              </button>
            ))}
          </div>
        </div>
        {scenarioFeedback ? (
          <div className="mt-3 rounded-xl border border-teal-200 bg-white px-3.5 py-2 text-xs font-medium text-teal-900">
            {scenarioFeedback}
          </div>
        ) : null}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">{t('dashboard.campusTrend')}</h2>
            <span className="text-[11px] font-medium text-slate-500">Total Campus Demand (kW)</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.load_trend}>
                <defs>
                  <linearGradient id="cgLoadGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour_label" tick={{ fontSize: 11 }} stroke="#64748b" />
                <YAxis tick={{ fontSize: 11 }} stroke="#64748b" unit=" kW" />
                <Tooltip />
                <Area type="monotone" dataKey="total_kw" stroke="#0f766e" strokeWidth={2.5} fill="url(#cgLoadGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">{t('dashboard.nilmBreakdown')}</h2>
            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
              Conf: {(data.nilm_snapshot.confidence * 100).toFixed(0)}%
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={nilmBars} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} stroke="#64748b" unit=" kW" />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} stroke="#334155" width={85} />
                <Tooltip />
                <Bar dataKey="kw" radius={[0, 6, 6, 0]}>
                  {nilmBars.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Building Meters & Recent Alerts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-teal-600" />
            {t('dashboard.buildingStatus')}
          </h2>
          <div className="space-y-3">
            {data.buildings.map((b) => (
              <div key={b.building_id} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{b.building_name}</div>
                    <div className="text-[11px] text-slate-500">
                      Meter: {b.meter_id} • {b.source} • {b.freshness_sec}s ago
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num text-sm font-extrabold text-slate-900">{b.power_kw} kW</div>
                    <div className="font-mono-num text-[11px] text-slate-500">
                      {b.voltage_v}V • PF {b.power_factor}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">{t('dashboard.recentAlerts')}</h2>
            <Link to="/notifications" className="text-xs font-semibold text-teal-700 hover:underline">
              View All →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                  <th className="pb-2 font-semibold">Location</th>
                  <th className="pb-2 font-semibold">Appliances / Fault</th>
                  <th className="pb-2 font-semibold">Priority</th>
                  <th className="pb-2 font-semibold">Status</th>
                  <th className="pb-2 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_alerts.map((a) => (
                  <tr key={a.alert_id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-2">
                      <div className="font-semibold text-slate-900">{a.room_number || a.building_name}</div>
                      <div className="text-[10px] text-slate-500">{a.assigned_name || 'Unassigned'}</div>
                    </td>
                    <td className="py-2.5 pr-2">
                      <div className="text-slate-700">{a.detected_appliances}</div>
                      <div className="font-mono-num text-[11px] text-rose-600">{a.est_waste_kw} kW</div>
                    </td>
                    <td className="py-2.5 pr-2">
                      <PriorityBadge priority={a.priority} />
                    </td>
                    <td className="py-2.5 pr-2">
                      <AlertStatusBadge status={a.status} />
                    </td>
                    <td className="py-2.5 text-right">
                      <Link
                        to={`/alerts/${a.alert_id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-teal-50 hover:text-teal-800"
                      >
                        Inspect <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
