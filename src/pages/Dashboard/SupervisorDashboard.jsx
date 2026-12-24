import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  GitBranch,
  Plus,
  Users,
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
import { CHART_COLORS } from '../../utils/constants';
import { formatDate, formatRelativeTime, isOverdue } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';

export function SupervisorDashboard() {
  const { currentUser } = useAuth();
  const {
    employees,
    tasks,
    leaves,
    activities,
    getSupervisorProjects,
    getSupervisorTeamIds,
    getProjectProgress,
  } = useData();
  const navigate = useNavigate();

  const myProjects = useMemo(
    () => (currentUser ? getSupervisorProjects(currentUser.id) : []),
    [currentUser, getSupervisorProjects]
  );

  const myProjectIds = useMemo(() => new Set(myProjects.map((p) => p.id)), [myProjects]);

  const myTeamIds = useMemo(
    () => (currentUser ? getSupervisorTeamIds(currentUser.id) : []),
    [currentUser, getSupervisorTeamIds]
  );

  const myTeam = useMemo(() => {
    const idSet = new Set(myTeamIds);
    return employees.filter((e) => idSet.has(e.id));
  }, [employees, myTeamIds]);

  const myTasks = useMemo(
    () => tasks.filter((t) => myProjectIds.has(t.projectId) && t.isActive !== false),
    [tasks, myProjectIds]
  );

  const myPendingLeaves = useMemo(() => {
    const idSet = new Set(myTeamIds);
    return leaves.filter((l) => l.status === 'Pending' && idSet.has(l.employeeId));
  }, [leaves, myTeamIds]);

  const metrics = useMemo(() => {
    const pendingTasks = myTasks.filter((t) => t.status !== 'Completed').length;
    const completedTasks = myTasks.filter((t) => t.status === 'Completed').length;
    const overdueTasks = myTasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
    return {
      assignedProjects: myProjects.length,
      assignedEmployees: myTeam.length,
      totalTasks: myTasks.length,
      pendingTasks,
      completedTasks,
      overdueTasks,
      pendingLeaves: myPendingLeaves.length,
    };
  }, [myProjects, myTeam, myTasks, myPendingLeaves]);

  // Project progress chart
  const projectProgressData = useMemo(
    () =>
      myProjects.map((p) => ({
        name: p.id,
        Progress: getProjectProgress(p.id),
      })),
    [myProjects, getProjectProgress]
  );

  // Employee task performance chart
  const teamPerformanceData = useMemo(
    () =>
      myTeam.map((emp) => {
        const empTasks = myTasks.filter((t) => t.assignedTo === emp.id);
        return {
          name: emp.fullName.split(' ')[0],
          Completed: empTasks.filter((t) => t.status === 'Completed').length,
          Active: empTasks.filter((t) => t.status !== 'Completed').length,
        };
      }),
    [myTeam, myTasks]
  );

  // Task status donut
  const taskStatusData = useMemo(() => {
    const counts = {};
    myTasks.forEach((t) => {
      counts[t.status] = (counts[t.status] || 0) + 1;
    });
    const palette = {
      'To Do': CHART_COLORS.slate,
      'In Progress': CHART_COLORS.primary,
      'In Review': CHART_COLORS.purple,
      Completed: CHART_COLORS.success,
      'On Hold': CHART_COLORS.warning,
    };
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: palette[name] || CHART_COLORS.slate,
    }));
  }, [myTasks]);

  const upcomingDeadlines = useMemo(
    () =>
      myTasks
        .filter((t) => t.status !== 'Completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 5),
    [myTasks]
  );

  const recentActivities = useMemo(
    () =>
      activities
        .filter(
          (a) =>
            myProjectIds.has(a.projectId) ||
            a.actorId === currentUser?.id ||
            myTeamIds.includes(a.actorId)
        )
        .slice(0, 6),
    [activities, myProjectIds, currentUser, myTeamIds]
  );

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="dash-welcome">
        <div className="dash-welcome-copy">
          <h1>Welcome back, {currentUser?.fullName?.split(' ')[0]}</h1>
          <p>
            Supervisor overview strictly scoped to your {myProjects.length} allocated projects and{' '}
            {myTeam.length} assigned team members.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/assignments')}
          >
            <GitBranch size={16} />
            Assign Team
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/tasks')}>
            <Plus size={16} />
            New Task
          </button>
        </div>
      </div>

      {/* 7 Supervisor KPI Cards */}
      <div className="dash-kpi-grid-supervisor">
        <StatCard
          label="My Assigned Projects"
          value={metrics.assignedProjects}
          icon={Briefcase}
          tone="blue"
          hint="Allocated by Manager"
          onClick={() => navigate('/assignments')}
        />
        <StatCard
          label="Total Assigned Employees"
          value={metrics.assignedEmployees}
          icon={Users}
          tone="navy"
          hint="Contributors on your projects"
          onClick={() => navigate('/assignments')}
        />
        <StatCard
          label="Total Tasks"
          value={metrics.totalTasks}
          icon={CheckSquare}
          tone="purple"
          hint="Across your projects"
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          label="Pending Tasks"
          value={metrics.pendingTasks}
          icon={Clock}
          tone="amber"
          hint="Open deliverables"
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          label="Completed Tasks"
          value={metrics.completedTasks}
          icon={CheckCircle2}
          tone="green"
          hint="Signed off work"
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          label="Overdue Tasks"
          value={metrics.overdueTasks}
          icon={AlertTriangle}
          tone="red"
          hint="Needs immediate attention"
          trend={metrics.overdueTasks > 0 ? 'Action' : 'On track'}
          trendTone={metrics.overdueTasks > 0 ? 'negative' : 'positive'}
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          label="Pending Leave Requests"
          value={metrics.pendingLeaves}
          icon={CalendarClock}
          tone={metrics.pendingLeaves > 0 ? 'amber' : 'green'}
          hint="Awaiting your decision"
          onClick={() => navigate('/leaves')}
        />
      </div>

      {/* Analytics Row */}
      <div className="grid-3">
        <ChartCard title="Project Progress" subtitle="Completion across allocated projects">
          <ResponsiveContainer width="100%" height={235}>
            <BarChart data={projectProgressData} barSize={30}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomChartTooltip suffix="%" />} />
              <Bar dataKey="Progress" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Employee Task Performance" subtitle="Completed vs. active workload">
          <ResponsiveContainer width="100%" height={235}>
            <BarChart data={teamPerformanceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomChartTooltip />} />
              <Bar dataKey="Completed" stackId="a" fill={CHART_COLORS.success} radius={[0, 0, 0, 0]} barSize={24} />
              <Bar dataKey="Active" stackId="a" fill={CHART_COLORS.primary} radius={[5, 5, 0, 0]} barSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Task Status Overview" subtitle="Live workflow distribution">
          <ResponsiveContainer width="100%" height={175}>
            <PieChart>
              <Pie
                data={taskStatusData}
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={74}
                paddingAngle={3}
                dataKey="value"
              >
                {taskStatusData.map((item) => (
                  <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip content={<CustomChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <DonutLegend items={taskStatusData} />
        </ChartCard>
      </div>

      {/* Bottom Details */}
      <div className="grid-asymmetric">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Upcoming Task Deadlines</h3>
              <p className="panel-subtitle">Overdue items highlighted for immediate triage</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/tasks')}>
              Open board
            </button>
          </div>
          <div className="panel-body">
            <div className="deadline-list">
              {upcomingDeadlines.map((t) => {
                const overdue = isOverdue(t.dueDate, t.status);
                const emp = employees.find((e) => e.id === t.assignedTo);
                const [, m, d] = t.dueDate.split('-');
                const monthName = new Date(2026, Number(m) - 1, 1).toLocaleString('en-US', { month: 'short' });
                return (
                  <div
                    key={t.id}
                    className={`deadline-item ${overdue ? 'overdue' : ''}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate('/tasks')}
                  >
                    <div className="deadline-left" style={{ flex: 1 }}>
                      <div className="deadline-date-box">
                        <span className="deadline-month">{monthName}</span>
                        <span className="deadline-day">{d}</span>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="person-cell-name truncate">{t.title}</span>
                          {overdue && <span className="overdue-chip">Overdue</span>}
                        </div>
                        <div className="person-cell-sub">
                          {t.id} • {t.projectId} • {emp?.fullName || t.assignedTo}
                        </div>
                        <div style={{ marginTop: 6, maxWidth: 220 }}>
                          <ProgressBar value={t.progress} size="sm" />
                        </div>
                      </div>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recent Team Activities</h3>
              <p className="panel-subtitle">Actions across your assigned projects</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="activity-list">
              {recentActivities.map((act) => (
                <div key={act.id} className="activity-item">
                  <span className={`activity-icon ${act.category}`}>
                    <Activity size={15} />
                  </span>
                  <div className="activity-body">
                    <div className="activity-title">{act.title}</div>
                    <div className="activity-desc">{act.description}</div>
                    <div className="activity-meta">
                      {act.projectId && <span className="mono-id">{act.projectId}</span>}
                      <span>{formatRelativeTime(act.timestamp)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Pending Leave Queue Preview */}
      {myPendingLeaves.length > 0 && (
        <div className="info-banner warning" style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div className="flex items-center gap-3">
            <CalendarClock size={18} />
            <span>
              You have <strong>{myPendingLeaves.length}</strong> pending team leave request(s)
              awaiting approval (next from{' '}
              <strong>
                {employees.find((e) => e.id === myPendingLeaves[0].employeeId)?.fullName}
              </strong>{' '}
              on {formatDate(myPendingLeaves[0].fromDate)}).
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/leaves')}
          >
            Review Leaves
          </button>
        </div>
      )}
    </div>
  );
}
