import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckSquare,
  Edit3,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { getTaskById, listTasks, updateMyTaskProgressApi } from '../../services/taskApi';
import { TASK_STATUSES } from '../../utils/constants';
import { formatDate, isOverdue } from '../../utils/formatters';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { EmptyState } from '../../components/Common/EmptyState';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { FormInput, FormSelect } from '../../components/Forms/FormControls';

export function MyTasks() {
  const { currentUser } = useAuth();
  const { projects, getProjectSupervisor } = useData();
  const { toast } = useToast();

  const [myTasks, setMyTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [updateModalTask, setUpdateModalTask] = useState(null);
  const [detailTask, setDetailTask] = useState(null);
  const [updateForm, setUpdateForm] = useState({
    status: 'Pending',
    actualHours: '0',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reloadTasks = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!currentUser?.id) {
      setMyTasks([]);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function loadMyTasks() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listTasks(
          {
            assignedTo: currentUser.id,
            isActive: 'true',
            page: 1,
            pageSize: 1000,
            sortBy: 'dueDate',
            sortOrder: 'asc',
          },
          { signal: controller.signal }
        );
        if (!active) return;
        const items = (result.items || []).filter(
          (t) =>
            t.isActive !== false &&
            String(t.assignedTo || '') === String(currentUser.id)
        );
        setMyTasks(items);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load assigned projects and tasks.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMyTasks();
    return () => {
      active = false;
      controller.abort();
    };
  }, [currentUser?.id, refreshKey]);

  const openDetailModal = async (task) => {
    setDetailTask(task);
    try {
      const fresh = await getTaskById(task.id);
      if (fresh) setDetailTask(fresh);
    } catch {
      // Keep already-loaded task details visible if detail fetch fails
    }
  };

  const openUpdateModal = (task) => {
    setUpdateModalTask(task);
    setError('');
    setUpdateForm({
      status: TASK_STATUSES.includes(task.status) ? task.status : 'Pending',
      actualHours: String(task.actualHours ?? 0),
    });
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!updateModalTask) return;
    const hoursNum = Number(updateForm.actualHours);
    if (!Number.isFinite(hoursNum) || hoursNum < 0) {
      setError('Working hours must be 0 or greater.');
      return;
    }

    const est = Number(updateModalTask.estimatedHours || 0);
    let nextProgress = 0;
    if (updateForm.status === 'Completed') {
      nextProgress = 100;
    } else if (updateForm.status === 'In Progress') {
      nextProgress = est > 0 ? Math.min(95, Math.round((hoursNum / est) * 100)) : 50;
    }

    setSubmitting(true);
    setError('');
    try {
      await updateMyTaskProgressApi(updateModalTask.id, {
        status: updateForm.status,
        actualHours: Number(hoursNum.toFixed(2)),
        progress: nextProgress,
      });
      toast.success(
        `Updated ${updateModalTask.taskCode || updateModalTask.id} (${updateForm.status}, ${hoursNum}h).`
      );
      setUpdateModalTask(null);
      reloadTasks();
    } catch (err) {
      setError(err?.message || 'Failed to update task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Assigned Projects &amp; Tasks</h1>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadTasks}
            disabled={loading}
            title="Refresh tasks"
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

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
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadTasks}>
            Retry
          </button>
        </div>
      )}

      {/* Assigned Tasks Table */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">My Assigned Tasks</h3>
            <p className="panel-subtitle">Update your task status and working hours</p>
          </div>
        </div>
        {loading ? (
          <div style={{ padding: 16 }}>
            <LoadingSkeleton variant="table" count={5} />
          </div>
        ) : myTasks.length === 0 ? (
          <EmptyState icon={CheckSquare} title="No tasks assigned" description="Check back soon." />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project / Task</th>
                  <th>Lead</th>
                  <th>Start Date</th>
                  <th>Due Date</th>
                  <th>Hours (Act / Est)</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {myTasks.map((t) => {
                  const proj = projects.find((p) => String(p.id) === String(t.projectId));
                  const lead = getProjectSupervisor(t.projectId);
                  const overdue = isOverdue(t.dueDate, t.status);
                  const displayId = t.taskCode || t.id;
                  const projectName = t.projectName || proj?.name || t.projectId;
                  const leadName = t.supervisorName || t.leadName || lead?.fullName || '—';
                  return (
                    <tr key={t.id} className={overdue ? 'row-overdue' : undefined}>
                      <td>
                        <div className="font-semibold">{t.activityName || t.title}</div>
                        <div className="person-cell-sub">
                          <span className="mono-id">{displayId}</span> {projectName}
                          {t.packageName ? ` • ${t.packageName}` : ''}
                        </div>
                      </td>
                      <td>{leadName}</td>
                      <td>{formatDate(t.startDate)}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className={overdue ? 'text-danger font-semibold' : ''}>
                            {formatDate(t.dueDate)}
                          </span>
                          {overdue && <span className="overdue-chip">Overdue</span>}
                        </div>
                      </td>
                      <td className="tabular-nums font-semibold">
                        {t.actualHours ?? 0}h / {t.estimatedHours ?? 0}h
                      </td>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="text-right">
                        <div className="table-actions">
                          <button
                            type="button"
                            className="action-btn primary"
                            title="View details"
                            onClick={() => openDetailModal(t)}
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openUpdateModal(t)}
                          >
                            <Edit3 size={13} />
                            Update
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Update Status & Working Hours Modal */}
      <Modal
        isOpen={Boolean(updateModalTask)}
        onClose={submitting ? () => {} : () => setUpdateModalTask(null)}
        title={`Update Task — ${updateModalTask?.taskCode || updateModalTask?.id}`}
        subtitle={updateModalTask?.activityName || updateModalTask?.title}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setUpdateModalTask(null)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="update-task-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <form id="update-task-form" onSubmit={handleUpdateSubmit} className="form-grid">
          <FormSelect
            label="Status"
            name="status"
            value={updateForm.status}
            onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}
            options={TASK_STATUSES}
            required
            fullWidth
          />
          <FormInput
            label="Working Hours"
            name="actualHours"
            type="number"
            min="0"
            step="0.5"
            value={updateForm.actualHours}
            onChange={(e) => setUpdateForm({ ...updateForm, actualHours: e.target.value })}
            error={error}
            required
            fullWidth
          />
        </form>
      </Modal>

      {/* Task Details Modal */}
      <Modal
        isOpen={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={
          detailTask
            ? `${detailTask.taskCode || detailTask.id} — ${detailTask.activityName || detailTask.title}`
            : ''
        }
        subtitle="Task details & working hours"
        size="md"
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setDetailTask(null)}>
            Close
          </button>
        }
      >
        {detailTask && (
          <div className="flex-col gap-4">
            <p style={{ fontSize: 13.5, color: '#334155', lineHeight: 1.6 }}>
              {detailTask.description}
            </p>
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Status</span>
                <StatusBadge status={detailTask.status} />
              </div>
              <div className="meta-item">
                <span className="meta-label">Hours (Actual / Estimated)</span>
                <span className="meta-value font-bold tabular-nums">
                  {detailTask.actualHours ?? 0}h / {detailTask.estimatedHours ?? 0}h
                </span>
              </div>
              {detailTask.projectName && (
                <div className="meta-item">
                  <span className="meta-label">Project</span>
                  <span className="meta-value">
                    {detailTask.projectCode ? `${detailTask.projectCode} — ` : ''}
                    {detailTask.projectName}
                  </span>
                </div>
              )}
              {detailTask.packageName && (
                <div className="meta-item">
                  <span className="meta-label">Package</span>
                  <span className="meta-value">{detailTask.packageName}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
