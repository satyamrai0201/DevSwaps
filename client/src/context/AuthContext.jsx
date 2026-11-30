import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('devswap_token'));
  const [loading, setLoading] = useState(true);

  const acceptSession = useCallback(({ token: sessionToken, user: profile }) => {
    localStorage.setItem('devswap_token', sessionToken);
    localStorage.setItem('devswap_user', JSON.stringify(profile));
    setToken(sessionToken);
    setUser(profile);
    return profile;
  }, []);

  useEffect(() => {
    const savedToken = localStorage.getItem('devswap_token');
    if (!savedToken) {
      setLoading(false);
      return;
    }
    api.get('/auth/me').then(({ data }) => {
      if (data.user) {
        setUser(data.user);
        localStorage.setItem('devswap_user', JSON.stringify(data.user));
      }
    }).catch(() => {
      localStorage.removeItem('devswap_token');
      localStorage.removeItem('devswap_user');
      setToken(null);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const clearSession = () => {
      setToken(null);
      setUser(null);
    };
    const syncStorage = (event) => {
      if (event.key !== 'devswap_token') return;
      if (!event.newValue) {
        clearSession();
        return;
      }
      api.get('/auth/me').then(({ data }) => {
        setToken(event.newValue);
        setUser(data.user || null);
      }).catch(clearSession);
    };
    window.addEventListener('devswap:unauthorized', clearSession);
    window.addEventListener('storage', syncStorage);
    return () => {
      window.removeEventListener('devswap:unauthorized', clearSession);
      window.removeEventListener('storage', syncStorage);
    };
  }, []);

  const googleLogin = useCallback(async (idToken, role = 'STUDENT') => {
    const { data } = await api.post('/auth/google', { idToken, role });
    return acceptSession(data);
  }, [acceptSession]);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* Clear the local session even if offline. */ }
    localStorage.removeItem('devswap_token');
    localStorage.removeItem('devswap_user');
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback((fields) => {
    setUser((current) => {
      if (!current) return current;
      const updated = { ...current, ...fields };
      localStorage.setItem('devswap_user', JSON.stringify(updated));
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, googleLogin, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
