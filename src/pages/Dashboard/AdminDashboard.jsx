import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  GitBranch,
  Network,
  Plus,
  UserCheck,
  Users,
  UserX,
  XCircle,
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
import { formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { ChartCard, CustomChartTooltip, DonutLegend } from '../../components/Charts/ChartWidgets';
import { Avatar } from '../../components/Common/Avatar';
import { StatusBadge } from '../../components/Common/StatusBadge';

export function AdminDashboard() {
  const { currentUser } = useAuth();
  const { employees, leaves } = useData();
  const navigate = useNavigate();

  const metrics = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.status === 'Active').length;
    const inactiveEmployees = employees.length - activeEmployees;
    const leads = employees.filter((e) => e.roleType === 'lead');
    const leadIds = new Set(leads.map((l) => l.id));
    const employeesUnderLeads = employees.filter(
      (e) => e.roleType === 'employee' && leadIds.has(e.reportingManagerId)
    ).length;
    const pendingLeaves = leaves.filter(
      (l) => l.status === 'Pending with Lead' || l.status === 'Recommended by Lead'
    ).length;
    const approvedLeaves = leaves.filter((l) => l.status === 'Approved').length;
    const rejectedLeaves = leaves.filter(
      (l) => l.status === 'Rejected by Admin' || l.status === 'Declined by Lead'
    ).length;

    return {
      totalEmployees: employees.length,
      activeEmployees,
      inactiveEmployees,
      totalLeads: leads.length,
      employeesUnderLeads,
      pendingLeaves,
      approvedLeaves,
      rejectedLeaves,
    };
  }, [employees, leaves]);

  const deptData = useMemo(() => {
    const counts = {};
    employees.forEach((e) => {
      counts[e.department] = (counts[e.department] || 0) + 1;
    });
    return Object.entries(counts).map(([name, Count]) => ({ name, Count }));
  }, [employees]);

  const leaveStatusData = useMemo(() => {
    const counts = {};
    leaves.forEach((l) => {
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
  }, [leaves]);

  const recentRegistrations = useMemo(
    () => [...employees].sort((a, b) => b.joiningDate.localeCompare(a.joiningDate)).slice(0, 6),
    [employees]
  );

  const recommendedCount = leaves.filter((l) => l.status === 'Recommended by Lead').length;

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="dash-welcome">
        <div className="dash-welcome-copy">
          <h1>Admin / HR Dashboard — {currentUser?.fullName?.split(' ')[0]}</h1>
          <p>
            Workforce directory metrics, reporting Lead mappings, and multi-stage leave approvals.
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/hierarchy')}>
            <Network size={16} />
            Org Chart
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/employees')}>
            <Plus size={16} />
            Manage Employees
          </button>
        </div>
      </div>

      {recommendedCount > 0 && (
        <div
          className="info-banner"
          style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <div className="flex items-center gap-3">
            <CalendarClock size={18} />
            <span>
              <strong>{recommendedCount}</strong> leave application(s) have been{' '}
              <strong>Recommended by Lead</strong> and await your final HR decision.
            </span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/leaves')}>
            Review Queue
          </button>
        </div>
      )}

      {/* 8 Requested Admin / HR KPIs */}
      <div className="dash-kpi-grid-supervisor">
        <StatCard
          label="Total Employees"
          value={metrics.totalEmployees}
          icon={Users}
          tone="blue"
          hint="All registered profiles"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Active Employees"
          value={metrics.activeEmployees}
          icon={UserCheck}
          tone="green"
          hint="Enabled accounts"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Inactive Employees"
          value={metrics.inactiveEmployees}
          icon={UserX}
          tone="amber"
          hint="Paused / offboarded"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Total Leads"
          value={metrics.totalLeads}
          icon={GitBranch}
          tone="purple"
          hint="Supervisors managing teams"
          onClick={() => navigate('/hierarchy')}
        />
        <StatCard
          label="Employees Under Leads"
          value={metrics.employeesUnderLeads}
          icon={Network}
          tone="navy"
          hint="Mapped to a primary Lead"
          onClick={() => navigate('/hierarchy')}
        />
        <StatCard
          label="Pending Leave Applications"
          value={metrics.pendingLeaves}
          icon={CalendarClock}
          tone="amber"
          hint="Awaiting Lead or HR"
          onClick={() => navigate('/leaves')}
        />
        <StatCard
          label="Approved Leaves"
          value={metrics.approvedLeaves}
          icon={CheckCircle2}
          tone="green"
          hint="Final HR approvals"
          onClick={() => navigate('/leaves')}
        />
        <StatCard
          label="Rejected Leaves"
          value={metrics.rejectedLeaves}
          icon={XCircle}
          tone="red"
          hint="Declined or rejected"
          onClick={() => navigate('/leaves')}
        />
      </div>

      {/* Charts */}
      <div className="grid-asymmetric">
        <ChartCard title="Headcount by Department" subtitle="Organization workforce distribution">
          <ResponsiveContainer width="100%" height={255}>
            <BarChart data={deptData} barSize={30}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomChartTooltip />} />
              <Bar dataKey="Count" fill={CHART_COLORS.purple} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Leave Workflow Distribution" subtitle="Status breakdown across all stages">
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={leaveStatusData}
                dataKey="value"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={74}
                paddingAngle={3}
              >
                {leaveStatusData.map((item) => (
                  <Cell key={item.name} fill={item.color} stroke="#FFFFFF" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip content={<CustomChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <DonutLegend items={leaveStatusData} />
        </ChartCard>
      </div>

      {/* Recent Employee Registrations */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Recent Employee Registrations</h3>
            <p className="panel-subtitle">Latest joiners ordered by Date of Joining</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/employees')}>
            Full directory
          </button>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Employee ID</th>
                <th>Department</th>
                <th>Reporting Lead</th>
                <th>Date of Joining</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentRegistrations.map((emp) => {
                const mgr = employees.find((e) => e.id === emp.reportingManagerId);
                return (
                  <tr
                    key={emp.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/employees/${emp.id}`)}
                  >
                    <td>
                      <div className="person-cell">
                        <Avatar name={emp.fullName} src={emp.profileImage} size="sm" />
                        <div className="person-cell-info">
                          <span className="person-cell-name">{emp.fullName}</span>
                          <span className="person-cell-sub">{emp.jobTitle || emp.designation}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="mono-id">{emp.id}</span>
                    </td>
                    <td>{emp.department}</td>
                    <td>{mgr ? mgr.fullName : '—'}</td>
                    <td>{formatDate(emp.joiningDate)}</td>
                    <td>
                      <StatusBadge status={emp.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
