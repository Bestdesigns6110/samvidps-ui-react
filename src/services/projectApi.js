import { apiGet, apiPatch, apiPost } from './apiClient';

const PROJECTS_BASE_PATH = '/api/projects';

function normalizeIsActive(val) {
  if (val === false || val === 0 || val === '0') return false;
  if (typeof val === 'string' && val.trim().toLowerCase() === 'inactive') return false;
  return true;
}

export function normalizeProject(item) {
  if (!item || typeof item !== 'object') return item;
  const rawBudget = item.budget ?? item.project_value ?? item.projectValue ?? '';
  const rawManHours = item.manHours ?? item.man_hours ?? '';
  const rawProgress = item.progress ?? item.completion_percentage ?? item.completionPercentage;
  const rawTeamSize = item.teamSize ?? item.team_size ?? item.employeeCount ?? item.employee_count;

  const rawTeamMembers = Array.isArray(item.teamMembers ?? item.team_members ?? item.employees)
    ? item.teamMembers ?? item.team_members ?? item.employees
    : null;
  const rawAssignedTo =
    item.assignedTo ??
    item.assigned_to ??
    item.assignedEmployeeIds ??
    item.assigned_employee_ids;

  const extractIds = (list) =>
    (Array.isArray(list) ? list : [])
      .map((val) =>
        val && typeof val === 'object' ? (val.id ?? val.employeeId ?? val.employee_id) : val
      )
      .filter((val) => val !== undefined && val !== null && String(val).trim() !== '')
      .map(String);

  let assignedTo = [];
  if (Array.isArray(rawAssignedTo)) {
    assignedTo = extractIds(rawAssignedTo);
  } else {
    const derived = new Set(extractIds(rawTeamMembers));
    const supId = item.supervisor?.id ?? item.supervisorId ?? item.supervisor_id;
    if (supId !== undefined && supId !== null && String(supId).trim() !== '') {
      derived.add(String(supId));
    }
    assignedTo = Array.from(derived);
  }
  assignedTo = Array.from(new Set(assignedTo));

  return {
    ...item,
    id: item.id ?? item.project_id ?? item.projectId ?? '',
    name: item.name ?? item.project_name ?? item.projectName ?? '',
    description: item.description ?? '',
    clientId: item.clientId ?? item.client_id ?? null,
    clientName: item.clientName ?? item.client_name ?? '',
    startDate: item.startDate ?? item.start_date ?? '',
    endDate: item.endDate ?? item.end_date ?? '',
    priority: item.priority || 'High',
    status: item.status || 'Planning',
    budget: rawBudget === null || rawBudget === undefined ? '' : rawBudget,
    manHours: rawManHours === null || rawManHours === undefined ? '' : rawManHours,
    isActive: normalizeIsActive(item.isActive ?? item.is_active),
    bidRequestId: item.bidRequestId ?? item.bid_request_id ?? null,
    bidQuotationNumber: item.bidQuotationNumber ?? item.bid_quotation_number ?? '',
    progress:
      rawProgress === undefined || rawProgress === null || rawProgress === ''
        ? null
        : Number(rawProgress),
    teamSize:
      rawTeamSize === undefined || rawTeamSize === null || rawTeamSize === ''
        ? null
        : Number(rawTeamSize),
    supervisor: item.supervisor ?? null,
    teamMembers: rawTeamMembers,
    assignedTo,
    tasks: Array.isArray(item.tasks) ? item.tasks : null,
    activities: Array.isArray(item.activities) ? item.activities : null,
    createdBy: item.createdBy ?? item.created_by ?? null,
    createdAt: item.createdAt ?? item.created_at ?? null,
  };
}

/**
 * Fetch projects with optional search, status, priority, isActive, supervisorId, sorting, and pagination.
 * Supports `{ items, total, page, pageSize, stats }`, `{ data, ... }`, or a plain array response.
 */
export async function listProjects(params = {}, { signal } = {}) {
  const data = await apiGet(PROJECTS_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeProject);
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
  const items = rawItems.map(normalizeProject);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single project by ID.
 */
export async function getProjectById(projectId, { signal } = {}) {
  const data = await apiGet(`${PROJECTS_BASE_PATH}/${encodeURIComponent(projectId)}`, { signal });
  return normalizeProject(data);
}

/**
 * Create a new project record.
 */
export async function createProjectApi(payload) {
  const data = await apiPost(PROJECTS_BASE_PATH, payload);
  return normalizeProject(data);
}

/**
 * Partially update an existing project record.
 */
export async function updateProjectApi(projectId, payload) {
  const data = await apiPatch(`${PROJECTS_BASE_PATH}/${encodeURIComponent(projectId)}`, payload);
  return normalizeProject(data);
}

/**
 * Activate or inactivate a project.
 */
export async function updateProjectStatusApi(projectId, isActive) {
  const data = await apiPatch(`${PROJECTS_BASE_PATH}/${encodeURIComponent(projectId)}/status`, {
    isActive: Boolean(isActive),
  });
  return normalizeProject(data);
}
