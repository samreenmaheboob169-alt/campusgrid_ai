import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Play,
  Settings,
  Sun,
  TrendingUp,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../api/AuthContext';
import { apiRequest } from '../api/client';
import { LANGUAGE_LABELS, LanguageCode, useLanguage } from '../i18n/LanguageContext';
import { SimulatedBadge } from './Badges';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, updateLanguagePreference, hasPermission } = useAuth();
  const { language, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoMsg, setDemoMsg] = useState<string | null>(null);
  const [runningScenario, setRunningScenario] = useState<string | null>(null);

  const navItems = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, show: true },
    { to: '/energy', label: t('nav.energy'), icon: Activity, show: true },
    { to: '/classrooms', label: t('nav.classrooms'), icon: Building2, show: true },
    { to: '/notifications', label: t('nav.notifications'), icon: Bell, show: true },
    { to: '/forecasting', label: t('nav.forecasting'), icon: TrendingUp, show: true },
    { to: '/solar-pumps', label: t('nav.solarPumps'), icon: Sun, show: true },
    { to: '/reports', label: t('nav.reports'), icon: FileSpreadsheet, show: hasPermission('view_reports') || true },
    { to: '/users', label: t('nav.users'), icon: Users, show: hasPermission('manage_users') },
    { to: '/settings', label: t('nav.settings'), icon: Settings, show: hasPermission('manage_settings') },
  ];

  const handleRunScenario = async (scenario: string) => {
    setRunningScenario(scenario);
    setDemoMsg(null);
    try {
      const res = await apiRequest<{ title: string; result: string; navigate_to?: string }>(
        '/api/demo/trigger',
        { method: 'POST', body: JSON.stringify({ scenario }) }
      );
      setDemoMsg(`${res.title}: ${res.result}`);
      setDemoOpen(false);
      if (res.navigate_to) {
        navigate(res.navigate_to);
      }
    } catch (err: any) {
      setDemoMsg(err.message || 'Demo trigger failed');
    } finally {
      setRunningScenario(null);
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500 text-slate-950 shadow-sm">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">{t('app.name')}</div>
            <div className="text-[10px] font-medium text-teal-400">PS1 • Smart Campus</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems
          .filter((item) => item.show)
          .map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to === '/notifications' && location.pathname.startsWith('/alerts/'));
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
      </nav>

      <div className="border-t border-slate-800 p-3">
        {user ? (
          <div className="mb-3 rounded-xl bg-slate-800/70 p-3">
            <div className="text-xs font-semibold text-white">{user.name}</div>
            <div className="text-[11px] text-teal-300">{user.role}</div>
            <div className="mt-1 text-[10px] text-slate-400">{user.email}</div>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          {t('nav.logout')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64">{SidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <SimulatedBadge />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Hackathon Demo Runner Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDemoOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                <Play className="h-3.5 w-3.5 fill-teal-700" />
                {t('nav.demoRunner')}
              </button>
              {demoOpen ? (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl z-50">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-slate-900">{t('dashboard.demoScenarios')}</span>
                    <button type="button" onClick={() => setDemoOpen(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {[
                      { id: 'scenario_1', label: t('dashboard.scenario1'), sub: 'LH-101 scheduled + mmWave present -> Occupied' },
                      { id: 'scenario_2', label: t('dashboard.scenario2'), sub: 'LH-204 QR checkout + 3.85 kW -> Alert & Notify' },
                      { id: 'scenario_3', label: t('dashboard.scenario3'), sub: '52.8 kW solar peak -> Pump schedule' },
                      { id: 'pump_fault', label: t('dashboard.scenarioPump'), sub: 'Pump-B 45% underload -> Critical fault alert' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={runningScenario === s.id}
                        onClick={() => handleRunScenario(s.id)}
                        className="w-full rounded-xl border border-slate-100 p-2.5 text-left transition hover:border-teal-300 hover:bg-teal-50/50"
                      >
                        <div className="text-xs font-semibold text-slate-900">{s.label}</div>
                        <div className="text-[11px] text-slate-500">{s.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Persistent Language Switcher (EN | ಕನ್ನಡ | हिन्दी) */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-500" />
              {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateLanguagePreference(code)}
                  className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                    language === code
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {LANGUAGE_LABELS[code].short}
                </button>
              ))}
            </div>

            <Link
              to="/reports"
              className="hidden items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
            >
              <BarChart3 className="h-3.5 w-3.5 text-teal-600" />
              PDF Audit
            </Link>
          </div>
        </header>

        {demoMsg ? (
          <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900 sm:mx-6">
            <span>{demoMsg}</span>
            <button type="button" onClick={() => setDemoMsg(null)} className="ml-4 text-teal-700 hover:text-teal-950">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <main className="flex-1 p-4 sm:p-6">{children}</main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('app.disclaimer')}</span>
            <span className="font-semibold text-slate-600">CampusGrid AI v2.0 • Detect → Notify → Verify → Act → Measure Savings</span>
          </div>
        </footer>
      </div>

      {/* First-Login Language Selection Modal (PRD 5.8) */}
      {user && !user.language_selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">{t('auth.firstLoginTitle')}</h3>
            <p className="mt-1 text-sm text-slate-600">{t('auth.firstLoginDesc')}</p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateLanguagePreference(code)}
                  className="rounded-xl border border-slate-200 p-3 text-center font-semibold text-slate-800 hover:border-teal-500 hover:bg-teal-50"
                >
                  <div className="text-sm">{LANGUAGE_LABELS[code].native}</div>
                  <div className="text-[11px] text-slate-500">{code.toUpperCase()}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
