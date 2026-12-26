import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  DollarSign,
  FileText,
  Users,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useData } from '../../context/DataContext';
import { getProjectById } from '../../services/projectApi';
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
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import './Projects.css';

export function ProjectDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    tasks,
    activities,
    employees,
    getProjectSupervisor,
    getProjectEmployees,
    getProjectProgress,
  } = useData();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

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
        <div style={{ minWidth: 200 }}>
          <span className="meta-label" style={{ display: 'block', marginBottom: 6 }}>
            Overall Progress
          </span>
          <ProgressBar value={progress} size="lg" />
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
    </div>
  );
}
