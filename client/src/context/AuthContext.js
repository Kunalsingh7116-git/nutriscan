import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { postAuthPath, sessionProfile } from '../utils/healthOnboarding';
import { preloadRoute } from '../utils/routeLoaders';
import { clearLegacySession } from '../utils/authToken';

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const workspaceCache = useRef(new Map());
  const [authError, setAuthError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retryAuth = useCallback(() => setAttempt(value => value + 1), []);
  const [welcoming, setWelcoming] = useState(false);
  const finishWelcome = useCallback(() => setWelcoming(false), []);

  useEffect(() => {
    const controller = new AbortController();
    setAuthError(false);
    clearLegacySession();
    setLoading(true);
    axios.get('/api/users/me', { timeout: 15000, signal: controller.signal })
      .then(r => {
        if (controller.signal.aborted) return;
        setUser(sessionProfile(r.data));
        setLoading(false);
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401) {
          setUser(null);
          setLoading(false);
        } else {
          setAuthError(true);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  // A new cookie in another tab changes the account behind all API calls.
  useEffect(() => {
    const refresh = event => {
      if (event.key === 'ns_session_change' || event.persisted) {
        workspaceCache.current.clear();
        setUser(null);
        setLoading(true);
        retryAuth();
      }
    };
    window.addEventListener('storage', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [retryAuth]);

  const announceChange = () => {
    try { localStorage.setItem('ns_session_change', String(Date.now())); } catch { /* Optional cross-tab sync. */ }
  };

  const login = userData => {
    workspaceCache.current.clear();
    announceChange();
    const profile = sessionProfile(userData);
    setUser(profile);
    setLoading(false);
    setAuthError(false);
    setWelcoming(false);
    preloadRoute(postAuthPath(profile));
  };

  const logout = async ({ revoke = true } = {}) => {
    const ended = !revoke || await axios.post('/api/auth/logout', null, {
      headers: { 'X-NutriScan': '1' }, timeout: 5000,
    }).then(() => true, error => error.response?.status === 401);
    if (!ended) return false;
    workspaceCache.current.clear();
    announceChange();
    setUser(null);
    setWelcoming(false);
    return ended;
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, authError, retryAuth, setUser, welcoming, finishWelcome, workspaceCache }}>
      {children}
    </AuthContext.Provider>
  );
}
