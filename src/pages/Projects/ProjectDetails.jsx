import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  DollarSign,
  Edit3,
  FileText,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { listEmployees } from '../../services/employeeApi';
import { getProjectById, updateProjectApi } from '../../services/projectApi';
import { listRoles } from '../../services/roleApi';
import { CHART_COLORS, TASK_STATUS_COLORS } from '../../utils/constants';
import {
  formatCurrency,
  formatDate,
  formatRelativeTime,
  isOverdue,
} from '../../utils/formatters';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Avatar } from '../../components/Common/Avatar';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { EmptyState } from '../../components/Common/EmptyState';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import './Projects.css';

export function ProjectDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser, roleType } = useAuth();
  const { toast } = useToast();
  const {
    tasks,
    activities,
    employees,
    roles: cachedRoles,
    logActivity,
    getProjectSupervisor,
    getProjectEmployees,
    getProjectProgress,
  } = useData();

  const canAssignEmployees = roleType === 'lead' || roleType === 'ceo' || roleType === 'admin';

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  // Assign Employees modal state (available to Lead, CEO, Admin)
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [availableEmployees, setAvailableEmployees] = useState([]);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignError, setAssignError] = useState('');
  const [assignSearch, setAssignSearch] = useState('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
  const [savingAssign, setSavingAssign] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadProject() {
      setLoading(true);
      setError('');
      try {
        const data = await getProjectById(id, { signal: controller.signal });
        if (active) setProject(data);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setProject(null);
        setError(err?.message || `Unable to load project "${id}".`);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProject();
    return () => {
      active = false;
      controller.abort();
    };
  }, [id, refreshKey]);

  const supervisor = useMemo(
    () => (project ? project.supervisor || getProjectSupervisor(project.id) : null),
    [project, getProjectSupervisor]
  );
  const team = useMemo(
    () =>
      project
        ? Array.isArray(project.teamMembers)
          ? project.teamMembers
          : getProjectEmployees(project.id)
        : [],
    [project, getProjectEmployees]
  );

  // Load active Employee-role users whenever the Assign Employees modal opens
  useEffect(() => {
    if (!assignModalOpen) return undefined;

    const controller = new AbortController();
    let active = true;

    async function fetchEmployeesForAssign() {
      setAssignLoading(true);
      setAssignError('');
      try {
        const [empResult, roleResult] = await Promise.all([
          listEmployees(
            { status: 'Active', page: 1, pageSize: 1000, sortBy: 'fullName', sortOrder: 'asc' },
            { signal: controller.signal }
          ),
          listRoles({ page: 1, pageSize: 1000 }, { signal: controller.signal }).catch(() => ({
            items: cachedRoles,
          })),
        ]);
        if (!active) return;

        const roleMap = {};
        (roleResult.items || cachedRoles || []).forEach((r) => {
          if (r?.id) roleMap[String(r.id)] = r;
        });

        const emps = (empResult.items || [])
          .filter((emp) => {
            if (!emp || !emp.id || emp.status === 'Inactive') return false;
            const roleObj = roleMap[String(emp.roleId)];
            const rawType = String(roleObj?.systemType || emp.roleType || '').toLowerCase();
            const rawName = String(roleObj?.name || '').trim().toLowerCase();
            return rawType === 'employee' || rawName === 'employee';
          })
          .map((emp) => ({ ...emp, id: String(emp.id) }))
          .sort((a, b) => String(a.fullName || a.id).localeCompare(String(b.fullName || b.id)));

        setAvailableEmployees(emps);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setAssignError(err?.message || 'Failed to load employees.');
      } finally {
        if (active) setAssignLoading(false);
      }
    }

    fetchEmployeesForAssign();
    return () => {
      active = false;
      controller.abort();
    };
  }, [assignModalOpen, cachedRoles]);

  const availableEmployeeMap = useMemo(() => {
    const map = {};
    availableEmployees.forEach((emp) => {
      map[String(emp.id)] = emp;
    });
    return map;
  }, [availableEmployees]);

  const filteredAssignEmployees = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    if (!q) return availableEmployees;
    return availableEmployees.filter(
      (emp) =>
        String(emp.fullName || '').toLowerCase().includes(q) ||
        String(emp.id || '').toLowerCase().includes(q) ||
        String(emp.department || '').toLowerCase().includes(q) ||
        String(emp.jobTitle || '').toLowerCase().includes(q)
    );
  }, [availableEmployees, assignSearch]);

  const allFilteredEmployeesSelected =
    filteredAssignEmployees.length > 0 &&
    filteredAssignEmployees.every((emp) => selectedEmployeeIds.includes(String(emp.id)));

  const openAssignModal = () => {
    if (!project) return;
    const existingIds = Array.isArray(project.assignedTo)
      ? project.assignedTo.map(String)
      : team.map((m) => String(m.id));
    setSelectedEmployeeIds(existingIds);
    setAssignSearch('');
    setAssignError('');
    setAssignModalOpen(true);
  };

  useEffect(() => {
    if (!canAssignEmployees || !project || searchParams.get('assign') !== '1') return;
    const existingIds = Array.isArray(project.assignedTo)
      ? project.assignedTo.map(String)
      : team.map((m) => String(m.id));
    setSelectedEmployeeIds(existingIds);
    setAssignSearch('');
    setAssignError('');
    setAssignModalOpen(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('assign');
    setSearchParams(nextParams, { replace: true });
  }, [canAssignEmployees, project, searchParams, setSearchParams, team]);

  const toggleAssignEmployee = (empId) => {
    const key = String(empId);
    setSelectedEmployeeIds((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSelectAllFilteredEmployees = () => {
    const ids = filteredAssignEmployees.map((emp) => String(emp.id));
    if (ids.length === 0) return;
    setSelectedEmployeeIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const handleClearAssignEmployees = () => {
    const empIdSet = new Set(availableEmployees.map((e) => String(e.id)));
    // Keep non-employee IDs (e.g. assigned Leads) intact when clearing employee selections
    setSelectedEmployeeIds((prev) => prev.filter((id) => !empIdSet.has(String(id))));
  };

  const handleSaveAssignments = async () => {
    if (!project || savingAssign) return;
    setSavingAssign(true);
    setAssignError('');
    try {
      const updated = await updateProjectApi(project.id, {
        assignedTo: Array.from(new Set(selectedEmployeeIds.map(String))),
      });
      setProject(updated);
      logActivity?.({
        actorId: currentUser?.id,
        category: 'assignment',
        projectId: project.id,
        title: `Updated team for ${project.name}`,
        description: `${selectedEmployeeIds.length} member(s) assigned.`,
      });
      toast.success(`Team assignments updated for "${project.name}".`);
      setAssignModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      const msg = err?.message || 'Failed to update assigned employees.';
      setAssignError(msg);
      toast.error(msg);
    } finally {
      setSavingAssign(false);
    }
  };

  const selectedOnlyEmployeeIds = useMemo(() => {
    const empIdSet = new Set(availableEmployees.map((e) => String(e.id)));
    return selectedEmployeeIds.filter((id) => empIdSet.has(String(id)));
  }, [selectedEmployeeIds, availableEmployees]);
  const projectTasks = useMemo(
    () =>
      project
        ? Array.isArray(project.tasks)
          ? project.tasks.filter((t) => t.isActive !== false)
          : tasks.filter((t) => t.projectId === project.id && t.isActive !== false)
        : [],
    [project, tasks]
  );
  const progress = useMemo(
    () =>
      project
        ? typeof project.progress === 'number'
          ? project.progress
          : getProjectProgress(project.id)
        : 0,
    [project, getProjectProgress]
  );
  const projectActivities = useMemo(
    () =>
      project
        ? Array.isArray(project.activities)
          ? project.activities.slice(0, 8)
          : activities.filter((a) => a.projectId === project.id).slice(0, 8)
        : [],
    [project, activities]
  );

  const taskSummary = useMemo(() => {
    const counts = {
      Pending: 0,
      'In Progress': 0,
      'Submitted for Review': 0,
      Completed: 0,
      'On Hold': 0,
    };
    projectTasks.forEach((t) => {
      counts[t.status] = (counts[t.status] || 0) + 1;
    });
    return Object.entries(counts)
      .filter(([, val]) => val > 0)
      .map(([name, value]) => ({ name, value, color: TASK_STATUS_COLORS[name] || CHART_COLORS.slate }));
  }, [projectTasks]);

  const upcomingDeadlines = useMemo(
    () =>
      projectTasks
        .filter((t) => t.status !== 'Completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 5),
    [projectTasks]
  );

  if (loading) {
    return (
      <div className="panel panel-padded">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="panel panel-padded">
        <EmptyState
          icon={AlertCircle}
          title={error ? 'Unable to load project' : 'Project not found'}
          description={error || `No project matches ID "${id}".`}
          action={
            <div className="flex items-center gap-2">
              {error && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRefreshKey((k) => k + 1)}
                >
                  Retry
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={() => navigate('/projects')}>
                Back to Projects
              </button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex-col gap-5 animate-fade">
      <Link to="/projects" className="back-link">
        <ArrowLeft size={14} />
        Back to Projects
      </Link>

      {/* Project Hero */}
      <div className="detail-hero">
        <div className="detail-hero-info" style={{ flex: 1 }}>
          <div className="detail-hero-title">
            <span className="mono-id">{project.id}</span>
            <h2>{project.name}</h2>
            <StatusBadge status={project.status} />
            <StatusBadge status={project.priority} showDot={false} />
          </div>
          <p style={{ fontSize: 14, color: '#475569', maxWidth: 780, lineHeight: 1.6 }}>
            {project.description}
          </p>
          <div className="detail-hero-meta" style={{ marginTop: 4 }}>
            <span className="detail-hero-meta-item">
              <Building2 size={15} />
              {project.clientName}
            </span>
            <span className="detail-hero-meta-item">
              <Calendar size={15} />
              {formatDate(project.startDate)} → {formatDate(project.endDate)}
            </span>
            <span className="detail-hero-meta-item">
              <DollarSign size={15} />
              {formatCurrency(project.budget)}
            </span>
            {project.bidQuotationNumber && (
              <span className="detail-hero-meta-item">
                <FileText size={15} />
                Source bid {project.bidQuotationNumber}
              </span>
            )}
          </div>
        </div>
        <div className="flex-col gap-3" style={{ minWidth: 200, alignItems: 'flex-end' }}>
          {(roleType === 'ceo' || roleType === 'admin') && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate(`/projects/${project.projectCode || project.id}/edit`)}
            >
              <Edit3 size={14} />
              Edit Project
            </button>
          )}
          <div style={{ width: '100%' }}>
            <span className="meta-label" style={{ display: 'block', marginBottom: 6 }}>
              Overall Progress
            </span>
            <ProgressBar value={progress} size="lg" />
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="project-kpi-strip">
        <div className="panel panel-padded">
          <span className="meta-label">Assigned Supervisor</span>
          {supervisor ? (
            <div className="person-cell" style={{ marginTop: 10 }}>
              <Avatar name={supervisor.fullName} src={supervisor.profileImage} size="sm" />
              <div>
                <div className="person-cell-name">{supervisor.fullName}</div>
                <div className="person-cell-sub">{supervisor.id}</div>
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 10, fontSize: 13, color: '#64748B' }}>Not assigned yet</div>
          )}
        </div>
        <div className="panel panel-padded">
          <span className="meta-label">Team Members</span>
          <div className="stat-card-value" style={{ marginTop: 8 }}>
            {team.length}
          </div>
          <span className="person-cell-sub">Active contributors</span>
        </div>
        <div className="panel panel-padded">
          <span className="meta-label">Total Tasks</span>
          <div className="stat-card-value" style={{ marginTop: 8 }}>
            {projectTasks.length}
          </div>
          <span className="person-cell-sub">
            {projectTasks.filter((t) => t.status === 'Completed').length} completed
          </span>
        </div>
        <div className="panel panel-padded">
          <span className="meta-label">Overdue Items</span>
          <div className="stat-card-value text-danger" style={{ marginTop: 8 }}>
            {projectTasks.filter((t) => isOverdue(t.dueDate, t.status)).length}
          </div>
          <span className="person-cell-sub">Past target due date</span>
        </div>
      </div>

      {/* Team & Task Summary Chart */}
      <div className="grid-asymmetric">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Project Team ({team.length})</h3>
              <p className="panel-subtitle">Allocated engineers, designers, and specialists</p>
            </div>
            {canAssignEmployees && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openAssignModal}
              >
                <UserPlus size={15} />
                Assign Employees
              </button>
            )}
          </div>
          <div className="panel-body">
            {team.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No team members assigned"
                description="Supervisors allocate team members from their Project Assignments panel."
              />
            ) : (
              <div className="team-list-grid">
                {team.map((member) => (
                  <div
                    key={member.id}
                    className="team-member-card"
                    onClick={() => navigate(`/employees/${member.id}`)}
                  >
                    <Avatar name={member.fullName} src={member.profileImage} size="md" />
                    <div style={{ minWidth: 0 }}>
                      <div className="person-cell-name truncate">{member.fullName}</div>
                      <div className="person-cell-sub truncate">{member.designation}</div>
                      <span className="mono-id" style={{ marginTop: 4 }}>
                        {member.id}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <ChartCard title="Task Summary" subtitle="Breakdown of active work items">
          {taskSummary.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks created"
              description="Task summary will appear once the supervisor schedules deliverables."
            />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie
                    data={taskSummary}
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {taskSummary.map((item) => (
                      <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <DonutLegend items={taskSummary} />
            </>
          )}
        </ChartCard>
      </div>

      {/* Deadlines & Activity History */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Important Deadlines</h3>
              <p className="panel-subtitle">Next due tasks under {project.id}</p>
            </div>
          </div>
          <div className="panel-body">
            {upcomingDeadlines.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="All deliverables completed"
                description="No open deadlines remain for this project."
              />
            ) : (
              <div className="deadline-list">
                {upcomingDeadlines.map((t) => {
                  const overdue = isOverdue(t.dueDate, t.status);
                  const assignee = employees.find((e) => e.id === t.assignedTo);
                  return (
                    <div key={t.id} className={`deadline-item ${overdue ? 'overdue' : ''}`}>
                      <div style={{ minWidth: 0 }}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="person-cell-name">{t.title}</span>
                          {overdue && <span className="overdue-chip">Overdue</span>}
                        </div>
                        <div className="person-cell-sub">
                          {t.id} • {assignee?.fullName || t.assignedTo} • Due {formatDate(t.dueDate)}
                        </div>
                      </div>
                      <StatusBadge status={t.status} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Activity History</h3>
              <p className="panel-subtitle">Recent project changes and milestones</p>
            </div>
          </div>
          <div className="panel-body">
            {projectActivities.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No activity logged yet"
                description="Changes related to this project will appear here automatically."
              />
            ) : (
              <div className="activity-list">
                {projectActivities.map((act) => (
                  <div key={act.id} className="activity-item">
                    <span className={`activity-icon ${act.category}`}>
                      <Activity size={15} />
                    </span>
                    <div className="activity-body">
                      <div className="activity-title">{act.title}</div>
                      <div className="activity-desc">{act.description}</div>
                      <div className="activity-meta">{formatRelativeTime(act.timestamp)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Assign Employees Modal (Lead, CEO, Admin) */}
      <Modal
        isOpen={assignModalOpen}
        onClose={() => {
          if (!savingAssign) setAssignModalOpen(false);
        }}
        title={`Assign Employees — ${project.name}`}
        subtitle={`Select employees to assign to ${project.id}. Existing Leads remain assigned.`}
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setAssignModalOpen(false)}
              disabled={savingAssign}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSaveAssignments}
              disabled={savingAssign || assignLoading}
            >
              {savingAssign ? 'Saving...' : 'Save Assignments'}
            </button>
          </>
        }
      >
        <div className="flex-col gap-3">
          <div className="proj-assign-header">
            <span className="form-label">
              Employees
              {selectedOnlyEmployeeIds.length > 0 && (
                <span className="proj-assign-count">
                  {selectedOnlyEmployeeIds.length} selected
                </span>
              )}
            </span>
            <div className="proj-assign-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleSelectAllFilteredEmployees}
                disabled={filteredAssignEmployees.length === 0 || allFilteredEmployeesSelected}
              >
                Select all
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClearAssignEmployees}
                disabled={selectedOnlyEmployeeIds.length === 0}
              >
                Clear
              </button>
            </div>
          </div>

          {selectedOnlyEmployeeIds.length > 0 && (
            <div className="proj-assign-selected">
              {selectedOnlyEmployeeIds.map((empId) => {
                const member = availableEmployeeMap[String(empId)];
                const label = member?.fullName || empId;
                return (
                  <span key={empId} className="proj-assign-chip">
                    <span>{label}</span>
                    <button
                      type="button"
                      className="proj-assign-chip-remove"
                      onClick={() => toggleAssignEmployee(empId)}
                      aria-label={`Remove ${label}`}
                      title={`Remove ${label}`}
                    >
                      <X size={11} />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          <div className="proj-assign-box">
            <div className="proj-assign-search">
              <Search size={14} className="text-muted" aria-hidden="true" />
              <input
                type="text"
                className="proj-assign-search-input"
                value={assignSearch}
                onChange={(e) => setAssignSearch(e.target.value)}
                placeholder="Search employees by name, ID, department..."
              />
              {assignSearch && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon-sm"
                  onClick={() => setAssignSearch('')}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="proj-assign-list" role="group" aria-label="Employees list">
              {assignLoading && availableEmployees.length === 0 ? (
                <div className="proj-assign-empty">Loading employees...</div>
              ) : assignError && availableEmployees.length === 0 ? (
                <div className="proj-assign-empty text-danger">{assignError}</div>
              ) : filteredAssignEmployees.length === 0 ? (
                <div className="proj-assign-empty">No matching employees found.</div>
              ) : (
                filteredAssignEmployees.map((member) => {
                  const idStr = String(member.id);
                  const checked = selectedEmployeeIds.includes(idStr);
                  const metaParts = [idStr, member.jobTitle || member.department].filter(Boolean);
                  return (
                    <label
                      key={idStr}
                      className={`proj-assign-option ${checked ? 'checked' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAssignEmployee(idStr)}
                      />
                      <Avatar name={member.fullName || idStr} src={member.profileImage} size="xs" />
                      <span className="proj-assign-option-body">
                        <span className="proj-assign-option-name">
                          {member.fullName || idStr}
                        </span>
                        <span className="proj-assign-option-meta">{metaParts.join(' • ')}</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {assignError && availableEmployees.length > 0 && (
            <span className="form-error">{assignError}</span>
          )}
        </div>
      </Modal>
    </div>
  );
}
