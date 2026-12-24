import { DEFAULT_LEAVE_QUOTA } from '../utils/constants';
import { apiDownload, apiGet, apiPatch, apiPost, resolveApiUrl } from './apiClient';

const EMPLOYEES_BASE_PATH = '/api/employees';

export function normalizeEmployee(emp) {
  if (!emp || typeof emp !== 'object') return emp;
  return {
    ...emp,
    skills: Array.isArray(emp.skills) ? emp.skills : [],
    designation: emp.designation ?? '',
    jobTitle: emp.jobTitle ?? '',
    qualification: emp.qualification ?? '',
    experience: emp.experience ?? '',
    resumeName: emp.resumeName ?? '',
    resumeUrl: emp.resumeUrl ?? '',
    profileImage: emp.profileImage ?? '',
    location: emp.location ?? '',
    status: emp.status || 'Active',
    leaveBalance:
      emp.leaveBalance && typeof emp.leaveBalance === 'object'
        ? emp.leaveBalance
        : { ...DEFAULT_LEAVE_QUOTA },
  };
}

/**
 * Fetch employees with optional filtering, sorting, and pagination.
 * Supports either `{ items, total, page, pageSize, stats }` or a plain array response.
 */
export async function listEmployees(params = {}, { signal } = {}) {
  const data = await apiGet(EMPLOYEES_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeEmployee);
    return {
      items,
      total: items.length,
      stats: null,
    };
  }

  const rawItems = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.data)
      ? data.data
      : [];
  const items = rawItems.map(normalizeEmployee);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single employee record by ID.
 * May optionally include `assignedProjects`, `assignedTasks`, and `leaveHistory`.
 */
export async function getEmployeeById(employeeId, { signal } = {}) {
  const data = await apiGet(`${EMPLOYEES_BASE_PATH}/${encodeURIComponent(employeeId)}`, { signal });
  return normalizeEmployee(data);
}

/**
 * Build multipart/form-data for POST/PATCH /api/employees.
 * - `skills` is JSON-encoded so empty arrays are distinguishable from omitted fields.
 * - `null` values (e.g., clearing `reportingManagerId`) are sent as empty string "".
 * - `resume` carries the actual File object when uploaded/replaced.
 * - `removeResume` is set to "true" when clearing an existing resume on update.
 */
function buildEmployeeFormData(payload, { resumeFile = null, removeResume = false } = {}) {
  const formData = new FormData();
  Object.entries(payload || {}).forEach(([key, value]) => {
    if (value === undefined) return;
    if (value === null) {
      formData.append(key, '');
      return;
    }
    if (Array.isArray(value)) {
      formData.append(key, JSON.stringify(value));
      return;
    }
    formData.append(key, String(value));
  });

  if (resumeFile) {
    formData.append('resume', resumeFile);
  } else if (removeResume) {
    formData.append('removeResume', 'true');
  }

  return formData;
}

/**
 * Create a new employee using multipart/form-data (includes optional `resume` file).
 * Employee ID is supplied in the payload by the caller.
 */
export async function createEmployee(payload, { resumeFile = null } = {}) {
  const formData = buildEmployeeFormData(payload, { resumeFile });
  const data = await apiPost(EMPLOYEES_BASE_PATH, formData);
  return normalizeEmployee(data);
}

/**
 * Partially update an existing employee using multipart/form-data
 * so hidden fields remain untouched on the backend.
 */
export async function updateEmployeeApi(
  employeeId,
  payload,
  { resumeFile = null, removeResume = false } = {}
) {
  const formData = buildEmployeeFormData(payload, { resumeFile, removeResume });
  const data = await apiPatch(`${EMPLOYEES_BASE_PATH}/${encodeURIComponent(employeeId)}`, formData);
  return normalizeEmployee(data);
}

/**
 * Activate or deactivate an employee account.
 */
export async function updateEmployeeStatusApi(employeeId, status) {
  const data = await apiPatch(`${EMPLOYEES_BASE_PATH}/${encodeURIComponent(employeeId)}/status`, {
    status,
  });
  return normalizeEmployee(data);
}

/**
 * Build the absolute download URL for an employee's resume.
 */
export function getEmployeeResumeDownloadUrl(employee) {
  if (!employee) return '';
  if (employee.resumeUrl) return resolveApiUrl(employee.resumeUrl);
  if (employee.id && employee.resumeName) {
    return resolveApiUrl(`${EMPLOYEES_BASE_PATH}/${encodeURIComponent(employee.id)}/resume`);
  }
  return '';
}

/**
 * Download an employee's resume file with Authorization header support.
 */
export async function downloadEmployeeResume(employee, { signal } = {}) {
  const url = getEmployeeResumeDownloadUrl(employee);
  if (!url) {
    throw new Error('No resume download URL is available for this employee.');
  }
  const { blob, filename } = await apiDownload(url, { signal });
  return {
    blob,
    filename: filename || employee.resumeName || `${employee.id}-resume`,
  };
}
