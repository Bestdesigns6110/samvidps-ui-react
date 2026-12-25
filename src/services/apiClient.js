import { STORAGE_KEYS } from '../utils/constants';
import { loadFromStorage } from '../utils/storage';

export class ApiError extends Error {
  constructor(message, { status = 0, data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function getApiBaseUrl() {
  return String(import.meta.env.VITE_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
}

function getAuthToken() {
  const savedLocal = loadFromStorage(STORAGE_KEYS.AUTH, null);
  if (savedLocal?.accessToken || savedLocal?.token) {
    return savedLocal.accessToken || savedLocal.token;
  }
  try {
    const savedSession = window.sessionStorage.getItem(STORAGE_KEYS.AUTH);
    const parsed = savedSession ? JSON.parse(savedSession) : null;
    return parsed?.accessToken || parsed?.token || null;
  } catch {
    return null;
  }
}

function buildUrl(path, params) {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError(
      'API base URL is not configured. Set VITE_API_BASE_URL in src/.env and restart the dev server.'
    );
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);
  if (params && typeof params === 'object') {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

export function resolveApiUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  const trimmed = String(pathOrUrl).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return trimmed;
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${baseUrl}${normalizedPath}`;
}

function parseFilenameFromDisposition(disposition) {
  if (!disposition) return '';
  const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      return utf8Match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  const asciiMatch = disposition.match(/filename\s*=\s*("?)([^";]+)\1/i);
  return asciiMatch && asciiMatch[2] ? asciiMatch[2].trim() : '';
}

function extractErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  if (typeof data.error === 'string' && data.error.trim()) return data.error;
  if (typeof data.detail === 'string' && data.detail.trim()) return data.detail;
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    return data.detail
      .map((item) => {
        if (typeof item === 'string') return item;
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : '';
        return field ? `${field}: ${item.msg}` : item.msg;
      })
      .filter(Boolean)
      .join(', ');
  }
  return fallback;
}

const UNAUTHORIZED_SKIP_PATHS = [
  '/api/auth/login',
  '/api/auth/change-password',
  '/api/auth/forgot-password',
  '/api/auth/logout',
];

function shouldNotifyUnauthorized(path, hadToken) {
  if (!hadToken) return false;
  const normalized = String(path || '').split('?')[0];
  return !UNAUTHORIZED_SKIP_PATHS.some((skip) => normalized.endsWith(skip));
}

function notifyUnauthorized() {
  try {
    window.dispatchEvent(new CustomEvent('samvidtrax:unauthorized'));
  } catch {
    // ignore outside browser environments
  }
}

export async function apiRequest(path, { method = 'GET', params, body, headers = {}, signal } = {}) {
  const url = buildUrl(path, params);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const token = getAuthToken();

  const requestHeaders = {
    Accept: 'application/json',
    ...(!isFormData && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError(
      `Unable to reach the backend API at ${getApiBaseUrl()}. Verify the server is running and CORS is enabled.`
    );
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    const text = await response.text();
    data = text || null;
  }

  if (!response.ok) {
    if (response.status === 401 && shouldNotifyUnauthorized(path, Boolean(token))) {
      notifyUnauthorized();
    }
    const fallback = `Request failed (${response.status}${response.statusText ? ` ${response.statusText}` : ''}).`;
    throw new ApiError(extractErrorMessage(data, fallback), {
      status: response.status,
      data,
    });
  }

  return data;
}

export function apiGet(path, options) {
  return apiRequest(path, { ...options, method: 'GET' });
}

export function apiPost(path, body, options) {
  return apiRequest(path, { ...options, method: 'POST', body });
}

export function apiPatch(path, body, options) {
  return apiRequest(path, { ...options, method: 'PATCH', body });
}

export function apiDelete(path, options) {
  return apiRequest(path, { ...options, method: 'DELETE' });
}

export async function apiDownload(pathOrUrl, { signal } = {}) {
  const url = /^https?:\/\//i.test(String(pathOrUrl || '').trim())
    ? String(pathOrUrl).trim()
    : buildUrl(pathOrUrl);
  const token = getAuthToken();

  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError(
      `Unable to reach the backend API at ${getApiBaseUrl()}. Verify the server is running and CORS is enabled.`
    );
  }

  if (!response.ok) {
    if (response.status === 401 && shouldNotifyUnauthorized(pathOrUrl, Boolean(token))) {
      notifyUnauthorized();
    }
    const contentType = response.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else {
      const text = await response.text();
      data = text || null;
    }
    const fallback = `Download failed (${response.status}${response.statusText ? ` ${response.statusText}` : ''}).`;
    throw new ApiError(extractErrorMessage(data, fallback), {
      status: response.status,
      data,
    });
  }

  const blob = await response.blob();
  const filename = parseFilenameFromDisposition(response.headers.get('content-disposition'));
  return { blob, filename };
}
