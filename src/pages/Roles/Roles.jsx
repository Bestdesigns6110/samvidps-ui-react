import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Power,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { APP_MODULES, PERMISSION_ACTIONS } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  FormInput,
  FormSelect,
  FormTextarea,
  ToggleSwitch,
} from '../../components/Forms/FormControls';
import './Roles.css';

function buildEmptyPermissions() {
  const perms = {};
  APP_MODULES.forEach((m) => {
    perms[m.key] = { view: m.key === 'dashboard' || m.key === 'settings', create: false, edit: false, manage: false };
  });
  return perms;
}

export function Roles() {
  const { currentUser } = useAuth();
  const { roles, employees, addRole, updateRole, toggleRoleStatus } = useData();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [confirmRole, setConfirmRole] = useState(null);

  const [form, setForm] = useState({
    name: '',
    description: '',
    systemType: 'employee',
    status: 'Active',
    permissions: buildEmptyPermissions(),
  });
  const [errors, setErrors] = useState({});

  const roleStats = useMemo(() => {
    const active = roles.filter((r) => r.status === 'Active').length;
    const assigned = employees.length;
    return { total: roles.length, active, inactive: roles.length - active, assigned };
  }, [roles, employees]);

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roles.filter((r) => {
      const matchesSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q);
      const matchesStatus = !statusFilter || r.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [roles, search, statusFilter]);

  const paginatedRoles = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRoles.slice(start, start + pageSize);
  }, [filteredRoles, page]);

  const openCreateModal = () => {
    setEditingRole(null);
    setForm({
      name: '',
      description: '',
      systemType: 'employee',
      status: 'Active',
      permissions: buildEmptyPermissions(),
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (role) => {
    setEditingRole(role);
    const clonedPerms = {};
    APP_MODULES.forEach((m) => {
      clonedPerms[m.key] = {
        view: Boolean(role.permissions?.[m.key]?.view),
        create: Boolean(role.permissions?.[m.key]?.create),
        edit: Boolean(role.permissions?.[m.key]?.edit),
        manage: Boolean(role.permissions?.[m.key]?.manage),
      };
    });
    setForm({
      name: role.name,
      description: role.description,
      systemType: role.systemType || 'employee',
      status: role.status,
      permissions: clonedPerms,
    });
    setErrors({});
    setModalOpen(true);
  };

  const handlePermissionToggle = (moduleKey, actionKey, value) => {
    setForm((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [moduleKey]: {
          ...prev.permissions[moduleKey],
          [actionKey]: value,
          ...(actionKey !== 'view' && value ? { view: true } : {}),
        },
      },
    }));
  };

  const toggleAllForRow = (moduleKey) => {
    const row = form.permissions[moduleKey];
    const allEnabled = PERMISSION_ACTIONS.every((a) => row?.[a.key]);
    const updated = {};
    PERMISSION_ACTIONS.forEach((a) => {
      updated[a.key] = !allEnabled;
    });
    setForm((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [moduleKey]: updated },
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Role name is required.';
    if (!form.description.trim()) nextErrors.description = 'Role description is required.';
    const duplicate = roles.some(
      (r) =>
        r.name.toLowerCase() === form.name.trim().toLowerCase() &&
        (!editingRole || r.id !== editingRole.id)
    );
    if (duplicate) nextErrors.name = 'A role with this name already exists.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (editingRole) {
      updateRole(editingRole.id, form, currentUser?.id);
      toast.success(`Role "${form.name}" has been updated.`);
    } else {
      addRole(form, currentUser?.id);
      toast.success(`New role "${form.name}" created successfully.`);
    }
    setModalOpen(false);
  };

  const handleToggleConfirm = () => {
    if (!confirmRole) return;
    const nextStatus = confirmRole.status === 'Active' ? 'Inactive' : 'Active';
    toggleRoleStatus(confirmRole.id, currentUser?.id);
    toast.success(`Role "${confirmRole.name}" marked as ${nextStatus}.`);
    setConfirmRole(null);
  };

  const columns = [
    {
      key: 'name',
      label: 'Role Name',
      render: (row) => (
        <div className="role-name-cell">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{row.name}</span>
            {row.isSystem && <span className="role-system-tag">Core</span>}
          </div>
          <span className="mono-id" style={{ width: 'fit-content' }}>
            {row.id}
          </span>
        </div>
      ),
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) => (
        <div style={{ maxWidth: 340, fontSize: 13, color: '#64748B', lineHeight: 1.45 }}>
          {row.description}
        </div>
      ),
    },
    {
      key: 'assigned',
      label: 'Assigned Employees',
      render: (row) => {
        const count = employees.filter((e) => e.roleId === row.id).length;
        return (
          <span className="perm-count-pill tabular-nums">
            <Users size={13} />
            {count} {count === 1 ? 'employee' : 'employees'}
          </span>
        );
      },
    },
    {
      key: 'createdDate',
      label: 'Created Date',
      render: (row) => formatDate(row.createdDate),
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
      render: (row) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn primary"
            title="Edit role & permissions"
            onClick={() => openEditModal(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            type="button"
            className={`action-btn ${row.status === 'Active' ? 'danger' : 'success'}`}
            title={row.status === 'Active' ? 'Deactivate role' : 'Activate role'}
            disabled={row.isSystem && row.status === 'Active'}
            onClick={() => setConfirmRole(row)}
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
          <h1 className="page-title">Roles &amp; Permissions</h1>
          <p className="page-subtitle">
            Define enterprise roles and configure granular module-wise access controls.
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            Add Role
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid-kpi-4">
        <StatCard label="Total Roles" value={roleStats.total} icon={ShieldCheck} tone="blue" hint="Configured templates" />
        <StatCard label="Active Roles" value={roleStats.active} icon={CheckCircle2} tone="green" hint="Currently assignable" />
        <StatCard label="Inactive Roles" value={roleStats.inactive} icon={Power} tone="amber" hint="Disabled roles" />
        <StatCard label="Employees Mapped" value={roleStats.assigned} icon={Users} tone="navy" hint="Across all roles" />
      </div>

      {/* Table Panel */}
      <div className="panel">
        <div className="module-toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search role name, ID, description..."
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
            Showing {filteredRoles.length} role(s)
          </span>
        </div>

        <DataTable
          columns={columns}
          data={paginatedRoles}
          rowClassName={(r) => (r.status === 'Inactive' ? 'row-inactive' : '')}
          emptyTitle="No roles found"
          emptyDescription="Adjust your filter or create a new role permission profile."
        />

        <Pagination
          currentPage={page}
          totalItems={filteredRoles.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Role Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRole ? `Edit Role — ${editingRole.name}` : 'Create New Role'}
        subtitle="Configure role metadata and toggle module-level permissions below."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="role-form" className="btn btn-primary">
              {editingRole ? 'Save Changes' : 'Create Role'}
            </button>
          </>
        }
      >
        <form id="role-form" onSubmit={handleSubmit} className="flex-col gap-5">
          <div className="form-grid">
            <FormInput
              label="Role Name"
              name="roleName"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Delivery Lead"
              error={errors.name}
              required
            />
            <FormSelect
              label="Status"
              name="roleStatus"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={['Active', 'Inactive']}
              disabled={editingRole?.isSystem}
            />
            <FormSelect
              label="Access Tier Template"
              name="systemType"
              value={form.systemType}
              onChange={(e) => setForm({ ...form, systemType: e.target.value })}
              options={[
                { value: 'employee', label: 'Employee Tier' },
                { value: 'lead', label: 'Lead (Supervisor) Tier' },
                { value: 'admin', label: 'Admin (HR) Tier' },
                { value: 'ceo', label: 'CEO (Overall) Tier' },
              ]}
              disabled={editingRole?.isSystem}
              hint="Maps this role to a dashboard portal experience"
            />
            <FormTextarea
              label="Role Description"
              name="roleDescription"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the responsibilities and operational scope..."
              error={errors.description}
              required
              fullWidth
            />
          </div>

          <div>
            <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
              <div>
                <h4 style={{ fontSize: 14 }}>Module Permissions Matrix</h4>
                <p style={{ fontSize: 12, color: '#64748B' }}>
                  Enabling Create, Edit, or Manage automatically grants View access.
                </p>
              </div>
            </div>
            <div className="permission-matrix-wrap">
              <div className="table-scroll">
                <table className="permission-matrix">
                  <thead>
                    <tr>
                      <th>Module</th>
                      {PERMISSION_ACTIONS.map((a) => (
                        <th key={a.key}>{a.label}</th>
                      ))}
                      <th>Quick</th>
                    </tr>
                  </thead>
                  <tbody>
                    {APP_MODULES.map((mod) => {
                      const rowPerms = form.permissions[mod.key] || {};
                      return (
                        <tr key={mod.key}>
                          <td>{mod.label}</td>
                          {PERMISSION_ACTIONS.map((act) => (
                            <td key={act.key}>
                              <div style={{ display: 'inline-flex', justifyContent: 'center' }}>
                                <ToggleSwitch
                                  id={`perm-${mod.key}-${act.key}`}
                                  size="sm"
                                  checked={Boolean(rowPerms[act.key])}
                                  onChange={(val) => handlePermissionToggle(mod.key, act.key, val)}
                                />
                              </div>
                            </td>
                          ))}
                          <td>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => toggleAllForRow(mod.key)}
                            >
                              {PERMISSION_ACTIONS.every((a) => rowPerms[a.key]) ? 'Clear' : 'All'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(confirmRole)}
        onClose={() => setConfirmRole(null)}
        onConfirm={handleToggleConfirm}
        tone={confirmRole?.status === 'Active' ? 'danger' : 'success'}
        title={
          confirmRole?.status === 'Active' ? 'Deactivate Role?' : 'Activate Role?'
        }
        message={
          confirmRole
            ? `Are you sure you want to mark "${confirmRole.name}" (${confirmRole.id}) as ${
                confirmRole.status === 'Active' ? 'Inactive' : 'Active'
              }?`
            : ''
        }
        confirmLabel={confirmRole?.status === 'Active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
