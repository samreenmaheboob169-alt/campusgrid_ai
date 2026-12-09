import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, AuthUser, getStoredToken, setStoredToken } from './client';
import { LanguageCode, useLanguage } from '../i18n/LanguageContext';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    language: LanguageCode;
  }) => Promise<AuthUser>;
  logout: () => void;
  updateLanguagePreference: (lang: LanguageCode) => Promise<void>;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const { setLanguage } = useLanguage();

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest<AuthUser>('/api/auth/me')
      .then((u) => {
        setUser(u);
        setLanguage(u.language);
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [setLanguage]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setStoredToken(res.token);
      setUser(res.user);
      setLanguage(res.user.language);
      return res.user;
    },
    [setLanguage]
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      role: string;
      language: LanguageCode;
    }): Promise<AuthUser> => {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setStoredToken(res.token);
      setUser(res.user);
      setLanguage(res.user.language);
      return res.user;
    },
    [setLanguage]
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  const updateLanguagePreference = useCallback(
    async (lang: LanguageCode) => {
      setLanguage(lang);
      if (getStoredToken()) {
        try {
          await apiRequest('/api/auth/language', {
            method: 'PATCH',
            body: JSON.stringify({ language: lang }),
          });
          setUser((prev) => (prev ? { ...prev, language: lang, language_selected: true } : prev));
        } catch {
          // keep local language active even if offline
        }
      }
    },
    [setLanguage]
  );

  const hasPermission = useCallback(
    (perm: string) => Boolean(user?.permissions?.includes(perm)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        updateLanguagePreference,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
