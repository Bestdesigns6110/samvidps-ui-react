import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  createRoleApi,
  listRoles,
  updateRoleApi,
  updateRoleStatusApi,
} from '../../services/roleApi';
import { formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  FormInput,
  FormTextarea,
} from '../../components/Forms/FormControls';
import './Roles.css';

const EMPTY_FORM = {
  name: '',
  description: '',
};

export function Roles() {
  const { currentUser } = useAuth();
  const { employees, upsertRole, upsertRoles, logActivity } = useData();
  const { toast } = useToast();

  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [confirmRole, setConfirmRole] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);

  // Debounce search input before calling the backend
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchRoles() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listRoles(
          {
            search: debouncedSearch,
            status: statusFilter,
            page,
            pageSize,
          },
          { signal: controller.signal }
        );
        if (!active) return;
        setRows(result.items);
        setTotalCount(result.total);
        setApiStats(result.stats);
        upsertRoles(result.items);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load roles from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchRoles();

    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedSearch, statusFilter, page, pageSize, refreshKey, upsertRoles]);

  const reloadRoles = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const roleStats = useMemo(() => {
    if (apiStats) {
      return {
        total: apiStats.total ?? totalCount,
        active: apiStats.active ?? 0,
        inactive: apiStats.inactive ?? 0,
        assigned: apiStats.assignedEmployees ?? employees.length,
      };
    }
    const active = rows.filter((r) => r.status === 'Active').length;
    const inactive = rows.filter((r) => r.status === 'Inactive').length;
    return {
      total: totalCount,
      active,
      inactive,
      assigned: employees.length,
    };
  }, [apiStats, rows, totalCount, employees.length]);

  // If the backend ignores pagination and returns all items at once, slice client-side safely
  const displayedRows = useMemo(() => {
    if (rows.length > pageSize) {
      const start = (page - 1) * pageSize;
      return rows.slice(start, start + pageSize);
    }
    return rows;
  }, [rows, page, pageSize]);

  const openCreateModal = () => {
    setEditingRole(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (role) => {
    setEditingRole(role);
    setForm({
      name: role.name || '',
      description: role.description || '',
    });
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Role name is required.';
    if (!form.description.trim()) nextErrors.description = 'Role description is required.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setModalError('');

    // Status is managed separately via the Activate/Deactivate action button
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
    };

    setSubmitting(true);
    try {
      if (editingRole) {
        const updated = await updateRoleApi(editingRole.id, payload);
        upsertRole(updated);
        logActivity({
          actorId: currentUser?.id,
          category: 'role',
          title: `Updated role ${updated.name || payload.name}`,
          description: updated.description || payload.description,
        });
        toast.success(`Role "${updated.name || payload.name}" has been updated.`);
      } else {
        const created = await createRoleApi(payload);
        upsertRole(created);
        logActivity({
          actorId: currentUser?.id,
          category: 'role',
          title: `Created role ${created.name || payload.name}${created.id ? ` (${created.id})` : ''}`,
          description: created.description || payload.description,
        });
        toast.success(
          `New role "${created.name || payload.name}"${created.id ? ` (${created.id})` : ''} created successfully.`
        );
      }
      setModalOpen(false);
      reloadRoles();
    } catch (err) {
      const msg = err?.message || 'Failed to save role.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleConfirm = async () => {
    if (!confirmRole) return;
    const nextStatus = confirmRole.status === 'Active' ? 'Inactive' : 'Active';
    setToggling(true);
    try {
      const updated = await updateRoleStatusApi(confirmRole.id, nextStatus);
      upsertRole(updated);
      logActivity({
        actorId: currentUser?.id,
        category: 'role',
        title: `Marked role ${confirmRole.name} ${nextStatus}`,
        description: `Role ${confirmRole.id} status changed to ${nextStatus}`,
      });
      toast.success(`Role "${confirmRole.name}" marked as ${nextStatus}.`);
      setConfirmRole(null);
      reloadRoles();
    } catch (err) {
      toast.error(err?.message || 'Failed to update role status.');
    } finally {
      setToggling(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Role Name',
      render: (row) => (
        <div className="role-name-cell">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{row.name}</span>
          </div>

        </div>
      ),
    },
    {
      key: 'assigned',
      label: 'Assigned Employees',
      render: (row) => {
        const count =
          typeof row.assignedCount === 'number'
            ? row.assignedCount
            : employees.filter((e) => e.roleId === row.id).length;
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
            title="Edit role"
            onClick={() => openEditModal(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            type="button"
            className={`action-btn ${row.status === 'Active' ? 'danger' : 'success'}`}
            title={row.status === 'Active' ? 'Deactivate role' : 'Activate role'}
            // disabled={row.isSystem && row.status === 'Active'}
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
            Manage enterprise roles and control their availability across the workspace.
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

      {apiError && (
        <div className="role-api-banner" role="alert">
          <div className="role-api-banner-text">
            <AlertCircle size={16} />
            <span>{apiError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadRoles}>
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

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
            Showing {totalCount} role(s)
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
            rowClassName={(r) => (r.status === 'Inactive' ? 'row-inactive' : '')}
            emptyTitle={apiError ? 'Could not load roles' : 'No roles found'}
            emptyDescription={
              apiError
                ? 'Verify that the backend API is running and retry.'
                : 'Adjust your filter or create a new role.'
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

      {/* Add / Edit Role Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!submitting) {
            setModalOpen(false);
            setModalError('');
          }
        }}
        title={
          editingRole
            ? `Edit Role — ${editingRole.name} (${editingRole.id})`
            : 'Create New Role'
        }
        subtitle={
          editingRole
            ? 'Update the role name and description.'
            : 'Role ID is generated automatically by the server.'
        }
        size="md"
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
              form="role-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? editingRole
                  ? 'Saving...'
                  : 'Creating...'
                : editingRole
                  ? 'Update Changes'
                  : 'Create Role'}
            </button>
          </>
        }
      >
        <form id="role-form" onSubmit={handleSubmit} className="flex-col gap-4">
          {modalError && (
            <div className="role-modal-error" role="alert">
              {modalError}
            </div>
          )}

          <div className="form-grid">
            <FormInput
              label="Role Name"
              name="roleName"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Delivery Lead"
              error={errors.name}
              required
              fullWidth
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
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(confirmRole)}
        onClose={() => setConfirmRole(null)}
        onConfirm={handleToggleConfirm}
        loading={toggling}
        tone={confirmRole?.status === 'Active' ? 'danger' : 'success'}
        title={confirmRole?.status === 'Active' ? 'Deactivate Role?' : 'Activate Role?'}
        message={
          confirmRole
            ? `Are you sure you want to mark "${confirmRole.name}" as ${confirmRole.status === 'Active' ? 'Inactive' : 'Active'
            }?`
            : ''
        }
        confirmLabel={confirmRole?.status === 'Active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
