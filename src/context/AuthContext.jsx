import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { changePasswordApi, getMeApi, loginApi, logoutApi } from '../services/authApi';
import { STORAGE_KEYS } from '../utils/constants';
import { loadFromStorage, removeFromStorage, saveToStorage } from '../utils/storage';
import { getRoleType } from '../utils/validators';
import { useData } from './DataContext';

const AuthContext = createContext(null);

function clearStoredSession() {
  removeFromStorage(STORAGE_KEYS.AUTH);
  try {
    window.sessionStorage.removeItem(STORAGE_KEYS.AUTH);
  } catch {
    // ignore
  }
}

function readStoredSession() {
  const savedLocal = loadFromStorage(STORAGE_KEYS.AUTH, null);
  let candidate = savedLocal;

  if (!candidate) {
    try {
      const savedSession = window.sessionStorage.getItem(STORAGE_KEYS.AUTH);
      candidate = savedSession ? JSON.parse(savedSession) : null;
    } catch {
      candidate = null;
    }
  }

  // Require an accessToken so legacy static localStorage sessions are cleared cleanly
  if (!candidate || !(candidate.accessToken || candidate.token)) {
    clearStoredSession();
    return null;
  }

  return {
    ...candidate,
    accessToken: candidate.accessToken || candidate.token,
    rememberMe: candidate.rememberMe !== false && Boolean(savedLocal),
  };
}

function persistSession(payload) {
  if (!payload) {
    clearStoredSession();
    return;
  }
  if (payload.rememberMe) {
    saveToStorage(STORAGE_KEYS.AUTH, payload);
    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.AUTH);
    } catch {
      // ignore
    }
  } else {
    removeFromStorage(STORAGE_KEYS.AUTH);
    try {
      window.sessionStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(payload));
    } catch {
      saveToStorage(STORAGE_KEYS.AUTH, payload);
    }
  }
}

export function AuthProvider({ children }) {
  const { roles, upsertEmployee, upsertRole } = useData();
  const [session, setSession] = useState(() => readStoredSession());
  const [authLoading, setAuthLoading] = useState(() => {
    const initial = readStoredSession();
    return Boolean(initial?.accessToken && !initial?.user);
  });

  const activeToken = session?.accessToken || '';
  const upsertEmployeeRef = useRef(upsertEmployee);
  const upsertRoleRef = useRef(upsertRole);

  useEffect(() => {
    upsertEmployeeRef.current = upsertEmployee;
    upsertRoleRef.current = upsertRole;
  }, [upsertEmployee, upsertRole]);

  // Clear local session whenever any protected API call returns 401
  useEffect(() => {
    const handleUnauthorized = () => {
      clearStoredSession();
      setSession(null);
      setAuthLoading(false);
    };
    window.addEventListener('samvidtrax:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('samvidtrax:unauthorized', handleUnauthorized);
  }, []);

  // Re-validate stored token and refresh profile whenever activeToken changes (e.g. app reload)
  useEffect(() => {
    if (!activeToken) {
      setAuthLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function verifySession() {
      try {
        const me = await getMeApi({ signal: controller.signal });
        if (!active) return;

        if (!me?.user || me.user.status !== 'Active') {
          clearStoredSession();
          setSession(null);
          return;
        }

        upsertEmployeeRef.current(me.user);
        if (me.role) upsertRoleRef.current(me.role);

        setSession((prev) => {
          if (!prev || prev.accessToken !== activeToken) return prev;
          const next = {
            ...prev,
            employeeId: me.user.id,
            user: me.user,
            role: me.role || prev.role || null,
          };
          persistSession(next);
          return next;
        });
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        if (err?.status === 401) {
          clearStoredSession();
          setSession(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    verifySession();

    return () => {
      active = false;
      controller.abort();
    };
  }, [activeToken]);

  const currentUser = session?.user || null;

  const currentRole = useMemo(() => {
    if (!currentUser) return null;
    if (session?.role && session.role.id === currentUser.roleId) return session.role;
    return roles.find((r) => r.id === currentUser.roleId) || session?.role || null;
  }, [currentUser, session?.role, roles]);

  const roleType = useMemo(() => {
    if (!currentUser) return 'employee';
    const raw =
      currentRole?.systemType || currentUser.roleType || getRoleType(currentUser, roles);
    return String(raw || 'employee').toLowerCase();
  }, [currentUser, currentRole, roles]);

  const login = useCallback(
    async (employeeId, password, rememberMe = true) => {
      const trimmedId = String(employeeId || '').trim();
      try {
        const auth = await loginApi({ employeeId: trimmedId, password });
        let user = auth.user;
        let role = auth.role;

        // Persist token first so GET /api/auth/me can send the Bearer header if login omitted user
        const tempPayload = {
          accessToken: auth.accessToken,
          tokenType: auth.tokenType || 'bearer',
          employeeId: user?.id || trimmedId,
          user,
          role: role || null,
          rememberMe,
          loggedInAt: new Date().toISOString(),
        };
        persistSession(tempPayload);

        if (!user) {
          const me = await getMeApi();
          user = me.user;
          role = role || me.role;
        }

        if (!user) {
          clearStoredSession();
          return { ok: false, error: 'Unable to load user profile after login.' };
        }

        if (user.status && user.status !== 'Active') {
          clearStoredSession();
          return {
            ok: false,
            error: 'This employee account is inactive. Please contact your Manager.',
          };
        }

        upsertEmployee(user);
        if (role) upsertRole(role);

        const resolvedRoleType = String(
          role?.systemType || user.roleType || getRoleType(user, roles)
        ).toLowerCase();

        const finalPayload = {
          accessToken: auth.accessToken,
          tokenType: auth.tokenType || 'bearer',
          employeeId: user.id,
          user,
          role: role || null,
          rememberMe,
          loggedInAt: tempPayload.loggedInAt,
        };
        persistSession(finalPayload);
        setSession(finalPayload);
        setAuthLoading(false);

        return { ok: true, user, role, roleType: resolvedRoleType };
      } catch (err) {
        clearStoredSession();
        return {
          ok: false,
          error: err?.message || 'Invalid credentials. Please try again.',
        };
      }
    },
    [roles, upsertEmployee, upsertRole]
  );

  const logout = useCallback(() => {
    const hadToken = Boolean(session?.accessToken);
    if (hadToken) {
      logoutApi().catch(() => {
        // Always clear local session even if backend logout fails
      });
    }
    clearStoredSession();
    setSession(null);
    setAuthLoading(false);
  }, [session?.accessToken]);

  const changePassword = useCallback(
    async (currentPassword, newPassword) => {
      if (!currentUser) return { ok: false, error: 'No active session.' };
      if (!newPassword || newPassword.length < 6) {
        return { ok: false, error: 'New password must be at least 6 characters.' };
      }
      try {
        await changePasswordApi({ currentPassword, newPassword });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err?.message || 'Failed to update password. Please try again.',
        };
      }
    },
    [currentUser]
  );

  const value = useMemo(
    () => ({
      isAuthenticated: Boolean(session?.accessToken && currentUser),
      authLoading,
      currentUser,
      currentRole,
      roleType,
      session,
      login,
      logout,
      changePassword,
    }),
    [session, currentUser, authLoading, currentRole, roleType, login, logout, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
