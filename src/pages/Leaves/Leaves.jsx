import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Paperclip,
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
  DEFAULT_LEAVE_QUOTA,
  LEAVE_STATUSES,
  LEAVE_TYPES,
} from '../../utils/constants';
import { calculateDaysInclusive, formatDate, todayIso } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Avatar } from '../../components/Common/Avatar';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  DatePicker,
  FileUpload,
  FormSelect,
  FormTextarea,
} from '../../components/Forms/FormControls';
import './Leaves.css';

export function Leaves() {
  const { currentUser, roleType } = useAuth();
  const {
    leaves,
    employees,
    applyLeave,
    leadReviewLeave,
    adminReviewLeave,
    cancelLeave,
    getSupervisorTeamIds,
  } = useData();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const isEmployee = roleType === 'employee';
  const isLead = roleType === 'lead';
  const isAdmin = roleType === 'admin';
  const isCeo = roleType === 'ceo';

  const [tab, setTab] = useState(isLead || isAdmin ? 'action' : 'history');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyForm, setApplyForm] = useState({
    leaveType: 'Casual Leave',
    fromDate: todayIso(),
    toDate: todayIso(),
    reason: '',
    documentName: '',
  });
  const [errors, setErrors] = useState({});

  const [viewingLeave, setViewingLeave] = useState(null);
  const [reviewDialog, setReviewDialog] = useState(null); // { leave, stage: 'lead'|'admin', decision }
  const [reviewerRemarks, setReviewerRemarks] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);

  useEffect(() => {
    if (isEmployee && searchParams.get('action') === 'apply') {
      setApplyOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [isEmployee, searchParams, setSearchParams]);

  const myTeamIds = useMemo(
    () => (isLead && currentUser ? new Set(getSupervisorTeamIds(currentUser.id)) : new Set()),
    [isLead, currentUser, getSupervisorTeamIds]
  );

  // Scoped leave list per role
  const scopedLeaves = useMemo(() => {
    if (isEmployee) return leaves.filter((l) => currentUser && l.employeeId === currentUser.id);
    if (isLead) return leaves.filter((l) => myTeamIds.has(l.employeeId));
    return leaves; // Admin (HR) & CEO see company-wide applications
  }, [isEmployee, isLead, leaves, currentUser, myTeamIds]);

  const actionQueueCount = useMemo(() => {
    if (isLead) return scopedLeaves.filter((l) => l.status === 'Pending with Lead').length;
    if (isAdmin) return scopedLeaves.filter((l) => l.status === 'Recommended by Lead').length;
    return 0;
  }, [isLead, isAdmin, scopedLeaves]);

  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedLeaves.filter((l) => {
      if (tab === 'action') {
        if (isLead && l.status !== 'Pending with Lead') return false;
        if (isAdmin && l.status !== 'Recommended by Lead') return false;
      }
      const emp = employees.find((e) => e.id === l.employeeId);
      const matchesSearch =
        !q ||
        l.id.toLowerCase().includes(q) ||
        l.leaveType.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q) ||
        emp?.fullName?.toLowerCase().includes(q) ||
        l.employeeId.toLowerCase().includes(q);
      const matchesType = !typeFilter || l.leaveType === typeFilter;
      const matchesStatus = tab === 'action' ? true : !statusFilter || l.status === statusFilter;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [scopedLeaves, tab, isLead, isAdmin, employees, search, typeFilter, statusFilter]);

  const paginatedLeaves = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredLeaves.slice(start, start + pageSize);
  }, [filteredLeaves, page]);

  const calculatedDays = useMemo(
    () => calculateDaysInclusive(applyForm.fromDate, applyForm.toDate),
    [applyForm.fromDate, applyForm.toDate]
  );

  const selectedTypeBalance = useMemo(() => {
    if (!currentUser) return 0;
    return currentUser.leaveBalance?.[applyForm.leaveType] ?? DEFAULT_LEAVE_QUOTA[applyForm.leaveType] ?? 0;
  }, [currentUser, applyForm.leaveType]);

  const stats = useMemo(
    () => ({
      total: scopedLeaves.length,
      pendingLead: scopedLeaves.filter((l) => l.status === 'Pending with Lead').length,
      recommended: scopedLeaves.filter((l) => l.status === 'Recommended by Lead').length,
      approved: scopedLeaves.filter((l) => l.status === 'Approved').length,
      rejected: scopedLeaves.filter(
        (l) => l.status === 'Declined by Lead' || l.status === 'Rejected by Admin'
      ).length,
    }),
    [scopedLeaves]
  );

  const handleApplySubmit = (e) => {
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

    const created = applyLeave(
      {
        leaveType: applyForm.leaveType,
        fromDate: applyForm.fromDate,
        toDate: applyForm.toDate,
        days: calculatedDays,
        reason: applyForm.reason.trim(),
        documentName: applyForm.documentName,
      },
      currentUser?.id
    );
    toast.success(`Leave ${created.id} submitted (Pending with Lead).`);
    setApplyOpen(false);
    setApplyForm({
      leaveType: 'Casual Leave',
      fromDate: todayIso(),
      toDate: todayIso(),
      reason: '',
      documentName: '',
    });
    setErrors({});
  };

  const handleReviewConfirm = () => {
    if (!reviewDialog) return;
    if (reviewDialog.stage === 'lead') {
      leadReviewLeave(
        reviewDialog.leave.id,
        reviewDialog.decision,
        reviewerRemarks.trim(),
        currentUser?.id
      );
      toast.success(`Leave ${reviewDialog.leave.id} marked "${reviewDialog.decision}".`);
    } else {
      adminReviewLeave(
        reviewDialog.leave.id,
        reviewDialog.decision,
        reviewerRemarks.trim(),
        currentUser?.id
      );
      toast.success(`Leave ${reviewDialog.leave.id} marked "${reviewDialog.decision}".`);
    }
    setReviewDialog(null);
    setReviewerRemarks('');
  };

  const handleCancelConfirm = () => {
    if (!cancelTarget) return;
    cancelLeave(cancelTarget.id, currentUser?.id);
    toast.info(`Withdrew leave request ${cancelTarget.id}.`);
    setCancelTarget(null);
  };

  const columns = [
    ...(!isEmployee
      ? [
          {
            key: 'employee',
            label: 'Employee',
            render: (row) => {
              const emp = employees.find((e) => e.id === row.employeeId);
              return (
                <div className="person-cell">
                  <Avatar name={emp?.fullName || row.employeeId} src={emp?.profileImage} size="xs" />
                  <div className="person-cell-info">
                    <span className="person-cell-name">{emp?.fullName || row.employeeId}</span>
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
            render: (row) => <span className="mono-id">{row.id}</span>,
          },
        ]),
    { key: 'leaveType', label: 'Leave Type', render: (row) => <span className="font-semibold">{row.leaveType}</span> },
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
        {isEmployee && (
          <div className="page-header-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setErrors({});
                setApplyOpen(true);
              }}
            >
              <CalendarPlus size={16} />
              Apply Leave
            </button>
          </div>
        )}
      </div>

      {/* Employee Leave Balances */}
      {isEmployee && (
        <div className="leave-balance-grid">
          {Object.entries(DEFAULT_LEAVE_QUOTA).map(([type, quota]) => {
            const rem = currentUser?.leaveBalance?.[type] ?? quota;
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
            {filteredLeaves.length} application(s)
          </span>
        </div>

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
          totalItems={filteredLeaves.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Employee Apply Leave Modal */}
      <Modal
        isOpen={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Apply for Leave"
        subtitle="New requests start as 'Pending with Lead' before moving to HR Admin."
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setApplyOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="apply-leave-form" className="btn btn-primary">
              Submit Application
            </button>
          </>
        }
      >
        <form id="apply-leave-form" onSubmit={handleApplySubmit} className="form-grid">
          <FormSelect
            label="Leave Type"
            name="leaveType"
            value={applyForm.leaveType}
            onChange={(e) => setApplyForm({ ...applyForm, leaveType: e.target.value })}
            options={LEAVE_TYPES.map((t) => ({
              value: t,
              label: `${t} (${currentUser?.leaveBalance?.[t] ?? DEFAULT_LEAVE_QUOTA[t]}d available)`,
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
            onFileSelect={({ name }) => setApplyForm((prev) => ({ ...prev, documentName: name }))}
            onClear={() => setApplyForm((prev) => ({ ...prev, documentName: '' }))}
            fullWidth
          />
        </form>
      </Modal>

      {/* Details & Multi-Stage Remarks Modal */}
      <Modal
        isOpen={Boolean(viewingLeave)}
        onClose={() => setViewingLeave(null)}
        title={viewingLeave ? `Leave Application — ${viewingLeave.id}` : ''}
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
                  {employees.find((e) => e.id === viewingLeave.employeeId)?.fullName || viewingLeave.employeeId}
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
              <span className="leave-doc-badge" style={{ width: 'fit-content' }}>
                <Paperclip size={13} />
                {viewingLeave.documentName}
              </span>
            )}

            <div className="info-banner">
              <div>
                <strong>Stage 1 — Lead (Supervisor) Review:</strong>{' '}
                {viewingLeave.leadReviewedBy ? (
                  <>
                    {employees.find((e) => e.id === viewingLeave.leadReviewedBy)?.fullName || viewingLeave.leadReviewedBy}{' '}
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
                    {employees.find((e) => e.id === viewingLeave.adminReviewedBy)?.fullName || viewingLeave.adminReviewedBy}{' '}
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
        tone={
          reviewDialog?.decision === 'Approved' || reviewDialog?.decision === 'Recommended by Lead'
            ? 'success'
            : 'danger'
        }
        title={`Confirm "${reviewDialog?.decision}"?`}
        message={
          reviewDialog
            ? `Update leave ${reviewDialog.leave.id} (${reviewDialog.leave.days}d ${reviewDialog.leave.leaveType}) to "${reviewDialog.decision}"?${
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
        tone="danger"
        title="Withdraw Leave Request?"
        message={`Remove your pending request ${cancelTarget?.id}?`}
        confirmLabel="Withdraw"
      />
    </div>
  );
}
