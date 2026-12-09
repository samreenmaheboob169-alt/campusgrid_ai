import React, { useEffect, useState } from 'react';
import { Calendar, CloudSun, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { useLanguage } from '../i18n/LanguageContext';

interface ForecastResponse {
  predictions: Array<{
    horizon_hour: number;
    hour_label: string;
    predicted_kwh: number;
    actual_kwh: number | null;
    weather_temp_c: number;
    day_type: string;
  }>;
  mape_pct: number;
  rmse_kwh: number;
  peak_hour: string;
  peak_kwh: number;
  total_24h_kwh: number;
}

export const ForecastingPage: React.FC = () => {
  const { t } = useLanguage();
  const [isWeekend, setIsWeekend] = useState(false);
  const [isHoliday, setIsHoliday] = useState(false);
  const [isExam, setIsExam] = useState(false);
  const [tempOffset, setTempOffset] = useState(0);
  const [data, setData] = useState<ForecastResponse | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({
      is_weekend: String(isWeekend),
      is_holiday: String(isHoliday),
      is_exam: String(isExam),
      temp_offset: String(tempOffset),
    });
    apiRequest<ForecastResponse>(`/api/forecasting?${params.toString()}`).then(setData);
  }, [isWeekend, isHoliday, isExam, tempOffset]);

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">{t('common.loading')}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">{t('forecasting.title')}</h1>
        <p className="text-xs text-slate-500">{t('forecasting.subtitle')}</p>
      </div>

      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('forecasting.mape')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-teal-700">{data.mape_pct}%</div>
          <div className="mt-1 text-[11px] text-slate-500">Target validation: 8–10%</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('forecasting.rmse')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900">{data.rmse_kwh} kWh</div>
          <div className="mt-1 text-[11px] text-slate-500">Backtested against 12h actuals</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('forecasting.peakHour')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-amber-600">{data.peak_hour}</div>
          <div className="mt-1 text-[11px] text-slate-500">Peak demand: {data.peak_kwh} kWh</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{t('forecasting.total24h')}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900">{data.total_24h_kwh} kWh</div>
          <div className="mt-1 text-[11px] text-slate-500">Campus next-24h projection</div>
        </div>
      </div>

      {/* Context Controls */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Calendar className="h-4 w-4 text-teal-600" /> Forecast Factors:
        </span>
        <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium">
          <input type="checkbox" checked={isWeekend} onChange={(e) => setIsWeekend(e.target.checked)} />
          Weekend
        </label>
        <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium">
          <input type="checkbox" checked={isHoliday} onChange={(e) => setIsHoliday(e.target.checked)} />
          Campus Holiday
        </label>
        <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium">
          <input type="checkbox" checked={isExam} onChange={(e) => setIsExam(e.target.checked)} />
          Exam Schedule
        </label>
        <div className="ml-auto flex items-center gap-2 text-xs">
          <CloudSun className="h-4 w-4 text-amber-500" />
          <span className="font-medium text-slate-600">Weather Temp Offset:</span>
          <select
            value={tempOffset}
            onChange={(e) => setTempOffset(Number(e.target.value))}
            className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
          >
            <option value={-3}>Cool (-3°C)</option>
            <option value={0}>Normal (0°C)</option>
            <option value={4}>Warm (+4°C)</option>
          </select>
        </div>
      </div>

      {/* Forecast Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900">
          <TrendingUp className="h-4 w-4 text-teal-600" />
          Predicted vs. Actual Hourly Demand (kWh)
        </h2>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.predictions}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="hour_label" tick={{ fontSize: 11 }} stroke="#64748b" />
              <YAxis tick={{ fontSize: 11 }} stroke="#64748b" unit=" kWh" />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="predicted_kwh" name="Predicted Demand (kWh)" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="actual_kwh" name="Actual Consumption (kWh)" stroke="#f59e0b" strokeWidth={2} strokeDasharray="4 4" connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
