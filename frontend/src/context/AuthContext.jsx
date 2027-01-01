import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from '../api/client.js';

const AuthContext = createContext(null);
const ACTIVE_ELDERLY_KEY = 'anlao_active_elderly';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [managedElderly, setManagedElderly] = useState([]);
  const [activeElderlyId, setActiveElderlyIdState] = useState(
    () => localStorage.getItem(ACTIVE_ELDERLY_KEY) || ''
  );
  const [loading, setLoading] = useState(true);

  const setActiveElderlyId = useCallback((id) => {
    setActiveElderlyIdState(id);
    if (id) localStorage.setItem(ACTIVE_ELDERLY_KEY, id);
    else localStorage.removeItem(ACTIVE_ELDERLY_KEY);
  }, []);

  const syncManagedList = useCallback(
    (list) => {
      setManagedElderly(list || []);
      if (list && list.length > 0) {
        setActiveElderlyIdState((prev) => {
          const valid = list.some((e) => e.id === prev);
          const next = valid ? prev : list[0].id;
          localStorage.setItem(ACTIVE_ELDERLY_KEY, next);
          return next;
        });
      } else {
        setActiveElderlyIdState('');
        localStorage.removeItem(ACTIVE_ELDERLY_KEY);
      }
    },
    []
  );

  const refreshMe = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setManagedElderly([]);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
      if (data.user.role === 'caregiver' || data.user.role === 'medical_staff') {
        syncManagedList(data.managedElderly || []);
      }
    } catch {
      setToken(null);
      setUser(null);
      setManagedElderly([]);
    } finally {
      setLoading(false);
    }
  }, [syncManagedList]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const loginElderly = async (phone, pin) => {
    const data = await apiFetch('/api/auth/login-elderly', {
      method: 'POST',
      body: { phone, pin },
    });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const loginCaregiver = async (email, password) => {
    const data = await apiFetch('/api/auth/login-caregiver', {
      method: 'POST',
      body: { email, password },
    });
    setToken(data.token);
    setUser(data.user);
    syncManagedList(data.managedElderly || []);
    return data.user;
  };

  const registerCaregiver = async (payload) => {
    const data = await apiFetch('/api/auth/register-caregiver', {
      method: 'POST',
      body: payload,
    });
    setToken(data.token);
    setUser(data.user);
    syncManagedList(data.managedElderly || []);
    return data.user;
  };

  const refreshAccounts = useCallback(async () => {
    if (!user || user.role !== 'caregiver') return;
    try {
      const data = await apiFetch('/api/elderly-accounts');
      syncManagedList(data.accounts || []);
    } catch {
      // ignore transient errors
    }
  }, [user, syncManagedList]);

  const logout = () => {
    setToken(null);
    setUser(null);
    setManagedElderly([]);
    localStorage.removeItem(ACTIVE_ELDERLY_KEY);
    setActiveElderlyIdState('');
  };

  const activeElderly =
    user?.role === 'caregiver' || user?.role === 'medical_staff'
      ? managedElderly.find((e) => e.id === activeElderlyId) || managedElderly[0] || null
      : user;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        managedElderly,
        activeElderly,
        activeElderlyId: activeElderly?.id || '',
        setActiveElderlyId,
        loginElderly,
        loginCaregiver,
        registerCaregiver,
        refreshAccounts,
        refreshMe,
        logout,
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
