import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  CheckSquare,
  Clock,
  Eye,
  Plus,
  Send,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { TASK_STATUSES } from '../../utils/constants';
import { formatDate, isOverdue, todayIso } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { EmptyState } from '../../components/Common/EmptyState';
import { Modal } from '../../components/Modals/Modal';
import {
  DatePicker,
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/Forms/FormControls';

export function MyTasks() {
  const { currentUser } = useAuth();
  const {
    tasks,
    projects,
    getEmployeeProjects,
    getProjectSupervisor,
    getProjectProgress,
    logTaskWork,
  } = useData();
  const { toast } = useToast();

  const [workModalTask, setWorkModalTask] = useState(null);
  const [detailTask, setDetailTask] = useState(null);
  const [workForm, setWorkForm] = useState({
    date: todayIso(),
    hours: '2',
    description: '',
    nextStatus: 'In Progress',
  });
  const [error, setError] = useState('');

  const myProjects = useMemo(
    () => (currentUser ? getEmployeeProjects(currentUser.id) : []),
    [currentUser, getEmployeeProjects]
  );

  const myTasks = useMemo(
    () => tasks.filter((t) => currentUser && t.assignedTo === currentUser.id && t.isActive !== false),
    [tasks, currentUser]
  );

  const openWorkModal = (task, submitDirectly = false) => {
    setWorkModalTask(task);
    setError('');
    setWorkForm({
      date: todayIso(),
      hours: '2',
      description: '',
      nextStatus: submitDirectly ? 'Submitted for Review' : task.status === 'Pending' ? 'In Progress' : task.status,
    });
  };

  const handleLogSubmit = (e) => {
    e.preventDefault();
    if (!workModalTask) return;
    if (!workForm.description.trim() || workForm.description.trim().length < 5) {
      setError('Please enter a brief work description.');
      return;
    }
    if (!workForm.hours || Number(workForm.hours) <= 0) {
      setError('Working hours must be greater than 0.');
      return;
    }
    logTaskWork(
      {
        taskId: workModalTask.id,
        date: workForm.date,
        hours: Number(workForm.hours),
        description: workForm.description.trim(),
        nextStatus: workForm.nextStatus,
      },
      currentUser?.id
    );
    toast.success(
      workForm.nextStatus === 'Submitted for Review'
        ? `Work logged and ${workModalTask.id} submitted for Lead review.`
        : `Logged ${workForm.hours}h on ${workModalTask.id} (added to Timesheet).`
    );
    setWorkModalTask(null);
  };

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Assigned Projects &amp; Tasks</h1>
          {/* <p className="page-subtitle">
            View assigned deliverables, log daily work descriptions &amp; hours (auto-synced to
            Timesheet), and submit completed tasks for Lead review.
          </p> */}
        </div>
      </div>

      {/* <div className="grid-kpi-4">
        <StatCard label="Assigned Projects" value={myProjects.length} icon={Briefcase} tone="blue" hint="Active project allocations" />
        <StatCard label="My Tasks" value={myTasks.length} icon={CheckSquare} tone="purple" hint="Open & completed" />
        <StatCard
          label="Pending / In Progress"
          value={myTasks.filter((t) => t.status === 'Pending' || t.status === 'In Progress').length}
          icon={Clock}
          tone="amber"
          hint="Needs updates"
        />
        <StatCard
          label="Submitted / Completed"
          value={myTasks.filter((t) => t.status === 'Submitted for Review' || t.status === 'Completed').length}
          icon={CheckCircle2}
          tone="green"
          hint="Sent or approved"
        />
      </div> */}

      {/* Assigned Projects Cards */}
      {/* <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Assigned Projects</h3>
        </div>
        <div className="panel-body">
          {myProjects.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No projects allocated"
              description="Your Lead will assign you to projects shortly."
            />
          ) : (
            <div className="grid-2">
              {myProjects.map((proj) => {
                const lead = getProjectSupervisor(proj.id);
                return (
                  <div key={proj.id} className="project-mini-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="mono-id">{proj.id}</span>
                      <StatusBadge status={proj.status} />
                    </div>
                    <h4 style={{ fontSize: 15 }}>{proj.name}</h4>
                    <p className="person-cell-sub">{proj.clientName}</p>
                    <div style={{ fontSize: 12.5, color: '#475569' }}>
                      Lead (Supervisor): <strong>{lead?.fullName || 'Unassigned'}</strong>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748B' }}>
                      {formatDate(proj.startDate)} → {formatDate(proj.endDate)}
                    </div>
                    <ProgressBar value={getProjectProgress(proj.id)} size="sm" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div> */}

      {/* Assigned Tasks Table */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">My Assigned Tasks</h3>
            <p className="panel-subtitle">Log daily progress, hours, and submit for Lead review</p>
          </div>
        </div>
        {myTasks.length === 0 ? (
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
                  const proj = projects.find((p) => p.id === t.projectId);
                  const lead = getProjectSupervisor(t.projectId);
                  const overdue = isOverdue(t.dueDate, t.status);
                  return (
                    <tr key={t.id} className={overdue ? 'row-overdue' : undefined}>
                      <td>
                        <div className="font-semibold">{t.title}</div>
                        <div className="person-cell-sub">
                          <span className="mono-id">{t.id}</span> {proj?.name}
                        </div>
                      </td>
                      <td>{lead?.fullName || '—'}</td>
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
                            onClick={() => setDetailTask(t)}
                          >
                            <Eye size={16} />
                          </button>
                          {t.status !== 'Completed' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openWorkModal(t, false)}
                              >
                                <Plus size={13} />
                                Log Work
                              </button>
                              {t.status !== 'Submitted for Review' && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => openWorkModal(t, true)}
                                >
                                  <Send size={13} />
                                  Submit
                                </button>
                              )}
                            </>
                          )}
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

      {/* Work Entry / Submit for Review Modal */}
      <Modal
        isOpen={Boolean(workModalTask)}
        onClose={() => setWorkModalTask(null)}
        title={
          workForm.nextStatus === 'Submitted for Review'
            ? `Submit for Review — ${workModalTask?.id}`
            : `Log Work Entry — ${workModalTask?.id}`
        }
        subtitle={workModalTask?.title}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setWorkModalTask(null)}>
              Cancel
            </button>
            <button type="submit" form="work-entry-form" className="btn btn-primary">
              {workForm.nextStatus === 'Submitted for Review' ? 'Log & Submit for Review' : 'Save Work Log'}
            </button>
          </>
        }
      >
        <form id="work-entry-form" onSubmit={handleLogSubmit} className="form-grid">
          <DatePicker
            label="Work Date"
            name="workDate"
            value={workForm.date}
            onChange={(e) => setWorkForm({ ...workForm, date: e.target.value })}
            required
          />
          <FormInput
            label="Working Hours"
            name="hours"
            type="number"
            min="0.5"
            max="16"
            step="0.5"
            value={workForm.hours}
            onChange={(e) => setWorkForm({ ...workForm, hours: e.target.value })}
            required
          />
          <FormSelect
            label="Update Task Status"
            name="nextStatus"
            value={workForm.nextStatus}
            onChange={(e) => setWorkForm({ ...workForm, nextStatus: e.target.value })}
            options={TASK_STATUSES.filter((st) => st !== 'Completed')}
            hint="Completed is granted after Lead approval"
            fullWidth
          />
          <FormTextarea
            label="Work Description"
            name="description"
            value={workForm.description}
            onChange={(e) => setWorkForm({ ...workForm, description: e.target.value })}
            placeholder="Summarize what you completed or updated today..."
            error={error}
            required
            fullWidth
          />
        </form>
      </Modal>

      {/* Task Details & Review Feedback Modal */}
      <Modal
        isOpen={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask ? `${detailTask.id} — ${detailTask.title}` : ''}
        subtitle="Task details, logged hours & Lead review comments"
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
            </div>
            {(detailTask.reviewHistory || []).length > 0 && (
              <div>
                <span className="meta-label" style={{ display: 'block', marginBottom: 6 }}>
                  Lead Review Comments
                </span>
                <div className="flex-col gap-2">
                  {detailTask.reviewHistory.map((rev) => (
                    <div key={rev.id} className="deadline-item">
                      <div>
                        <StatusBadge status={rev.action} showDot={false} />
                        <div style={{ fontSize: 13, marginTop: 4 }}>{rev.comment}</div>
                      </div>
                      <span className="person-cell-sub">{formatDate(rev.date)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
