import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Cpu, Leaf, ShieldCheck, Zap } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../api/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { AlertStatusBadge, PriorityBadge, SafetyNoticeBox, SimulatedBadge } from '../components/Badges';
import { VoiceAlertButton } from '../components/VoiceAlertButton';

interface AlertDetailPayload {
  alert: {
    alert_id: number;
    building_name: string;
    room_number: string | null;
    floor: number | null;
    room_type: string | null;
    has_controller: number | null;
    alert_type: string;
    category: string;
    priority: string;
    status: string;
    detected_appliances: string;
    est_waste_kw: number;
    assigned_name: string | null;
    assigned_language: 'en' | 'kn' | 'hi' | null;
    evidence_snapshot: Record<string, any>;
    created_at: string;
    acknowledged_at: string | null;
    resolved_at: string | null;
  };
  notifications: Array<{
    notification_id: number;
    channel: string;
    language: 'en' | 'kn' | 'hi';
    title: string;
    message: string;
    delivery_status: string;
    created_at: string;
  }>;
  actions: Array<{
    action_id: number;
    actor_name: string;
    actor_role: string;
    room_state_verified: string;
    action_taken: string;
    notes: string;
    controller_requested: number;
    controller_confirmed: number;
    is_simulated: number;
    timestamp: string;
  }>;
  savings: {
    baseline_kw: number;
    post_action_kw: number;
    estimated_kwh: number;
    cost_saved_inr: number;
    co2_saved_kg: number;
    emissions_factor: number;
    verified_at: string;
  } | null;
}

export const AlertDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t } = useLanguage();
  const { hasPermission } = useAuth();
  const [data, setData] = useState<AlertDetailPayload | null>(null);
  const [roomState, setRoomState] = useState<'Empty' | 'Occupied' | 'Inspection Required'>('Empty');
  const [actionTaken, setActionTaken] = useState('Switched off unused ACs and classroom lights');
  const [notes, setNotes] = useState('');
  const [requestShutdown, setRequestShutdown] = useState(false);
  const [controllerConfirmed, setControllerConfirmed] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadDetail = useCallback(() => {
    if (!id) return;
    apiRequest<AlertDetailPayload>(`/api/alerts/${id}`).then(setData);
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSubmitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ alert_status: string; savings_verified: boolean; savings?: any }>(
        `/api/alerts/${id}/action`,
        {
          method: 'POST',
          body: JSON.stringify({
            room_state_verified: roomState,
            action_taken: actionTaken,
            notes,
            request_controller_shutdown: requestShutdown,
            controller_confirmed: requestShutdown ? controllerConfirmed : false,
          }),
        }
      );
      setSuccessMsg(
        res.savings_verified
          ? `Action verified! Alert marked ${res.alert_status} and meter savings computed (${res.savings.estimated_kwh} kWh / ₹${res.savings.cost_saved_inr}).`
          : `Status updated to ${res.alert_status}.`
      );
      loadDetail();
    } catch (err: any) {
      setError(err.message || 'Action submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">{t('common.loading')}</div>;
  }

  const a = data.alert;
  const loopSteps = [
    { label: 'Detect', done: true },
    { label: 'Notify', done: data.notifications.length > 0 },
    { label: 'Verify', done: Boolean(a.acknowledged_at) || data.actions.length > 0 },
    { label: 'Act', done: data.actions.length > 0 },
    { label: 'Measure Savings', done: Boolean(data.savings) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/notifications" className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold text-slate-900">
                Alert #{a.alert_id}: {a.room_number || a.building_name}
              </h1>
              <PriorityBadge priority={a.priority} />
              <AlertStatusBadge status={a.status} />
            </div>
            <p className="text-xs text-slate-500">
              {a.building_name} • {a.category} • Detected: {a.detected_appliances} ({a.est_waste_kw} kW)
            </p>
          </div>
        </div>
        {data.notifications[0] ? (
          <VoiceAlertButton
            text={`${data.notifications[0].title}. ${data.notifications[0].message}`}
            lang={data.notifications[0].language}
          />
        ) : null}
      </div>

      {/* Closed-loop Stepper */}
      <div className="grid grid-cols-5 gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        {loopSteps.map((s, idx) => (
          <div key={s.label} className="flex items-center gap-2">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                s.done ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-400'
              }`}
            >
              {s.done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
            </div>
            <span className={`text-xs font-semibold ${s.done ? 'text-slate-900' : 'text-slate-400'}`}>
              {s.label}
            </span>
          </div>
        ))}
      </div>

      <SafetyNoticeBox text={t('alertDetail.safetyNotice')} variant="amber" />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Evidence & Audit Log */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              {t('alertDetail.evidenceTitle')}
            </h2>
            <div className="space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs">
              {Object.entries(a.evidence_snapshot).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-slate-200/60 pb-1.5 last:border-0 last:pb-0">
                  <span className="font-semibold capitalize text-slate-600">{k.replace(/_/g, ' ')}</span>
                  <span className="text-right font-medium text-slate-900">{String(v)}</span>
                </div>
              ))}
            </div>
          </div>

          {data.savings ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                  <Leaf className="h-4 w-4 text-emerald-600" />
                  {t('alertDetail.savingsTitle')}
                </h2>
                <SimulatedBadge label="ESTIMATED SAVINGS" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-white p-3">
                  <div className="text-slate-500">Baseline → Post-Action</div>
                  <div className="font-mono-num mt-1 font-bold text-slate-900">
                    {data.savings.baseline_kw} kW → {data.savings.post_action_kw} kW
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <div className="text-slate-500">Energy Saved</div>
                  <div className="font-mono-num mt-1 font-bold text-emerald-700">
                    {data.savings.estimated_kwh} kWh
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <div className="text-slate-500">Cost Saved</div>
                  <div className="font-mono-num mt-1 font-bold text-slate-900">
                    ₹{data.savings.cost_saved_inr}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <div className="text-slate-500">CO2 Avoided ({data.savings.emissions_factor} kg/kWh)</div>
                  <div className="font-mono-num mt-1 font-bold text-emerald-700">
                    {data.savings.co2_saved_kg} kg CO2
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-bold text-slate-900">{t('alertDetail.auditLog')}</h2>
            {data.actions.length === 0 ? (
              <p className="text-xs text-slate-500">No corrective actions recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {data.actions.map((act) => (
                  <div key={act.action_id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{act.actor_name}</span>
                      <span className="text-[10px] text-slate-500">{act.timestamp.replace('T', ' ')}</span>
                    </div>
                    <div className="mt-1 font-medium text-teal-800">Verified: {act.room_state_verified}</div>
                    <div className="mt-0.5 text-slate-700">{act.action_taken}</div>
                    {act.notes ? <div className="mt-0.5 text-[11px] text-slate-500">{act.notes}</div> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Corrective Action Form */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Zap className="h-4 w-4 text-teal-600" />
                {t('alertDetail.verifyFormTitle')}
              </h2>
              <SimulatedBadge label={t('app.simulatedSwitchBadge')} />
            </div>

            {error ? (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
                {error}
              </div>
            ) : null}
            {successMsg ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
                {successMsg}
              </div>
            ) : null}

            {hasPermission('verify_and_act') ? (
              <form onSubmit={handleSubmitAction} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('alertDetail.roomStateLabel')}
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['Empty', 'Occupied', 'Inspection Required'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setRoomState(st)}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          roomState === st
                            ? 'border-teal-600 bg-teal-50 text-teal-900'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    {t('alertDetail.actionTakenLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={actionTaken}
                    onChange={(e) => setActionTaken(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Staff Notes</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional field verification remarks..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>

                {hasPermission('request_shutdown') && a.has_controller ? (
                  <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={requestShutdown}
                        onChange={(e) => setRequestShutdown(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600"
                      />
                      <Cpu className="h-4 w-4 text-teal-600" />
                      {t('alertDetail.requestShutdownLabel')}
                    </label>
                    {requestShutdown ? (
                      <label className="ml-6 flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={controllerConfirmed}
                          onChange={(e) => setControllerConfirmed(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-teal-600"
                        />
                        {t('alertDetail.confirmControllerLabel')}
                      </label>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500">
                    No remote controller installed or current role is limited to manual verification.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-teal-600 px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
                >
                  {t('alertDetail.submitAction')}
                </button>
              </form>
            ) : (
              <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
                Your current role has read-only access to alert verification actions. Sign in as Estate Engineer or Admin to submit corrective verification.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
