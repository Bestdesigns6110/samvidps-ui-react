import { apiDelete, apiGet, apiPatch, apiPost } from './apiClient';

const PACKAGES_BASE_PATH = '/api/packages';

export function normalizePackage(item) {
  if (!item || typeof item !== 'object') return item;

  const rawActivities = Array.isArray(item.activities) ? item.activities : [];
  const rawActivityIds = item.activityIds ?? item.activity_ids;
  const activityIds = Array.isArray(rawActivityIds)
    ? rawActivityIds
        .map((val) => (val && typeof val === 'object' ? (val.id ?? val.activity_id ?? val.activityId) : val))
        .filter((val) => val !== undefined && val !== null && String(val).trim() !== '')
        .map(String)
    : rawActivities
        .map((val) => (val && typeof val === 'object' ? (val.id ?? val.activity_id ?? val.activityId) : val))
        .filter((val) => val !== undefined && val !== null && String(val).trim() !== '')
        .map(String);

  return {
    ...item,
    id: item.id ?? item.package_id ?? item.packageId ?? '',
    projectId: item.projectId ?? item.project_id ?? '',
    projectName: item.projectName ?? item.project_name ?? '',
    name: item.name ?? item.package_name ?? item.packageName ?? '',
    remarks: item.remarks ?? '',
    activityIds,
    activities: rawActivities,
    createdAt: item.createdAt ?? item.created_at ?? null,
    updatedAt: item.updatedAt ?? item.updated_at ?? null,
  };
}

/**
 * Fetch packages with optional search, projectId filter, sorting, and pagination.
 * Supports `{ items, total, page, pageSize, stats }`, `{ data, ... }`, or a plain array response.
 */
export async function listPackages(params = {}, { signal } = {}) {
  const data = await apiGet(PACKAGES_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizePackage);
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
  const items = rawItems.map(normalizePackage);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single package by ID.
 */
export async function getPackageById(packageId, { signal } = {}) {
  const data = await apiGet(`${PACKAGES_BASE_PATH}/${encodeURIComponent(packageId)}`, { signal });
  return normalizePackage(data);
}

/**
 * Create a new package record.
 */
export async function createPackageApi(payload) {
  const data = await apiPost(PACKAGES_BASE_PATH, payload);
  return normalizePackage(data);
}

/**
 * Partially update an existing package record.
 */
export async function updatePackageApi(packageId, payload) {
  const data = await apiPatch(`${PACKAGES_BASE_PATH}/${encodeURIComponent(packageId)}`, payload);
  return normalizePackage(data);
}

/**
 * Delete a package record.
 */
export async function deletePackageApi(packageId) {
  return apiDelete(`${PACKAGES_BASE_PATH}/${encodeURIComponent(packageId)}`);
}
