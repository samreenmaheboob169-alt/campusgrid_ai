import React, { createContext, useCallback, useContext, useState } from 'react';
import en from './en.json';
import kn from './kn.json';
import hi from './hi.json';

export type LanguageCode = 'en' | 'kn' | 'hi';

const DICTIONARIES: Record<LanguageCode, Record<string, any>> = { en, kn, hi };

export const LANGUAGE_LABELS: Record<LanguageCode, { native: string; short: string; speechLang: string }> = {
  en: { native: 'English', short: 'EN', speechLang: 'en-IN' },
  kn: { native: 'ಕನ್ನಡ', short: 'ಕನ್ನಡ', speechLang: 'kn-IN' },
  hi: { native: 'हिन्दी', short: 'हिन्दी', speechLang: 'hi-IN' },
};

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (path: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLangState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('cg_lang');
    return saved === 'kn' || saved === 'hi' ? saved : 'en';
  });

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLangState(lang);
    localStorage.setItem('cg_lang', lang);
  }, []);

  const t = useCallback(
    (path: string): string => {
      const parts = path.split('.');
      let cur: any = DICTIONARIES[language];
      for (const p of parts) {
        if (cur && typeof cur === 'object' && p in cur) {
          cur = cur[p];
        } else {
          cur = null;
          break;
        }
      }
      if (typeof cur === 'string') return cur;

      // Fallback to English
      let fb: any = DICTIONARIES.en;
      for (const p of parts) {
        if (fb && typeof fb === 'object' && p in fb) {
          fb = fb[p];
        } else {
          return path;
        }
      }
      return typeof fb === 'string' ? fb : path;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
};
