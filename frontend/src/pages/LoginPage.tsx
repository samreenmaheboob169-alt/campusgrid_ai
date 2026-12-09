import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Globe, ShieldCheck, UserCheck, Zap } from 'lucide-react';
import { useAuth } from '../api/AuthContext';
import { LANGUAGE_LABELS, LanguageCode, useLanguage } from '../i18n/LanguageContext';
import { SimulatedBadge } from '../components/Badges';

const DEMO_ACCOUNTS = [
  { name: 'Dr. Kavitha Rao', email: 'principal@campusgrid.edu', role: 'Principal / Admin', lang: 'EN' },
  { name: 'Ramesh Gowda', email: 'estate@campusgrid.edu', role: 'Estate / Maintenance Engineer', lang: 'ಕನ್ನಡ' },
  { name: 'Prof. Ananya Sharma', email: 'faculty@campusgrid.edu', role: 'Faculty / Class Representative', lang: 'हिन्दी' },
  { name: 'Suresh Naik', email: 'pump@campusgrid.edu', role: 'Pump Operator', lang: 'ಕನ್ನಡ' },
  { name: 'Meera Nair', email: 'greenclub@campusgrid.edu', role: 'Green Club / NAAC Team', lang: 'EN' },
];

const ROLES = [
  'Principal / Admin',
  'Estate / Maintenance Engineer',
  'Faculty / Class Representative',
  'Pump Operator',
  'Green Club / NAAC Team',
];

export const LoginPage: React.FC = () => {
  const { login, register, updateLanguagePreference } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('principal@campusgrid.edu');
  const [password, setPassword] = useState('demo123');
  const [role, setRole] = useState('Estate / Maintenance Engineer');
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(language);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, password, role, language: selectedLang });
      }
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSignIn = async (demoEmail: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(demoEmail, 'demo123');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" />
            {t('nav.welcome')}
          </Link>
          <div className="flex items-center gap-2">
            <SimulatedBadge />
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
              <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-500" />
              {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    updateLanguagePreference(code);
                    setSelectedLang(code);
                  }}
                  className={`rounded-md px-2 py-1 text-xs font-semibold ${
                    language === code ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  {LANGUAGE_LABELS[code].short}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Auth Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7 sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  {mode === 'login' ? t('auth.signInTitle') : t('auth.registerTitle')}
                </h1>
                <p className="text-xs text-slate-500">{t('app.tagline')}</p>
              </div>
            </div>

            {error ? (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'register' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">{t('auth.fullName')}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Dr. Arjun Kulkarni"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label className="block text-xs font-semibold text-slate-700">{t('auth.email')}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">{t('auth.password')}</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              {mode === 'register' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">{t('auth.role')}</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {t('auth.preferredLanguage')}
                    </label>
                    <p className="text-[11px] text-slate-500">{t('auth.languageNote')}</p>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setSelectedLang(code)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                            selectedLang === code
                              ? 'border-teal-600 bg-teal-50 text-teal-900'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          {LANGUAGE_LABELS[code].native}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
              >
                {mode === 'login' ? t('auth.signInBtn') : t('auth.registerBtn')}
              </button>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError(null);
                }}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                {mode === 'login' ? t('auth.switchToRegister') : t('auth.switchToLogin')}
              </button>
            </div>
          </div>

          {/* 1-Click Role Demo Sign-In */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <UserCheck className="h-4 w-4 text-teal-600" />
              {t('auth.quickDemoTitle')}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Password for all seeded demo accounts: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">demo123</code>
            </p>
            <div className="mt-4 space-y-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoSignIn(acc.email)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left transition hover:border-teal-400 hover:bg-teal-50/40"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{acc.name}</div>
                    <div className="text-[11px] font-medium text-teal-700">{acc.role}</div>
                    <div className="text-[10px] text-slate-400">{acc.email}</div>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700">
                    {acc.lang}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
              <span>{t('auth.languageNote')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
