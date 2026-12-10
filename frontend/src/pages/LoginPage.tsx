import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, Eye, EyeOff, Globe, ShieldCheck, Zap } from 'lucide-react';
import { useAuth } from '../api/AuthContext';
import { LANGUAGE_LABELS, LanguageCode, useLanguage } from '../i18n/LanguageContext';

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
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<'login' | 'register'>(() =>
    searchParams.get('mode') === 'register' ? 'register' : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('Estate / Maintenance Engineer');
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(language);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordRules = useMemo(
    () => [
      { key: 'length', met: password.length >= 8, label: t('auth.ruleLength') },
      { key: 'upper', met: /[A-Z]/.test(password), label: t('auth.ruleUpper') },
      { key: 'lower', met: /[a-z]/.test(password), label: t('auth.ruleLower') },
      { key: 'number', met: /[0-9]/.test(password), label: t('auth.ruleNumber') },
      { key: 'special', met: /[^A-Za-z0-9\s]/.test(password), label: t('auth.ruleSpecial') },
    ],
    [password, t]
  );

  const isStrongPassword = passwordRules.every((r) => r.met);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && !isStrongPassword) {
      setError(t('auth.passwordInvalid'));
      return;
    }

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

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 px-4 py-6 sm:px-6">
      {/* Top Bar: Back + Language Switcher Only */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('nav.welcome')}
        </Link>

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-500" />
          {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                updateLanguagePreference(code);
                setSelectedLang(code);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                language === code
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {LANGUAGE_LABELS[code].short}
            </button>
          ))}
        </div>
      </div>

      {/* Single Centered Auth Card */}
      <div className="my-auto flex w-full items-center justify-center py-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <Zap className="h-5 w-5" />
            </div>
            <h1 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900">
              {mode === 'login' ? t('auth.signInTitle') : t('auth.registerTitle')}
            </h1>
            <p className="mt-1 text-xs text-slate-500">{t('app.tagline')}</p>
          </div>

          {/* Mode Tabs */}
          <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('auth.tabSignIn')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('auth.tabCreateAccount')}
            </button>
          </div>

          {error ? (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700">{t('auth.fullName')}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Arjun Kulkarni"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-slate-700">{t('auth.email')}</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@campus.edu"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">{t('auth.password')}</label>
              <div className="relative mt-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-3.5 pr-10 text-sm focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {mode === 'register' ? (
                <div className="mt-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                    <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                    {t('auth.passwordPolicyTitle')}
                  </div>
                  <ul className="space-y-1">
                    {passwordRules.map((rule) => (
                      <li
                        key={rule.key}
                        className={`flex items-center gap-1.5 text-[11px] font-medium ${
                          rule.met ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {rule.met ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                        )}
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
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
              disabled={submitting || (mode === 'register' && password.length > 0 && !isStrongPassword)}
              className="w-full rounded-xl bg-teal-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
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
      </div>
    </div>
  );
};
