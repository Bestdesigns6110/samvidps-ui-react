import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  GitBranch,
  Info,
  Plus,
  Power,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { formatDate, todayIso } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Avatar } from '../../components/Common/Avatar';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  DatePicker,
  FormSelect,
  FormTextarea,
} from '../../components/Forms/FormControls';
import './Assignments.css';

export function Assignments() {
  const { currentUser, roleType } = useAuth();
  const {
    projects,
    employees,
    assignments,
    addAssignment,
    toggleAssignmentStatus,
    getSupervisorProjects,
  } = useData();
  const { toast } = useToast();

  const isManager = roleType === 'ceo' || roleType === 'admin';
  const [managerTab, setManagerTab] = useState('supervisor'); // supervisor | team-readonly

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmRow, setConfirmRow] = useState(null);
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    projectId: '',
    supervisorId: '',
    employeeId: '',
    assignmentDate: todayIso(),
    deadline: '',
    notes: '',
  });

  const supervisors = useMemo(
    () => employees.filter((e) => e.roleType === 'lead' && e.status === 'Active'),
    [employees]
  );

  const assignableEmployees = useMemo(
    () => employees.filter((e) => e.roleType === 'employee' && e.status === 'Active'),
    [employees]
  );

  const supervisorAllocatedProjects = useMemo(
    () => (currentUser ? getSupervisorProjects(currentUser.id) : []),
    [currentUser, getSupervisorProjects]
  );

  // Scoped rows respecting business rules strictly
  const baseRows = useMemo(() => {
    if (isManager) {
      if (managerTab === 'supervisor') {
        return assignments.filter((a) => a.type === 'supervisor');
      }
      return assignments.filter((a) => a.type === 'employee');
    }
    // Supervisor only sees employee assignments for their own allocated projects
    const allowedProjIds = new Set(supervisorAllocatedProjects.map((p) => p.id));
    return assignments.filter(
      (a) => a.type === 'employee' && allowedProjIds.has(a.projectId)
    );
  }, [isManager, managerTab, assignments, supervisorAllocatedProjects]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseRows.filter((row) => {
      const proj = projects.find((p) => p.id === row.projectId);
      const sup = employees.find((e) => e.id === row.supervisorId);
      const emp = row.employeeId ? employees.find((e) => e.id === row.employeeId) : null;
      const matchesSearch =
        !q ||
        row.projectId.toLowerCase().includes(q) ||
        proj?.name?.toLowerCase().includes(q) ||
        sup?.fullName?.toLowerCase().includes(q) ||
        emp?.fullName?.toLowerCase().includes(q);
      const matchesProject = !projectFilter || row.projectId === projectFilter;
      const matchesStatus = !statusFilter || row.status === statusFilter;
      return matchesSearch && matchesProject && matchesStatus;
    });
  }, [baseRows, projects, employees, search, projectFilter, statusFilter]);

  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page]);

  const openModal = () => {
    setErrors({});
    if (isManager) {
      const firstProj = projects.find((p) => p.isActive !== false);
      setForm({
        projectId: firstProj?.id || '',
        supervisorId: supervisors[0]?.id || '',
        employeeId: '',
        assignmentDate: todayIso(),
        deadline: firstProj?.endDate || '',
        notes: '',
      });
    } else {
      const firstProj = supervisorAllocatedProjects[0];
      setForm({
        projectId: firstProj?.id || '',
        supervisorId: currentUser?.id || '',
        employeeId: assignableEmployees[0]?.id || '',
        assignmentDate: todayIso(),
        deadline: firstProj?.endDate || '',
        notes: '',
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.projectId) nextErrors.projectId = 'Select a project.';

    if (isManager) {
      if (!form.supervisorId) nextErrors.supervisorId = 'Select a supervisor.';
      if (!form.deadline) nextErrors.deadline = 'Project deadline is required.';
      const exists = assignments.some(
        (a) =>
          a.type === 'supervisor' &&
          a.projectId === form.projectId &&
          a.supervisorId === form.supervisorId &&
          a.status === 'Active'
      );
      if (exists) {
        nextErrors.supervisorId = 'This supervisor is already actively assigned to this project.';
      }
    } else {
      // Guardrail: supervisor can only assign their own allocated projects
      const allowedIds = new Set(supervisorAllocatedProjects.map((p) => p.id));
      if (!allowedIds.has(form.projectId)) {
        nextErrors.projectId = 'You can only assign projects allocated to you.';
      }
      if (!form.employeeId) nextErrors.employeeId = 'Select an employee.';
      const exists = assignments.some(
        (a) =>
          a.type === 'employee' &&
          a.projectId === form.projectId &&
          a.employeeId === form.employeeId &&
          a.status === 'Active'
      );
      if (exists) {
        nextErrors.employeeId = 'This employee is already actively assigned to this project.';
      }
    }

    if (!form.assignmentDate) nextErrors.assignmentDate = 'Assignment date is required.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (isManager) {
      addAssignment(
        {
          type: 'supervisor',
          projectId: form.projectId,
          supervisorId: form.supervisorId,
          employeeId: null,
          assignmentDate: form.assignmentDate,
          deadline: form.deadline,
          notes: form.notes.trim(),
        },
        currentUser?.id
      );
      toast.success(`Assigned project ${form.projectId} to supervisor.`);
    } else {
      addAssignment(
        {
          type: 'employee',
          projectId: form.projectId,
          supervisorId: currentUser?.id,
          employeeId: form.employeeId,
          assignmentDate: form.assignmentDate,
          deadline: form.deadline,
          notes: form.notes.trim(),
        },
        currentUser?.id
      );
      toast.success(`Assigned employee to project ${form.projectId}.`);
    }

    setModalOpen(false);
  };

  const handleToggleConfirm = () => {
    if (!confirmRow) return;
    const nextStatus = confirmRow.status === 'Inactive' ? 'Active' : 'Inactive';
    toggleAssignmentStatus(confirmRow.id, currentUser?.id);
    toast.success(`Assignment ${confirmRow.id} marked as ${nextStatus}.`);
    setConfirmRow(null);
  };

  const columns = [
    {
      key: 'projectName',
      label: 'Project Name',
      render: (row) => {
        const proj = projects.find((p) => p.id === row.projectId);
        return (
          <div>
            <div className="font-semibold">{proj?.name || row.projectId}</div>
            {row.notes && <div className="assignment-notes truncate">{row.notes}</div>}
          </div>
        );
      },
    },
    {
      key: 'projectId',
      label: 'Project ID',
      render: (row) => <span className="mono-id">{row.projectId}</span>,
    },
    {
      key: 'supervisor',
      label: 'Supervisor',
      render: (row) => {
        const sup = employees.find((e) => e.id === row.supervisorId);
        return sup ? (
          <div className="person-cell">
            <Avatar name={sup.fullName} src={sup.profileImage} size="xs" />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{sup.fullName}</div>
              <div className="person-cell-sub">{sup.id}</div>
            </div>
          </div>
        ) : (
          '—'
        );
      },
    },
    {
      key: 'employee',
      label: 'Employee',
      render: (row) => {
        if (!row.employeeId) {
          return <StatusBadge status="Supervisor Lead" tone="navy" showDot={false} />;
        }
        const emp = employees.find((e) => e.id === row.employeeId);
        return emp ? (
          <div className="person-cell">
            <Avatar name={emp.fullName} src={emp.profileImage} size="xs" />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{emp.fullName}</div>
              <div className="person-cell-sub">{emp.id}</div>
            </div>
          </div>
        ) : (
          row.employeeId
        );
      },
    },
    {
      key: 'assignmentDate',
      label: 'Assignment Date',
      render: (row) => formatDate(row.assignmentDate),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => {
        const canModify =
          (isManager && row.type === 'supervisor') ||
          (!isManager && row.type === 'employee');
        if (!canModify) {
          return <span className="text-subtle" style={{ fontSize: 11.5 }}>View only</span>;
        }
        return (
          <div className="table-actions">
            <button
              type="button"
              className={`action-btn ${row.status === 'Inactive' ? 'success' : 'danger'}`}
              title={row.status === 'Inactive' ? 'Reactivate assignment' : 'Deactivate assignment'}
              onClick={() => setConfirmRow(row)}
            >
              <Power size={16} />
            </button>
          </div>
        );
      },
    },
  ];

  const availableFilterProjects = isManager ? projects : supervisorAllocatedProjects;

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Project Assignments</h1>
          <p className="page-subtitle">
            {isManager
              ? 'Assign company projects to Supervisors and monitor enterprise delivery ownership.'
              : 'Allocate your assigned projects to team contributors. Only allocated projects are selectable.'}
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={openModal}
            disabled={!isManager && supervisorAllocatedProjects.length === 0}
          >
            <Plus size={16} />
            {isManager ? 'Assign Project to Lead' : 'Assign Project to Employee'}
          </button>
        </div>
      </div>

      {/* Business Rule Banner */}
      <div className="info-banner">
        <ShieldCheck size={18} />
        <div>
          <strong>Role Governance:</strong>{' '}
          {isManager
            ? 'Managers assign projects exclusively to Supervisors. Supervisors handle individual Employee allocations for their own projects.'
            : `You currently oversee ${supervisorAllocatedProjects.length} allocated project(s). Unallocated projects are strictly hidden.`}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-kpi-3">
        <StatCard
          label={isManager ? 'Supervisor Allocations' : 'My Allocated Projects'}
          value={
            isManager
              ? assignments.filter((a) => a.type === 'supervisor' && a.status === 'Active').length
              : supervisorAllocatedProjects.length
          }
          icon={Briefcase}
          tone="blue"
          hint="Active ownership records"
        />
        <StatCard
          label="Team Assignments"
          value={
            isManager
              ? assignments.filter((a) => a.type === 'employee' && a.status === 'Active').length
              : baseRows.filter((a) => a.status === 'Active').length
          }
          icon={Users}
          tone="green"
          hint="Active employee allocations"
        />
        <StatCard
          label={isManager ? 'Active Supervisors' : 'Available Employees'}
          value={isManager ? supervisors.length : assignableEmployees.length}
          icon={GitBranch}
          tone="purple"
          hint="Eligible for assignment"
        />
      </div>

      {/* Tabs (Manager only) */}
      {isManager && (
        <div className="assignment-tabs-row">
          <div className="tab-bar">
            <button
              type="button"
              className={`tab-btn ${managerTab === 'supervisor' ? 'active' : ''}`}
              onClick={() => {
                setManagerTab('supervisor');
                setPage(1);
              }}
            >
              Supervisor Allocations
              <span className="tab-count">
                {assignments.filter((a) => a.type === 'supervisor').length}
              </span>
            </button>
            <button
              type="button"
              className={`tab-btn ${managerTab === 'team-readonly' ? 'active' : ''}`}
              onClick={() => {
                setManagerTab('team-readonly');
                setPage(1);
              }}
            >
              Employee Allocations (Read-only)
              <span className="tab-count">
                {assignments.filter((a) => a.type === 'employee').length}
              </span>
            </button>
          </div>
          {managerTab === 'team-readonly' && (
            <span className="flex items-center gap-1 text-muted" style={{ fontSize: 12 }}>
              <Info size={14} /> Managed by Supervisors
            </span>
          )}
        </div>
      )}

      {/* Table */}
      <div className="panel">
        <div className="module-toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search project, supervisor, employee..."
            />
            <FilterDropdown
              value={projectFilter}
              onChange={(val) => {
                setProjectFilter(val);
                setPage(1);
              }}
              options={availableFilterProjects.map((p) => ({ value: p.id, label: `${p.id} — ${p.name}` }))}
              allLabel="All Projects"
            />
            <FilterDropdown
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={['Active', 'Completed', 'Inactive']}
              allLabel="All Statuses"
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {filteredRows.length} allocation(s)
          </span>
        </div>

        <DataTable
          columns={columns}
          data={paginatedRows}
          rowClassName={(r) => (r.status === 'Inactive' ? 'row-inactive' : '')}
          emptyTitle="No assignments found"
          emptyDescription="Create a new project assignment using the action button above."
        />

        <Pagination
          currentPage={page}
          totalItems={filteredRows.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Create Assignment Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isManager ? 'Assign Project to Supervisor' : 'Assign Project to Employee'}
        subtitle={
          isManager
            ? 'Grant project delivery leadership to an active supervisor.'
            : 'Allocate one of your assigned projects to an active employee.'
        }
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="assignment-form" className="btn btn-primary">
              Confirm Assignment
            </button>
          </>
        }
      >
        <form id="assignment-form" onSubmit={handleSubmit} className="form-grid">
          <FormSelect
            label={isManager ? 'Select Project' : 'Select Assigned Project'}
            name="projectId"
            value={form.projectId}
            onChange={(e) => {
              const selectedProj = projects.find((p) => p.id === e.target.value);
              setForm((prev) => ({
                ...prev,
                projectId: e.target.value,
                deadline: selectedProj?.endDate || prev.deadline,
              }));
            }}
            placeholder="Choose a project..."
            options={(isManager ? projects.filter((p) => p.isActive !== false) : supervisorAllocatedProjects).map(
              (p) => ({
                value: p.id,
                label: `${p.id} — ${p.name}`,
              })
            )}
            error={errors.projectId}
            required
            fullWidth
          />

          {isManager ? (
            <FormSelect
              label="Select Supervisor"
              name="supervisorId"
              value={form.supervisorId}
              onChange={(e) => setForm({ ...form, supervisorId: e.target.value })}
              placeholder="Choose a supervisor..."
              options={supervisors.map((s) => ({
                value: s.id,
                label: `${s.fullName} (${s.id} • ${s.department})`,
              }))}
              error={errors.supervisorId}
              required
              fullWidth
            />
          ) : (
            <FormSelect
              label="Select Employee"
              name="employeeId"
              value={form.employeeId}
              onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
              placeholder="Choose an employee..."
              options={assignableEmployees.map((emp) => ({
                value: emp.id,
                label: `${emp.fullName} (${emp.id} • ${emp.designation})`,
              }))}
              error={errors.employeeId}
              required
              fullWidth
            />
          )}

          <DatePicker
            label="Assignment Date"
            name="assignmentDate"
            value={form.assignmentDate}
            onChange={(e) => setForm({ ...form, assignmentDate: e.target.value })}
            error={errors.assignmentDate}
            required
          />

          {isManager && (
            <DatePicker
              label="Project Deadline"
              name="deadline"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              error={errors.deadline}
              required
            />
          )}

          <FormTextarea
            label="Additional Notes"
            name="notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Delivery expectations, handoff scope, or sprint milestones..."
            fullWidth
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmRow)}
        onClose={() => setConfirmRow(null)}
        onConfirm={handleToggleConfirm}
        tone={confirmRow?.status === 'Inactive' ? 'success' : 'danger'}
        title={confirmRow?.status === 'Inactive' ? 'Reactivate Assignment?' : 'Deactivate Assignment?'}
        message={`Toggle assignment ${confirmRow?.id} (${confirmRow?.projectId}) to ${
          confirmRow?.status === 'Inactive' ? 'Active' : 'Inactive'
        }?`}
        confirmLabel={confirmRow?.status === 'Inactive' ? 'Reactivate' : 'Deactivate'}
      />
    </div>
  );
}
