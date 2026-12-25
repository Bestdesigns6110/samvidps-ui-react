import { apiGet, apiPatch, apiPost } from './apiClient';

const CLIENTS_BASE_PATH = '/api/clients';

export function normalizeClient(item) {
  if (!item || typeof item !== 'object') return item;
  return {
    ...item,
    id: item.id,
    client_name: item.client_name ?? item.clientName ?? item.name ?? '',
    contact_number: item.contact_number ?? item.contactNumber ?? item.phone ?? '',
    email: item.email ?? '',
    address: item.address ?? '',
    country: item.country ?? '',
    remarks: item.remarks ?? '',
  };
}

/**
 * Fetch clients with optional search, country filter, sorting, and pagination.
 * Supports `{ items, total, page, pageSize, stats }` or a plain array response.
 */
export async function listClients(params = {}, { signal } = {}) {
  const data = await apiGet(CLIENTS_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeClient);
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
  const items = rawItems.map(normalizeClient);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single client by ID.
 */
export async function getClientById(clientId, { signal } = {}) {
  const data = await apiGet(`${CLIENTS_BASE_PATH}/${encodeURIComponent(clientId)}`, { signal });
  return normalizeClient(data);
}

/**
 * Create a new client record.
 */
export async function createClientApi(payload) {
  const data = await apiPost(CLIENTS_BASE_PATH, payload);
  return normalizeClient(data);
}

/**
 * Partially update an existing client record.
 */
export async function updateClientApi(clientId, payload) {
  const data = await apiPatch(`${CLIENTS_BASE_PATH}/${encodeURIComponent(clientId)}`, payload);
  return normalizeClient(data);
}
