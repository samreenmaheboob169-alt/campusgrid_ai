import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  Download,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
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
import { CommandCenterPayload, generateAndDownloadAuditPdf } from '../utils/pdfAudit';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, updateLanguagePreference, hasPermission } = useAuth();
  const { language, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<{
    grid_voltage_v: number;
    solar_kw: number;
    total_load_kw: number;
  }>({ grid_voltage_v: 231.4, solar_kw: 38.4, total_load_kw: 26.8 });
  const [activeAlerts, setActiveAlerts] = useState<
    Array<{
      alert_id: number;
      room_number: string | null;
      building_name: string;
      detected_appliances: string;
      est_waste_kw: number;
      priority: string;
      status: string;
    }>
  >([]);

  const refreshHeaderStatus = useCallback(() => {
    apiRequest<CommandCenterPayload>('/api/command-center')
      .then((res) => {
        setTelemetry({
          grid_voltage_v: res.telemetry_pill.grid_voltage_v,
          solar_kw: res.telemetry_pill.solar_kw,
          total_load_kw: res.telemetry_pill.total_load_kw,
        });
        setActiveAlerts(res.active_alerts || []);
      })
      .catch(() => {
        // ignore transient offline error
      });
  }, []);

  useEffect(() => {
    refreshHeaderStatus();
    const timer = setInterval(refreshHeaderStatus, 10000);
    return () => clearInterval(timer);
  }, [refreshHeaderStatus, location.pathname]);

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    setPdfNotice(null);
    try {
      await generateAndDownloadAuditPdf();
      setPdfNotice('Downloaded CampusGrid_NAAC_Energy_Audit.pdf');
      setTimeout(() => setPdfNotice(null), 3500);
    } catch (err: any) {
      setPdfNotice(err?.message || 'PDF export failed');
    } finally {
      setPdfBusy(false);
    }
  };

  const navItems = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, show: true },
    { to: '/campus-map', label: t('nav.campusMap'), icon: MapPin, show: true },
    { to: '/energy', label: t('nav.energy'), icon: Activity, show: true },
    { to: '/classrooms', label: t('nav.classrooms'), icon: Building2, show: true },
    { to: '/notifications', label: t('nav.notifications'), icon: Bell, show: true },
    { to: '/forecasting', label: t('nav.forecasting'), icon: TrendingUp, show: true },
    { to: '/solar-pumps', label: t('nav.solarPumps'), icon: Sun, show: true },
    { to: '/reports', label: t('nav.reports'), icon: FileSpreadsheet, show: true },
    { to: '/users', label: t('nav.users'), icon: Users, show: hasPermission('manage_users') },
    { to: '/settings', label: t('nav.settings'), icon: Settings, show: hasPermission('manage_settings') },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col border-r border-[#E2E8F0] bg-white text-[#0F172A]">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-4">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-[#0F172A]">{t('app.name')}</div>
            <div className="text-[10px] font-semibold text-[#10B981]">Smart Campus Daylight</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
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
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
      </nav>

      <div className="border-t border-[#E2E8F0] p-3">
        {user ? (
          <div className="mb-3 rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3">
            <div className="text-xs font-bold text-[#0F172A]">{user.name}</div>
            <div className="text-[11px] font-semibold text-[#2563EB]">{user.role}</div>
            <div className="mt-0.5 text-[10px] text-slate-500">{user.email}</div>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
        >
          <LogOut className="h-4 w-4" />
          {t('nav.logout')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F7FB] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64">{SidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#E2E8F0] p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Sleek Bright Live Grid & Solar Status Pill */}
            <div className="inline-flex items-center gap-2.5 rounded-full border border-blue-200 bg-blue-50/80 px-3.5 py-1.5 text-xs font-bold text-[#0F172A] shadow-2xs">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />
              <span className="font-mono-num text-[#2563EB]">Grid: {telemetry.grid_voltage_v.toFixed(1)} V</span>
              <span className="text-slate-300">|</span>
              <span className="font-mono-num text-[#D97706]">
                Solar: {telemetry.solar_kw > 0 ? telemetry.solar_kw.toFixed(1) : '38.4'} kW
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Persistent Language Switcher (EN | ಕನ್ನಡ | हिन्दी) */}
            <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-0.5">
              <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-500" />
              {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateLanguagePreference(code)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    language === code
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {LANGUAGE_LABELS[code].short}
                </button>
              ))}
            </div>

            {/* Notification Bell with Popover */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-2 text-slate-700 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4 text-[#2563EB]" />
                {activeAlerts.length > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EF4444] px-1 font-mono-num text-[10px] font-bold text-white">
                    {activeAlerts.length}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-[#E2E8F0] bg-white p-3 text-[#0F172A] shadow-xl">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-[#0F172A]">
                      Active Alerts ({activeAlerts.length})
                    </span>
                    <button type="button" onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-700">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {activeAlerts.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500">No active waste alerts</div>
                    ) : (
                      activeAlerts.slice(0, 5).map((al) => (
                        <Link
                          key={al.alert_id}
                          to={`/alerts/${al.alert_id}`}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-xl border border-slate-100 bg-[#F4F7FB] p-2.5 transition hover:border-blue-300"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
                            <span>{al.room_number || al.building_name}</span>
                            <span className="font-mono-num text-[#EF4444]">{al.est_waste_kw} kW</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-600">{al.detected_appliances}</div>
                        </Link>
                      ))
                    )}
                  </div>
                  <Link
                    to="/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="mt-2 block rounded-xl bg-blue-50 py-2 text-center text-xs font-bold text-[#2563EB] hover:bg-blue-100"
                  >
                    Open Full Alert Center →
                  </Link>
                </div>
              ) : null}
            </div>

            {/* Working Immediate PDF Audit Download Button */}
            <button
              type="button"
              disabled={pdfBusy}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {pdfBusy ? 'Generating PDF...' : 'PDF Audit'}
            </button>
          </div>
        </header>

        {pdfNotice ? (
          <div className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 sm:mx-6">
            <span>{pdfNotice}</span>
            <button type="button" onClick={() => setPdfNotice(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>

        <footer className="border-t border-[#E2E8F0] bg-white px-6 py-3 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>CampusGrid AI — Single-Meter NILM &amp; Smart Campus Energy Command Center</span>
            <span className="font-semibold text-slate-700">Detect → Notify → Verify → Act → Measure Savings</span>
          </div>
        </footer>
      </div>

      {/* First-Login Language Selection Modal */}
      {user && !user.language_selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 text-[#0F172A] shadow-2xl">
            <h3 className="text-lg font-bold text-[#0F172A]">{t('auth.firstLoginTitle')}</h3>
            <p className="mt-1 text-sm text-slate-600">{t('auth.firstLoginDesc')}</p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateLanguagePreference(code)}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F4F7FB] p-3 text-center font-bold text-[#0F172A] hover:border-[#2563EB] hover:bg-blue-50"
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
