import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Briefcase,
  Download,
  Edit3,
  Eye,
  Plus,
  Power,
  RefreshCw,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  createEmployee,
  listEmployees,
  updateEmployeeApi,
  updateEmployeeStatusApi,
} from '../../services/employeeApi';
import { listRoles } from '../../services/roleApi';
import { DEPARTMENTS } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { exportToCsv } from '../../utils/csvExport';
import { isValidEmail, isValidPhone } from '../../utils/validators';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Avatar } from '../../components/Common/Avatar';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  DatePicker,
  FileUpload,
  FormInput,
  FormSelect,
} from '../../components/Forms/FormControls';
import './Employees.css';

const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024;

const EMPTY_FORM = {
  id: '',
  fullName: '',
  email: '',
  mobile: '',
  jobTitle: '',
  department: 'Engineering',
  qualification: '',
  experience: '',
  skillsText: '',
  reportingManagerId: '',
  resumeName: '',
  resumeFile: null,
  resumeRemoved: false,
  roleId: '',
  joiningDate: '2026-12-24',
  location: 'Bengaluru, IN',
};

function isEmployeeRoleObj(roleObj) {
  return Boolean(
    roleObj && (roleObj.name?.trim().toLowerCase() === 'employee' || roleObj.id === 'ROLE004')
  );
}

function isLeadRoleObj(roleObj) {
  return Boolean(
    roleObj && (roleObj.name?.trim().toLowerCase() === 'lead' || roleObj.systemType === 'lead')
  );
}

export function Employees() {
  const { currentUser } = useAuth();
  const {
    roles: cachedRoles,
    assignments,
    upsertEmployee,
    upsertEmployees,
    upsertRoles,
    logActivity,
  } = useData();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [apiRoles, setApiRoles] = useState(null);
  const [loadingRoles, setLoadingRoles] = useState(true);
  const [rolesError, setRolesError] = useState('');

  const [leadEmployees, setLeadEmployees] = useState([]);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [leadsError, setLeadsError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'id', direction: 'asc' });
  const [page, setPage] = useState(1);
  const pageSize = 7;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [confirmEmp, setConfirmEmp] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Debounce search input before hitting the API
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchList() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listEmployees(
          {
            search: debouncedSearch,
            department: deptFilter,
            roleId: roleFilter,
            status: statusFilter,
            sortBy: sortConfig.key,
            sortOrder: sortConfig.direction,
            page,
            pageSize,
          },
          { signal: controller.signal }
        );
        if (!active) return;
        setRows(result.items);
        setTotalCount(result.total);
        setApiStats(result.stats);
        upsertEmployees(result.items);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load employees from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchList();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    debouncedSearch,
    deptFilter,
    roleFilter,
    statusFilter,
    sortConfig.key,
    sortConfig.direction,
    page,
    pageSize,
    refreshKey,
    upsertEmployees,
  ]);

  const reloadEmployees = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  // Load roles from Roles API for dropdowns, filters, and role badge labels
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchRolesList() {
      setLoadingRoles(true);
      setRolesError('');
      try {
        const result = await listRoles({ page: 1, pageSize: 1000 }, { signal: controller.signal });
        if (!active) return;
        setApiRoles(result.items);
        upsertRoles(result.items);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setRolesError(err?.message || 'Failed to load roles from the API.');
      } finally {
        if (active) setLoadingRoles(false);
      }
    }

    fetchRolesList();

    return () => {
      active = false;
      controller.abort();
    };
  }, [upsertRoles]);

  const effectiveRoles = useMemo(
    () => (apiRoles !== null ? apiRoles : cachedRoles),
    [apiRoles, cachedRoles]
  );

  const isRoleEmployee = useCallback(
    (roleId) => isEmployeeRoleObj(effectiveRoles.find((r) => r.id === roleId)),
    [effectiveRoles]
  );

  const isEmployeeRole = useMemo(
    () => isRoleEmployee(form.roleId),
    [isRoleEmployee, form.roleId]
  );

  const leadRoleIds = useMemo(
    () => new Set(effectiveRoles.filter(isLeadRoleObj).map((r) => r.id)),
    [effectiveRoles]
  );

  const leadRoleIdsKey = useMemo(
    () => Array.from(leadRoleIds).sort().join(','),
    [leadRoleIds]
  );

  // Fetch active Lead-role employees when the Reporting Manager / Lead field is visible
  useEffect(() => {
    if (!modalOpen || !isEmployeeRole) return undefined;

    const controller = new AbortController();
    let active = true;

    async function fetchLeads() {
      setLoadingLeads(true);
      setLeadsError('');
      try {
        const leadIds = leadRoleIdsKey ? leadRoleIdsKey.split(',') : [];
        const params =
          leadIds.length === 1
            ? { roleId: leadIds[0], status: 'Active', page: 1, pageSize: 1000 }
            : { status: 'Active', page: 1, pageSize: 1000 };
        const result = await listEmployees(params, { signal: controller.signal });
        if (!active) return;
        const leadsOnly = result.items.filter(
          (emp) =>
            emp.status !== 'Inactive' &&
            (leadIds.includes(emp.roleId) || emp.roleType === 'lead')
        );
        setLeadEmployees(leadsOnly);
        upsertEmployees(leadsOnly);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setLeadEmployees([]);
        setLeadsError(err?.message || 'Failed to load Lead employees.');
      } finally {
        if (active) setLoadingLeads(false);
      }
    }

    fetchLeads();

    return () => {
      active = false;
      controller.abort();
    };
  }, [modalOpen, isEmployeeRole, leadRoleIdsKey, upsertEmployees]);

  const managerOptions = useMemo(
    () =>
      leadEmployees
        .filter((e) => e.id !== editingEmp?.id)
        .map((e) => ({
          value: e.id,
          label: `${e.fullName} (${e.id}${e.jobTitle || e.designation ? ` • ${e.jobTitle || e.designation}` : ''})`,
        })),
    [leadEmployees, editingEmp]
  );

  const getProjectCount = (emp) => {
    if (typeof emp.projectCount === 'number') return emp.projectCount;
    const type = emp.roleType === 'lead' ? 'supervisor' : 'employee';
    const projSet = new Set(
      assignments
        .filter(
          (a) =>
            a.status !== 'Inactive' &&
            ((type === 'supervisor' && a.type === 'supervisor' && a.supervisorId === emp.id) ||
              (type === 'employee' && a.type === 'employee' && a.employeeId === emp.id))
        )
        .map((a) => a.projectId)
    );
    return projSet.size;
  };

  const stats = useMemo(() => {
    if (apiStats) {
      return {
        total: apiStats.total ?? totalCount,
        active: apiStats.active ?? 0,
        inactive: apiStats.inactive ?? 0,
        supervisors: apiStats.supervisors ?? 0,
      };
    }
    const active = rows.filter((e) => e.status === 'Active').length;
    const supervisors = rows.filter((e) => e.roleType === 'lead').length;
    return {
      total: totalCount,
      active,
      inactive: rows.filter((e) => e.status === 'Inactive').length,
      supervisors,
    };
  }, [apiStats, rows, totalCount]);

  // If the backend ignores pagination and returns all items at once, slice client-side safely
  const displayedRows = useMemo(() => {
    if (rows.length > pageSize) {
      const start = (page - 1) * pageSize;
      return rows.slice(start, start + pageSize);
    }
    return rows;
  }, [rows, page, pageSize]);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
    setPage(1);
  };

  const openCreateModal = () => {
    const defaultRole =
      effectiveRoles.find((r) => r.status === 'Active' && isEmployeeRoleObj(r)) ||
      effectiveRoles.find((r) => r.status === 'Active');
    setEditingEmp(null);
    setForm({
      ...EMPTY_FORM,
      roleId: defaultRole?.id || '',
      reportingManagerId: '',
    });
    setErrors({});
    setModalError('');
    setLeadsError('');
    setModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingEmp(emp);
    setForm({
      id: emp.id || '',
      fullName: emp.fullName || '',
      email: emp.email || '',
      mobile: emp.mobile || '',
      jobTitle: emp.jobTitle || '',
      department: emp.department || 'Engineering',
      qualification: emp.qualification || '',
      experience: emp.experience || '',
      skillsText: (emp.skills || []).join(', '),
      reportingManagerId: emp.reportingManagerId || '',
      resumeName: emp.resumeName || '',
      resumeFile: null,
      resumeRemoved: false,
      roleId: emp.roleId || '',
      joiningDate: emp.joiningDate || '',
      location: emp.location || '',
    });
    setErrors({});
    setModalError('');
    setLeadsError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!editingEmp && !form.id.trim()) nextErrors.id = 'Employee ID is required.';
    if (!form.fullName.trim()) nextErrors.fullName = 'Full name is required.';
    if (!isValidEmail(form.email)) nextErrors.email = 'Enter a valid corporate email address.';
    if (!isValidPhone(form.mobile)) nextErrors.mobile = 'Enter a valid mobile number.';
    if (!form.roleId) nextErrors.roleId = 'Role is required.';
    if (!form.joiningDate) nextErrors.joiningDate = 'Joining date is required.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setModalError('');

    const parsedSkills = form.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const wasEmployeeRole = editingEmp ? isRoleEmployee(editingEmp.roleId) : false;

    // Sent as multipart/form-data directly to POST/PATCH /api/employees (includes optional `resume` file)
    const payload = {
      ...(editingEmp ? {} : { id: form.id.trim() }),
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      mobile: form.mobile.trim(),
      jobTitle: form.jobTitle.trim(),
      department: form.department,
      qualification: form.qualification.trim(),
      experience: form.experience.trim(),
      skills: parsedSkills,
      ...(isEmployeeRole
        ? { reportingManagerId: form.reportingManagerId || null }
        : !editingEmp || wasEmployeeRole
          ? { reportingManagerId: null }
          : {}),
      roleId: form.roleId,
      joiningDate: form.joiningDate,
      location: form.location.trim(),
    };

    const removeResume = Boolean(editingEmp && form.resumeRemoved && editingEmp.resumeName);

    setSubmitting(true);
    try {
      if (editingEmp) {
        const updated = await updateEmployeeApi(editingEmp.id, payload, {
          resumeFile: form.resumeFile,
          removeResume,
        });
        upsertEmployee(updated);
        logActivity({
          actorId: currentUser?.id,
          category: 'employee',
          title: `Updated profile for ${updated.fullName || editingEmp.id}`,
          description: updated.jobTitle
            ? `Job title: ${updated.jobTitle}`
            : 'Employee record updated',
        });
        toast.success(`Updated employee record for ${updated.fullName || payload.fullName}.`);
      } else {
        const created = await createEmployee(payload, { resumeFile: form.resumeFile });
        upsertEmployee(created);
        logActivity({
          actorId: currentUser?.id,
          category: 'employee',
          title: `Registered employee ${created.fullName || payload.fullName}${
            created.id ? ` (${created.id})` : ''
          }`,
          description: `${created.jobTitle || created.designation || 'Employee'} • ${
            created.department || payload.department
          }`,
        });
        toast.success(
          `Added ${created.fullName || payload.fullName}${created.id ? ` (${created.id})` : ''}.`
        );
      }
      setModalOpen(false);
      reloadEmployees();
    } catch (err) {
      const msg = err?.message || 'Failed to save employee record.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmEmp) return;
    const nextStatus = confirmEmp.status === 'Active' ? 'Inactive' : 'Active';
    setToggling(true);
    try {
      const updated = await updateEmployeeStatusApi(confirmEmp.id, nextStatus);
      upsertEmployee(updated);
      logActivity({
        actorId: currentUser?.id,
        category: 'employee',
        title: `Marked ${confirmEmp.fullName} (${confirmEmp.id}) ${nextStatus}`,
        description: `Account status switched to ${nextStatus}`,
      });
      toast.success(`${confirmEmp.fullName} marked as ${nextStatus}.`);
      setConfirmEmp(null);
      reloadEmployees();
    } catch (err) {
      toast.error(err?.message || 'Failed to update employee status.');
    } finally {
      setToggling(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const result = await listEmployees({
        search: debouncedSearch,
        department: deptFilter,
        roleId: roleFilter,
        status: statusFilter,
        sortBy: sortConfig.key,
        sortOrder: sortConfig.direction,
        page: 1,
        pageSize: 1000,
      });
      exportToCsv(
        'samvidtrax-employees.csv',
        [
          { label: 'Employee ID', key: 'id' },
          { label: 'Full Name', key: 'fullName' },
          { label: 'Email', key: 'email' },
          { label: 'Mobile', key: 'mobile' },
          { label: 'Job Title', value: (row) => row.jobTitle || row.designation || '' },
          { label: 'Department', key: 'department' },
          {
            label: 'Role',
            value: (row) => effectiveRoles.find((r) => r.id === row.roleId)?.name || row.roleId,
          },
          { label: 'Joining Date', key: 'joiningDate' },
          { label: 'Status', key: 'status' },
        ],
        result.items
      );
      toast.success('Employee directory exported to CSV.');
    } catch (err) {
      toast.error(err?.message || 'Failed to export employee directory.');
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      key: 'fullName',
      label: 'Employee',
      sortable: true,
      render: (row) => (
        <div
          className="person-cell"
          style={{ cursor: 'pointer' }}
          onClick={() => navigate(`/employees/${row.id}`)}
        >
          <Avatar name={row.fullName} src={row.profileImage} size="sm" />
          <div className="person-cell-info">
            <span className="person-cell-name">{row.fullName}</span>
            <span className="person-cell-sub">{row.email}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'id',
      label: 'Employee ID',
      sortable: true,
      render: (row) => <span className="mono-id">{row.id}</span>,
    },

    { key: 'department', label: 'Department', sortable: true },
    {
      key: 'roleId',
      label: 'Role',
      render: (row) => {
        const roleObj = effectiveRoles.find((r) => r.id === row.roleId);
        return (
          <StatusBadge
            status={roleObj?.name || row.roleType}
            tone={
              row.roleType === 'ceo'
                ? 'navy'
                : row.roleType === 'admin'
                  ? 'purple'
                  : row.roleType === 'lead'
                    ? 'primary'
                    : 'info'
            }
            showDot={false}
          />
        );
      },
    },

    {
      key: 'projects',
      label: 'Projects',
      render: (row) => (
        <span className="tabular-nums font-semibold" style={{ color: '#334155' }}>
          {getProjectCount(row)}
        </span>
      ),
    },
    {
      key: 'joiningDate',
      label: 'Joining Date',
      sortable: true,
      render: (row) => formatDate(row.joiningDate),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn primary"
            title="View details"
            onClick={() => navigate(`/employees/${row.id}`)}
          >
            <Eye size={16} />
          </button>
          <button
            type="button"
            className="action-btn primary"
            title="Edit employee"
            onClick={() => openEditModal(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            type="button"
            className={`action-btn ${row.status === 'Active' ? 'danger' : 'success'}`}
            title={row.status === 'Active' ? 'Deactivate employee' : 'Activate employee'}
            disabled={row.id === currentUser?.id}
            onClick={() => setConfirmEmp(row)}
          >
            <Power size={16} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Employee Management</h1>
          <p className="page-subtitle">
            Central directory for onboarding, profile governance, role assignments, and account
            lifecycle.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportCsv}
            disabled={exporting}
          >
            <Download size={16} />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            Add Employee
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-kpi-4">
        <StatCard label="Total Workforce" value={stats.total} icon={Users} tone="blue" hint="All employee profiles" />
        <StatCard label="Active Staff" value={stats.active} icon={UserCheck} tone="green" hint="Enabled workspace logins" />
        <StatCard label="Leads (Supervisors)" value={stats.supervisors} icon={Briefcase} tone="purple" hint="Project delivery leads" />
        <StatCard label="Inactive Accounts" value={stats.inactive} icon={UserX} tone="amber" hint="Offboarded / paused" />
      </div>

      {apiError && (
        <div className="emp-api-banner" role="alert">
          <div className="emp-api-banner-text">
            <AlertCircle size={16} />
            <span>{apiError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadEmployees}>
            <RefreshCw size={14} />
            Retry
          </button>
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
              placeholder="Search name, ID, email, designation..."
            />
            <FilterDropdown
              value={deptFilter}
              onChange={(val) => {
                setDeptFilter(val);
                setPage(1);
              }}
              options={DEPARTMENTS}
              allLabel="All Departments"
            />
            <FilterDropdown
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
              options={effectiveRoles.map((r) => ({ value: r.id, label: r.name }))}
              allLabel="All Roles"
            />
            <FilterDropdown
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={['Active', 'Inactive']}
              allLabel="All Statuses"
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {totalCount} record(s)
          </span>
        </div>

        {loading ? (
          <div className="panel-body">
            <LoadingSkeleton variant="table" count={pageSize} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={displayedRows}
            sortConfig={sortConfig}
            onSort={handleSort}
            rowClassName={(r) => (r.status === 'Inactive' ? 'row-inactive' : '')}
            emptyTitle={apiError ? 'Could not load employees' : 'No employees match filters'}
            emptyDescription={
              apiError
                ? 'Check that the backend API is running and retry.'
                : 'Reset search or add a new team member.'
            }
          />
        )}

        <Pagination
          currentPage={page}
          totalItems={totalCount}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!submitting) {
            setModalOpen(false);
            setModalError('');
          }
        }}
        title={editingEmp ? `Edit Employee — ${editingEmp.id}` : 'Add New Employee'}
        subtitle={
          editingEmp
            ? 'Update employee details, department, and assigned role.'
            : 'Fill in the employee details to create a new record.'
        }
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setModalOpen(false);
                setModalError('');
              }}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="employee-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? editingEmp
                  ? 'Saving...'
                  : 'Creating...'
                : editingEmp
                  ? 'Save Changes'
                  : 'Create Employee'}
            </button>
          </>
        }
      >
        <form id="employee-form" onSubmit={handleSubmit} className="flex-col gap-4">
          {modalError && (
            <div className="emp-modal-error" role="alert">
              {modalError}
            </div>
          )}

          <div className="form-grid">
            <FormInput
              label="Employee ID"
              name="employeeId"
              value={form.id}
              onChange={(e) => setForm({ ...form, id: e.target.value })}
              placeholder="e.g. EMP014"
              error={errors.id}
              required={!editingEmp}
              readOnly={Boolean(editingEmp)}
              disabled={Boolean(editingEmp)}
            />
            <FormInput
              label="Full Name"
              name="fullName"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="e.g. Nisha Kapoor"
              error={errors.fullName}
              required
            />
            <FormInput
              label="Email Address"
              name="email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="name@samvidtrax.com"
              error={errors.email}
              required
            />
            <FormInput
              label="Mobile Number"
              name="mobile"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              placeholder="+91 98000 00000"
              error={errors.mobile}
              required
            />
            <FormSelect
              label="Department"
              name="department"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              options={DEPARTMENTS}
              required
            />
            <DatePicker
              label="Joining Date"
              name="joiningDate"
              value={form.joiningDate}
              onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              error={errors.joiningDate}
              required
            />
            <FormSelect
              label="Role"
              name="roleId"
              value={form.roleId}
              placeholder={loadingRoles ? 'Loading roles...' : 'Select a role'}
              error={errors.roleId}
              hint={rolesError || undefined}
              onChange={(e) => {
                const nextRoleId = e.target.value;
                const nextIsEmployee = isRoleEmployee(nextRoleId);
                setForm((prev) => ({
                  ...prev,
                  roleId: nextRoleId,
                  reportingManagerId: nextIsEmployee ? prev.reportingManagerId : '',
                }));
              }}
              options={effectiveRoles
                .filter((r) => r.status === 'Active' || r.id === form.roleId)
                .map((r) => ({
                  value: r.id,
                  label: r.systemType ? `${r.name}` : r.name,
                }))}
              fullWidth={!isEmployeeRole}
              required
            />
            {isEmployeeRole && (
              <FormSelect
                label="Reporting Manager / Lead"
                name="reportingManagerId"
                value={form.reportingManagerId}
                onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })}
                placeholder={loadingLeads ? 'Loading leads...' : 'Select reporting lead'}
                hint={
                  leadsError ||
                  (!loadingLeads && managerOptions.length === 0
                    ? 'No active Lead-role employees found'
                    : undefined)
                }
                disabled={loadingLeads}
                options={managerOptions}
              />
            )}
            <FormInput
              label="Location"
              name="location"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="City, Country"
            />
            <FormInput
              label="Job Title"
              name="jobTitle"
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
              placeholder="e.g. Senior Frontend Engineer"
            />
            <FormInput
              label="Qualification"
              name="qualification"
              value={form.qualification}
              onChange={(e) => setForm({ ...form, qualification: e.target.value })}
              placeholder="e.g. B.Tech Computer Science"
            />
            <FormInput
              label="Experience"
              name="experience"
              value={form.experience}
              onChange={(e) => setForm({ ...form, experience: e.target.value })}
              placeholder="e.g. 5 Years"
            />
            <FormInput
              label="Skills (Comma-separated tags)"
              name="skillsText"
              value={form.skillsText}
              onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
              placeholder="React.js, CSS Grid, Accessibility, SQL"
              hint="Displayed as skill tags on tables & employee profile"
              fullWidth
            />
            <FileUpload
              label="CV / Resume Upload"
              accept=".pdf,.doc,.docx"
              hint="PDF, DOC or DOCX up to 5 MB"
              fileName={form.resumeName}
              onFileSelect={({ name, file }) => {
                if (file && file.size > MAX_RESUME_SIZE_BYTES) {
                  setModalError('Resume file must be 5 MB or smaller.');
                  return;
                }
                setModalError('');
                setForm((prev) => ({
                  ...prev,
                  resumeName: name,
                  resumeFile: file || null,
                  resumeRemoved: false,
                }));
              }}
              onClear={() =>
                setForm((prev) => ({
                  ...prev,
                  resumeName: '',
                  resumeFile: null,
                  resumeRemoved: Boolean(editingEmp?.resumeName),
                }))
              }
              fullWidth
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmEmp)}
        onClose={() => setConfirmEmp(null)}
        onConfirm={handleConfirmToggle}
        loading={toggling}
        tone={confirmEmp?.status === 'Active' ? 'danger' : 'success'}
        title={confirmEmp?.status === 'Active' ? 'Deactivate Employee?' : 'Activate Employee?'}
        message={
          confirmEmp
            ? `${confirmEmp.fullName} (${confirmEmp.id}) will be marked as ${confirmEmp.status === 'Active'
              ? 'Inactive and blocked from signing in'
              : 'Active and allowed to sign in'
            }.`
            : ''
        }
        confirmLabel={confirmEmp?.status === 'Active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
