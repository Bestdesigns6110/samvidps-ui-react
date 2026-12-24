import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  FolderCheck,
  GitBranch,
  Plus,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
import { CHART_COLORS } from '../../utils/constants';
import { formatDate, formatRelativeTime, getDaysUntil } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { Avatar } from '../../components/Common/Avatar';

const CATEGORY_ICONS = {
  task: CheckSquare,
  leave: CalendarClock,
  project: Briefcase,
  assignment: GitBranch,
  employee: Users,
  role: ShieldCheck,
};

export function ManagerDashboard() {
  const { currentUser } = useAuth();
  const {
    employees,
    projects,
    tasks,
    leaves,
    activities,
    getProjectProgress,
  } = useData();
  const navigate = useNavigate();

  const metrics = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.status === 'Active').length;
    const activeProjects = projects.filter((p) => p.status === 'In Progress' || p.status === 'Planning').length;
    const completedProjects = projects.filter((p) => p.status === 'Completed').length;
    const activeTasks = tasks.filter((t) => t.isActive !== false);
    const pendingTasks = activeTasks.filter((t) => t.status !== 'Completed').length;
    const completedTasks = activeTasks.filter((t) => t.status === 'Completed').length;
    const pendingLeaves = leaves.filter((l) => l.status === 'Pending').length;

    return {
      totalEmployees: employees.length,
      activeEmployees,
      totalProjects: projects.length,
      activeProjects,
      completedProjects,
      totalTasks: activeTasks.length,
      pendingTasks,
      completedTasks,
      pendingLeaves,
    };
  }, [employees, projects, tasks, leaves]);

  // Project Performance Bar Chart
  const projectPerfData = useMemo(() => {
    return projects
      .filter((p) => p.isActive !== false)
      .slice(0, 6)
      .map((p) => ({
        name: p.id,
        fullName: p.name,
        Progress: getProjectProgress(p.id),
        Tasks: tasks.filter((t) => t.projectId === p.id && t.isActive !== false).length * 10,
      }));
  }, [projects, tasks, getProjectProgress]);

  // Project Status Distribution Donut
  const projectStatusData = useMemo(() => {
    const counts = {};
    projects.forEach((p) => {
      counts[p.status] = (counts[p.status] || 0) + 1;
    });
    const palette = {
      'In Progress': CHART_COLORS.primary,
      Completed: CHART_COLORS.success,
      'On Hold': CHART_COLORS.warning,
      Planning: CHART_COLORS.sky,
      Cancelled: CHART_COLORS.danger,
    };
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: palette[name] || CHART_COLORS.slate,
    }));
  }, [projects]);

  // Task Completion Overview Area Chart (6-month trend derived with live completion anchor)
  const taskTrendData = useMemo(() => {
    const completedNow = metrics.completedTasks;
    const pendingNow = metrics.pendingTasks;
    return [
      { month: 'Jul', Completed: 4, Pending: 9 },
      { month: 'Aug', Completed: 7, Pending: 11 },
      { month: 'Sep', Completed: 11, Pending: 10 },
      { month: 'Oct', Completed: 14, Pending: 12 },
      { month: 'Nov', Completed: Math.max(completedNow - 2, 5), Pending: pendingNow + 2 },
      { month: 'Dec', Completed: completedNow, Pending: pendingNow },
    ];
  }, [metrics.completedTasks, metrics.pendingTasks]);

  // Employee Productivity Bar Chart (top 6 active contributors)
  const productivityData = useMemo(() => {
    return employees
      .filter((e) => e.roleType === 'employee' && e.status === 'Active')
      .map((e) => {
        const myTasks = tasks.filter((t) => t.assignedTo === e.id && t.isActive !== false);
        const avgProgress =
          myTasks.length === 0
            ? 0
            : Math.round(myTasks.reduce((s, t) => s + t.progress, 0) / myTasks.length);
        return {
          name: e.fullName.split(' ')[0],
          Score: avgProgress,
          Completed: myTasks.filter((t) => t.status === 'Completed').length,
        };
      })
      .sort((a, b) => b.Score - a.Score)
      .slice(0, 6);
  }, [employees, tasks]);

  // Upcoming project deadlines
  const upcomingDeadlines = useMemo(() => {
    return projects
      .filter((p) => p.isActive !== false && p.status !== 'Completed' && p.status !== 'Cancelled')
      .map((p) => ({ ...p, daysLeft: getDaysUntil(p.endDate) }))
      .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999))
      .slice(0, 4);
  }, [projects]);

  const companyActivities = useMemo(() => activities.slice(0, 6), [activities]);
  const employeeActivities = useMemo(
    () =>
      activities
        .filter((a) => {
          const actor = employees.find((e) => e.id === a.actorId);
          return actor && actor.roleType === 'employee';
        })
        .slice(0, 5),
    [activities, employees]
  );

  return (
    <div className="flex-col gap-5 animate-fade">
      {/* Welcome Row */}
      <div className="dash-welcome">
        <div className="dash-welcome-copy">
          <h1>Good evening, {currentUser?.fullName?.split(' ')[0]}</h1>
          <p>
            Enterprise operations snapshot across all departments, projects, and active workforce.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/reports')}
          >
            <BarChart3 size={16} />
            View Reports
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/projects')}
          >
            <Plus size={16} />
            New Project
          </button>
        </div>
      </div>

      {/* 9 Manager KPI Cards (3x3 Clean Enterprise Grid) */}
      <div className="dash-kpi-grid-manager">
        <StatCard
          label="Total Employees"
          value={metrics.totalEmployees}
          icon={Users}
          tone="blue"
          hint="All registered staff"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Active Employees"
          value={metrics.activeEmployees}
          icon={UserCheck}
          tone="green"
          hint={`${Math.round((metrics.activeEmployees / Math.max(metrics.totalEmployees, 1)) * 100)}% workforce active`}
          trend="Healthy"
          trendTone="positive"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Total Projects"
          value={metrics.totalProjects}
          icon={Briefcase}
          tone="navy"
          hint="Portfolio initiatives"
          onClick={() => navigate('/projects')}
        />
        <StatCard
          label="Active Projects"
          value={metrics.activeProjects}
          icon={Activity}
          tone="sky"
          hint="In progress / planning"
          onClick={() => navigate('/projects')}
        />
        <StatCard
          label="Completed Projects"
          value={metrics.completedProjects}
          icon={FolderCheck}
          tone="green"
          hint="Delivered milestones"
          onClick={() => navigate('/projects')}
        />
        <StatCard
          label="Total Tasks"
          value={metrics.totalTasks}
          icon={CheckSquare}
          tone="purple"
          hint="Active work items"
          onClick={() => navigate('/reports')}
        />
        <StatCard
          label="Pending Tasks"
          value={metrics.pendingTasks}
          icon={Clock}
          tone="amber"
          hint="Awaiting completion"
          onClick={() => navigate('/reports')}
        />
        <StatCard
          label="Completed Tasks"
          value={metrics.completedTasks}
          icon={CheckCircle2}
          tone="green"
          hint={`${Math.round((metrics.completedTasks / Math.max(metrics.totalTasks, 1)) * 100)}% completion rate`}
          trendTone="positive"
          onClick={() => navigate('/reports')}
        />
        <StatCard
          label="Pending Leave Approvals"
          value={metrics.pendingLeaves}
          icon={CalendarClock}
          tone={metrics.pendingLeaves > 0 ? 'red' : 'blue'}
          hint="Awaiting supervisor action"
          trend={metrics.pendingLeaves > 0 ? 'Review' : 'Clear'}
          trendTone={metrics.pendingLeaves > 0 ? 'negative' : 'positive'}
          onClick={() => navigate('/reports')}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid-asymmetric">
        <ChartCard
          title="Project Performance"
          subtitle="Weighted completion progress across active portfolio projects"
        >
          <ResponsiveContainer width="100%" height={275}>
            <BarChart data={projectPerfData} barSize={32}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} unit="%" />
              <Tooltip content={<CustomChartTooltip suffix="%" />} />
              <Bar dataKey="Progress" name="Completion" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Project Status Distribution"
          subtitle="Current lifecycle split across all projects"
        >
          <ResponsiveContainer width="100%" height={195}>
            <PieChart>
              <Pie
                data={projectStatusData}
                cx="50%"
                cy="50%"
                innerRadius={56}
                outerRadius={82}
                paddingAngle={3}
                dataKey="value"
              >
                {projectStatusData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip content={<CustomChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <DonutLegend items={projectStatusData} />
        </ChartCard>
      </div>

      {/* Charts Row 2 */}
      <div className="grid-2">
        <ChartCard
          title="Task Completion Overview"
          subtitle="6-month trend of completed vs. open execution items"
        >
          <ResponsiveContainer width="100%" height={255}>
            <AreaChart data={taskTrendData}>
              <defs>
                <linearGradient id="mgrCompletedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#16A34A" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="mgrPendingGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomChartTooltip />} />
              <Area
                type="monotone"
                dataKey="Completed"
                stroke="#16A34A"
                strokeWidth={2.25}
                fillOpacity={1}
                fill="url(#mgrCompletedGrad)"
              />
              <Area
                type="monotone"
                dataKey="Pending"
                stroke="#2563EB"
                strokeWidth={2.25}
                fillOpacity={1}
                fill="url(#mgrPendingGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Employee Productivity"
          subtitle="Average task completion score across top active contributors"
        >
          <ResponsiveContainer width="100%" height={255}>
            <BarChart data={productivityData} layout="vertical" margin={{ left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} unit="%" />
              <YAxis dataKey="name" type="category" width={72} tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomChartTooltip suffix="%" />} />
              <Bar dataKey="Score" name="Avg Progress" fill={CHART_COLORS.navy} radius={[0, 6, 6, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Bottom Operational Lists */}
      <div className="grid-3">
        {/* Upcoming Project Deadlines */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Upcoming Project Deadlines</h3>
              <p className="panel-subtitle">Next scheduled delivery milestones</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/projects')}>
              View all
            </button>
          </div>
          <div className="panel-body">
            <div className="deadline-list">
              {upcomingDeadlines.map((p) => {
                const [, m, d] = p.endDate.split('-');
                const monthName = new Date(2026, Number(m) - 1, 1).toLocaleString('en-US', { month: 'short' });
                const prog = getProjectProgress(p.id);
                return (
                  <div
                    key={p.id}
                    className={`deadline-item ${p.daysLeft !== null && p.daysLeft < 0 ? 'overdue' : ''}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/projects/${p.id}`)}
                  >
                    <div className="deadline-left" style={{ flex: 1 }}>
                      <div className="deadline-date-box">
                        <span className="deadline-month">{monthName}</span>
                        <span className="deadline-day">{d}</span>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="person-cell-name truncate">{p.name}</div>
                        <div className="person-cell-sub truncate">
                          {p.clientName} • {p.daysLeft !== null ? `${p.daysLeft}d left` : formatDate(p.endDate)}
                        </div>
                        <div style={{ marginTop: 6 }}>
                          <ProgressBar value={prog} size="sm" />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Recent Company Activities */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recent Company Activities</h3>
              <p className="panel-subtitle">Live audit log across all modules</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="activity-list">
              {companyActivities.map((act) => {
                const Icon = CATEGORY_ICONS[act.category] || Activity;
                return (
                  <div key={act.id} className="activity-item">
                    <span className={`activity-icon ${act.category}`}>
                      <Icon size={15} />
                    </span>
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

        {/* Recent Employee Activities */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recent Employee Activities</h3>
              <p className="panel-subtitle">Updates triggered by contributors</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="activity-list">
              {employeeActivities.map((act) => {
                const actor = employees.find((e) => e.id === act.actorId);
                return (
                  <div key={act.id} className="activity-item">
                    <Avatar name={actor?.fullName || act.actorId} src={actor?.profileImage} size="sm" />
                    <div className="activity-body">
                      <div className="activity-title">{actor?.fullName || act.actorId}</div>
                      <div className="activity-desc">{act.title}</div>
                      <div className="activity-meta">
                        <StatusBadge status={act.category} showDot={false} />
                        <span>{formatRelativeTime(act.timestamp)}</span>
                      </div>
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
