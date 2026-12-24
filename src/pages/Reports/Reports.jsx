import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Download,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { CHART_COLORS, TASK_STATUS_COLORS } from '../../utils/constants';
import { formatCurrency, formatDate, isOverdue, isWithinDateRange } from '../../utils/formatters';
import { exportToCsv } from '../../utils/csvExport';
import { StatCard } from '../../components/Cards/StatCard';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import { DataTable } from '../../components/Tables/DataTable';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { Avatar } from '../../components/Common/Avatar';
import { DatePicker } from '../../components/Forms/FormControls';
import './Reports.css';

const REPORT_TABS = [
  { key: 'employees', label: 'Employee Reports', icon: Users },
  { key: 'projects', label: 'Project Reports', icon: Briefcase },
  { key: 'tasks', label: 'Task Reports', icon: CheckSquare },
  { key: 'productivity', label: 'Employee Productivity', icon: TrendingUp },
  { key: 'leaves', label: 'Leave Reports', icon: CalendarClock },
  { key: 'supervisors', label: 'Supervisor Performance', icon: Award },
];

export function Reports() {
  const { currentUser, roleType } = useAuth();
  const {
    employees,
    projects,
    tasks,
    leaves,
    assignments,
    getProjectProgress,
    getSupervisorProjects,
    getSupervisorTeamIds,
  } = useData();
  const { toast } = useToast();

  const isManager = roleType === 'ceo' || roleType === 'admin';

  const [activeTab, setActiveTab] = useState('employees');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activePreset, setActivePreset] = useState('all');

  const applyPreset = (preset) => {
    setActivePreset(preset);
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === '30d') {
      setFromDate('2026-11-22');
      setToDate('2026-12-22');
    } else if (preset === 'q4') {
      setFromDate('2026-10-01');
      setToDate('2026-12-31');
    } else if (preset === 'ytd') {
      setFromDate('2026-01-01');
      setToDate('2026-12-31');
    }
  };

  // Scope datasets cleanly for Supervisor vs Manager
  const scopedProjects = useMemo(() => {
    const base = isManager
      ? projects
      : currentUser
        ? getSupervisorProjects(currentUser.id)
        : [];
    return base.filter((p) => isWithinDateRange(p.startDate, fromDate, toDate));
  }, [isManager, projects, currentUser, getSupervisorProjects, fromDate, toDate]);

  const scopedProjectIds = useMemo(
    () =>
      new Set(
        (isManager ? projects : currentUser ? getSupervisorProjects(currentUser.id) : []).map(
          (p) => p.id
        )
      ),
    [isManager, projects, currentUser, getSupervisorProjects]
  );

  const scopedEmployees = useMemo(() => {
    if (isManager) return employees;
    const teamIds = new Set(currentUser ? getSupervisorTeamIds(currentUser.id) : []);
    return employees.filter((e) => teamIds.has(e.id));
  }, [isManager, employees, currentUser, getSupervisorTeamIds]);

  const scopedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.isActive !== false &&
          scopedProjectIds.has(t.projectId) &&
          isWithinDateRange(t.startDate, fromDate, toDate)
      ),
    [tasks, scopedProjectIds, fromDate, toDate]
  );

  const scopedLeaves = useMemo(() => {
    const empIds = new Set(scopedEmployees.map((e) => e.id));
    return leaves.filter(
      (l) => empIds.has(l.employeeId) && isWithinDateRange(l.fromDate, fromDate, toDate)
    );
  }, [leaves, scopedEmployees, fromDate, toDate]);

  // 1. Employee Report Analytics
  const deptBreakdown = useMemo(() => {
    const counts = {};
    scopedEmployees.forEach((e) => {
      counts[e.department] = (counts[e.department] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, Count: value }));
  }, [scopedEmployees]);

  const roleBreakdown = useMemo(() => {
    const counts = {};
    scopedEmployees.forEach((e) => {
      const lbl = e.roleType.charAt(0).toUpperCase() + e.roleType.slice(1);
      counts[lbl] = (counts[lbl] || 0) + 1;
    });
    const palette = {
      Ceo: CHART_COLORS.navy,
      Admin: CHART_COLORS.purple,
      Lead: CHART_COLORS.primary,
      Employee: CHART_COLORS.sky,
    };
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: palette[name] || CHART_COLORS.slate,
    }));
  }, [scopedEmployees]);

  // 2. Project Report Analytics
  const projectBarData = useMemo(
    () =>
      scopedProjects.map((p) => ({
        name: p.id,
        Progress: getProjectProgress(p.id),
      })),
    [scopedProjects, getProjectProgress]
  );

  const projectStatusDonut = useMemo(() => {
    const counts = {};
    scopedProjects.forEach((p) => {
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
  }, [scopedProjects]);

  // 3. Task Report Analytics
  const taskStatusDonut = useMemo(() => {
    const counts = {};
    scopedTasks.forEach((t) => {
      counts[t.status] = (counts[t.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: TASK_STATUS_COLORS[name] || CHART_COLORS.slate,
    }));
  }, [scopedTasks]);

  const taskVelocityLine = useMemo(
    () => [
      { month: 'Jul', Completed: 3, Created: 6 },
      { month: 'Aug', Completed: 6, Created: 8 },
      { month: 'Sep', Completed: 9, Created: 10 },
      { month: 'Oct', Completed: 12, Created: 11 },
      { month: 'Nov', Completed: Math.max(4, scopedTasks.filter((t) => t.status === 'Completed').length - 1), Created: 9 },
      { month: 'Dec', Completed: scopedTasks.filter((t) => t.status === 'Completed').length, Created: scopedTasks.length },
    ],
    [scopedTasks]
  );

  // 4. Employee Productivity Rows
  const productivityRows = useMemo(() => {
    return scopedEmployees
      .filter((e) => e.roleType === 'employee')
      .map((emp) => {
        const myTasks = scopedTasks.filter((t) => t.assignedTo === emp.id);
        const completed = myTasks.filter((t) => t.status === 'Completed').length;
        const overdue = myTasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
        const avgProgress =
          myTasks.length === 0
            ? 0
            : Math.round(myTasks.reduce((s, t) => s + t.progress, 0) / myTasks.length);
        return {
          id: emp.id,
          fullName: emp.fullName,
          department: emp.department,
          profileImage: emp.profileImage,
          totalTasks: myTasks.length,
          completedTasks: completed,
          overdueTasks: overdue,
          score: avgProgress,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [scopedEmployees, scopedTasks]);

  // 5. Leave Report Breakdown
  const leaveTypeBar = useMemo(() => {
    const counts = {};
    scopedLeaves.forEach((l) => {
      counts[l.leaveType] = (counts[l.leaveType] || 0) + l.days;
    });
    return Object.entries(counts).map(([name, Days]) => ({ name, Days }));
  }, [scopedLeaves]);

  const leaveStatusDonut = useMemo(() => {
    const counts = {};
    scopedLeaves.forEach((l) => {
      counts[l.status] = (counts[l.status] || 0) + 1;
    });
    const palette = {
      'Pending with Lead': CHART_COLORS.warning,
      'Recommended by Lead': CHART_COLORS.primary,
      'Declined by Lead': CHART_COLORS.orange,
      Approved: CHART_COLORS.success,
      'Rejected by Admin': CHART_COLORS.danger,
    };
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: palette[name] || CHART_COLORS.slate,
    }));
  }, [scopedLeaves]);

  // 6. Lead / Supervisor Performance Rows
  const supervisorRows = useMemo(() => {
    const supList = employees.filter(
      (e) =>
        e.roleType === 'lead' &&
        (isManager || (currentUser && e.id === currentUser.id))
    );
    return supList.map((sup) => {
      const supProjects = getSupervisorProjects(sup.id);
      const projIds = new Set(supProjects.map((p) => p.id));
      const supTasks = tasks.filter((t) => projIds.has(t.projectId) && t.isActive !== false);
      const teamIds = getSupervisorTeamIds(sup.id);
      const completed = supTasks.filter((t) => t.status === 'Completed').length;
      const overdue = supTasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
      const avgCompletion =
        supTasks.length === 0
          ? 0
          : Math.round(supTasks.reduce((s, t) => s + t.progress, 0) / supTasks.length);
      const approvalsHandled = leaves.filter((l) => l.leadReviewedBy === sup.id).length;

      return {
        id: sup.id,
        fullName: sup.fullName,
        department: sup.department,
        profileImage: sup.profileImage,
        projectCount: supProjects.length,
        teamCount: teamIds.length,
        totalTasks: supTasks.length,
        completedTasks: completed,
        overdueTasks: overdue,
        approvalsHandled,
        score: avgCompletion,
      };
    });
  }, [employees, isManager, currentUser, getSupervisorProjects, getSupervisorTeamIds, tasks, leaves]);

  // CSV Export handler for current tab
  const handleExportCsv = () => {
    if (activeTab === 'employees') {
      exportToCsv(
        'report-employees.csv',
        [
          { label: 'ID', key: 'id' },
          { label: 'Name', key: 'fullName' },
          { label: 'Department', key: 'department' },
          { label: 'Designation', key: 'designation' },
          { label: 'Role Tier', key: 'roleType' },
          { label: 'Joining Date', key: 'joiningDate' },
          { label: 'Status', key: 'status' },
        ],
        scopedEmployees
      );
    } else if (activeTab === 'projects') {
      exportToCsv(
        'report-projects.csv',
        [
          { label: 'Project ID', key: 'id' },
          { label: 'Project Name', key: 'name' },
          { label: 'Client', key: 'clientName' },
          { label: 'Start Date', key: 'startDate' },
          { label: 'End Date', key: 'endDate' },
          { label: 'Priority', key: 'priority' },
          { label: 'Budget', key: 'budget' },
          { label: 'Progress %', value: (r) => getProjectProgress(r.id) },
          { label: 'Status', key: 'status' },
        ],
        scopedProjects
      );
    } else if (activeTab === 'tasks') {
      exportToCsv(
        'report-tasks.csv',
        [
          { label: 'Task ID', key: 'id' },
          { label: 'Title', key: 'title' },
          { label: 'Project', key: 'projectId' },
          { label: 'Assigned To', key: 'assignedTo' },
          { label: 'Priority', key: 'priority' },
          { label: 'Due Date', key: 'dueDate' },
          { label: 'Progress %', key: 'progress' },
          { label: 'Status', key: 'status' },
        ],
        scopedTasks
      );
    } else if (activeTab === 'productivity') {
      exportToCsv(
        'report-employee-productivity.csv',
        [
          { label: 'Employee ID', key: 'id' },
          { label: 'Name', key: 'fullName' },
          { label: 'Department', key: 'department' },
          { label: 'Total Tasks', key: 'totalTasks' },
          { label: 'Completed Tasks', key: 'completedTasks' },
          { label: 'Overdue Tasks', key: 'overdueTasks' },
          { label: 'Productivity Score %', key: 'score' },
        ],
        productivityRows
      );
    } else if (activeTab === 'leaves') {
      exportToCsv(
        'report-leaves.csv',
        [
          { label: 'Leave ID', key: 'id' },
          { label: 'Employee ID', key: 'employeeId' },
          { label: 'Leave Type', key: 'leaveType' },
          { label: 'From', key: 'fromDate' },
          { label: 'To', key: 'toDate' },
          { label: 'Days', key: 'days' },
          { label: 'Status', key: 'status' },
        ],
        scopedLeaves
      );
    } else {
      exportToCsv(
        'report-supervisor-performance.csv',
        [
          { label: 'Supervisor ID', key: 'id' },
          { label: 'Name', key: 'fullName' },
          { label: 'Projects', key: 'projectCount' },
          { label: 'Team Size', key: 'teamCount' },
          { label: 'Completed Tasks', key: 'completedTasks' },
          { label: 'Overdue Tasks', key: 'overdueTasks' },
          { label: 'Leaves Reviewed', key: 'approvalsHandled' },
          { label: 'Delivery Score %', key: 'score' },
        ],
        supervisorRows
      );
    }
    toast.success(`Exported ${activeTab} report as CSV.`);
  };

  const renderTabContent = () => {
    if (activeTab === 'employees') {
      return (
        <>
          <div className="grid-kpi-4">
            <StatCard label="Total Employees" value={scopedEmployees.length} icon={Users} tone="blue" hint="In current scope" />
            <StatCard
              label="Active Accounts"
              value={scopedEmployees.filter((e) => e.status === 'Active').length}
              icon={UserCheck}
              tone="green"
              hint="Enabled staff"
            />
            <StatCard
              label="Departments"
              value={new Set(scopedEmployees.map((e) => e.department)).size}
              icon={Briefcase}
              tone="purple"
              hint="Functional units"
            />
            <StatCard
              label="Active Assignments"
              value={assignments.filter((a) => a.type === 'employee' && a.status === 'Active').length}
              icon={Activity}
              tone="sky"
              hint="Live allocations"
            />
          </div>

          <div className="grid-asymmetric">
            <ChartCard title="Headcount by Department" subtitle="Distribution across functional teams">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={deptBreakdown} barSize={32}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Bar dataKey="Count" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Role Tier Breakdown" subtitle="Manager, Supervisor, and Employee mix">
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie data={roleBreakdown} dataKey="value" cx="50%" cy="50%" innerRadius={52} outerRadius={78} paddingAngle={3}>
                    {roleBreakdown.map((item) => (
                      <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <DonutLegend items={roleBreakdown} />
            </ChartCard>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Employee Summary Table</h3>
            </div>
            <DataTable
              columns={[
                { key: 'id', label: 'ID', render: (r) => <span className="mono-id">{r.id}</span> },
                {
                  key: 'fullName',
                  label: 'Employee',
                  render: (r) => (
                    <div className="person-cell">
                      <Avatar name={r.fullName} src={r.profileImage} size="xs" />
                      <span className="font-semibold">{r.fullName}</span>
                    </div>
                  ),
                },
                { key: 'designation', label: 'Designation' },
                { key: 'department', label: 'Department' },
                { key: 'joiningDate', label: 'Joined', render: (r) => formatDate(r.joiningDate) },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              ]}
              data={scopedEmployees}
            />
          </div>
        </>
      );
    }

    if (activeTab === 'projects') {
      const totalBudget = scopedProjects.reduce((s, p) => s + (Number(p.budget) || 0), 0);
      return (
        <>
          <div className="grid-kpi-4">
            <StatCard label="Projects in Range" value={scopedProjects.length} icon={Briefcase} tone="blue" hint="Filtered initiatives" />
            <StatCard
              label="In Progress"
              value={scopedProjects.filter((p) => p.status === 'In Progress').length}
              icon={Activity}
              tone="sky"
              hint="Active delivery"
            />
            <StatCard
              label="Completed"
              value={scopedProjects.filter((p) => p.status === 'Completed').length}
              icon={CheckCircle2}
              tone="green"
              hint="Closed successfully"
            />
            <StatCard
              label="Portfolio Budget"
              value={formatCurrency(totalBudget)}
              icon={BarChart3}
              tone="navy"
              hint="Combined allocation"
            />
          </div>

          <div className="grid-asymmetric">
            <ChartCard title="Project Progress Comparison" subtitle="Weighted completion across filtered projects">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={projectBarData} barSize={32}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomChartTooltip suffix="%" />} />
                  <Bar dataKey="Progress" fill={CHART_COLORS.navy} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Project Status Split" subtitle="Lifecycle counts">
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie data={projectStatusDonut} dataKey="value" cx="50%" cy="50%" innerRadius={52} outerRadius={78} paddingAngle={3}>
                    {projectStatusDonut.map((item) => (
                      <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <DonutLegend items={projectStatusDonut} />
            </ChartCard>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Project Portfolio Data</h3>
            </div>
            <DataTable
              columns={[
                { key: 'id', label: 'ID', render: (r) => <span className="mono-id">{r.id}</span> },
                { key: 'name', label: 'Project', render: (r) => <span className="font-semibold">{r.name}</span> },
                { key: 'clientName', label: 'Client' },
                { key: 'endDate', label: 'End Date', render: (r) => formatDate(r.endDate) },
                { key: 'budget', label: 'Budget', render: (r) => formatCurrency(r.budget) },
                {
                  key: 'progress',
                  label: 'Progress',
                  render: (r) => (
                    <div style={{ minWidth: 120 }}>
                      <ProgressBar value={getProjectProgress(r.id)} size="sm" />
                    </div>
                  ),
                },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              ]}
              data={scopedProjects}
            />
          </div>
        </>
      );
    }

    if (activeTab === 'tasks') {
      const completed = scopedTasks.filter((t) => t.status === 'Completed').length;
      const overdue = scopedTasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
      return (
        <>
          <div className="grid-kpi-4">
            <StatCard label="Total Tasks" value={scopedTasks.length} icon={CheckSquare} tone="blue" hint="In filtered range" />
            <StatCard label="Completed" value={completed} icon={CheckCircle2} tone="green" hint="Delivered tasks" />
            <StatCard
              label="Completion Rate"
              value={`${Math.round((completed / Math.max(scopedTasks.length, 1)) * 100)}%`}
              icon={TrendingUp}
              tone="purple"
              hint="Weighted closure"
            />
            <StatCard label="Overdue Tasks" value={overdue} icon={Activity} tone="red" hint="Requires follow-up" />
          </div>

          <div className="grid-asymmetric">
            <ChartCard title="Task Velocity Trend" subtitle="Monthly tasks created vs. completed">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={taskVelocityLine}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Line type="monotone" dataKey="Created" stroke={CHART_COLORS.primary} strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="Completed" stroke={CHART_COLORS.success} strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Task Status Distribution" subtitle="Current workflow breakdown">
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie data={taskStatusDonut} dataKey="value" cx="50%" cy="50%" innerRadius={52} outerRadius={78} paddingAngle={3}>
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

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Task Execution Table</h3>
            </div>
            <DataTable
              columns={[
                { key: 'id', label: 'Task ID', render: (r) => <span className="mono-id">{r.id}</span> },
                { key: 'title', label: 'Title', render: (r) => <span className="font-semibold">{r.title}</span> },
                { key: 'projectId', label: 'Project', render: (r) => <span className="mono-id">{r.projectId}</span> },
                { key: 'priority', label: 'Priority', render: (r) => <StatusBadge status={r.priority} showDot={false} /> },
                { key: 'dueDate', label: 'Due Date', render: (r) => formatDate(r.dueDate) },
                {
                  key: 'progress',
                  label: 'Progress',
                  render: (r) => (
                    <div style={{ minWidth: 110 }}>
                      <ProgressBar value={r.progress} size="sm" />
                    </div>
                  ),
                },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              ]}
              data={scopedTasks}
              rowClassName={(r) => (isOverdue(r.dueDate, r.status) ? 'row-overdue' : '')}
            />
          </div>
        </>
      );
    }

    if (activeTab === 'productivity') {
      const avgScore = Math.round(
        productivityRows.reduce((s, r) => s + r.score, 0) / Math.max(productivityRows.length, 1)
      );
      return (
        <>
          <div className="grid-kpi-3">
            <StatCard label="Avg Productivity Score" value={`${avgScore}%`} icon={TrendingUp} tone="blue" hint="Weighted by task progress" />
            <StatCard
              label="Top Performer"
              value={productivityRows[0]?.fullName?.split(' ')[0] || '—'}
              icon={Award}
              tone="green"
              hint={productivityRows[0] ? `${productivityRows[0].score}% avg progress` : 'No data'}
            />
            <StatCard
              label="Evaluated Contributors"
              value={productivityRows.length}
              icon={Users}
              tone="purple"
              hint="Individual contributors"
            />
          </div>

          <ChartCard title="Employee Productivity Index" subtitle="Average task completion score across contributors">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={productivityRows.map((r) => ({ name: r.fullName.split(' ')[0], Score: r.score }))} barSize={32}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomChartTooltip suffix="%" />} />
                <Bar dataKey="Score" fill={CHART_COLORS.success} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Productivity Scorecard</h3>
            </div>
            <DataTable
              columns={[
                {
                  key: 'fullName',
                  label: 'Employee',
                  render: (r) => (
                    <div className="person-cell">
                      <Avatar name={r.fullName} src={r.profileImage} size="xs" />
                      <div>
                        <div className="font-semibold">{r.fullName}</div>
                        <span className="person-cell-sub">{r.id}</span>
                      </div>
                    </div>
                  ),
                },
                { key: 'department', label: 'Department' },
                { key: 'totalTasks', label: 'Assigned Tasks' },
                { key: 'completedTasks', label: 'Completed' },
                {
                  key: 'overdueTasks',
                  label: 'Overdue',
                  render: (r) => (
                    <span className={r.overdueTasks > 0 ? 'text-danger font-bold' : 'text-muted'}>
                      {r.overdueTasks}
                    </span>
                  ),
                },
                {
                  key: 'score',
                  label: 'Productivity Score',
                  render: (r) => (
                    <div style={{ minWidth: 140 }}>
                      <ProgressBar value={r.score} size="sm" />
                    </div>
                  ),
                },
              ]}
              data={productivityRows}
            />
          </div>
        </>
      );
    }

    if (activeTab === 'leaves') {
      const totalDays = scopedLeaves.reduce((s, l) => s + l.days, 0);
      return (
        <>
          <div className="grid-kpi-4">
            <StatCard label="Total Applications" value={scopedLeaves.length} icon={CalendarClock} tone="blue" hint="In filtered dates" />
            <StatCard
              label="Total Leave Days"
              value={totalDays}
              icon={Activity}
              tone="purple"
              hint="Cumulative days"
            />
            <StatCard
              label="Approved"
              value={scopedLeaves.filter((l) => l.status === 'Approved').length}
              icon={CheckCircle2}
              tone="green"
              hint="Confirmed time off"
            />
            <StatCard
              label="Pending Review"
              value={scopedLeaves.filter((l) => l.status === 'Pending').length}
              icon={Activity}
              tone="amber"
              hint="Awaiting supervisor"
            />
          </div>

          <div className="grid-asymmetric">
            <ChartCard title="Leave Days by Type" subtitle="Total days requested per leave category">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={leaveTypeBar} barSize={36}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomChartTooltip suffix=" days" />} />
                  <Bar dataKey="Days" fill={CHART_COLORS.warning} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Approval Outcomes" subtitle="Status distribution of requests">
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie data={leaveStatusDonut} dataKey="value" cx="50%" cy="50%" innerRadius={52} outerRadius={78} paddingAngle={3}>
                    {leaveStatusDonut.map((item) => (
                      <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <DonutLegend items={leaveStatusDonut} />
            </ChartCard>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Leave Applications Log</h3>
            </div>
            <DataTable
              columns={[
                { key: 'id', label: 'ID', render: (r) => <span className="mono-id">{r.id}</span> },
                {
                  key: 'employeeId',
                  label: 'Employee',
                  render: (r) => employees.find((e) => e.id === r.employeeId)?.fullName || r.employeeId,
                },
                { key: 'leaveType', label: 'Leave Type' },
                { key: 'fromDate', label: 'From', render: (r) => formatDate(r.fromDate) },
                { key: 'toDate', label: 'To', render: (r) => formatDate(r.toDate) },
                { key: 'days', label: 'Days' },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              ]}
              data={scopedLeaves}
            />
          </div>
        </>
      );
    }

    // Supervisor Performance Report
    return (
      <>
        <div className="grid-kpi-3">
          <StatCard label="Supervisors Tracked" value={supervisorRows.length} icon={Award} tone="purple" hint="Active delivery leads" />
          <StatCard
            label="Managed Projects"
            value={supervisorRows.reduce((s, r) => s + r.projectCount, 0)}
            icon={Briefcase}
            tone="blue"
            hint="Allocated portfolios"
          />
          <StatCard
            label="Leaves Reviewed"
            value={supervisorRows.reduce((s, r) => s + r.approvalsHandled, 0)}
            icon={CheckCircle2}
            tone="green"
            hint="Decisions completed"
          />
        </div>

        <ChartCard title="Supervisor Delivery Score Comparison" subtitle="Average task completion across managed projects">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart
              data={supervisorRows.map((s) => ({
                name: s.fullName,
                Score: s.score,
                Completed: s.completedTasks * 10,
              }))}
              barSize={38}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomChartTooltip suffix="%" />} />
              <Bar dataKey="Score" name="Delivery Score" fill={CHART_COLORS.purple} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">Supervisor Performance Matrix</h3>
          </div>
          <DataTable
            columns={[
              {
                key: 'fullName',
                label: 'Supervisor',
                render: (r) => (
                  <div className="person-cell">
                    <Avatar name={r.fullName} src={r.profileImage} size="xs" />
                    <div>
                      <div className="font-semibold">{r.fullName}</div>
                      <span className="person-cell-sub">{r.department}</span>
                    </div>
                  </div>
                ),
              },
              { key: 'projectCount', label: 'Projects' },
              { key: 'teamCount', label: 'Team Size' },
              { key: 'totalTasks', label: 'Total Tasks' },
              { key: 'completedTasks', label: 'Completed' },
              { key: 'overdueTasks', label: 'Overdue' },
              { key: 'approvalsHandled', label: 'Leaves Reviewed' },
              {
                key: 'score',
                label: 'Delivery Score',
                render: (r) => (
                  <div style={{ minWidth: 130 }}>
                    <ProgressBar value={r.score} size="sm" />
                  </div>
                ),
              },
            ]}
            data={supervisorRows}
          />
        </div>
      </>
    );
  };

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Reports &amp; Analytics</h1>
          <p className="page-subtitle">
            {isManager
              ? 'Enterprise intelligence across workforce, projects, tasks, leaves, and supervisor KPIs.'
              : 'Team performance and delivery analytics scoped to your allocated projects.'}
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-primary" onClick={handleExportCsv}>
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="underline-tabs" role="tablist">
        {REPORT_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`underline-tab ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Date Filter Bar */}
      <div className="reports-filter-bar">
        <div className="reports-date-group">
          <DatePicker
            label="From Date"
            name="fromDate"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setActivePreset('custom');
            }}
          />
          <DatePicker
            label="To Date"
            name="toDate"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setActivePreset('custom');
            }}
          />
        </div>
        <div className="reports-presets">
          {[
            { key: 'all', label: 'All Time' },
            { key: '30d', label: 'Last 30 Days' },
            { key: 'q4', label: 'Q4 2026' },
            { key: 'ytd', label: 'Year 2026' },
          ].map((preset) => (
            <button
              key={preset.key}
              type="button"
              className={`preset-btn ${activePreset === preset.key ? 'active' : ''}`}
              onClick={() => applyPreset(preset.key)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {renderTabContent()}
    </div>
  );
}
