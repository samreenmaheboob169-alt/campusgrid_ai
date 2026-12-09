import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Radio, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export const SimulatedBadge: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useLanguage();
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800">
      <Radio className="h-3 w-3 animate-pulse text-amber-600" />
      {label || t('app.simulatedBadge')}
    </span>
  );
};

export const OccupancyBadge: React.FC<{ state?: string }> = ({ state }) => {
  const { t } = useLanguage();
  if (state === 'Occupied') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {t('common.occupied')}
      </span>
    );
  }
  if (state === 'Empty') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-600/20">
        <AlertTriangle className="h-3.5 w-3.5" />
        {t('common.empty')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/20">
      <HelpCircle className="h-3.5 w-3.5" />
      {t('common.uncertain')}
    </span>
  );
};

export const AlertStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const styles: Record<string, string> = {
    New: 'bg-rose-100 text-rose-800 ring-rose-600/20',
    Sent: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    Acknowledged: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    'Under verification': 'bg-amber-50 text-amber-800 ring-amber-600/20',
    'Action taken': 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    Escalated: 'bg-purple-100 text-purple-800 ring-purple-600/20',
    Resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    'False alarm': 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
        styles[status] || 'bg-slate-100 text-slate-700 ring-slate-400/20'
      }`}
    >
      {status}
    </span>
  );
};

export const PriorityBadge: React.FC<{ priority: string }> = ({ priority }) => {
  const styles: Record<string, string> = {
    Critical: 'bg-rose-600 text-white',
    High: 'bg-orange-100 text-orange-800',
    Medium: 'bg-amber-100 text-amber-800',
    Low: 'bg-slate-100 text-slate-700',
  };
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${styles[priority] || styles.Low}`}>
      {priority}
    </span>
  );
};

export const SafetyNoticeBox: React.FC<{ text: string; variant?: 'amber' | 'teal' }> = ({
  text,
  variant = 'amber',
}) => {
  const cls =
    variant === 'teal'
      ? 'border-teal-200 bg-teal-50/80 text-teal-900'
      : 'border-amber-200 bg-amber-50/80 text-amber-900';
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed ${cls}`}>
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{text}</p>
    </div>
  );
};
