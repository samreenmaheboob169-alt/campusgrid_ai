import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, Check, Globe, Mail, ShieldAlert, Smartphone } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../api/AuthContext';
import { useLanguage } from '../i18n/LanguageContext';
import { AlertStatusBadge, PriorityBadge } from '../components/Badges';
import { VoiceAlertButton } from '../components/VoiceAlertButton';

interface AlertItem {
  alert_id: number;
  building_name: string;
  room_number: string | null;
  alert_type: string;
  category: string;
  priority: string;
  status: string;
  detected_appliances: string;
  est_waste_kw: number;
  assigned_name: string | null;
  assigned_language: 'en' | 'kn' | 'hi' | null;
  occurrence_count: number;
  created_at: string;
}

interface NotificationItem {
  notification_id: number;
  alert_id: number;
  channel: string;
  language: 'en' | 'kn' | 'hi';
  title: string;
  message: string;
  delivery_status: string;
  recipient_name: string;
  created_at: string;
  alert_status: string;
  priority: string;
}

const STATUS_TABS = ['All', 'New', 'Sent', 'Acknowledged', 'Action taken', 'Escalated', 'Resolved', 'False alarm'];

export const NotificationsPage: React.FC = () => {
  const { t } = useLanguage();
  const { hasPermission } = useAuth();
  const [statusFilter, setStatusFilter] = useState('All');
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadAll = useCallback(() => {
    const q = statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : '';
    Promise.all([
      apiRequest<{ alerts: AlertItem[] }>(`/api/alerts${q}`),
      apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
    ]).then(([aRes, nRes]) => {
      setAlerts(aRes.alerts);
      setNotifications(nRes.notifications);
    });
  }, [statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleStatusUpdate = async (alertId: number, status: string) => {
    await apiRequest(`/api/alerts/${alertId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">{t('notifications.title')}</h1>
        <p className="text-xs text-slate-500">{t('notifications.subtitle')}</p>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === tab
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Alert Lifecycle Queue */}
        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">Active &amp; Historical Alerts ({alerts.length})</h2>
          {alerts.map((a) => (
            <div key={a.alert_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-slate-400">#{a.alert_id}</span>
                    <h3 className="text-sm font-bold text-slate-900">
                      {a.room_number || a.building_name} — {a.category}
                    </h3>
                    <PriorityBadge priority={a.priority} />
                    <AlertStatusBadge status={a.status} />
                    {a.occurrence_count > 1 ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        Grouped ×{a.occurrence_count}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Detected: <b>{a.detected_appliances}</b> • Est. Load:{' '}
                    <span className="font-mono-num font-semibold text-rose-600">{a.est_waste_kw} kW</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Assigned: {a.assigned_name || 'Unassigned'} (Lang: {(a.assigned_language || 'en').toUpperCase()}) •{' '}
                    {a.created_at.replace('T', ' ')}
                  </p>
                </div>

                <Link
                  to={`/alerts/${a.alert_id}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                >
                  {t('notifications.openDetail')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {hasPermission('acknowledge_alert') && a.status !== 'Resolved' && a.status !== 'False alarm' ? (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(a.alert_id, 'Acknowledged')}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <Check className="h-3 w-3" /> {t('notifications.acknowledge')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(a.alert_id, 'Escalated')}
                    className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-800 hover:bg-purple-100"
                  >
                    <ShieldAlert className="h-3 w-3" /> {t('notifications.escalate')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(a.alert_id, 'False alarm')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {t('notifications.falseAlarm')}
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>

        {/* Multilingual Notification Delivery Log */}
        <div className="space-y-3 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Globe className="h-4 w-4 text-teal-600" />
            Dispatched Multilingual Notifications (EN / ಕನ್ನಡ / हिन्दी)
          </h2>
          <div className="space-y-3">
            {notifications.map((n) => (
              <div key={n.notification_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                    {n.channel === 'web_push' ? (
                      <Smartphone className="h-3.5 w-3.5" />
                    ) : n.channel === 'email_sms' ? (
                      <Mail className="h-3.5 w-3.5" />
                    ) : (
                      <Bell className="h-3.5 w-3.5" />
                    )}
                    {n.channel.toUpperCase()} • {n.language.toUpperCase()}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {n.delivery_status}
                  </span>
                </div>
                <div className="mt-1.5 text-xs font-bold text-slate-900">{n.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <span className="text-[11px] text-slate-500">To: {n.recipient_name}</span>
                  <VoiceAlertButton text={`${n.title}. ${n.message}`} lang={n.language} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
