import { apiGet, apiPatch, apiPost, resolveApiUrl } from './apiClient';

const BID_REQUESTS_BASE_PATH = '/api/bid-requests';

function normalizeYesNoValue(val) {
  if (val === true || val === 1 || val === '1') return 'yes';
  if (val === false || val === 0 || val === '0') return 'no';
  const raw = String(val ?? '').trim().toLowerCase();
  if (raw === 'yes' || raw === 'true' || raw === 'awarded') return 'yes';
  return 'no';
}

export function normalizeBidRequest(item) {
  if (!item || typeof item !== 'object') return item;
  const projectImage = item.project_image ?? item.projectImage ?? '';
  const projectImageUrl =
    item.project_image_url ?? item.projectImageUrl ?? (projectImage ? resolveApiUrl(projectImage) : '');
  const projectImageName =
    item.project_image_name ??
    item.projectImageName ??
    (projectImage ? String(projectImage).split('/').pop().split('?')[0] : '');

  return {
    ...item,
    id: item.id,
    quotation_number: item.quotation_number ?? item.quotationNumber ?? '',
    target_submission_date: item.target_submission_date ?? item.targetSubmissionDate ?? '',
    prospect_name: item.prospect_name ?? item.prospectName ?? '',
    country: item.country ?? '',
    currency: item.currency ?? 'USD',
    units: item.units ?? '',
    total_units: item.total_units ?? item.totalUnits ?? '',
    rate: item.rate ?? '',
    amount: item.amount ?? '',
    scope: item.scope ?? '',
    project_image: projectImage,
    project_image_url: projectImageUrl,
    project_image_name: projectImageName,
    awarded: normalizeYesNoValue(item.awarded),
    project_created: normalizeYesNoValue(item.project_created ?? item.projectCreated),
  };
}

/**
 * Build multipart/form-data matching the `bid_requests` table columns.
 * Sends the actual File object under `project_image` when uploaded/replaced,
 * and `remove_project_image="true"` when cleared during edit.
 */
function buildBidRequestFormData(payload, { imageFile = null, removeImage = false } = {}) {
  const formData = new FormData();
  Object.entries(payload || {}).forEach(([key, value]) => {
    if (value === undefined) return;
    if (value === null) {
      formData.append(key, '');
      return;
    }
    formData.append(key, String(value));
  });

  if (imageFile) {
    formData.append('project_image', imageFile);
  } else if (removeImage) {
    formData.append('remove_project_image', 'true');
  }

  return formData;
}

/**
 * Fetch bid requests with optional search, awarded filter, sorting, and pagination.
 * Supports `{ items, total, page, pageSize, stats }` or a plain array response.
 */
export async function listBidRequests(params = {}, { signal } = {}) {
  const data = await apiGet(BID_REQUESTS_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeBidRequest);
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
  const items = rawItems.map(normalizeBidRequest);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
  };
}

/**
 * Fetch a single bid request by ID.
 */
export async function getBidRequestById(bidRequestId, { signal } = {}) {
  const data = await apiGet(`${BID_REQUESTS_BASE_PATH}/${encodeURIComponent(bidRequestId)}`, {
    signal,
  });
  return normalizeBidRequest(data);
}

/**
 * Create a new bid request using multipart/form-data.
 */
export async function createBidRequestApi(payload, { imageFile = null } = {}) {
  const formData = buildBidRequestFormData(payload, { imageFile });
  const data = await apiPost(BID_REQUESTS_BASE_PATH, formData);
  return normalizeBidRequest(data);
}

/**
 * Partially update an existing bid request using multipart/form-data.
 */
export async function updateBidRequestApi(
  bidRequestId,
  payload,
  { imageFile = null, removeImage = false } = {}
) {
  const formData = buildBidRequestFormData(payload, { imageFile, removeImage });
  const data = await apiPatch(
    `${BID_REQUESTS_BASE_PATH}/${encodeURIComponent(bidRequestId)}`,
    formData
  );
  return normalizeBidRequest(data);
}
