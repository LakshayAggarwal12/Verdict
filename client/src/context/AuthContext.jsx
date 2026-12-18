import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/auth.service.js';
import { setOnSessionExpired, tokenStorage } from '../services/api.js';
import { hasCapability } from '../utils/constants.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    setSession(null);
  }, []);

  const refreshSession = useCallback(async () => {
    const hasToken = Boolean(tokenStorage.getAccessToken() || tokenStorage.getRefreshToken());
    if (!hasToken) {
      setSession(null);
      setLoading(false);
      return null;
    }

    try {
      const me = await authService.me();
      setSession(me);
      return me;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    setOnSessionExpired(() => {
      setSession(null);
    });
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (credentials) => {
    await authService.login(credentials);
    const me = await authService.me();
    setSession(me);
    return me;
  }, []);

  const registerOrganization = useCallback(async (payload) => {
    await authService.registerOrganization(payload);
    const me = await authService.me();
    setSession(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setSession(null);
  }, []);

  const can = useCallback(
    (capability) => hasCapability(session?.role, capability),
    [session?.role]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: Boolean(session),
        loading,
        login,
        registerOrganization,
        logout,
        refreshSession,
        can
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
