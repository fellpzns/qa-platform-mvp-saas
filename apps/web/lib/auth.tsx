'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearCsrf } from './api';
import type { AuthProfile } from './types';

type AuthState = {
  me: AuthProfile | null;
  loading: boolean;
  reload: () => Promise<AuthProfile | null>;
  setMe: (profile: AuthProfile | null) => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMeState] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const profile = await api<AuthProfile>('/auth/me');
      setMeState(profile);
      return profile;
    } catch {
      clearCsrf();
      setMeState(null);
      return null;
    }
  }, []);

  useEffect(() => {
    void reload().finally(() => setLoading(false));
  }, [reload]);

  const setMe = useCallback((profile: AuthProfile | null) => {
    if (!profile) clearCsrf();
    setMeState(profile);
  }, []);

  const value = useMemo(() => ({ me, loading, reload, setMe }), [me, loading, reload, setMe]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth precisa do AuthProvider');
  return value;
}
