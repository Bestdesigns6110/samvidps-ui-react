import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  Hourglass,
  Plus,
  Send,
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
import { CHART_COLORS, TASK_STATUS_COLORS } from '../../utils/constants';
import { formatRelativeTime } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';

export function LeadDashboard() {
  const { currentUser } = useAuth();
  const {
    employees,
    tasks,
    leaves,
    timesheets,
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

  const teamWorkingHours = useMemo(() => {
    const idSet = new Set(myTeamIds);
    return timesheets
      .filter((ts) => idSet.has(ts.employeeId) && ts.date.startsWith('2026-12'))
      .reduce((s, ts) => s + Number(ts.hours || 0), 0);
  }, [timesheets, myTeamIds]);

  const pendingLeaves = useMemo(() => {
    const idSet = new Set(myTeamIds);
    return leaves.filter((l) => l.status === 'Pending with Lead' && idSet.has(l.employeeId));
  }, [leaves, myTeamIds]);

  const metrics = useMemo(
    () => ({
      assignedProjects: myProjects.length,
      teamMembers: myTeam.length,
      assignedTasks: myTasks.length,
      pendingTasks: myTasks.filter((t) => t.status === 'Pending').length,
      inProgressTasks: myTasks.filter((t) => t.status === 'In Progress').length,
      submittedTasks: myTasks.filter((t) => t.status === 'Submitted for Review').length,
      completedTasks: myTasks.filter((t) => t.status === 'Completed').length,
      teamHours: Number(teamWorkingHours.toFixed(1)),
      pendingLeaves: pendingLeaves.length,
    }),
    [myProjects, myTeam, myTasks, teamWorkingHours, pendingLeaves]
  );

  const teamPerfData = useMemo(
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

  const statusDonut = useMemo(() => {
    const counts = {};
    myTasks.forEach((t) => {
      counts[t.status] = (counts[t.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: TASK_STATUS_COLORS[name] || CHART_COLORS.slate,
    }));
  }, [myTasks]);

  const submittedReviewQueue = useMemo(
    () => myTasks.filter((t) => t.status === 'Submitted for Review'),
    [myTasks]
  );

  const teamActivities = useMemo(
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
          <h1>Lead / Supervisor Dashboard — {currentUser?.fullName?.split(' ')[0]}</h1>
          <p>
            Delivery snapshot for your {metrics.assignedProjects} assigned project(s) and{' '}
            {metrics.teamMembers} team member(s).
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/leaves')}>
            <CalendarClock size={16} />
            Leave Queue ({metrics.pendingLeaves})
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/tasks')}>
            <Plus size={16} />
            Manage Tasks
          </button>
        </div>
      </div>

      {/* 9 Requested Lead / Supervisor KPIs */}
      <div className="dash-kpi-grid-manager">
        <StatCard label="Assigned Projects" value={metrics.assignedProjects} icon={Briefcase} tone="blue" hint="Under your leadership" onClick={() => navigate('/projects')} />
        <StatCard label="Team Members" value={metrics.teamMembers} icon={Users} tone="navy" hint="Reporting & assigned staff" onClick={() => navigate('/hierarchy')} />
        <StatCard label="Assigned Tasks" value={metrics.assignedTasks} icon={CheckSquare} tone="purple" hint="Across your projects" onClick={() => navigate('/tasks')} />
        <StatCard label="Pending Tasks" value={metrics.pendingTasks} icon={Clock} tone="amber" hint="Queued for start" onClick={() => navigate('/tasks')} />
        <StatCard label="In Progress Tasks" value={metrics.inProgressTasks} icon={Activity} tone="sky" hint="Currently active" onClick={() => navigate('/tasks')} />
        <StatCard label="Submitted Tasks" value={metrics.submittedTasks} icon={Send} tone="amber" hint="Awaiting your review" onClick={() => navigate('/tasks')} />
        <StatCard label="Completed Tasks" value={metrics.completedTasks} icon={CheckCircle2} tone="green" hint="Approved & closed" onClick={() => navigate('/tasks')} />
        <StatCard label="Team Working Hours" value={`${metrics.teamHours}h`} icon={Hourglass} tone="blue" hint="Logged in December" onClick={() => navigate('/timesheet')} />
        <StatCard label="Pending Leave Applications" value={metrics.pendingLeaves} icon={CalendarClock} tone={metrics.pendingLeaves > 0 ? 'red' : 'green'} hint="Pending with Lead" onClick={() => navigate('/leaves')} />
      </div>

      {/* Charts */}
      <div className="grid-asymmetric">
        <ChartCard title="Team Task Distribution" subtitle="Completed vs. open deliverables by team member">
          <ResponsiveContainer width="100%" height={245}>
            <BarChart data={teamPerfData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomChartTooltip />} />
              <Bar dataKey="Completed" stackId="a" fill={CHART_COLORS.success} barSize={28} />
              <Bar dataKey="Active" stackId="a" fill={CHART_COLORS.primary} radius={[5, 5, 0, 0]} barSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Task Status Overview" subtitle="Color-coded lifecycle split">
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie data={statusDonut} dataKey="value" cx="50%" cy="50%" innerRadius={48} outerRadius={74} paddingAngle={3}>
                {statusDonut.map((item) => (
                  <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip content={<CustomChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <DonutLegend items={statusDonut} />
        </ChartCard>
      </div>

      {/* Review Queue + Project Health + Recent Activities */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Tasks Awaiting Review ({submittedReviewQueue.length})</h3>
              <p className="panel-subtitle">Approve or return submitted work items</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/tasks')}>
              Open Review Queue
            </button>
          </div>
          <div className="panel-body">
            {submittedReviewQueue.length === 0 ? (
              <p className="text-muted" style={{ fontSize: 13 }}>
                All submitted tasks have been reviewed.
              </p>
            ) : (
              <div className="deadline-list">
                {submittedReviewQueue.map((t) => {
                  const emp = employees.find((e) => e.id === t.assignedTo);
                  return (
                    <div
                      key={t.id}
                      className="deadline-item"
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate('/tasks')}
                    >
                      <div>
                        <div className="font-semibold" style={{ fontSize: 13 }}>
                          {t.title}
                        </div>
                        <div className="person-cell-sub">
                          {t.id} • {emp?.fullName || t.assignedTo} • {t.actualHours}h logged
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
              <h3 className="panel-title">Recent Team Activities</h3>
              <p className="panel-subtitle">Updates across your assigned projects</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="activity-list">
              {teamActivities.map((act) => (
                <div key={act.id} className="activity-item">
                  <span className={`activity-icon ${act.category}`}>
                    <Activity size={14} />
                  </span>
                  <div className="activity-body">
                    <div className="activity-title">{act.title}</div>
                    <div className="activity-desc">{act.description}</div>
                    <div className="activity-meta">{formatRelativeTime(act.timestamp)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Project Progress Snapshot */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">My Project Progress</h3>
        </div>
        <div className="panel-body grid-3">
          {myProjects.map((p) => (
            <div
              key={p.id}
              className="project-mini-card"
              style={{ cursor: 'pointer' }}
              onClick={() => navigate(`/projects/${p.id}`)}
            >
              <div className="flex items-center justify-between">
                <span className="mono-id">{p.id}</span>
                <StatusBadge status={p.status} />
              </div>
              <div className="font-semibold">{p.name}</div>
              <div className="person-cell-sub">{p.clientName}</div>
              <ProgressBar value={getProjectProgress(p.id)} size="sm" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
