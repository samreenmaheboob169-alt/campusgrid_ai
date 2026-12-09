import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Globe,
  Leaf,
  Lock,
  ShieldCheck,
  Sun,
  Zap,
} from 'lucide-react';
import { LANGUAGE_LABELS, LanguageCode, useLanguage } from '../i18n/LanguageContext';
import { useAuth } from '../api/AuthContext';
import { SimulatedBadge } from '../components/Badges';

export const WelcomePage: React.FC = () => {
  const { language, t } = useLanguage();
  const { user, updateLanguagePreference } = useAuth();

  const loopSteps = [
    { num: '01', title: t('welcome.stepDetect'), desc: t('welcome.stepDetectDesc'), icon: Activity, color: 'bg-sky-50 text-sky-700 border-sky-200' },
    { num: '02', title: t('welcome.stepNotify'), desc: t('welcome.stepNotifyDesc'), icon: Bell, color: 'bg-amber-50 text-amber-700 border-amber-200' },
    { num: '03', title: t('welcome.stepVerify'), desc: t('welcome.stepVerifyDesc'), icon: ShieldCheck, color: 'bg-teal-50 text-teal-700 border-teal-200' },
    { num: '04', title: t('welcome.stepAct'), desc: t('welcome.stepActDesc'), icon: Zap, color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    { num: '05', title: t('welcome.stepMeasure'), desc: t('welcome.stepMeasureDesc'), icon: Leaf, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ];

  const roles = [
    { role: 'Principal / Admin', scope: 'Campus energy, cost, active alerts, forecasts, reports, users & settings' },
    { role: 'Estate / Maintenance Engineer', scope: 'Assigned classroom alerts, equipment faults, verification & corrective action' },
    { role: 'Faculty / Class Representative', scope: 'Confirm occupancy & submit class-end QR checkout for assigned rooms' },
    { role: 'Pump Operator', scope: 'Dry-run pump fault alerts & solar/tariff-aware operating recommendations' },
    { role: 'Green Club / NAAC Team', scope: 'Energy savings, solar utilization, CO2 avoided & Green Audit PDF export' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-slate-900">{t('app.name')}</span>
              <p className="text-xs font-medium text-teal-700">{t('app.tagline')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SimulatedBadge />
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
              <Globe className="mx-1.5 h-4 w-4 text-slate-500" />
              {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateLanguagePreference(code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    language === code
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {LANGUAGE_LABELS[code].native}
                </button>
              ))}
            </div>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-700"
            >
              {user ? t('nav.dashboard') : t('welcome.getStarted')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-300">
              {t('welcome.heroEyebrow')}
            </div>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              {t('welcome.heroTitle')}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              {t('welcome.heroSubtitle')}
            </p>

            {/* Prominent Language Selection on Welcome Page (PRD Section 8) */}
            <div className="mt-7 rounded-2xl border border-slate-700/80 bg-slate-800/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
                    {t('welcome.selectLangPrompt')}
                  </div>
                  <div className="text-xs text-slate-400">{t('auth.languageNote')}</div>
                </div>
                <div className="flex gap-2">
                  {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => updateLanguagePreference(code)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        language === code
                          ? 'border-teal-400 bg-teal-500 text-slate-950'
                          : 'border-slate-600 bg-slate-900/60 text-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {LANGUAGE_LABELS[code].native}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to={user ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg hover:bg-teal-400"
              >
                {user ? t('nav.dashboard') : t('welcome.getStarted')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/70 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              >
                {t('welcome.exploreDemo')}
              </Link>
            </div>
          </div>

          {/* Right side summary telemetry card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-700/80 bg-slate-800/75 p-5 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between border-b border-slate-700 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
                  Single-Meter NILM + Occupancy Architecture
                </span>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  SIMULATED DEMO
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {[
                  { label: 'Air Conditioners (NILM)', val: '14.8 kW', pct: 52, bar: 'bg-sky-400' },
                  { label: 'Lights & Fans (NILM)', val: '4.9 kW', pct: 22, bar: 'bg-amber-400' },
                  { label: 'Laboratory Equipment (NILM)', val: '6.2 kW', pct: 26, bar: 'bg-indigo-400' },
                  { label: 'Water Pumps (NILM + Fault AI)', val: '2.3 kW', pct: 14, bar: 'bg-teal-400' },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="flex justify-between text-xs font-medium text-slate-200">
                      <span>{item.label}</span>
                      <span className="font-mono-num font-semibold">{item.val}</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-700">
                      <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${item.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-700 pt-4 text-xs">
                <div className="rounded-xl bg-slate-900/80 p-3">
                  <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                    <Sun className="h-4 w-4" /> Solar + Pump AI
                  </div>
                  <p className="mt-1 text-slate-400">Dry-run detection & solar-tariff windows</p>
                </div>
                <div className="rounded-xl bg-slate-900/80 p-3">
                  <div className="flex items-center gap-1.5 text-teal-400 font-semibold">
                    <Lock className="h-4 w-4" /> Safety & Privacy
                  </div>
                  <p className="mt-1 text-slate-400">Zero student GPS; staff verification first</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Closed-Loop Workflow Section */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">{t('welcome.loopTitle')}</h2>
            <p className="mt-1 text-sm text-slate-600">
              Detect → Notify → Verify → Act → Measure savings
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {loopSteps.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.num} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border ${s.color}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono-num text-xs font-bold text-slate-400">{s.num}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{s.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Role-Based Architecture */}
        <div className="mt-12 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-lg font-bold text-slate-900">Role-Based Access & Campus Personas</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {roles.map((r) => (
              <div key={r.role} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                  {r.role}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{r.scope}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
