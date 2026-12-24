import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Download,
  Edit3,
  Eye,
  Plus,
  Power,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { DEPARTMENTS } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { generateNextId } from '../../utils/idGenerator';
import { exportToCsv } from '../../utils/csvExport';
import { isValidEmail, isValidPhone } from '../../utils/validators';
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
  FileUpload,
  FormInput,
  FormSelect,
} from '../../components/Forms/FormControls';
import './Employees.css';

const EMPTY_FORM = {
  fullName: '',
  email: '',
  mobile: '',
  designation: 'Employee',
  jobTitle: '',
  department: 'Engineering',
  qualification: '',
  experience: '',
  skillsText: '',
  reportingManagerId: 'EMP002',
  resumeName: '',
  roleId: 'ROLE004',
  joiningDate: '2026-12-24',
  location: 'Bengaluru, IN',
  profileImage: '',
  profileImageName: '',
  status: 'Active',
};

export function Employees() {
  const { currentUser } = useAuth();
  const { employees, roles, assignments, addEmployee, updateEmployee, toggleEmployeeStatus } =
    useData();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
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

  const nextEmployeeId = useMemo(() => generateNextId(employees, 'EMP'), [employees]);

  const getProjectCount = (emp) => {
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
    const active = employees.filter((e) => e.status === 'Active').length;
    const supervisors = employees.filter((e) => e.roleType === 'lead').length;
    return {
      total: employees.length,
      active,
      inactive: employees.length - active,
      supervisors,
    };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((e) => {
      const matchesSearch =
        !q ||
        e.fullName.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q);
      const matchesDept = !deptFilter || e.department === deptFilter;
      const matchesRole = !roleFilter || e.roleId === roleFilter;
      const matchesStatus = !statusFilter || e.status === statusFilter;
      return matchesSearch && matchesDept && matchesRole && matchesStatus;
    });

    return [...list].sort((a, b) => {
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      const valA = String(a[sortConfig.key] || '');
      const valB = String(b[sortConfig.key] || '');
      return valA.localeCompare(valB) * dir;
    });
  }, [employees, search, deptFilter, roleFilter, statusFilter, sortConfig]);

  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, page]);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const openCreateModal = () => {
    setEditingEmp(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingEmp(emp);
    setForm({
      fullName: emp.fullName,
      email: emp.email,
      mobile: emp.mobile,
      designation: emp.designation,
      jobTitle: emp.jobTitle || '',
      department: emp.department,
      qualification: emp.qualification || '',
      experience: emp.experience || '',
      skillsText: (emp.skills || []).join(', '),
      reportingManagerId: emp.reportingManagerId || '',
      resumeName: emp.resumeName || '',
      roleId: emp.roleId,
      joiningDate: emp.joiningDate,
      location: emp.location || 'Bengaluru, IN',
      profileImage: emp.profileImage || '',
      profileImageName: emp.profileImage ? 'uploaded-avatar' : '',
      status: emp.status,
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.fullName.trim()) nextErrors.fullName = 'Full name is required.';
    if (!isValidEmail(form.email)) nextErrors.email = 'Enter a valid corporate email address.';
    if (!isValidPhone(form.mobile)) nextErrors.mobile = 'Enter a valid mobile number.';
    if (!form.designation.trim()) nextErrors.designation = 'Designation is required.';
    if (!form.joiningDate) nextErrors.joiningDate = 'Joining date is required.';
    const emailTaken = employees.some(
      (emp) =>
        emp.email.toLowerCase() === form.email.trim().toLowerCase() &&
        (!editingEmp || emp.id !== editingEmp.id)
    );
    if (emailTaken) nextErrors.email = 'Another employee already uses this email.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const parsedSkills = form.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      mobile: form.mobile.trim(),
      designation: form.designation.trim(),
      jobTitle: form.jobTitle.trim(),
      department: form.department,
      qualification: form.qualification.trim(),
      experience: form.experience.trim(),
      skills: parsedSkills,
      reportingManagerId: form.reportingManagerId || null,
      resumeName: form.resumeName,
      roleId: form.roleId,
      joiningDate: form.joiningDate,
      location: form.location.trim(),
      profileImage: form.profileImage,
      status: form.status,
    };

    if (editingEmp) {
      updateEmployee(editingEmp.id, payload, currentUser?.id);
      toast.success(`Updated employee record for ${payload.fullName}.`);
    } else {
      const created = addEmployee(payload, currentUser?.id);
      toast.success(`Added ${created.fullName} (${created.id}). Default password: password123`);
    }
    setModalOpen(false);
  };

  const handleConfirmToggle = () => {
    if (!confirmEmp) return;
    const nextStatus = confirmEmp.status === 'Active' ? 'Inactive' : 'Active';
    toggleEmployeeStatus(confirmEmp.id, currentUser?.id);
    toast.success(`${confirmEmp.fullName} marked as ${nextStatus}.`);
    setConfirmEmp(null);
  };

  const handleExportCsv = () => {
    exportToCsv(
      'samvidtrax-employees.csv',
      [
        { label: 'Employee ID', key: 'id' },
        { label: 'Full Name', key: 'fullName' },
        { label: 'Email', key: 'email' },
        { label: 'Mobile', key: 'mobile' },
        { label: 'Designation', key: 'designation' },
        { label: 'Department', key: 'department' },
        {
          label: 'Role',
          value: (row) => roles.find((r) => r.id === row.roleId)?.name || row.roleId,
        },
        { label: 'Joining Date', key: 'joiningDate' },
        { label: 'Status', key: 'status' },
      ],
      filteredEmployees
    );
    toast.success('Employee directory exported to CSV.');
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
    { key: 'designation', label: 'Designation', sortable: true },
    { key: 'department', label: 'Department', sortable: true },
    {
      key: 'roleId',
      label: 'Role',
      render: (row) => {
        const roleObj = roles.find((r) => r.id === row.roleId);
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
      key: 'skills',
      label: 'Skills',
      render: (row) => (
        <div className="skill-tags" style={{ maxWidth: 210 }}>
          {(row.skills || []).slice(0, 2).map((sk) => (
            <span key={sk} className="skill-tag">
              {sk}
            </span>
          ))}
          {(row.skills || []).length > 2 && (
            <span className="skill-tag">+{row.skills.length - 2}</span>
          )}
        </div>
      ),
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
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <Download size={16} />
            Export CSV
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
              options={roles.map((r) => ({ value: r.id, label: r.name }))}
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
            {filteredEmployees.length} record(s)
          </span>
        </div>

        <DataTable
          columns={columns}
          data={paginatedEmployees}
          sortConfig={sortConfig}
          onSort={handleSort}
          rowClassName={(r) => (r.status === 'Inactive' ? 'row-inactive' : '')}
          emptyTitle="No employees match filters"
          emptyDescription="Reset search or add a new team member."
        />

        <Pagination
          currentPage={page}
          totalItems={filteredEmployees.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEmp ? `Edit Employee — ${editingEmp.id}` : 'Add New Employee'}
        subtitle={
          editingEmp
            ? 'Update employee details, department, and assigned role.'
            : 'Employee ID is generated automatically. Default login password is password123.'
        }
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="employee-form" className="btn btn-primary">
              {editingEmp ? 'Save Changes' : 'Create Employee'}
            </button>
          </>
        }
      >
        <form id="employee-form" onSubmit={handleSubmit} className="flex-col gap-4">
          <div className="emp-profile-upload">
            <Avatar name={form.fullName || 'New Employee'} src={form.profileImage} size="lg" />
            <div style={{ flex: 1, minWidth: 220 }}>
              <FileUpload
                label="Profile Image"
                accept=".png,.jpg,.jpeg,.webp"
                hint="PNG or JPG square avatar (stored locally)"
                fileName={form.profileImageName}
                readAsDataUrl
                onFileSelect={({ name, dataUrl }) =>
                  setForm((prev) => ({ ...prev, profileImage: dataUrl, profileImageName: name }))
                }
                onClear={() =>
                  setForm((prev) => ({ ...prev, profileImage: '', profileImageName: '' }))
                }
              />
            </div>
          </div>

          <div className="form-grid">
            <FormInput
              label="Employee ID (Auto Generated)"
              name="employeeId"
              value={editingEmp ? editingEmp.id : nextEmployeeId}
              readOnly
              disabled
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
            <FormInput
              label="Designation"
              name="designation"
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              placeholder="e.g. Senior Frontend Engineer"
              error={errors.designation}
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
            <FormSelect
              label="Role"
              name="roleId"
              value={form.roleId}
              onChange={(e) => setForm({ ...form, roleId: e.target.value })}
              options={roles
                .filter((r) => r.status === 'Active' || r.id === form.roleId)
                .map((r) => ({ value: r.id, label: `${r.name} (${r.systemType})` }))}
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
            <FormSelect
              label="Reporting Manager / Lead"
              name="reportingManagerId"
              value={form.reportingManagerId}
              onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })}
              placeholder="None (Top Level)"
              options={employees
                .filter((e) => ['ceo', 'admin', 'lead'].includes(e.roleType) && e.id !== editingEmp?.id)
                .map((e) => ({ value: e.id, label: `${e.fullName} (${e.id} • ${e.designation})` }))}
            />
            <FormSelect
              label="Employment Status"
              name="status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={['Active', 'Inactive']}
              disabled={editingEmp?.id === currentUser?.id}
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
              hint="PDF, DOC or DOCX (stored as static filename reference)"
              fileName={form.resumeName}
              onFileSelect={({ name }) => setForm((prev) => ({ ...prev, resumeName: name }))}
              onClear={() => setForm((prev) => ({ ...prev, resumeName: '' }))}
              fullWidth
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmEmp)}
        onClose={() => setConfirmEmp(null)}
        onConfirm={handleConfirmToggle}
        tone={confirmEmp?.status === 'Active' ? 'danger' : 'success'}
        title={confirmEmp?.status === 'Active' ? 'Deactivate Employee?' : 'Activate Employee?'}
        message={
          confirmEmp
            ? `${confirmEmp.fullName} (${confirmEmp.id}) will be marked as ${
                confirmEmp.status === 'Active' ? 'Inactive and blocked from signing in' : 'Active and allowed to sign in'
              }.`
            : ''
        }
        confirmLabel={confirmEmp?.status === 'Active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
