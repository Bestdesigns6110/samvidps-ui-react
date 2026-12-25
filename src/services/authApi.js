import { apiGet, apiPost } from './apiClient';
import { normalizeEmployee } from './employeeApi';
import { normalizeRole } from './roleApi';

const AUTH_BASE_PATH = '/api/auth';

function extractAuthPayload(data) {
  const accessToken = data?.accessToken || data?.access_token || data?.token || '';
  const tokenType = data?.tokenType || data?.token_type || 'bearer';
  const rawUser = data?.user || data?.employee || null;
  const rawRole = data?.role || null;

  return {
    accessToken,
    tokenType,
    user: rawUser ? normalizeEmployee(rawUser) : null,
    role: rawRole ? normalizeRole(rawRole) : null,
  };
}

/**
 * Authenticate using Employee ID (or email) and password.
 * Expected response: `{ accessToken, tokenType, user, role? }`
 */
export async function loginApi({ employeeId, password }) {
  const data = await apiPost(`${AUTH_BASE_PATH}/login`, {
    employeeId,
    password,
  });
  const payload = extractAuthPayload(data);
  if (!payload.accessToken) {
    throw new Error('Login response did not include an access token.');
  }
  return payload;
}

/**
 * Validate the current token and fetch the logged-in employee profile.
 * Supports `{ user, role }` or a plain Employee object.
 */
export async function getMeApi({ signal } = {}) {
  const data = await apiGet(`${AUTH_BASE_PATH}/me`, { signal });
  if (data && typeof data === 'object' && ('user' in data || 'employee' in data)) {
    const rawUser = data.user || data.employee;
    return {
      user: rawUser ? normalizeEmployee(rawUser) : null,
      role: data.role ? normalizeRole(data.role) : null,
    };
  }
  return {
    user: data ? normalizeEmployee(data) : null,
    role: null,
  };
}

/**
 * Best-effort logout notification to the backend.
 */
export async function logoutApi() {
  return apiPost(`${AUTH_BASE_PATH}/logout`);
}

/**
 * Change password for the currently authenticated user.
 */
export async function changePasswordApi({ currentPassword, newPassword }) {
  return apiPost(`${AUTH_BASE_PATH}/change-password`, {
    currentPassword,
    newPassword,
  });
}

/**
 * Request a password reset link/instructions.
 */
export async function forgotPasswordApi({ identifier }) {
  return apiPost(`${AUTH_BASE_PATH}/forgot-password`, {
    identifier,
  });
}
