import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Paperclip,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  adminReviewLeaveApi,
  applyLeaveApi,
  cancelLeaveApi,
  leadReviewLeaveApi,
  listLeaves,
} from '../../services/leaveApi';
import { resolveApiUrl } from '../../services/apiClient';
import {
  DEFAULT_LEAVE_QUOTA,
  LEAVE_STATUSES,
  LEAVE_TYPES,
} from '../../utils/constants';
import { calculateDaysInclusive, formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Avatar } from '../../components/Common/Avatar';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  DatePicker,
  FileUpload,
  FormSelect,
  FormTextarea,
} from '../../components/Forms/FormControls';
import './Leaves.css';

function getTodayDateStr() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function Leaves() {
  const { currentUser, roleType } = useAuth();
  const { employees } = useData();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const todayStr = getTodayDateStr();
  const isEmployee = roleType === 'employee';
  const isLead = roleType === 'lead';
  const isAdmin = roleType === 'admin';
  const isCeo = roleType === 'ceo';

  const [tab, setTab] = useState(isLead || isAdmin ? 'action' : 'history');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // API state
  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [apiBalances, setApiBalances] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyForm, setApplyForm] = useState({
    leaveType: 'Casual Leave',
    fromDate: todayStr,
    toDate: todayStr,
    reason: '',
    documentName: '',
    documentFile: null,
  });
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [viewingLeave, setViewingLeave] = useState(null);
  const [reviewDialog, setReviewDialog] = useState(null); // { leave, stage: 'lead'|'admin', decision }
  const [reviewerRemarks, setReviewerRemarks] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const reloadLeaves = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (isEmployee && searchParams.get('action') === 'apply') {
      setApplyOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [isEmployee, searchParams, setSearchParams]);

  // Fetch leave applications from backend API
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchLeaves() {
      setLoading(true);
      setApiError('');
      try {
        const effectiveStatus =
          tab === 'action'
            ? isLead
              ? 'Pending with Lead'
              : isAdmin
                ? 'Recommended by Lead'
                : undefined
            : statusFilter || undefined;

        const result = await listLeaves(
          {
            tab,
            search: debouncedSearch || undefined,
            employeeId: isEmployee ? currentUser?.id : undefined,
            supervisorId: isLead ? currentUser?.id : undefined,
            leaveType: typeFilter || undefined,
            status: effectiveStatus,
            page,
            pageSize,
          },
          { signal: controller.signal }
        );
        if (!active) return;
        setRows(result.items || []);
        setTotalCount(
          typeof result.total === 'number' ? result.total : (result.items || []).length
        );
        setApiStats(result.stats || null);
        if (result.balances) setApiBalances(result.balances);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load leave applications.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchLeaves();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    tab,
    debouncedSearch,
    typeFilter,
    statusFilter,
    isEmployee,
    isLead,
    isAdmin,
    currentUser?.id,
    page,
    pageSize,
    refreshKey,
  ]);

  const leaveBalanceMap = useMemo(
    () => apiBalances || currentUser?.leaveBalance || DEFAULT_LEAVE_QUOTA,
    [apiBalances, currentUser?.leaveBalance]
  );

  const paginatedLeaves = useMemo(() => {
    if (rows.length > pageSize) {
      const start = (page - 1) * pageSize;
      return rows.slice(start, start + pageSize);
    }
    return rows;
  }, [rows, page, pageSize]);

  const calculatedDays = useMemo(
    () => calculateDaysInclusive(applyForm.fromDate, applyForm.toDate),
    [applyForm.fromDate, applyForm.toDate]
  );

  const selectedTypeBalance = useMemo(
    () => leaveBalanceMap?.[applyForm.leaveType] ?? DEFAULT_LEAVE_QUOTA[applyForm.leaveType] ?? 0,
    [leaveBalanceMap, applyForm.leaveType]
  );

  const stats = useMemo(() => {
    if (apiStats) {
      return {
        total: Number(apiStats.total ?? 0),
        pendingLead: Number(apiStats.pendingLead ?? apiStats.pending_lead ?? 0),
        recommended: Number(apiStats.recommended ?? apiStats.recommendedByLead ?? apiStats.recommended_by_lead ?? 0),
        approved: Number(apiStats.approved ?? 0),
        rejected: Number(apiStats.rejected ?? apiStats.declinedOrRejected ?? 0),
      };
    }
    return {
      total: rows.length,
      pendingLead: rows.filter((l) => l.status === 'Pending with Lead').length,
      recommended: rows.filter((l) => l.status === 'Recommended by Lead').length,
      approved: rows.filter((l) => l.status === 'Approved').length,
      rejected: rows.filter(
        (l) => l.status === 'Declined by Lead' || l.status === 'Rejected by Admin'
      ).length,
    };
  }, [apiStats, rows]);

  const actionQueueCount = useMemo(() => {
    if (isLead) return stats.pendingLead;
    if (isAdmin) return stats.recommended;
    return 0;
  }, [isLead, isAdmin, stats.pendingLead, stats.recommended]);

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!applyForm.fromDate) nextErrors.fromDate = 'Start date is required.';
    if (!applyForm.toDate) nextErrors.toDate = 'End date is required.';
    if (applyForm.fromDate && applyForm.toDate && applyForm.toDate < applyForm.fromDate) {
      nextErrors.toDate = 'To Date must be on or after From Date.';
    }
    if (calculatedDays > selectedTypeBalance) {
      nextErrors.leaveType = `Only ${selectedTypeBalance} day(s) remaining for ${applyForm.leaveType}.`;
    }
    if (!applyForm.reason.trim() || applyForm.reason.trim().length < 6) {
      nextErrors.reason = 'Please provide a brief reason.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setModalError('');
    try {
      const created = await applyLeaveApi({
        leaveType: applyForm.leaveType,
        fromDate: applyForm.fromDate,
        toDate: applyForm.toDate,
        days: calculatedDays,
        reason: applyForm.reason.trim(),
        documentFile: applyForm.documentFile,
        documentName: applyForm.documentName,
      });
      toast.success(
        `Leave ${created.leaveCode || created.id} submitted (Pending with Lead).`
      );
      setApplyOpen(false);
      setApplyForm({
        leaveType: 'Casual Leave',
        fromDate: getTodayDateStr(),
        toDate: getTodayDateStr(),
        reason: '',
        documentName: '',
        documentFile: null,
      });
      setErrors({});
      reloadLeaves();
    } catch (err) {
      setModalError(err?.message || 'Failed to submit leave application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewConfirm = async () => {
    if (!reviewDialog) return;
    setReviewSubmitting(true);
    try {
      const label = reviewDialog.leave.leaveCode || reviewDialog.leave.id;
      if (reviewDialog.stage === 'lead') {
        await leadReviewLeaveApi(reviewDialog.leave.id, {
          decision: reviewDialog.decision,
          remarks: reviewerRemarks.trim(),
        });
      } else {
        await adminReviewLeaveApi(reviewDialog.leave.id, {
          decision: reviewDialog.decision,
          remarks: reviewerRemarks.trim(),
        });
      }
      toast.success(`Leave ${label} marked "${reviewDialog.decision}".`);
      setReviewDialog(null);
      setReviewerRemarks('');
      reloadLeaves();
    } catch (err) {
      toast.error(err?.message || 'Failed to submit review decision.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await cancelLeaveApi(cancelTarget.id);
      toast.info(`Withdrew leave request ${cancelTarget.leaveCode || cancelTarget.id}.`);
      setCancelTarget(null);
      reloadLeaves();
    } catch (err) {
      toast.error(err?.message || 'Failed to withdraw leave request.');
    } finally {
      setCancelling(false);
    }
  };

  const columns = [
    ...(!isEmployee
      ? [
          {
            key: 'employee',
            label: 'Employee',
            render: (row) => {
              const emp = employees.find((e) => String(e.id) === String(row.employeeId));
              const empName = row.employeeName || emp?.fullName || row.employeeId;
              const empImg = row.employeeImage || emp?.profileImage;
              return (
                <div className="person-cell">
                  <Avatar name={empName} src={empImg} size="xs" />
                  <div className="person-cell-info">
                    <span className="person-cell-name">{empName}</span>
                    <span className="person-cell-sub">{row.employeeId}</span>
                  </div>
                </div>
              );
            },
          },
        ]
      : [
          {
            key: 'id',
            label: 'Request ID',
            render: (row) => <span className="mono-id">{row.leaveCode || row.id}</span>,
          },
        ]),
    {
      key: 'leaveType',
      label: 'Leave Type',
      render: (row) => <span className="font-semibold">{row.leaveType}</span>,
    },
    {
      key: 'dates',
      label: 'Dates',
      render: (row) => (
        <span style={{ whiteSpace: 'nowrap' }}>
          {formatDate(row.fromDate)} → {formatDate(row.toDate)}
        </span>
      ),
    },
    {
      key: 'days',
      label: 'Days',
      render: (row) => <span className="tabular-nums font-semibold">{row.days}d</span>,
    },
    {
      key: 'reason',
      label: 'Reason',
      render: (row) => (
        <div style={{ maxWidth: 210 }} className="truncate text-muted" title={row.reason}>
          {row.reason}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn primary"
            title="View full remarks & timeline"
            onClick={() => setViewingLeave(row)}
          >
            <Eye size={16} />
          </button>

          {isLead && row.status === 'Pending with Lead' && (
            <>
              <button
                type="button"
                className="action-btn success"
                title="Recommend to HR Admin"
                onClick={() => {
                  setReviewerRemarks('');
                  setReviewDialog({
                    leave: row,
                    stage: 'lead',
                    decision: 'Recommended by Lead',
                  });
                }}
              >
                <ThumbsUp size={15} />
              </button>
              <button
                type="button"
                className="action-btn danger"
                title="Decline leave"
                onClick={() => {
                  setReviewerRemarks('');
                  setReviewDialog({
                    leave: row,
                    stage: 'lead',
                    decision: 'Declined by Lead',
                  });
                }}
              >
                <ThumbsDown size={15} />
              </button>
            </>
          )}

          {isAdmin && row.status === 'Recommended by Lead' && (
            <>
              <button
                type="button"
                className="action-btn success"
                title="Approve leave (final)"
                onClick={() => {
                  setReviewerRemarks('');
                  setReviewDialog({
                    leave: row,
                    stage: 'admin',
                    decision: 'Approved',
                  });
                }}
              >
                <Check size={16} />
              </button>
              <button
                type="button"
                className="action-btn danger"
                title="Reject leave (final)"
                onClick={() => {
                  setReviewerRemarks('');
                  setReviewDialog({
                    leave: row,
                    stage: 'admin',
                    decision: 'Rejected by Admin',
                  });
                }}
              >
                <X size={16} />
              </button>
            </>
          )}

          {isEmployee && row.status === 'Pending with Lead' && (
            <button
              type="button"
              className="action-btn danger"
              title="Withdraw pending request"
              onClick={() => setCancelTarget(row)}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">
            {isEmployee ? 'Leave Application' : 'Leave Management'}
          </h1>
          <p className="page-subtitle">
            {isEmployee
              ? 'Apply for leave and track the multi-stage approval workflow (Lead → HR Admin).'
              : isLead
                ? 'Recommend or decline team leave applications before they reach HR Admin.'
                : isAdmin
                  ? 'Give final Approved or Rejected by Admin decisions for Lead-recommended leaves.'
                  : 'Executive read-only overview of all company leave applications and approval remarks.'}
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadLeaves}
            disabled={loading}
            title="Refresh leaves"
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          {isEmployee && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setErrors({});
                setModalError('');
                setApplyOpen(true);
              }}
            >
              <CalendarPlus size={16} />
              Apply Leave
            </button>
          )}
        </div>
      </div>

      {/* Employee Leave Balances */}
      {isEmployee && (
        <div className="leave-balance-grid">
          {Object.entries(DEFAULT_LEAVE_QUOTA).map(([type, quota]) => {
            const rem = leaveBalanceMap?.[type] ?? quota;
            return (
              <div key={type} className="balance-card">
                <div className="balance-card-head">
                  <span className="balance-card-type">{type}</span>
                  <CalendarClock size={16} className="text-primary" />
                </div>
                <div className="balance-card-figures">
                  <span className="balance-remaining">{rem}</span>
                  <span className="balance-total">/ {quota} days left</span>
                </div>
                <ProgressBar value={(rem / quota) * 100} size="sm" showLabel={false} />
              </div>
            );
          })}
        </div>
      )}

      {/* Multi-Stage KPIs for Lead / Admin / CEO */}
      {!isEmployee && (
        <div className="grid-kpi-4">
          <StatCard label="Pending with Lead" value={stats.pendingLead} icon={Clock} tone="amber" hint="Stage 1 review" />
          <StatCard label="Recommended by Lead" value={stats.recommended} icon={ThumbsUp} tone="blue" hint="Awaiting HR Admin" />
          <StatCard label="Approved" value={stats.approved} icon={CheckCircle2} tone="green" hint="Final HR approval" />
          <StatCard label="Declined / Rejected" value={stats.rejected} icon={XCircle} tone="red" hint="Lead or HR declined" />
        </div>
      )}

      {/* Stage Filter Tabs */}
      {(isLead || isAdmin) && (
        <div className="tab-bar">
          <button
            type="button"
            className={`tab-btn ${tab === 'action' ? 'active' : ''}`}
            onClick={() => {
              setTab('action');
              setPage(1);
            }}
          >
            {isLead ? 'Pending with Lead' : 'Awaiting HR Approval'}
            <span className="tab-count">{actionQueueCount}</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setTab('history');
              setPage(1);
            }}
          >
            All Leave History
            <span className="tab-count">{stats.total}</span>
          </button>
        </div>
      )}

      {apiError && (
        <div
          className="panel"
          style={{
            padding: '12px 16px',
            borderColor: 'rgba(239, 68, 68, 0.35)',
            background: '#fef2f2',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div className="flex items-center gap-2" style={{ color: '#b91c1c', fontSize: 13.5 }}>
            <AlertCircle size={16} />
            <span>{apiError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadLeaves}>
            Retry
          </button>
        </div>
      )}

      {/* Table Panel */}
      <div className="panel">
        <div className="module-toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search employee, ID, type, reason..."
            />
            <FilterDropdown
              value={typeFilter}
              onChange={(val) => {
                setTypeFilter(val);
                setPage(1);
              }}
              options={LEAVE_TYPES}
              allLabel="All Leave Types"
            />
            {(isEmployee || isCeo || tab === 'history') && (
              <FilterDropdown
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                options={LEAVE_STATUSES}
                allLabel="All Statuses"
              />
            )}
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {totalCount} application(s)
          </span>
        </div>

        {loading ? (
          <div style={{ padding: 16 }}>
            <LoadingSkeleton variant="table" count={pageSize} />
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              data={paginatedLeaves}
              emptyTitle={tab === 'action' ? 'Queue is empty' : 'No leave records'}
              emptyDescription={
                tab === 'action'
                  ? 'No leave requests currently await your decision.'
                  : 'No applications match your filter.'
              }
            />

            <Pagination
              currentPage={page}
              totalItems={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {/* Employee Apply Leave Modal */}
      <Modal
        isOpen={applyOpen}
        onClose={submitting ? () => {} : () => setApplyOpen(false)}
        title="Apply for Leave"
        subtitle="New requests start as 'Pending with Lead' before moving to HR Admin."
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setApplyOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="apply-leave-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </>
        }
      >
        <form id="apply-leave-form" onSubmit={handleApplySubmit} className="form-grid">
          {modalError && (
            <div
              className="form-col-full"
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid rgba(239, 68, 68, 0.35)',
                background: '#fef2f2',
                color: '#b91c1c',
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={15} />
              <span>{modalError}</span>
            </div>
          )}
          <FormSelect
            label="Leave Type"
            name="leaveType"
            value={applyForm.leaveType}
            onChange={(e) => setApplyForm({ ...applyForm, leaveType: e.target.value })}
            options={LEAVE_TYPES.map((t) => ({
              value: t,
              label: `${t} (${leaveBalanceMap?.[t] ?? DEFAULT_LEAVE_QUOTA[t]}d available)`,
            }))}
            error={errors.leaveType}
            required
            fullWidth
          />
          <DatePicker
            label="From Date"
            name="fromDate"
            value={applyForm.fromDate}
            onChange={(e) =>
              setApplyForm((prev) => ({
                ...prev,
                fromDate: e.target.value,
                toDate: prev.toDate < e.target.value ? e.target.value : prev.toDate,
              }))
            }
            error={errors.fromDate}
            required
          />
          <DatePicker
            label="To Date"
            name="toDate"
            value={applyForm.toDate}
            min={applyForm.fromDate}
            onChange={(e) => setApplyForm({ ...applyForm, toDate: e.target.value })}
            error={errors.toDate}
            required
          />
          <div className="form-col-full">
            <div className="leave-days-pill">
              <span>Calculated Leave Duration</span>
              <strong>
                {calculatedDays} {calculatedDays === 1 ? 'Day' : 'Days'}
              </strong>
            </div>
          </div>
          <FormTextarea
            label="Reason"
            name="reason"
            value={applyForm.reason}
            onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })}
            placeholder="Briefly state reason and handoff notes..."
            error={errors.reason}
            required
            fullWidth
          />
          <FileUpload
            label="Supporting Document (Optional)"
            accept=".pdf,.jpg,.jpeg,.png"
            hint="Medical slip or itinerary"
            fileName={applyForm.documentName}
            onFileSelect={({ name, file }) =>
              setApplyForm((prev) => ({
                ...prev,
                documentName: name,
                documentFile: file || null,
              }))
            }
            onClear={() =>
              setApplyForm((prev) => ({ ...prev, documentName: '', documentFile: null }))
            }
            fullWidth
          />
        </form>
      </Modal>

      {/* Details & Multi-Stage Remarks Modal */}
      <Modal
        isOpen={Boolean(viewingLeave)}
        onClose={() => setViewingLeave(null)}
        title={viewingLeave ? `Leave Application — ${viewingLeave.leaveCode || viewingLeave.id}` : ''}
        subtitle={viewingLeave ? `Applied on ${formatDate(viewingLeave.appliedDate)}` : ''}
        size="md"
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setViewingLeave(null)}>
            Close
          </button>
        }
      >
        {viewingLeave && (
          <div className="flex-col gap-4">
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Employee</span>
                <span className="meta-value">
                  {viewingLeave.employeeName ||
                    employees.find((e) => String(e.id) === String(viewingLeave.employeeId))?.fullName ||
                    viewingLeave.employeeId}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Current Status</span>
                <StatusBadge status={viewingLeave.status} />
              </div>
              <div className="meta-item">
                <span className="meta-label">Leave Type</span>
                <span className="meta-value">{viewingLeave.leaveType}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Period</span>
                <span className="meta-value">
                  {formatDate(viewingLeave.fromDate)} → {formatDate(viewingLeave.toDate)} ({viewingLeave.days}d)
                </span>
              </div>
            </div>

            <div>
              <span className="meta-label" style={{ display: 'block', marginBottom: 4 }}>
                Employee Reason
              </span>
              <p style={{ fontSize: 13.5, color: '#334155', lineHeight: 1.6 }}>
                {viewingLeave.reason}
              </p>
            </div>

            {viewingLeave.documentName && (
              viewingLeave.documentUrl ? (
                <a
                  href={resolveApiUrl(viewingLeave.documentUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="leave-doc-badge"
                  style={{ width: 'fit-content' }}
                >
                  <Paperclip size={13} />
                  {viewingLeave.documentName}
                </a>
              ) : (
                <span className="leave-doc-badge" style={{ width: 'fit-content' }}>
                  <Paperclip size={13} />
                  {viewingLeave.documentName}
                </span>
              )
            )}

            <div className="info-banner">
              <div>
                <strong>Stage 1 — Lead (Supervisor) Review:</strong>{' '}
                {viewingLeave.leadReviewedBy ? (
                  <>
                    {viewingLeave.leadReviewedByName ||
                      employees.find((e) => String(e.id) === String(viewingLeave.leadReviewedBy))?.fullName ||
                      viewingLeave.leadReviewedBy}{' '}
                    on {formatDate(viewingLeave.leadReviewedDate)}
                    {viewingLeave.leadRemarks && <div style={{ marginTop: 3 }}>{viewingLeave.leadRemarks}</div>}
                  </>
                ) : (
                  'Pending review'
                )}
              </div>
            </div>

            <div
              className={`info-banner ${
                viewingLeave.status === 'Approved'
                  ? 'success'
                  : viewingLeave.status === 'Rejected by Admin'
                    ? 'danger'
                    : 'warning'
              }`}
            >
              <div>
                <strong>Stage 2 — Admin (HR) Decision:</strong>{' '}
                {viewingLeave.adminReviewedBy ? (
                  <>
                    {viewingLeave.adminReviewedByName ||
                      employees.find((e) => String(e.id) === String(viewingLeave.adminReviewedBy))?.fullName ||
                      viewingLeave.adminReviewedBy}{' '}
                    on {formatDate(viewingLeave.adminReviewedDate)}
                    {viewingLeave.adminRemarks && <div style={{ marginTop: 3 }}>{viewingLeave.adminRemarks}</div>}
                  </>
                ) : viewingLeave.status === 'Declined by Lead' ? (
                  'Stopped at Lead review stage'
                ) : (
                  'Awaiting final HR decision'
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Lead / Admin Review Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(reviewDialog)}
        onClose={() => setReviewDialog(null)}
        onConfirm={handleReviewConfirm}
        loading={reviewSubmitting}
        tone={
          reviewDialog?.decision === 'Approved' || reviewDialog?.decision === 'Recommended by Lead'
            ? 'success'
            : 'danger'
        }
        title={`Confirm "${reviewDialog?.decision}"?`}
        message={
          reviewDialog
            ? `Update leave ${reviewDialog.leave.leaveCode || reviewDialog.leave.id} (${reviewDialog.leave.days}d ${reviewDialog.leave.leaveType}) to "${reviewDialog.decision}"?${
                reviewDialog.decision === 'Approved'
                  ? ' The employee leave balance will be deducted automatically.'
                  : ''
              }`
            : ''
        }
        confirmLabel={reviewDialog?.decision || 'Confirm'}
      >
        <div className="w-full" style={{ marginTop: 4 }}>
          <FormTextarea
            label="Approval / Review Remarks"
            name="remarks"
            value={reviewerRemarks}
            onChange={(e) => setReviewerRemarks(e.target.value)}
            placeholder="Add context or handoff notes..."
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelConfirm}
        loading={cancelling}
        tone="danger"
        title="Withdraw Leave Request?"
        message={`Remove your pending request ${cancelTarget?.leaveCode || cancelTarget?.id}?`}
        confirmLabel="Withdraw"
      />
    </div>
  );
}
