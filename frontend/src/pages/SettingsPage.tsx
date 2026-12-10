import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Clock, Radio, Save, Sliders } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useLanguage } from '../i18n/LanguageContext';

interface SettingsPayload {
  settings: Record<string, string>;
  buildings: Array<{ building_id: number; building_name: string; code: string; floors: number; meter_id: string }>;
  rooms: Array<{ room_id: number; room_number: string; building_name: string; room_type: string; has_mmwave: number; has_controller: number }>;
  timetable: Array<{ timetable_id: number; room_number: string; day_of_week: string; start_time: string; end_time: string; course_name: string; class_status: string }>;
}

export const SettingsPage: React.FC = () => {
  const { t } = useLanguage();
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const [newBldgName, setNewBldgName] = useState('');
  const [newBldgCode, setNewBldgCode] = useState('');
  const [newMeterId, setNewMeterId] = useState('');

  const [newRoomBldg, setNewRoomBldg] = useState('1');
  const [newRoomNum, setNewRoomNum] = useState('');

  const loadSettings = useCallback(() => {
    apiRequest<SettingsPayload>('/api/settings').then((res) => {
      setData(res);
      setForm(res.settings);
    });
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ updates: form }),
    });
    setFeedback('System thresholds, CO2 factor, and channel preferences saved.');
    loadSettings();
  };

  const handleAddBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/settings/buildings', {
      method: 'POST',
      body: JSON.stringify({
        building_name: newBldgName,
        code: newBldgCode,
        floors: 3,
        meter_id: newMeterId,
      }),
    });
    setNewBldgName('');
    setNewBldgCode('');
    setNewMeterId('');
    setFeedback('Building smart meter added.');
    loadSettings();
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/settings/rooms', {
      method: 'POST',
      body: JSON.stringify({
        building_id: Number(newRoomBldg),
        room_number: newRoomNum,
        floor: 1,
        room_type: 'Lecture Hall',
      }),
    });
    setNewRoomNum('');
    setFeedback('Classroom added (initialized as Uncertain until verified).');
    loadSettings();
  };

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">{t('common.loading')}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">{t('settings.title')}</h1>
        <p className="text-xs text-slate-500">{t('settings.subtitle')}</p>
      </div>

      {feedback ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-teal-900">
          {feedback}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Thresholds & Channels */}
        <form onSubmit={handleSaveSettings} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-teal-600" />
            Detection Thresholds, Emissions Factor &amp; Channels
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { key: 'co2_factor_kg_per_kwh', label: 'CO2 Emissions Factor (kg/kWh)' },
              { key: 'tariff_inr_per_kwh', label: 'Standard Institutional Tariff (₹/kWh)' },
              { key: 'peak_tariff_inr_per_kwh', label: 'Peak Evening Tariff 6–10 PM (₹/kWh)' },
              { key: 'solar_tariff_inr_per_kwh', label: 'Rooftop Solar Offset Rate (₹/kWh)' },
              { key: 'co2_source', label: 'Emissions Factor Source' },
              { key: 'co2_applicable_period', label: 'Applicable Period' },
              { key: 'alert_cooldown_minutes', label: 'Alert Cooldown (minutes)' },
              { key: 'empty_confidence_threshold', label: 'Empty Room Confidence Threshold' },
              { key: 'pump_dry_run_min_minutes', label: 'Pump Dry-Run Min Duration (min)' },
              { key: 'pump_dry_run_drop_pct', label: 'Pump Dry-Run Power Drop (%)' },
              { key: 'voltage_fluctuation_guard_v', label: 'Voltage Fluctuation Guard (±V)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-[11px] font-semibold text-slate-600">{field.label}</label>
                <input
                  type="text"
                  value={form[field.key] || ''}
                  onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
            {[
              { key: 'web_push_enabled', label: 'Web Push Notifications' },
              { key: 'email_sms_enabled', label: 'Optional Email / SMS' },
              { key: 'voice_alerts_enabled', label: 'Multilingual Voice Alerts' },
            ].map((ch) => (
              <label key={ch.key} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={form[ch.key] === '1'}
                  onChange={(e) => setForm({ ...form, [ch.key]: e.target.checked ? '1' : '0' })}
                />
                {ch.label}
              </label>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Radio className="h-4 w-4 text-teal-600" />
              Integration Bridge: <b>{form.mqtt_broker_status || 'simulated_bridge_active'}</b>
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700">
              <Save className="h-3.5 w-3.5" />
              {t('common.save')}
            </button>
          </div>
        </form>

        {/* Buildings & Rooms Provisioning */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-teal-600" />
              Buildings &amp; Main Meters ({data.buildings.length})
            </h2>
            <div className="mt-3 space-y-2">
              {data.buildings.map((b) => (
                <div key={b.building_id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-800">{b.building_name}</span>
                  <span className="font-mono-num text-slate-500">{b.meter_id}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddBuilding} className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
              <input required placeholder="Building Name" value={newBldgName} onChange={(e) => setNewBldgName(e.target.value)} className="col-span-3 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
              <input required placeholder="Code (BLKC)" value={newBldgCode} onChange={(e) => setNewBldgCode(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
              <input required placeholder="Meter ID" value={newMeterId} onChange={(e) => setNewMeterId(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
              <button type="submit" className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white">
                Add Bldg
              </button>
            </form>

            <form onSubmit={handleAddRoom} className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
              <select value={newRoomBldg} onChange={(e) => setNewRoomBldg(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">
                {data.buildings.map((b) => (
                  <option key={b.building_id} value={b.building_id}>
                    {b.code}
                  </option>
                ))}
              </select>
              <input required placeholder="Room (LH-302)" value={newRoomNum} onChange={(e) => setNewRoomNum(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs" />
              <button type="submit" className="rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-bold text-white">
                Add Room
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <Clock className="h-4 w-4 text-teal-600" />
              Class Timetable Schedule
            </h2>
            <div className="max-h-56 space-y-2 overflow-y-auto">
              {data.timetable.map((tt) => (
                <div key={tt.timetable_id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-800">{tt.room_number} • {tt.course_name}</div>
                    <div className="text-[11px] text-slate-500">{tt.day_of_week} {tt.start_time}–{tt.end_time}</div>
                  </div>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200">
                    {tt.class_status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
