import React, { useEffect, useState } from 'react';
import { Download, FileText, Leaf, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { generateAndDownloadAuditPdf } from '../utils/pdfAudit';
import { useAuth } from '../api/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { SimulatedBadge } from '../components/Badges';

interface ReportPayload {
  period: string;
  summary: {
    estimated_kwh_saved: number;
    verified_prototype_kwh: number;
    estimated_cost_saved_inr: number;
    verified_prototype_inr: number;
    estimated_co2_avoided_kg: number;
    verified_prototype_co2: number;
    solar_utilization_pct: number;
    projected_period_solar_kwh: number;
  };
  nilm_breakdown_kw: { ac_kw: number; lights_kw: number; lab_kw: number; pumps_kw: number };
  alert_stats: Array<{ status: string; count: number }>;
  verified_savings_log: Array<{
    saving_id: number;
    alert_id: number;
    building_name: string;
    room_number: string | null;
    detected_appliances: string;
    baseline_kw: number;
    post_action_kw: number;
    estimated_kwh: number;
    cost_saved_inr: number;
    co2_saved_kg: number;
    verified_at: string;
  }>;
  emissions_disclosure: {
    factor_kg_per_kwh: number;
    source: string;
    applicable_period: string;
  };
}

export const ReportsPage: React.FC = () => {
  const { t } = useLanguage();
  const { hasPermission } = useAuth();
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [data, setData] = useState<ReportPayload | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    apiRequest<ReportPayload>(`/api/reports?period=${period}`).then(setData);
  }, [period]);

  const handleExportPdf = async () => {
    setDownloading(true);
    try {
      await generateAndDownloadAuditPdf();
    } finally {
      setDownloading(false);
    }
  };

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">{t('common.loading')}</div>;
  }

  const nilmChart = [
    { name: 'ACs', kw: data.nilm_breakdown_kw.ac_kw },
    { name: 'Lights/Fans', kw: data.nilm_breakdown_kw.lights_kw },
    { name: 'Lab Equip', kw: data.nilm_breakdown_kw.lab_kw },
    { name: 'Water Pumps', kw: data.nilm_breakdown_kw.pumps_kw },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t('reports.title')}</h1>
          <p className="text-xs text-slate-500">{t('reports.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                  period === p ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {hasPermission('export_pdf') ? (
            <button
              type="button"
              disabled={downloading}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {t('reports.exportPdf')}
            </button>
          ) : null}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Est. Energy Saved ({period})</span>
            <SimulatedBadge label="ESTIMATED" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-emerald-700">
            {data.summary.estimated_kwh_saved} kWh
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Verified prototype runs: {data.summary.verified_prototype_kwh} kWh
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Est. Cost Saved ({period})</div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-slate-900">
            ₹{data.summary.estimated_cost_saved_inr}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Verified prototype runs: ₹{data.summary.verified_prototype_inr}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Est. CO2 Avoided</span>
            <Leaf className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-emerald-700">
            {data.summary.estimated_co2_avoided_kg} kg
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            At {data.emissions_disclosure.factor_kg_per_kwh} kg CO2/kWh
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Solar Utilization</div>
          <div className="font-mono-num mt-2 text-2xl font-extrabold text-amber-600">
            {data.summary.solar_utilization_pct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Est. Solar Yield: {data.summary.projected_period_solar_kwh} kWh
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Appliance Category Consumption (Mean kW)</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={nilmChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" kW" />
                <Tooltip />
                <Bar dataKey="kw" fill="#0f766e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Alert Resolution Breakdown</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.alert_stats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Verified Savings Log */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <FileText className="h-4 w-4 text-teal-600" />
          Verified Corrective Savings Audit Log
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                <th className="pb-2 font-semibold">Alert</th>
                <th className="pb-2 font-semibold">Location</th>
                <th className="pb-2 font-semibold">Appliances</th>
                <th className="pb-2 font-semibold">Baseline → Post</th>
                <th className="pb-2 font-semibold">Est. Saved</th>
                <th className="pb-2 font-semibold">Cost Saved</th>
                <th className="pb-2 font-semibold">CO2 Avoided</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.verified_savings_log.map((s) => (
                <tr key={s.saving_id}>
                  <td className="py-2.5 font-mono-num font-bold text-slate-700">#{s.alert_id}</td>
                  <td className="py-2.5 font-medium text-slate-900">{s.room_number || s.building_name}</td>
                  <td className="py-2.5 text-slate-600">{s.detected_appliances}</td>
                  <td className="py-2.5 font-mono-num">
                    {s.baseline_kw} → {s.post_action_kw} kW
                  </td>
                  <td className="py-2.5 font-mono-num font-bold text-emerald-700">{s.estimated_kwh} kWh</td>
                  <td className="py-2.5 font-mono-num">₹{s.cost_saved_inr}</td>
                  <td className="py-2.5 font-mono-num text-emerald-700">{s.co2_saved_kg} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Emissions Factor Disclosure (PRD 5.9) */}
      <div className="flex items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-teal-950">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
        <div>
          <div className="font-bold">{t('reports.emissionsDisclosure')}</div>
          <p className="mt-1">
            Configured Factor: <b>{data.emissions_disclosure.factor_kg_per_kwh} kg CO2 per kWh</b> • Source:{' '}
            {data.emissions_disclosure.source} • Applicable Period: {data.emissions_disclosure.applicable_period}.
          </p>
        </div>
      </div>
    </div>
  );
};
