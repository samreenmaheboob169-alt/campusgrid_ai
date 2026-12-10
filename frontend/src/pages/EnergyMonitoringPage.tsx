import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, Sliders, Upload, Zap } from 'lucide-react';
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

interface EnergyOverview {
  buildings: Array<{ building_id: number; building_name: string; meter_id: string }>;
  selected_building_id: number;
  latest_meter: {
    power_kw: number;
    reactive_kvar: number;
    voltage_v: number;
    power_factor: number;
    source: string;
    quality: string;
    freshness_sec: number;
    timestamp: string;
  };
  latest_nilm: {
    ac_w: number;
    lights_w: number;
    lab_w: number;
    pumps_w: number;
    confidence: number;
    f1_score: number;
    mae_w: number;
  };
  cumulative_kwh: { ac: number; lights: number; lab: number; pumps: number };
  history: Array<{
    timestamp: string;
    power_kw: number;
    ac_kw: number;
    lights_kw: number;
    lab_kw: number;
    pumps_kw: number;
  }>;
  calibrations: Array<{
    calibration_id: number;
    category: string;
    submeter_kw: number;
    nilm_estimated_kw: number;
    correction_factor: number;
    notes: string;
    created_at: string;
  }>;
  model_metrics: { algorithm: string; f1_score: number; mae_w: number };
}

const SAMPLE_CSV = `timestamp,power_kw,reactive_kvar,voltage_v,power_factor
2026-12-09T14:00:00,15.8,6.2,230.5,0.93
2026-12-09T15:00:00,17.2,6.8,229.8,0.92`;

export const EnergyMonitoringPage: React.FC = () => {
  const { t } = useLanguage();
  const { hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const [buildingId, setBuildingId] = useState<number>(() => {
    const param = Number(searchParams.get('building_id'));
    return param > 0 ? param : 1;
  });
  const [data, setData] = useState<EnergyOverview | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Simulated meter input state
  const [simPower, setSimPower] = useState('16.4');
  const [simReactive, setSimReactive] = useState('6.1');
  const [simVoltage, setSimVoltage] = useState('230.2');
  const [simPf, setSimPf] = useState('0.93');

  // Calibration state
  const [calCategory, setCalCategory] = useState('Air Conditioners');
  const [calSubmeter, setCalSubmeter] = useState('9.4');
  const [calNilm, setCalNilm] = useState('9.0');

  const loadData = useCallback(() => {
    apiRequest<EnergyOverview>(`/api/energy/overview?building_id=${buildingId}`).then(setData);
  }, [buildingId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ nilm: { ac_w: number; lights_w: number; lab_w: number; pumps_w: number } }>(
      '/api/energy/simulate',
      {
        method: 'POST',
        body: JSON.stringify({
          building_id: buildingId,
          power_kw: parseFloat(simPower),
          reactive_kvar: parseFloat(simReactive),
          voltage_v: parseFloat(simVoltage),
          power_factor: parseFloat(simPf),
        }),
      }
    );
    setFeedback(
      `Simulated reading ingested -> NILM: AC ${(res.nilm.ac_w / 1000).toFixed(2)} kW, Lights ${(res.nilm.lights_w / 1000).toFixed(2)} kW, Lab ${(res.nilm.lab_w / 1000).toFixed(2)} kW, Pumps ${(res.nilm.pumps_w / 1000).toFixed(2)} kW`
    );
    loadData();
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await apiRequest<{ rows_processed: number; filename: string }>('/api/energy/upload-csv', {
      method: 'POST',
      body: JSON.stringify({ building_id: buildingId, filename: file.name, csv_content: text }),
    });
    setFeedback(`Imported ${res.rows_processed} rows from ${res.filename} and disaggregated via NILM.`);
    loadData();
  };

  const handleSampleCsv = async () => {
    const res = await apiRequest<{ rows_processed: number }>('/api/energy/upload-csv', {
      method: 'POST',
      body: JSON.stringify({ building_id: buildingId, filename: 'sample_meter.csv', csv_content: SAMPLE_CSV }),
    });
    setFeedback(`Imported ${res.rows_processed} historical CSV readings.`);
    loadData();
  };

  const handleCalibrate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ correction_factor: number }>('/api/energy/calibrate', {
      method: 'POST',
      body: JSON.stringify({
        building_id: buildingId,
        category: calCategory,
        submeter_kw: parseFloat(calSubmeter),
        nilm_estimated_kw: parseFloat(calNilm),
        notes: 'Temporary sub-meter calibration',
      }),
    });
    setFeedback(`Calibration saved for ${calCategory}: correction factor ${res.correction_factor}x`);
    loadData();
  };

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">{t('common.loading')}</div>;
  }

  const m = data.latest_meter;
  const n = data.latest_nilm;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t('energy.title')}</h1>
          <p className="text-xs text-slate-500">{t('energy.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">{t('energy.selectBuilding')}:</label>
          <select
            value={buildingId}
            onChange={(e) => setBuildingId(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {data.buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_name} ({b.meter_id})
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {feedback}
        </div>
      ) : null}

      {/* Main Meter Telemetry Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('energy.activePower')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900">{m.power_kw} kW</div>
          <div className="mt-1 text-[11px] text-slate-500">Source: {m.source}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('energy.reactivePower')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900">{m.reactive_kvar} kVAR</div>
          <div className="mt-1 text-[11px] text-slate-500">Quality: {m.quality}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('energy.voltage')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900">{m.voltage_v} V</div>
          <div className="mt-1 text-[11px] text-slate-500">Nominal 230V ± 5%</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('energy.powerFactor')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900">{m.power_factor}</div>
          <div className="mt-1 text-[11px] text-slate-500">{t('energy.freshness')}: {m.freshness_sec}s</div>
        </div>
        <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
          <div className="text-xs font-semibold text-teal-800">{t('energy.modelMetrics')}</div>
          <div className="font-mono-num mt-1.5 text-xl font-extrabold text-teal-950">
            F1 {data.model_metrics.f1_score} • MAE {data.model_metrics.mae_w}W
          </div>
          <div className="mt-1 text-[11px] text-teal-700">Confidence: {(n.confidence * 100).toFixed(0)}%</div>
        </div>
      </div>

      {/* 4 Category NILM Breakdown Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Air Conditioners', w: n.ac_w, kwh: data.cumulative_kwh.ac, color: 'border-l-sky-500' },
          { label: 'Lights & Fans', w: n.lights_w, kwh: data.cumulative_kwh.lights, color: 'border-l-amber-500' },
          { label: 'Laboratory Equipment', w: n.lab_w, kwh: data.cumulative_kwh.lab, color: 'border-l-indigo-500' },
          { label: 'Water Pumps', w: n.pumps_w, kwh: data.cumulative_kwh.pumps, color: 'border-l-teal-600' },
        ].map((cat) => (
          <div key={cat.label} className={`rounded-2xl border border-slate-200 border-l-4 ${cat.color} bg-white p-4`}>
            <div className="text-xs font-semibold text-slate-600">{cat.label}</div>
            <div className="font-mono-num mt-1 text-xl font-extrabold text-slate-900">
              {cat.w.toFixed(0)} W
            </div>
            <div className="font-mono-num mt-1 text-xs text-slate-500">
              24h Cumulative: {cat.kwh} kWh
            </div>
          </div>
        ))}
      </div>

      {/* Stacked NILM Disaggregation Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900">
          <Activity className="h-4 w-4 text-teal-600" />
          24-Hour Disaggregated Load Profile (kW)
        </h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.history}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="timestamp" tick={{ fontSize: 11 }} stroke="#64748b" />
              <YAxis tick={{ fontSize: 11 }} stroke="#64748b" unit=" kW" />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="ac_kw" name="Air Conditioners" stackId="1" stroke="#0284c7" fill="#bae6fd" />
              <Area type="monotone" dataKey="lights_kw" name="Lights & Fans" stackId="1" stroke="#d97706" fill="#fde68a" />
              <Area type="monotone" dataKey="lab_kw" name="Lab Equipment" stackId="1" stroke="#4f46e5" fill="#c7d2fe" />
              <Area type="monotone" dataKey="pumps_kw" name="Water Pumps" stackId="1" stroke="#0d9488" fill="#99f6e4" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Ingestion & Calibration Tools */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Zap className="h-4 w-4 text-amber-500" />
            Simulated Meter & Historical CSV Ingestion
          </h3>
          <form onSubmit={handleSimulate} className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Active Power (kW)</label>
              <input value={simPower} onChange={(e) => setSimPower(e.target.value)} type="number" step="0.1" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Reactive Power (kVAR)</label>
              <input value={simReactive} onChange={(e) => setSimReactive(e.target.value)} type="number" step="0.1" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Voltage (V)</label>
              <input value={simVoltage} onChange={(e) => setSimVoltage(e.target.value)} type="number" step="0.1" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Power Factor</label>
              <input value={simPf} onChange={(e) => setSimPf(e.target.value)} type="number" step="0.01" max="1" min="0.5" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <button
              type="submit"
              className="col-span-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              {t('energy.simulateBtn')}
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <Upload className="h-3.5 w-3.5" />
              {t('energy.uploadCsvBtn')}
              <input type="file" accept=".csv" onChange={handleCsvFile} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleSampleCsv}
              className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              Load Sample Historical CSV
            </button>
          </div>
        </div>

        {/* Calibration Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-teal-600" />
            {t('energy.calibrateTitle')}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Align NILM predictions using temporary clamp-meter / sub-meter ground-truth measurements.
          </p>
          {hasPermission('calibrate_nilm') ? (
            <form onSubmit={handleCalibrate} className="mt-4 grid grid-cols-3 gap-3">
              <div className="col-span-3 sm:col-span-1">
                <label className="text-[11px] font-semibold text-slate-600">Category</label>
                <select value={calCategory} onChange={(e) => setCalCategory(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs">
                  <option>Air Conditioners</option>
                  <option>Lights & Fans</option>
                  <option>Lab Equipment</option>
                  <option>Water Pumps</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Sub-Meter (kW)</label>
                <input value={calSubmeter} onChange={(e) => setCalSubmeter(e.target.value)} type="number" step="0.1" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">NILM Est (kW)</label>
                <input value={calNilm} onChange={(e) => setCalNilm(e.target.value)} type="number" step="0.1" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <button
                type="submit"
                className="col-span-3 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
              >
                {t('energy.calibrateBtn')}
              </button>
            </form>
          ) : (
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              Only Admin or Estate Engineers can adjust NILM calibration factors.
            </div>
          )}

          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
            {data.calibrations.map((c) => (
              <div key={c.calibration_id} className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{c.category}</span>
                <span className="font-mono-num text-slate-500">
                  Sub {c.submeter_kw} / NILM {c.nilm_estimated_kw} → <b>{c.correction_factor}x</b>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
