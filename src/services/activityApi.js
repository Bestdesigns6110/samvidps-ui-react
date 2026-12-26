import { apiDelete, apiGet, apiPatch, apiPost } from './apiClient';

const ACTIVITIES_BASE_PATH = '/api/activities';

export function normalizeActivity(item) {
  if (!item || typeof item !== 'object') return item;
  return {
    ...item,
    id: item.id ?? item.activity_id ?? item.activityId ?? '',
    packageId: item.packageId ?? item.package_id ?? '',
    packageName: item.packageName ?? item.package_name ?? '',
    projectId: item.projectId ?? item.project_id ?? '',
    projectName: item.projectName ?? item.project_name ?? '',
    name: item.name ?? item.activity_name ?? item.activityName ?? '',
    description: item.description ?? item.remarks ?? '',
    createdAt: item.createdAt ?? item.created_at ?? null,
    updatedAt: item.updatedAt ?? item.updated_at ?? null,
  };
}

/**
 * Fetch activities with optional search, packageId filter, sorting, and pagination.
 * Supports `{ items, total, page, pageSize, stats }`, `{ data, ... }`, or a plain array response.
 */
export async function listActivities(params = {}, { signal } = {}) {
  const data = await apiGet(ACTIVITIES_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeActivity);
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
  const items = rawItems.map(normalizeActivity);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single activity by ID.
 */
export async function getActivityById(activityId, { signal } = {}) {
  const data = await apiGet(`${ACTIVITIES_BASE_PATH}/${encodeURIComponent(activityId)}`, {
    signal,
  });
  return normalizeActivity(data);
}

/**
 * Create a new activity record.
 */
export async function createActivityApi(payload) {
  const data = await apiPost(ACTIVITIES_BASE_PATH, payload);
  return normalizeActivity(data);
}

/**
 * Partially update an existing activity record.
 */
export async function updateActivityApi(activityId, payload) {
  const data = await apiPatch(`${ACTIVITIES_BASE_PATH}/${encodeURIComponent(activityId)}`, payload);
  return normalizeActivity(data);
}

/**
 * Delete an activity record.
 */
export async function deleteActivityApi(activityId) {
  return apiDelete(`${ACTIVITIES_BASE_PATH}/${encodeURIComponent(activityId)}`);
}
