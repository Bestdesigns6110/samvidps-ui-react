import { apiGet, apiPatch, apiPost } from './apiClient';

const TASKS_BASE_PATH = '/api/tasks';

function normalizeIsActive(val) {
  if (val === false || val === 0 || val === '0') return false;
  if (typeof val === 'string' && val.trim().toLowerCase() === 'inactive') return false;
  return true;
}

export function normalizeTask(item) {
  if (!item || typeof item !== 'object') return item;

  const activityName = item.activityName ?? item.activity_name ?? '';
  const description = item.description ?? '';

  return {
    ...item,
    id: item.id ?? item.task_id ?? item.taskId ?? '',
    taskCode: item.taskCode ?? item.task_code ?? '',
    title: item.title ?? (activityName || description.slice(0, 80)),
    description,
    projectId: item.projectId ?? item.project_id ?? '',
    projectCode: item.projectCode ?? item.project_code ?? '',
    projectName: item.projectName ?? item.project_name ?? '',
    packageId: item.packageId ?? item.package_id ?? '',
    packageName: item.packageName ?? item.package_name ?? '',
    activityId: item.activityId ?? item.activity_id ?? '',
    activityName,
    assignedTo: item.assignedTo ?? item.assigned_to ?? item.employeeId ?? item.employee_id ?? '',
    assignedToName:
      item.assignedToName ?? item.assigned_to_name ?? item.employeeName ?? item.employee_name ?? '',
    assignedToImage:
      item.assignedToImage ?? item.assigned_to_image ?? item.employeeImage ?? item.employee_image ?? '',
    priority: item.priority || 'High',
    status: item.status || 'Pending',
    startDate: item.startDate ?? item.start_date ?? '',
    dueDate: item.dueDate ?? item.due_date ?? '',
    estimatedHours: Number(item.estimatedHours ?? item.estimated_hours ?? 0),
    actualHours: Number(item.actualHours ?? item.actual_hours ?? 0),
    progress: Number(item.progress ?? 0),
    isActive: normalizeIsActive(item.isActive ?? item.is_active),
    workLogs: Array.isArray(item.workLogs ?? item.work_logs)
      ? item.workLogs ?? item.work_logs
      : [],
    reviewHistory: Array.isArray(item.reviewHistory ?? item.review_history)
      ? item.reviewHistory ?? item.review_history
      : [],
    createdBy: item.createdBy ?? item.created_by ?? null,
    createdAt: item.createdAt ?? item.created_at ?? null,
    updatedAt: item.updatedAt ?? item.updated_at ?? null,
  };
}

/**
 * Fetch assigned employee activities (tasks) with filters, search, sorting, and pagination.
 * Supports `{ items, total, page, pageSize, stats }`, `{ data, ... }`, or plain array.
 */
export async function listTasks(params = {}, { signal } = {}) {
  const data = await apiGet(TASKS_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeTask);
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
  const items = rawItems.map(normalizeTask);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single task by ID.
 */
export async function getTaskById(taskId, { signal } = {}) {
  const data = await apiGet(`${TASKS_BASE_PATH}/${encodeURIComponent(taskId)}`, { signal });
  return normalizeTask(data);
}

/**
 * Create and assign a new employee activity (task).
 */
export async function createTaskApi(payload) {
  const data = await apiPost(TASKS_BASE_PATH, payload);
  return normalizeTask(data);
}

/**
 * Partially update an existing employee activity (task).
 */
export async function updateTaskApi(taskId, payload) {
  const data = await apiPatch(`${TASKS_BASE_PATH}/${encodeURIComponent(taskId)}`, payload);
  return normalizeTask(data);
}

/**
 * Activate or inactivate a task (uses PATCH /api/tasks/{id} with `{ isActive }`).
 */
export async function setTaskActiveApi(taskId, isActive) {
  const data = await apiPatch(`${TASKS_BASE_PATH}/${encodeURIComponent(taskId)}`, {
    isActive: Boolean(isActive),
  });
  return normalizeTask(data);
}

/**
 * Lead review decision: approve (Completed) or return for correction (In Progress).
 */
export async function reviewTaskApi(taskId, { decision, comment }) {
  const data = await apiPost(`${TASKS_BASE_PATH}/${encodeURIComponent(taskId)}/review`, {
    decision,
    comment,
  });
  return normalizeTask(data);
}

/**
 * Employee endpoint to update only their own assigned task's status, working hours, and progress.
 * Uses a dedicated route so PATCH /api/tasks/{id} remains restricted to Lead / CEO / Admin.
 */
export async function updateMyTaskProgressApi(taskId, { status, actualHours, progress }) {
  const data = await apiPatch(`${TASKS_BASE_PATH}/${encodeURIComponent(taskId)}/my-progress`, {
    status,
    actualHours,
    progress,
  });
  return normalizeTask(data);
}
