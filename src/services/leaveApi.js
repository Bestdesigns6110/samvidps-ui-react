import { apiDelete, apiGet, apiPost } from './apiClient';

const LEAVES_BASE_PATH = '/api/leaves';

export function normalizeLeave(item) {
  if (!item || typeof item !== 'object') return item;

  return {
    ...item,
    id: item.id ?? item.leave_id ?? item.leaveId ?? '',
    leaveCode: item.leaveCode ?? item.leave_code ?? '',
    employeeId: item.employeeId ?? item.employee_id ?? '',
    employeeName: item.employeeName ?? item.employee_name ?? '',
    employeeImage: item.employeeImage ?? item.employee_image ?? '',
    leaveType: item.leaveType ?? item.leave_type ?? '',
    fromDate: item.fromDate ?? item.from_date ?? '',
    toDate: item.toDate ?? item.to_date ?? '',
    days: Number(item.days ?? 0),
    reason: item.reason ?? '',
    status: item.status || 'Pending with Lead',
    documentName: item.documentName ?? item.document_name ?? '',
    documentUrl: item.documentUrl ?? item.document_url ?? '',
    appliedDate: item.appliedDate ?? item.applied_date ?? item.createdAt ?? item.created_at ?? '',
    leadReviewedBy: item.leadReviewedBy ?? item.lead_reviewed_by ?? '',
    leadReviewedByName: item.leadReviewedByName ?? item.lead_reviewed_by_name ?? '',
    leadReviewedDate: item.leadReviewedDate ?? item.lead_reviewed_date ?? '',
    leadRemarks: item.leadRemarks ?? item.lead_remarks ?? '',
    adminReviewedBy: item.adminReviewedBy ?? item.admin_reviewed_by ?? '',
    adminReviewedByName: item.adminReviewedByName ?? item.admin_reviewed_by_name ?? '',
    adminReviewedDate: item.adminReviewedDate ?? item.admin_reviewed_date ?? '',
    adminRemarks: item.adminRemarks ?? item.admin_remarks ?? '',
    createdAt: item.createdAt ?? item.created_at ?? null,
    updatedAt: item.updatedAt ?? item.updated_at ?? null,
  };
}

/**
 * Fetch leave requests with role scoping, filters, search, and pagination.
 * Supports `{ items, total, page, pageSize, stats, balances }`, `{ data, ... }`, or plain array.
 */
export async function listLeaves(params = {}, { signal } = {}) {
  const data = await apiGet(LEAVES_BASE_PATH, { params, signal });

  if (Array.isArray(data)) {
    const items = data.map(normalizeLeave);
    return {
      items,
      total: items.length,
      stats: null,
      balances: null,
    };
  }

  const rawItems = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.data)
      ? data.data
      : [];
  const items = rawItems.map(normalizeLeave);
  return {
    items,
    total: typeof data?.total === 'number' ? data.total : items.length,
    page: data?.page,
    pageSize: data?.pageSize,
    stats: data?.stats || null,
    balances: data?.balances || data?.leaveBalance || data?.leave_balance || null,
  };
}

/**
 * Fetch a single leave application by ID.
 */
export async function getLeaveById(leaveId, { signal } = {}) {
  const data = await apiGet(`${LEAVES_BASE_PATH}/${encodeURIComponent(leaveId)}`, { signal });
  return normalizeLeave(data);
}

/**
 * Submit a new leave request (supports optional File upload via multipart/form-data).
 */
export async function applyLeaveApi({
  leaveType,
  fromDate,
  toDate,
  days,
  reason,
  documentFile,
  documentName,
}) {
  if (documentFile instanceof File) {
    const formData = new FormData();
    formData.append('leaveType', leaveType);
    formData.append('fromDate', fromDate);
    formData.append('toDate', toDate);
    formData.append('days', String(days));
    formData.append('reason', reason);
    formData.append('document', documentFile);
    if (documentName) formData.append('documentName', documentName);
    const data = await apiPost(LEAVES_BASE_PATH, formData);
    return normalizeLeave(data);
  }

  const data = await apiPost(LEAVES_BASE_PATH, {
    leaveType,
    fromDate,
    toDate,
    days: Number(days),
    reason,
    documentName: documentName || '',
  });
  return normalizeLeave(data);
}

/**
 * Stage 1: Lead (Supervisor) recommends or declines a leave request.
 */
export async function leadReviewLeaveApi(leaveId, { decision, remarks }) {
  const data = await apiPost(`${LEAVES_BASE_PATH}/${encodeURIComponent(leaveId)}/lead-review`, {
    decision,
    remarks,
  });
  return normalizeLeave(data);
}

/**
 * Stage 2: Admin (HR) gives final Approved or Rejected by Admin decision.
 */
export async function adminReviewLeaveApi(leaveId, { decision, remarks }) {
  const data = await apiPost(`${LEAVES_BASE_PATH}/${encodeURIComponent(leaveId)}/admin-review`, {
    decision,
    remarks,
  });
  return normalizeLeave(data);
}

/**
 * Withdraw/cancel a pending leave request (Employee only).
 */
export async function cancelLeaveApi(leaveId) {
  return apiDelete(`${LEAVES_BASE_PATH}/${encodeURIComponent(leaveId)}`);
}
