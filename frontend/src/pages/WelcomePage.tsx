import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FileText,
  Globe,
  Languages,
  Leaf,
  RefreshCw,
  ShieldCheck,
  Sun,
  Zap,
} from 'lucide-react';
import { LANGUAGE_LABELS, LanguageCode, useLanguage } from '../i18n/LanguageContext';
import { useAuth } from '../api/AuthContext';

export const WelcomePage: React.FC = () => {
  const { language, t } = useLanguage();
  const { user, updateLanguagePreference } = useAuth();
  const [solutionsMenuOpen, setSolutionsMenuOpen] = useState(false);

  const loopSteps = [
    { num: '01', title: t('welcome.stepDetect'), desc: t('welcome.stepDetectDesc'), icon: Activity, color: 'bg-blue-50 text-[#2563EB] border-blue-200' },
    { num: '02', title: t('welcome.stepNotify'), desc: t('welcome.stepNotifyDesc'), icon: Bell, color: 'bg-amber-50 text-[#D97706] border-amber-200' },
    { num: '03', title: t('welcome.stepVerify'), desc: t('welcome.stepVerifyDesc'), icon: ShieldCheck, color: 'bg-emerald-50 text-[#10B981] border-emerald-200' },
    { num: '04', title: t('welcome.stepAct'), desc: t('welcome.stepActDesc'), icon: Zap, color: 'bg-indigo-50 text-indigo-600 border-indigo-200' },
    { num: '05', title: t('welcome.stepMeasure'), desc: t('welcome.stepMeasureDesc'), icon: Leaf, color: 'bg-teal-50 text-teal-700 border-teal-200' },
  ];

  const roles = [
    { role: 'Principal / Admin', scope: 'Campus energy, cost, active alerts, forecasts, reports, users & settings' },
    { role: 'Estate / Maintenance Engineer', scope: 'Assigned classroom alerts, equipment faults, verification & corrective action' },
    { role: 'Faculty / Class Representative', scope: 'Confirm occupancy & submit class-end QR checkout for assigned rooms' },
    { role: 'Pump Operator', scope: 'Dry-run pump fault alerts & solar/tariff-aware operating recommendations' },
    { role: 'Green Club / NAAC Team', scope: 'Energy savings, solar utilization, CO2 avoided & NAAC Green Audit PDF export' },
  ];

  const scrollTo = (id: string) => {
    setSolutionsMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#0F172A]">
      {/* Two-Tier Navigation Header matching Reference Layout */}
      <header className="sticky top-0 z-40 shadow-sm">
        {/* Upper White Header */}
        <div className="border-b border-[#E2E8F0] bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <Link to="/" className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-[#34D399] shadow-sm">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-tight text-[#0F172A]">{t('app.name')}</div>
                <p className="text-xs font-medium text-slate-500">{t('app.tagline')}</p>
              </div>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              {/* Language Switcher Pill */}
              <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-2xs">
                <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-500" />
                {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => updateLanguagePreference(code)}
                    className={`rounded-lg px-2 py-1 text-xs font-semibold transition ${
                      language === code
                        ? 'bg-[#1E293B] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {LANGUAGE_LABELS[code].native}
                  </button>
                ))}
              </div>

              <Link
                to={user ? '/dashboard' : '/login'}
                className="inline-flex items-center whitespace-nowrap rounded-xl bg-[#1E293B] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800"
              >
                {user ? t('nav.dashboard') : t('welcome.getStarted')}
              </Link>

              <Link
                to="/login?mode=register"
                className="inline-flex items-center whitespace-nowrap rounded-xl bg-[#34D399] px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-xs transition hover:bg-[#10B981]"
              >
                {t('welcome.exploreDemo')}
              </Link>
            </div>
          </div>
        </div>

        {/* Lower Deep Navy Sub-Navigation Bar */}
        <div className="border-b border-slate-800 bg-[#0D1829] text-slate-300">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-6 px-4 py-2.5 text-xs font-semibold sm:px-6">
            <div className="relative">
              <button
                type="button"
                onClick={() => setSolutionsMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-white transition hover:text-[#34D399]"
              >
                Solutions <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {solutionsMenuOpen ? (
                <div className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-700 bg-[#0F1D32] p-2 shadow-xl">
                  <button type="button" onClick={() => scrollTo('solutions')} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800">
                    Campus Role Dashboards
                  </button>
                  <button type="button" onClick={() => scrollTo('hardware')} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800">
                    Single-Meter NILM Engine
                  </button>
                  <button type="button" onClick={() => scrollTo('analytics')} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-800">
                    Solar &amp; Tariff Optimization
                  </button>
                </div>
              ) : null}
            </div>
            <button type="button" onClick={() => scrollTo('how-it-works')} className="transition hover:text-white">
              How It Works
            </button>
            <button type="button" onClick={() => scrollTo('hardware')} className="transition hover:text-white">
              Hardware &amp; Meters
            </button>
            <button type="button" onClick={() => scrollTo('analytics')} className="transition hover:text-white">
              Analytics
            </button>
            <button type="button" onClick={() => scrollTo('case-studies')} className="transition hover:text-white">
              Case Studies
            </button>
            <button type="button" onClick={() => scrollTo('documentation')} className="transition hover:text-white">
              Documentation
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section: Deep Rich Navy-Teal Backdrop Matching Reference */}
      <section
        className="relative overflow-hidden border-b border-slate-800 text-white"
        style={{
          background: 'radial-gradient(circle at 75% 45%, #0e3a42 0%, #0b1a2b 52%, #091321 100%)',
        }}
      >
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 md:grid-cols-12 lg:py-16">
          {/* Left Copy Column */}
          <div className="md:col-span-6">
            <h1 className="text-3xl font-extrabold leading-[1.12] tracking-tight text-white lg:text-5xl">
              {t('welcome.heroTitle')}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 lg:text-base">
              {t('welcome.heroSubtitle')}
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 rounded-xl bg-[#34D399] px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-[#10B981] lg:text-sm"
              >
                {user ? `Go to ${t('nav.dashboard')}` : t('welcome.heroCta')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => scrollTo('hardware')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-[#0E1E32]/80 px-4 py-3 text-xs font-semibold text-slate-100 transition hover:border-slate-400 hover:bg-slate-800 lg:text-sm"
              >
                {t('welcome.exploreArch')}
              </button>
            </div>

            {/* Architecture Pill + Language Selector Note */}
            <div className="mt-8 space-y-3.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-[#0F2034]/90 px-3.5 py-1.5 text-[11px] font-bold tracking-wider text-slate-200">
                <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                SINGLE-METER NILM + OCCUPANCY ARCHITECTURE
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="flex items-start gap-2.5">
                  <Languages className="mt-0.5 h-5 w-5 text-[#60A5FA]" />
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                      {t('welcome.selectLangPrompt')}
                    </div>
                    <div className="text-xs text-slate-400">{t('auth.languageNote')}</div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => updateLanguagePreference(code)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        language === code
                          ? 'border-[#34D399] bg-[#34D399] text-slate-950'
                          : 'border-slate-700 bg-[#0E1D30] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {LANGUAGE_LABELS[code].native}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Isometric Smart Meter Illustration + Crisp Floating Glass Telemetry Cards */}
          <div className="relative md:col-span-6">
            <div className="relative mx-auto max-w-[580px]">
              {/* Isometric 3D Smart Meter Base Graphic */}
              <div className="relative overflow-hidden rounded-2xl">
                <img
                  src="/hero-isometric-meter.jpg"
                  alt="CampusGrid AI Single Building Smart Meter Architecture"
                  className="h-auto w-full object-cover opacity-95"
                  style={{
                    maskImage: 'radial-gradient(ellipse at center, black 62%, transparent 98%)',
                    WebkitMaskImage: 'radial-gradient(ellipse at center, black 62%, transparent 98%)',
                  }}
                />
              </div>

              {/* Floating Card 1: Top-Left Real-time Power (kW) */}
              <div className="hidden sm:block absolute left-2 top-3 w-44 rounded-xl border border-slate-600/70 bg-[#0F1E32]/90 p-3 shadow-2xl backdrop-blur-md">
                <div className="text-[11px] font-bold text-slate-200">Real-time Power (kW)</div>
                <svg viewBox="0 0 140 44" className="mt-1.5 h-10 w-full">
                  <polyline
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="2"
                    points="2,34 18,22 34,26 52,14 70,22 88,10 108,18 124,8 138,14"
                  />
                  <polyline
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="1.8"
                    points="2,38 22,30 42,33 64,24 84,28 104,19 124,22 138,18"
                  />
                </svg>
                <div className="mt-1 flex justify-between font-mono-num text-[9px] text-slate-400">
                  <span>0 kW</span>
                  <span>15 kW</span>
                  <span>20 kW</span>
                </div>
              </div>

              {/* Floating Card 2: Top-Right Closed-Loop Automation Active */}
              <div className="hidden sm:block absolute right-2 top-3 w-52 rounded-xl border border-emerald-500/40 bg-[#0F1E32]/90 p-3 shadow-2xl backdrop-blur-md">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" style={{ animationDuration: '6s' }} />
                  Closed-Loop Automation Active
                </div>
                <svg viewBox="0 0 170 36" className="mt-2 h-8 w-full">
                  <path
                    d="M2,18 L24,18 L32,6 L42,30 L52,12 L62,24 L74,18 L96,18 L106,4 L118,32 L130,10 L140,22 L152,18 L168,18"
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {/* Floating Card 3: Bottom-Left NILM Load Breakdown */}
              <div className="hidden sm:block absolute bottom-3 left-2 w-52 rounded-xl border border-slate-600/70 bg-[#0F1E32]/92 p-3 shadow-2xl backdrop-blur-md">
                <div className="mb-2 text-[11px] font-bold text-white">NILM Load Breakdown</div>
                <div className="space-y-1.5 text-[10px] font-semibold">
                  <div className="rounded bg-blue-500/25 px-2 py-1 text-blue-200 border-l-2 border-blue-400">
                    Ceiling Fans &amp; HVAC: 48%
                  </div>
                  <div className="rounded bg-emerald-500/25 px-2 py-1 text-emerald-200 border-l-2 border-emerald-400">
                    Sump Pump #1: Active Solar
                  </div>
                  <div className="rounded bg-teal-500/25 px-2 py-1 text-teal-200 border-l-2 border-teal-400">
                    Estimated Savings: 28%
                  </div>
                </div>
              </div>

              {/* Floating Card 4: Bottom-Right Meter Radial Gauge */}
              <div className="hidden sm:flex absolute bottom-3 right-2 flex-col items-center rounded-xl border border-cyan-500/40 bg-[#0F1E32]/92 px-4 py-3 shadow-2xl backdrop-blur-md">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Meter</div>
                <div className="relative mt-1 flex h-16 w-16 items-center justify-center rounded-full border-4 border-cyan-400/80 bg-slate-950/60">
                  <div className="text-center">
                    <div className="font-mono-num text-xs font-extrabold text-white">342.8</div>
                    <div className="text-[9px] text-cyan-300">kWh</div>
                  </div>
                </div>
                <div className="mt-1.5 font-mono-num text-[10px] font-semibold text-emerald-300">
                  Active Demand: 14.2 kW
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section: How It Works (Closed-Loop Workflow) */}
      <section id="how-it-works" className="scroll-mt-28 mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB]">
              How It Works
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-[#0F172A]">{t('welcome.loopTitle')}</h2>
            <p className="mt-1 text-sm text-slate-600">
              Detect → Notify → Verify → Act → Measure savings
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {loopSteps.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.num} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border ${s.color}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono-num text-xs font-bold text-slate-400">{s.num}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-[#0F172A]">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{s.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Solutions: Campus Stakeholders */}
        <div id="solutions" className="scroll-mt-28 mt-12 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#10B981]">
            Role-Based Solutions
          </span>
          <h3 className="mt-1 text-lg font-extrabold text-[#0F172A]">
            Tailored Access for Every Campus Team
          </h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {roles.map((r) => (
              <div key={r.role} className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2563EB]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                  {r.role}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{r.scope}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Hardware & Meters + Analytics Benchmarks */}
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div id="hardware" className="scroll-mt-28 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#2563EB]">
              <Building2 className="h-4 w-4" /> Hardware &amp; Meters
            </div>
            <h3 className="mt-1.5 text-lg font-extrabold text-[#0F172A]">
              Single Building Smart Meter + Optional Room Sensors
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Reads active power (kW), reactive power (kVAR), voltage (V), and power factor from each building&apos;s main meter (or historical CSV / simulated telemetry), pairing NILM disaggregation with timetable schedules, aggregate Wi-Fi counts, classroom QR checkouts, and optional mmWave presence sensors.
            </p>
          </div>

          <div id="analytics" className="scroll-mt-28 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F59E0B]">
              <BarChart3 className="h-4 w-4" /> Analytics &amp; Forecasting
            </div>
            <h3 className="mt-1.5 text-lg font-extrabold text-[#0F172A]">
              Real-Time ToU Tariff Estimator, 24h Forecast &amp; Solar Pumping
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Computes live burn rates (₹/hr) using institutional Time-of-Use slabs, flags pump dry-running faults, schedules overhead tank pumping during peak rooftop solar windows (11:30 AM – 1:30 PM), and projects next-day kWh demand.
            </p>
          </div>
        </div>

        {/* Case Studies & Documentation */}
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div id="case-studies" className="scroll-mt-28 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#10B981]">
              <Sun className="h-4 w-4" /> Case Studies &amp; SDG Impact
            </div>
            <h3 className="mt-1.5 text-lg font-extrabold text-[#0F172A]">
              NAAC Green Audit Compliance (SDG 7 &amp; SDG 13)
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Every verified corrective action compares post-action meter load against baseline to quantify kWh saved, ₹ saved, and kg CO₂ avoided (using the configurable 0.71 kg CO₂/kWh factor), exportable in one click as a formatted NAAC Energy Audit PDF.
            </p>
          </div>

          <div id="documentation" className="scroll-mt-28 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              <BookOpen className="h-4 w-4" /> Documentation &amp; Privacy Guardrails
            </div>
            <h3 className="mt-1.5 text-lg font-extrabold text-[#0F172A]">
              Safety-First Automation &amp; Student Privacy
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Zero student GPS or individual MAC tracking is ever collected. Zero Wi-Fi devices or QR checkout alone never triggers equipment shutdown—multi-signal consensus and staff verification remain mandatory before any control action.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Cpu className="h-3.5 w-3.5" /> Open Command Center
              </Link>
              <Link
                to="/login?mode=register"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-slate-100"
              >
                <FileText className="h-3.5 w-3.5" /> Create Staff Account
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
