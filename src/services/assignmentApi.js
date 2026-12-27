import { apiGet, apiPatch, apiPost } from './apiClient';

const ASSIGNMENTS_BASE_PATH = '/api/assignments';

export function normalizeAssignment(item) {
  if (!item || typeof item !== 'object') return item;
  const rawType = String(item.type ?? item.assignment_type ?? item.assignmentType ?? 'employee')
    .trim()
    .toLowerCase();
  const type = rawType === 'lead' || rawType === 'supervisor' ? 'supervisor' : 'employee';

  return {
    ...item,
    id: item.id ?? item.assignment_id ?? item.assignmentId ?? '',
    type,
    projectId: item.projectId ?? item.project_id ?? '',
    projectCode: item.projectCode ?? item.project_code ?? '',
    projectName: item.projectName ?? item.project_name ?? '',
    supervisorId: item.supervisorId ?? item.supervisor_id ?? item.leadId ?? item.lead_id ?? '',
    supervisorName: item.supervisorName ?? item.supervisor_name ?? item.leadName ?? item.lead_name ?? '',
    supervisorImage: item.supervisorImage ?? item.supervisor_image ?? '',
    employeeId: item.employeeId ?? item.employee_id ?? null,
    employeeName: item.employeeName ?? item.employee_name ?? '',
    employeeImage: item.employeeImage ?? item.employee_image ?? '',
    assignmentDate: item.assignmentDate ?? item.assignment_date ?? '',
    deadline: item.deadline ?? '',
    notes: item.notes ?? '',
    status: item.status || 'Active',
    assignedBy: item.assignedBy ?? item.assigned_by ?? null,
  };
}

/**
 * Fetch project assignments with optional filters, search, and pagination.
 * Supports `{ items, total, page, pageSize, stats }`, `{ data, ... }`, or plain array.
 */
export async function listAssignments(params = {}, { signal } = {}) {
  const data = await apiGet(ASSIGNMENTS_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeAssignment);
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
  const items = rawItems.map(normalizeAssignment);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single assignment by ID.
 */
export async function getAssignmentById(assignmentId, { signal } = {}) {
  const data = await apiGet(`${ASSIGNMENTS_BASE_PATH}/${encodeURIComponent(assignmentId)}`, {
    signal,
  });
  return normalizeAssignment(data);
}

/**
 * Create a new project assignment (supervisor/lead or employee allocation).
 */
export async function createAssignmentApi(payload) {
  const data = await apiPost(ASSIGNMENTS_BASE_PATH, payload);
  return normalizeAssignment(data);
}

/**
 * Partially update an existing assignment record.
 */
export async function updateAssignmentApi(assignmentId, payload) {
  const data = await apiPatch(
    `${ASSIGNMENTS_BASE_PATH}/${encodeURIComponent(assignmentId)}`,
    payload
  );
  return normalizeAssignment(data);
}

/**
 * Activate or deactivate an assignment record.
 */
export async function updateAssignmentStatusApi(assignmentId, status) {
  const data = await apiPatch(
    `${ASSIGNMENTS_BASE_PATH}/${encodeURIComponent(assignmentId)}/status`,
    { status }
  );
  return normalizeAssignment(data);
}
