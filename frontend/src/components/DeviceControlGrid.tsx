import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Cpu,
  Droplets,
  Fan,
  Lightbulb,
  Power,
  ShieldCheck,
  Snowflake,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { CommandCenterPayload } from '../utils/pdfAudit';

interface DeviceControlGridProps {
  data: CommandCenterPayload;
  onRefresh: () => void;
}

export const DeviceControlGrid: React.FC<DeviceControlGridProps> = ({ data, onRefresh }) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [dispatchTimer, setDispatchTimer] = useState<{ room: string; sec: number } | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const controls = data.device_controls;
  const acRow = data.appliance_breakdown.find((b) => b.category === 'Air Conditioners');
  const fansRow = data.appliance_breakdown.find((b) => b.category === 'Fans & Lights');
  const labRow = data.appliance_breakdown.find((b) => b.category === 'Lab Equipment');
  const pumpRow = data.appliance_breakdown.find((b) => b.category === 'Water Pumps');

  // Live countdown when Dispatch Attender is clicked for LH-204
  useEffect(() => {
    if (!dispatchTimer) return;
    if (dispatchTimer.sec <= 0) {
      const targetRoom = dispatchTimer.room;
      setDispatchTimer(null);
      apiRequest<{ kw_reduced: number; cost_saved_inr: number }>('/api/controls/fans-mitigation', {
        method: 'POST',
        body: JSON.stringify({ room_number: targetRoom, mode: 'dispatch' }),
      }).then((res) => {
        setActionMsg(
          `Attender verified physical switch-off in ${targetRoom}: reduced ${res.kw_reduced} kW and saved ₹${res.cost_saved_inr}. Waste dropped to ₹0/hr.`
        );
        onRefresh();
      });
      return;
    }
    const timer = setTimeout(() => {
      setDispatchTimer((prev) => (prev ? { ...prev, sec: prev.sec - 1 } : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [dispatchTimer, onRefresh]);

  const handleFeeder = async (category: 'ac' | 'lights' | 'lab', nextOn: boolean) => {
    setBusyKey(category);
    setActionMsg(null);
    try {
      const res = await apiRequest<{ kw_reduced: number; cost_saved_inr: number }>('/api/controls/feeder', {
        method: 'POST',
        body: JSON.stringify({ category, state: nextOn ? 'ON' : 'OFF' }),
      });
      setActionMsg(
        nextOn
          ? `${category.toUpperCase()} feeder restored ON.`
          : `${category.toUpperCase()} feeder switched OFF [Simulated Relay] — reduced ${res.kw_reduced} kW.`
      );
      onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleFanCutoff = async () => {
    setBusyKey('fan_cutoff');
    setActionMsg(null);
    try {
      const res = await apiRequest<{ kw_reduced: number; cost_saved_inr: number }>('/api/controls/fans-mitigation', {
        method: 'POST',
        body: JSON.stringify({ room_number: 'LH-204', mode: 'cutoff' }),
      });
      setActionMsg(
        `Simulated relay cut off empty classroom fans/lights in LH-204 (-${res.kw_reduced} kW, saved ₹${res.cost_saved_inr}). Wasted ₹/hr dropped to ₹0.00.`
      );
      onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handlePumpMode = async (pumpId: 'sump_1' | 'borewell_2', mode: 'START' | 'STOP' | 'SOLAR-AUTO') => {
    setBusyKey(`${pumpId}_${mode}`);
    setActionMsg(null);
    try {
      await apiRequest('/api/controls/pump', {
        method: 'POST',
        body: JSON.stringify({ pump_id: pumpId, mode }),
      });
      setActionMsg(`${pumpId === 'sump_1' ? 'Sump Pump #1' : 'Borewell Pump #2'} switched to ${mode}.`);
      onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleProtectionToggle = async (field: 'dry_run_protection' | 'under_voltage_protection', nextVal: boolean) => {
    setBusyKey(field);
    try {
      await apiRequest('/api/controls/protection', {
        method: 'POST',
        body: JSON.stringify({ [field]: nextVal }),
      });
      onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const fansHasWaste = (fansRow?.wasted_kw || 0) > 0;
  const acHasWaste = (acRow?.wasted_kw || 0) > 0;

  return (
    <div className="space-y-3">
      {actionMsg ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {actionMsg}
        </div>
      ) : null}

      {dispatchTimer ? (
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-[#2563EB]">
          <Clock className="h-4 w-4 animate-spin" />
          Attender dispatched to {dispatchTimer.room} — verifying physical switch-off in {dispatchTimer.sec}s...
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Air Conditioners */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                  <Snowflake className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">Air Conditioners</h3>
                  <p className="text-[11px] font-medium text-slate-500">
                    {controls.ac_feeder_on ? '6 / 8 Units Active' : 'Feeder OFF (Simulated)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === 'ac'}
                onClick={() => handleFeeder('ac', !controls.ac_feeder_on)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  controls.ac_feeder_on
                    ? 'bg-[#2563EB] text-white hover:bg-blue-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                <Power className="h-3 w-3" />
                {controls.ac_feeder_on ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F4F7FB] p-3 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Live Load</div>
                <div className="font-mono-num font-extrabold text-[#0F172A]">{acRow?.live_kw.toFixed(2)} kW</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Today</div>
                <div className="font-mono-num font-bold text-slate-700">{acRow?.cumulative_kwh_today.toFixed(0)} kWh</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Burn</div>
                <div className="font-mono-num font-bold text-[#2563EB]">₹{acRow?.burn_rate_inr_hr.toFixed(1)}/hr</div>
              </div>
            </div>

            <div
              className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-semibold ${
                acHasWaste ? 'border border-red-200 bg-red-50 text-[#EF4444]' : 'bg-emerald-50 text-[#10B981]'
              }`}
            >
              {acHasWaste ? (
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Empty-Room Waste: ₹{acRow?.waste_rate_inr_hr.toFixed(2)}/hr
                </span>
              ) : (
                'Zero empty-room AC waste'
              )}
            </div>
          </div>

          <div className="mt-3 text-[10px] text-slate-400">
            Feeder relay control [Simulated] • Logged to Audit
          </div>
        </div>

        {/* Card 2: Ceiling Fans & Lights */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-[#F59E0B]">
                  <div className="flex items-center">
                    <Fan className="h-4 w-4" />
                    <Lightbulb className="h-4 w-4 -ml-1" />
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">Ceiling Fans &amp; Lights</h3>
                  <p className="text-[11px] font-medium text-slate-500">
                    {controls.lights_feeder_on ? '8 Classrooms Monitored' : 'Feeder OFF'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === 'lights'}
                onClick={() => handleFeeder('lights', !controls.lights_feeder_on)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  controls.lights_feeder_on
                    ? 'bg-[#F59E0B] text-white hover:bg-amber-600'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                <Power className="h-3 w-3" />
                {controls.lights_feeder_on ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F4F7FB] p-3 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Live Load</div>
                <div className="font-mono-num font-extrabold text-[#0F172A]">{fansRow?.live_kw.toFixed(2)} kW</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Today</div>
                <div className="font-mono-num font-bold text-slate-700">{fansRow?.cumulative_kwh_today.toFixed(0)} kWh</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Wasted</div>
                <div className={`font-mono-num font-extrabold ${fansHasWaste ? 'text-[#EF4444]' : 'text-[#10B981]'}`}>
                  ₹{fansRow?.waste_rate_inr_hr.toFixed(2)}/hr
                </div>
              </div>
            </div>

            <div
              className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-semibold ${
                fansHasWaste ? 'border border-red-200 bg-red-50 text-[#EF4444]' : 'bg-emerald-50 text-[#10B981]'
              }`}
            >
              {fansHasWaste ? fansRow?.waste_detail : 'Verified: ₹0.00/hr wasted in classrooms'}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyKey === 'fan_cutoff'}
              onClick={handleFanCutoff}
              className="rounded-xl bg-[#EF4444] px-2.5 py-2 text-[11px] font-bold text-white hover:bg-red-600 disabled:opacity-60"
            >
              Turn Fans OFF
            </button>
            <button
              type="button"
              disabled={Boolean(dispatchTimer)}
              onClick={() => setDispatchTimer({ room: 'LH-204', sec: 4 })}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#2563EB] bg-blue-50 px-2.5 py-2 text-[11px] font-bold text-[#2563EB] hover:bg-blue-100 disabled:opacity-60"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Dispatch Attender
            </button>
          </div>
        </div>

        {/* Card 3: Lab Equipment & PCs */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">Lab Equipment &amp; PCs</h3>
                  <p className="text-[11px] font-medium text-slate-500">
                    {controls.lab_feeder_on ? '2 Active Labs (LAB-101, 202)' : 'Lab Feeder OFF'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === 'lab'}
                onClick={() => handleFeeder('lab', !controls.lab_feeder_on)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  controls.lab_feeder_on
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                <Power className="h-3 w-3" />
                {controls.lab_feeder_on ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F4F7FB] p-3 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Live Load</div>
                <div className="font-mono-num font-extrabold text-[#0F172A]">{labRow?.live_kw.toFixed(2)} kW</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Today</div>
                <div className="font-mono-num font-bold text-slate-700">{labRow?.cumulative_kwh_today.toFixed(0)} kWh</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Burn</div>
                <div className="font-mono-num font-bold text-indigo-600">₹{labRow?.burn_rate_inr_hr.toFixed(1)}/hr</div>
              </div>
            </div>

            <div
              className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-semibold ${
                (labRow?.wasted_kw || 0) > 0
                  ? 'border border-red-200 bg-red-50 text-[#EF4444]'
                  : 'bg-emerald-50 text-[#10B981]'
              }`}
            >
              {(labRow?.wasted_kw || 0) > 0
                ? labRow?.waste_detail
                : 'Active lab loads match timetable schedule'}
            </div>
          </div>

          <div className="mt-3 text-[10px] text-slate-400">
            Oscilloscopes, benches &amp; workstations feeder
          </div>
        </div>

        {/* Card 4: Borewell & Sump Water Pumps + Auto-Controller */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#10B981]">
                  <Droplets className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">Borewell &amp; Sump Pumps</h3>
                  <p className="text-[11px] font-medium text-slate-500">
                    Virtual Tank: <b className="font-mono-num text-[#2563EB]">{data.pump_solar.virtual_tank_pct}%</b>
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#10B981] border border-emerald-200">
                <ShieldCheck className="h-3 w-3" />
                {controls.dry_run_protection ? 'Dry-Run Guard ON' : 'Guard OFF'}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#F4F7FB] p-2.5 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Pump Load</div>
                <div className="font-mono-num font-extrabold text-[#0F172A]">{pumpRow?.live_kw.toFixed(2)} kW</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Burn</div>
                <div className="font-mono-num font-bold text-[#10B981]">₹{pumpRow?.burn_rate_inr_hr.toFixed(1)}/hr</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Tank</div>
                <div className="font-mono-num font-bold text-[#2563EB]">{data.pump_solar.virtual_tank_pct}%</div>
              </div>
            </div>

            {/* Pump #1 & Pump #2 START / STOP / SOLAR-AUTO controls */}
            <div className="mt-3 space-y-2 text-[11px]">
              {[
                { id: 'sump_1' as const, label: 'Sump Pump #1', mode: controls.sump_pump_mode },
                { id: 'borewell_2' as const, label: 'Borewell #2', mode: controls.borewell_pump_mode },
              ].map((pmp) => (
                <div key={pmp.id} className="flex items-center justify-between gap-1 rounded-lg bg-[#F4F7FB] px-2 py-1.5">
                  <span className="font-bold text-[#0F172A]">{pmp.label}</span>
                  <div className="flex gap-1">
                    {(['START', 'STOP', 'SOLAR-AUTO'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handlePumpMode(pmp.id, m)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                          pmp.mode === m
                            ? m === 'STOP'
                              ? 'bg-[#EF4444] text-white'
                              : m === 'SOLAR-AUTO'
                              ? 'bg-[#F59E0B] text-white'
                              : 'bg-[#10B981] text-white'
                            : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-100'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Safety Toggles */}
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5 text-[10px] font-semibold text-slate-600">
            <label className="inline-flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={controls.dry_run_protection}
                onChange={(e) => handleProtectionToggle('dry_run_protection', e.target.checked)}
              />
              Auto Dry-Run Cutoff
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={controls.under_voltage_protection}
                onChange={(e) => handleProtectionToggle('under_voltage_protection', e.target.checked)}
              />
              Under-Voltage (&lt;200V)
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
