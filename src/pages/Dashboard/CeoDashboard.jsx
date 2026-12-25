import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  MoreHorizontal,
  Network,
  Plus,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { CHART_COLORS, TASK_STATUS_COLORS } from '../../utils/constants';
import { formatRelativeTime } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { Avatar } from '../../components/Common/Avatar';
import { StatusBadge } from '../../components/Common/StatusBadge';

export function CeoDashboard() {
  const { currentUser } = useAuth();
  const {
    employees,
    projects,
    tasks,
    leaves,
    timesheets,
    activities,
    getProjectProgress,
  } = useData();
  const navigate = useNavigate();

  const metrics = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.status === 'Active').length;
    const inactiveEmployees = employees.length - activeEmployees;
    const activeProjects = projects.filter(
      (p) => p.isActive !== false && (p.status === 'In Progress' || p.status === 'Planning')
    ).length;
    const activeTasks = tasks.filter((t) => t.isActive !== false);
    const pendingTasks = activeTasks.filter((t) => t.status === 'Pending').length;
    const completedTasks = activeTasks.filter((t) => t.status === 'Completed').length;
    const pendingLeaves = leaves.filter(
      (l) => l.status === 'Pending with Lead' || l.status === 'Recommended by Lead'
    ).length;

    return {
      totalEmployees: employees.length,
      activeEmployees,
      inactiveEmployees,
      activeProjects,
      totalTasks: activeTasks.length,
      pendingTasks,
      completedTasks,
      pendingLeaves,
    };
  }, [employees, projects, tasks, leaves]);

  const projectProgressData = useMemo(
    () =>
      projects
        .filter((p) => p.isActive !== false)
        .map((p) => ({
          id: p.id,
          name: p.name,
          client: p.clientName,
          status: p.status,
          Progress: getProjectProgress(p.id),
        })),
    [projects, getProjectProgress]
  );

  const employeeActivityData = useMemo(() => {
    return employees
      .filter((e) => e.roleType === 'employee' && e.status === 'Active')
      .map((emp) => {
        const hrs = timesheets
          .filter((ts) => ts.employeeId === emp.id && ts.date.startsWith('2026-12'))
          .reduce((s, ts) => s + Number(ts.hours || 0), 0);
        const done = tasks.filter(
          (t) => t.assignedTo === emp.id && t.status === 'Completed' && t.isActive !== false
        ).length;
        return {
          name: emp.fullName.split(' ')[0],
          Hours: Number(hrs.toFixed(1)),
          Completed: done,
        };
      })
      .sort((a, b) => b.Hours - a.Hours)
      .slice(0, 7);
  }, [employees, timesheets, tasks]);

  const taskStatusDonut = useMemo(() => {
    const counts = {};
    tasks
      .filter((t) => t.isActive !== false)
      .forEach((t) => {
        counts[t.status] = (counts[t.status] || 0) + 1;
      });
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: TASK_STATUS_COLORS[name] || CHART_COLORS.slate,
    }));
  }, [tasks]);

  const boardColumns = useMemo(() => {
    const active = tasks.filter((t) => t.isActive !== false);
    return [
      {
        key: 'not-started',
        title: 'Not Started',
        items: active.filter((t) => t.status === 'Pending'),
      },
      {
        key: 'in-progress',
        title: 'In-Progress',
        items: active.filter((t) => t.status === 'In Progress'),
      },
      {
        key: 'completed',
        title: 'Completed',
        items: active.filter((t) => t.status === 'Submitted for Review'),
      },
      {
        key: 'verified',
        title: 'Verified',
        items: active.filter(
          (t) => t.status === 'Completed' && Array.isArray(t.reviewHistory) && t.reviewHistory.length > 0
        ),
      },
      {
        key: 'done',
        title: 'Done',
        items: active.filter(
          (t) => t.status === 'Completed' && (!Array.isArray(t.reviewHistory) || t.reviewHistory.length === 0)
        ),
      },
    ];
  }, [tasks]);

  const formatShortDate = (iso) => {
    if (!iso) return 'No date';
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  };

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="dash-welcome">
        <div className="dash-welcome-copy">
          <h1>CEO Overview — {currentUser?.fullName?.split(' ')[0]}</h1>
          <p>
            Company-wide executive snapshot across workforce status, active projects, task
            execution, and leave approvals.
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/hierarchy')}>
            <Network size={16} />
            Org Hierarchy
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/projects')}>
            <Briefcase size={16} />
            View Projects
          </button>
        </div>
      </div>

      {/* 5-Column Task Pipeline Board */}
      <section className="ceo-board-wrap" aria-label="Task Pipeline Board">
        <div className="ceo-board-grid">
          {boardColumns.map((col) => (
            <div key={col.key} className="ceo-board-col">
              <div className="ceo-board-col-head">
                <h3>{col.title}</h3>
                <button
                  type="button"
                  className="ceo-board-more-btn"
                  onClick={() => navigate('/tasks')}
                  title={`View ${col.title} tasks`}
                  aria-label={`View ${col.title} tasks`}
                >
                  <MoreHorizontal size={16} />
                </button>
              </div>

              <div className="ceo-board-cards">
                {col.items.length === 0 ? (
                  <div className="ceo-board-empty">No tasks</div>
                ) : (
                  col.items.slice(0, 3).map((task) => {
                    const assignee = employees.find((e) => e.id === task.assignedTo);
                    return (
                      <div
                        key={task.id}
                        className="ceo-board-card"
                        onClick={() => navigate('/tasks')}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            navigate('/tasks');
                          }
                        }}
                      >
                        <div className="ceo-board-card-title">{task.title}</div>
                        <div className="ceo-board-date-pill">
                          <Calendar size={12} />
                          <span>{formatShortDate(task.dueDate)}</span>
                        </div>
                        <div className="ceo-board-card-foot">
                          <span className="ceo-board-task-id">{task.id}</span>
                          {assignee && (
                            <Avatar
                              name={assignee.fullName}
                              src={assignee.profileImage}
                              size="xs"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                className="ceo-board-add-btn"
                onClick={() => navigate('/tasks')}
              >
                <Plus size={14} />
                <span>Add Task</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 8 Requested CEO KPI Cards */}
      <div className="dash-kpi-grid-supervisor">
        <StatCard
          label="Total Employees"
          value={metrics.totalEmployees}
          icon={Users}
          tone="blue"
          hint="Entire company roster"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Active Employees"
          value={metrics.activeEmployees}
          icon={UserCheck}
          tone="green"
          hint="Currently active"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Inactive Employees"
          value={metrics.inactiveEmployees}
          icon={UserX}
          tone="amber"
          hint="Deactivated profiles"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Active Projects"
          value={metrics.activeProjects}
          icon={Briefcase}
          tone="navy"
          hint="In progress / planning"
          onClick={() => navigate('/projects')}
        />
        <StatCard
          label="Total Tasks"
          value={metrics.totalTasks}
          icon={CheckSquare}
          tone="purple"
          hint="Active work items"
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          label="Pending Tasks"
          value={metrics.pendingTasks}
          icon={Clock}
          tone="amber"
          hint="Not yet started"
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          label="Completed Tasks"
          value={metrics.completedTasks}
          icon={CheckCircle2}
          tone="green"
          hint={`${Math.round((metrics.completedTasks / Math.max(metrics.totalTasks, 1)) * 100)}% completion rate`}
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          label="Pending Leave Applications"
          value={metrics.pendingLeaves}
          icon={CalendarClock}
          tone={metrics.pendingLeaves > 0 ? 'red' : 'green'}
          hint="With Lead or HR Admin"
          onClick={() => navigate('/leaves')}
        />
      </div>

      {/* Charts */}
      <div className="grid-asymmetric">
        <ChartCard
          title="Employee Activity (December Hours)"
          subtitle="Monthly working hours logged via timesheet entries"
        >
          <ResponsiveContainer width="100%" height={265}>
            <BarChart data={employeeActivityData} barSize={32}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} unit="h" />
              <Tooltip content={<CustomChartTooltip suffix=" hrs" />} />
              <Bar dataKey="Hours" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Task Status Breakdown" subtitle="Color-coded workflow distribution">
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie
                data={taskStatusDonut}
                dataKey="value"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={78}
                paddingAngle={3}
              >
                {taskStatusDonut.map((item) => (
                  <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip content={<CustomChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <DonutLegend items={taskStatusDonut} />
        </ChartCard>
      </div>

      {/* Project Progress Table + Recent Activities */}
      <div className="grid-asymmetric">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Project Progress</h3>
              <p className="panel-subtitle">Weighted delivery progress across active initiatives</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/projects')}>
              All projects
            </button>
          </div>
          <div className="panel-body flex-col gap-3">
            {projectProgressData.map((p) => (
              <div
                key={p.id}
                className="deadline-item"
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/projects/${p.id}`)}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="mono-id">{p.id}</span>
                    <span className="font-semibold" style={{ fontSize: 13 }}>
                      {p.name}
                    </span>
                  </div>
                  <div className="person-cell-sub">{p.client}</div>
                  <div style={{ marginTop: 6, maxWidth: 260 }}>
                    <ProgressBar value={p.Progress} size="sm" />
                  </div>
                </div>
                <StatusBadge status={p.status} />
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recent Activities</h3>
              <p className="panel-subtitle">Latest company-wide events</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/notifications')}>
              Timeline
            </button>
          </div>
          <div className="panel-body">
            <div className="activity-list">
              {activities.slice(0, 6).map((act) => {
                const actor = employees.find((e) => e.id === act.actorId);
                return (
                  <div key={act.id} className="activity-item">
                    {actor ? (
                      <Avatar name={actor.fullName} src={actor.profileImage} size="sm" />
                    ) : (
                      <span className={`activity-icon ${act.category}`}>
                        <Activity size={14} />
                      </span>
                    )}
                    <div className="activity-body">
                      <div className="activity-title">{act.title}</div>
                      <div className="activity-desc">{act.description}</div>
                      <div className="activity-meta">{formatRelativeTime(act.timestamp)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
