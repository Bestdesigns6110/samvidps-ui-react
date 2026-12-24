import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../utils/constants';
import { loadFromStorage, removeFromStorage, saveToStorage } from '../utils/storage';
import { getRoleType } from '../utils/validators';
import { useData } from './DataContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { employees, roles, updateEmployee } = useData();
  const [session, setSession] = useState(() => {
    const savedLocal = loadFromStorage(STORAGE_KEYS.AUTH, null);
    if (savedLocal) return savedLocal;
    try {
      const savedSession = window.sessionStorage.getItem(STORAGE_KEYS.AUTH);
      return savedSession ? JSON.parse(savedSession) : null;
    } catch {
      return null;
    }
  });

  const currentUser = useMemo(() => {
    if (!session?.employeeId) return null;
    return employees.find((e) => e.id === session.employeeId) || null;
  }, [session, employees]);

  const roleType = useMemo(() => getRoleType(currentUser, roles), [currentUser, roles]);

  const currentRole = useMemo(() => {
    if (!currentUser) return null;
    return roles.find((r) => r.id === currentUser.roleId) || null;
  }, [currentUser, roles]);

  const login = useCallback(
    (employeeId, password, rememberMe = true) => {
      const normalizedId = String(employeeId || '').trim().toUpperCase();
      const user = employees.find((e) => e.id.toUpperCase() === normalizedId);

      if (!user) {
        return { ok: false, error: 'No account found with this Employee ID.' };
      }
      if (user.status !== 'Active') {
        return {
          ok: false,
          error: 'This employee account is inactive. Please contact your Manager.',
        };
      }
      if ((user.password || 'password123') !== password) {
        return { ok: false, error: 'Incorrect password. Please try again.' };
      }

      const payload = {
        employeeId: user.id,
        rememberMe,
        loggedInAt: new Date().toISOString(),
      };

      if (rememberMe) {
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

      setSession(payload);
      return { ok: true, user, roleType: getRoleType(user, roles) };
    },
    [employees, roles]
  );

  const logout = useCallback(() => {
    removeFromStorage(STORAGE_KEYS.AUTH);
    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.AUTH);
    } catch {
      // ignore
    }
    setSession(null);
  }, []);

  const changePassword = useCallback(
    (currentPassword, newPassword) => {
      if (!currentUser) return { ok: false, error: 'No active session.' };
      if ((currentUser.password || 'password123') !== currentPassword) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      if (!newPassword || newPassword.length < 6) {
        return { ok: false, error: 'New password must be at least 6 characters.' };
      }
      updateEmployee(currentUser.id, { password: newPassword }, currentUser.id);
      return { ok: true };
    },
    [currentUser, updateEmployee]
  );

  const value = useMemo(
    () => ({
      isAuthenticated: Boolean(currentUser),
      currentUser,
      currentRole,
      roleType,
      session,
      login,
      logout,
      changePassword,
    }),
    [currentUser, currentRole, roleType, session, login, logout, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
