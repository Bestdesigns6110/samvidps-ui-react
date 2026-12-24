import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, GitBranch, Network, Users } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { StatCard } from '../../components/Cards/StatCard';
import { Avatar } from '../../components/Common/Avatar';
import { StatusBadge } from '../../components/Common/StatusBadge';
import './Hierarchy.css';

export function Hierarchy() {
  const { employees, assignments } = useData();
  const navigate = useNavigate();
  const [collapsedLeads, setCollapsedLeads] = useState({});

  const ceo = useMemo(() => employees.find((e) => e.roleType === 'ceo'), [employees]);
  const admins = useMemo(() => employees.filter((e) => e.roleType === 'admin'), [employees]);
  const leads = useMemo(() => employees.filter((e) => e.roleType === 'lead'), [employees]);

  const getDirectReports = (leadId) =>
    employees.filter((e) => e.roleType === 'employee' && e.reportingManagerId === leadId);

  const getEmployeeProjectIds = (empId) => [
    ...new Set(
      assignments
        .filter((a) => a.type === 'employee' && a.employeeId === empId && a.status !== 'Inactive')
        .map((a) => a.projectId)
    ),
  ];

  const toggleLead = (leadId) => {
    setCollapsedLeads((prev) => ({ ...prev, [leadId]: !prev[leadId] }));
  };

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Organizational Hierarchy</h1>
          <p className="page-subtitle">
            Reporting structure from CEO (Overall) to Admin (HR), Leads (Supervisors), and teams.
            Employees may contribute to multiple projects while reporting to one primary Lead.
          </p>
        </div>
      </div>

      <div className="grid-kpi-3">
        <StatCard label="Executive & HR" value={(ceo ? 1 : 0) + admins.length} icon={Network} tone="navy" hint="CEO (Overall) & Admin (HR)" />
        <StatCard label="Active Leads" value={leads.length} icon={GitBranch} tone="blue" hint="Supervisors leading teams" />
        <StatCard
          label="Team Contributors"
          value={employees.filter((e) => e.roleType === 'employee').length}
          icon={Users}
          tone="green"
          hint="Each mapped to one primary Lead"
        />
      </div>

      <div className="org-canvas">
        {/* CEO Top Node */}
        {ceo && (
          <div className="org-level-ceo">
            <div
              className="org-node-card tier-ceo"
              onClick={() => navigate(`/employees/${ceo.id}`)}
            >
              <div className="org-node-top">
                <Avatar name={ceo.fullName} src={ceo.profileImage} size="md" />
                <div>
                  <div className="org-node-name">{ceo.fullName}</div>
                  <div className="org-node-role">
                    CEO ({ceo.designation}) • {ceo.jobTitle || 'Executive'}
                  </div>
                </div>
              </div>
              <div className="org-node-footer">
                <span className="mono-id">{ceo.id}</span>
                <StatusBadge status="Overall" tone="navy" showDot={false} />
              </div>
            </div>
          </div>
        )}

        <div className="org-connector-v" aria-hidden="true" />

        {/* Second Tier: Admin (HR) + Leads (Supervisors) */}
        <div className="org-connector-h-wrap">
          <div className="org-branch-grid">
            {/* Admin (HR) Column */}
            {admins.map((admin) => (
              <div key={admin.id} className="org-branch-col">
                <div
                  className="org-node-card tier-admin"
                  onClick={() => navigate(`/employees/${admin.id}`)}
                >
                  <div className="org-node-top">
                    <Avatar name={admin.fullName} src={admin.profileImage} size="md" />
                    <div>
                      <div className="org-node-name">{admin.fullName}</div>
                      <div className="org-node-role">
                        Admin ({admin.designation}) • {admin.department}
                      </div>
                    </div>
                  </div>
                  <div className="org-node-footer">
                    <span className="mono-id">{admin.id}</span>
                    <StatusBadge status="HR" tone="purple" showDot={false} />
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: '#64748B',
                    textAlign: 'center',
                    maxWidth: 250,
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: '#F8FAFC',
                    border: '1px dashed #CBD5E1',
                  }}
                >
                  Oversees employee records, onboarding, leave policies, and final HR approvals.
                </div>
              </div>
            ))}

            {/* Lead (Supervisor) Columns with direct reporting Employees */}
            {leads.map((lead) => {
              const reports = getDirectReports(lead.id);
              const isCollapsed = Boolean(collapsedLeads[lead.id]);
              return (
                <div key={lead.id} className="org-branch-col">
                  <div
                    className="org-node-card tier-lead"
                    onClick={() => navigate(`/employees/${lead.id}`)}
                  >
                    <div className="org-node-top">
                      <Avatar name={lead.fullName} src={lead.profileImage} size="md" />
                      <div>
                        <div className="org-node-name">{lead.fullName}</div>
                        <div className="org-node-role">
                          Lead ({lead.designation}) • {lead.department}
                        </div>
                      </div>
                    </div>
                    <div className="org-node-footer">
                      <span className="mono-id">{lead.id}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ height: 24, padding: '0 6px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLead(lead.id);
                        }}
                      >
                        {reports.length} report{reports.length !== 1 ? 's' : ''}
                        {isCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="org-reports-list">
                      {reports.map((emp) => {
                        const projIds = getEmployeeProjectIds(emp.id);
                        return (
                          <div
                            key={emp.id}
                            className="org-emp-card"
                            onClick={() => navigate(`/employees/${emp.id}`)}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="person-cell">
                                <Avatar name={emp.fullName} src={emp.profileImage} size="xs" />
                                <div className="person-cell-info">
                                  <span className="person-cell-name">{emp.fullName}</span>
                                  <span className="person-cell-sub">{emp.jobTitle || emp.designation}</span>
                                </div>
                              </div>
                              <StatusBadge status={emp.status} showDot={false} />
                            </div>
                            {projIds.length > 0 && (
                              <div className="org-proj-pills">
                                {projIds.map((pid) => (
                                  <span key={pid} className="org-proj-pill">
                                    {pid}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
