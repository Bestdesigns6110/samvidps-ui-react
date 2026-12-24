import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Calculator,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  CheckSquare,
  Clock,
  Hourglass,
  Send,
  Timer,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { CHART_COLORS, REFERENCE_TODAY, TASK_STATUS_COLORS } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { EmptyState } from '../../components/Common/EmptyState';

export function EmployeeDashboard() {
  const { currentUser } = useAuth();
  const { tasks, leaves, timesheets } = useData();
  const navigate = useNavigate();

  const myTasks = useMemo(
    () => tasks.filter((t) => currentUser && t.assignedTo === currentUser.id && t.isActive !== false),
    [tasks, currentUser]
  );

  const myLeaves = useMemo(
    () => leaves.filter((l) => currentUser && l.employeeId === currentUser.id),
    [leaves, currentUser]
  );

  const myTimesheets = useMemo(
    () => timesheets.filter((ts) => currentUser && ts.employeeId === currentUser.id),
    [timesheets, currentUser]
  );

  const todayHours = useMemo(
    () =>
      myTimesheets
        .filter((ts) => ts.date === REFERENCE_TODAY)
        .reduce((s, ts) => s + Number(ts.hours || 0), 0),
    [myTimesheets]
  );

  const monthlyHours = useMemo(
    () =>
      myTimesheets
        .filter((ts) => ts.date.startsWith('2026-12'))
        .reduce((s, ts) => s + Number(ts.hours || 0), 0),
    [myTimesheets]
  );

  const metrics = useMemo(() => {
    const todaysTasks = myTasks.filter(
      (t) => t.status === 'In Progress' || t.status === 'Submitted for Review' || t.dueDate === REFERENCE_TODAY
    ).length;
    return {
      todaysTasks,
      pendingTasks: myTasks.filter((t) => t.status === 'Pending').length,
      inProgressTasks: myTasks.filter((t) => t.status === 'In Progress').length,
      submittedTasks: myTasks.filter((t) => t.status === 'Submitted for Review').length,
      completedTasks: myTasks.filter((t) => t.status === 'Completed').length,
      todayHours: Number(todayHours.toFixed(1)),
      monthlyHours: Number(monthlyHours.toFixed(1)),
    };
  }, [myTasks, todayHours, monthlyHours]);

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

  const upcomingDue = useMemo(
    () =>
      myTasks
        .filter((t) => t.status !== 'Completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 5),
    [myTasks]
  );

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="dash-welcome">
        <div className="dash-welcome-copy">
          <h1>Welcome, {currentUser?.fullName?.split(' ')[0]}</h1>
          <p>
            Track today&apos;s tasks, December working hours, upcoming deadlines, and leave
            application status.
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/timesheet')}>
            <CalendarDays size={16} />
            Open Timesheet
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/leaves?action=apply')}
          >
            <CalendarPlus size={16} />
            Apply Leave
          </button>
        </div>
      </div>

      {/* Quick Access Tiles matching Employee Sidebar utilities */}
      <div className="quick-actions-grid">
        <button type="button" className="quick-action-tile" onClick={() => navigate('/my-tasks')}>
          <span className="quick-action-icon">
            <CheckSquare size={18} />
          </span>
          <div>
            <div className="quick-action-title">Assigned Tasks</div>
            <div className="quick-action-sub">{metrics.inProgressTasks} in progress</div>
          </div>
        </button>
        <button type="button" className="quick-action-tile" onClick={() => navigate('/timesheet')}>
          <span className="quick-action-icon">
            <CalendarDays size={18} />
          </span>
          <div>
            <div className="quick-action-title">Timesheet</div>
            <div className="quick-action-sub">{metrics.monthlyHours}h this month</div>
          </div>
        </button>
        <button type="button" className="quick-action-tile" onClick={() => navigate('/leaves')}>
          <span className="quick-action-icon">
            <CalendarClock size={18} />
          </span>
          <div>
            <div className="quick-action-title">Leave Application</div>
            <div className="quick-action-sub">Apply &amp; track status</div>
          </div>
        </button>
        <button type="button" className="quick-action-tile" onClick={() => navigate('/calculator')}>
          <span className="quick-action-icon">
            <Calculator size={18} />
          </span>
          <div>
            <div className="quick-action-title">Utilities</div>
            <div className="quick-action-sub">Calculator &amp; Library</div>
          </div>
        </button>
      </div>

      {/* 7 Requested Employee KPI Cards */}
      <div className="dash-kpi-grid-supervisor">
        <StatCard label="Today's Tasks" value={metrics.todaysTasks} icon={CheckSquare} tone="blue" hint="Active focus items" onClick={() => navigate('/my-tasks')} />
        <StatCard label="Pending Tasks" value={metrics.pendingTasks} icon={Clock} tone="amber" hint="Not yet started" onClick={() => navigate('/my-tasks')} />
        <StatCard label="In Progress Tasks" value={metrics.inProgressTasks} icon={Activity} tone="sky" hint="Currently working" onClick={() => navigate('/my-tasks')} />
        <StatCard label="Submitted Tasks" value={metrics.submittedTasks} icon={Send} tone="amber" hint="Awaiting Lead review" onClick={() => navigate('/my-tasks')} />
        <StatCard label="Completed Tasks" value={metrics.completedTasks} icon={CheckCircle2} tone="green" hint="Approved work" onClick={() => navigate('/my-tasks')} />
        <StatCard label="Today's Working Hours" value={`${metrics.todayHours}h`} icon={Timer} tone="purple" hint={formatDate(REFERENCE_TODAY)} onClick={() => navigate('/timesheet')} />
        <StatCard label="Monthly Working Hours" value={`${metrics.monthlyHours}h`} icon={Hourglass} tone="navy" hint="December 2026 total" onClick={() => navigate('/timesheet')} />
        <StatCard
          label="Document Library"
          value="6 Docs"
          icon={BookOpen}
          tone="blue"
          hint="Policies & SOP guides"
          onClick={() => navigate('/library')}
        />
      </div>

      {/* Upcoming Due Dates + Task Donut + Leave Status */}
      <div className="grid-3">
        <div className="panel" style={{ gridColumn: 'span 1' }}>
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Upcoming Due Dates</h3>
              <p className="panel-subtitle">Click to log work or submit</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/my-tasks')}>
              View all
            </button>
          </div>
          <div className="panel-body">
            {upcomingDue.length === 0 ? (
              <EmptyState icon={CheckSquare} title="All caught up" description="No open due dates." />
            ) : (
              <div className="deadline-list">
                {upcomingDue.map((t) => (
                  <div
                    key={t.id}
                    className="deadline-item"
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate('/my-tasks')}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="font-semibold truncate" style={{ fontSize: 13 }}>
                        {t.title}
                      </div>
                      <div className="person-cell-sub">
                        {t.projectId} • Due {formatDate(t.dueDate)}
                      </div>
                      <div style={{ marginTop: 6 }}>
                        <ProgressBar value={t.progress} size="sm" />
                      </div>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <ChartCard title="My Task Breakdown" subtitle="Status colors match Timesheet calendar">
          {statusDonut.length === 0 ? (
            <EmptyState icon={CheckSquare} title="No tasks" description="No task data available." />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={185}>
                <PieChart>
                  <Pie data={statusDonut} dataKey="value" cx="50%" cy="50%" innerRadius={48} outerRadius={75} paddingAngle={3}>
                    {statusDonut.map((item) => (
                      <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <DonutLegend items={statusDonut} />
            </>
          )}
        </ChartCard>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Leave Status</h3>
              <p className="panel-subtitle">Recent applications &amp; stage</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/leaves')}>
              Manage
            </button>
          </div>
          <div className="panel-body">
            {myLeaves.length === 0 ? (
              <EmptyState icon={CalendarClock} title="No requests" description="No leave history yet." />
            ) : (
              <div className="deadline-list">
                {myLeaves.slice(0, 4).map((l) => (
                  <div key={l.id} className="deadline-item">
                    <div>
                      <div className="font-semibold" style={{ fontSize: 13 }}>
                        {l.leaveType}
                      </div>
                      <div className="person-cell-sub">
                        {formatDate(l.fromDate)} – {formatDate(l.toDate)} ({l.days}d)
                      </div>
                    </div>
                    <StatusBadge status={l.status} />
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
