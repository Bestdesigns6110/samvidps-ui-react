import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity as ActivityIcon,
  AlertCircle,
  Edit3,
  MessageSquareText,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  createActivityApi,
  deleteActivityApi,
  listActivities,
  updateActivityApi,
} from '../../services/activityApi';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { Pagination } from '../../components/Tables/Pagination';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import { Modal } from '../../components/Modals/Modal';
import { FormInput, FormTextarea } from '../../components/Forms/FormControls';
import './Activities.css';

const EMPTY_FORM = {
  name: '',
  description: '',
};

export function Activities() {
  const { currentUser } = useAuth();
  const { logActivity } = useData();
  const { toast } = useToast();

  // Activities list state
  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
  const [page, setPage] = useState(1);
  const pageSize = 7;

  // Add / Edit Activity modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingAct, setEditingAct] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation state
  const [deletingAct, setDeletingAct] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load activities list
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchActivities() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listActivities(
          {
            search: debouncedSearch,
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
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load activities from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchActivities();
    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedSearch, sortConfig.key, sortConfig.direction, page, pageSize, refreshKey]);

  const reloadActivities = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const stats = useMemo(() => {
    const withDescription = rows.filter((r) => String(r.description || '').trim().length > 0).length;
    if (apiStats) {
      return {
        total: apiStats.total ?? totalCount,
        withDescription:
          apiStats.withDescription ??
          apiStats.with_description ??
          apiStats.withRemarks ??
          apiStats.with_remarks ??
          withDescription,
      };
    }
    return {
      total: totalCount,
      withDescription,
    };
  }, [apiStats, rows, totalCount]);

  // Client-side fallback slicing if backend ignores pagination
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

  const resetForm = () => {
    setEditingAct(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError('');
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    resetForm();
  };

  const handleStartEdit = (act) => {
    setEditingAct(act);
    setForm({
      name: act.name || '',
      description: act.description || '',
    });
    setErrors({});
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.name.trim()) {
      nextErrors.name = 'Activity name is required.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
    };

    setSubmitting(true);
    try {
      if (editingAct) {
        const updated = await updateActivityApi(editingAct.id, payload);
        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          title: `Updated activity ${updated.name || payload.name}`,
          description: updated.description || payload.description || 'Activity updated.',
        });
        toast.success(`Activity "${updated.name || payload.name}" updated.`);
      } else {
        const created = await createActivityApi(payload);
        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          title: `Added activity ${created.name || payload.name}`,
          description: created.description || payload.description || 'New activity created.',
        });
        toast.success(`Activity "${created.name || payload.name}" added.`);
      }
      resetForm();
      setModalOpen(false);
      reloadActivities();
    } catch (err) {
      const msg = err?.message || 'Failed to save activity.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingAct || deleting) return;
    setDeleting(true);
    try {
      await deleteActivityApi(deletingAct.id);
      toast.success(`Activity "${deletingAct.name}" deleted.`);
      if (editingAct?.id === deletingAct.id) resetForm();
      setDeletingAct(null);
      reloadActivities();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete activity.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Activity Name',
      sortable: true,
      render: (row) => <span className="font-semibold">{row.name}</span>,
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) =>
        row.description ? (
          <div className="act-remarks-preview" title={row.description}>
            {row.description}
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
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
            title="Edit activity"
            onClick={() => handleStartEdit(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            type="button"
            className="action-btn danger"
            title="Delete activity"
            onClick={() => setDeletingAct(row)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Activities</h1>
          <p className="page-subtitle">
            Add and manage activities with descriptions and notes.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadActivities}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            Add Activity
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid-2">
        <StatCard
          label="Total Activities"
          value={stats.total}
          icon={ActivityIcon}
          tone="blue"
          hint="All registered activities"
        />
        <StatCard
          label="With Description"
          value={stats.withDescription}
          icon={MessageSquareText}
          tone="green"
          hint="Includes notes"
        />
      </div>

      {/* Activities List Table */}
      <div className="panel">
        <div className="module-toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search activity name, description..."
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {totalCount} activity(s)
          </span>
        </div>

        {apiError && (
          <div className="info-banner danger" role="alert" style={{ margin: '14px 18px 0' }}>
            <AlertCircle size={17} />
            <span style={{ flex: 1 }}>{apiError}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reloadActivities}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div style={{ padding: 20 }}>
            <LoadingSkeleton variant="table" count={5} />
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              data={displayedRows}
              sortConfig={sortConfig}
              onSort={handleSort}
              emptyTitle="No activities found"
              emptyDescription="Click Add Activity to create your first activity."
            />

            <Pagination
              currentPage={page}
              totalItems={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {/* Add / Edit Activity Popup Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingAct ? `Edit Activity — ${editingAct.name}` : 'Add Activity'}
        subtitle={
          editingAct
            ? 'Update the activity details and Update Changes.'
            : 'Enter the activity name and optional description.'
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeModal}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="activity-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? 'Saving...'
                : editingAct
                  ? 'Update Changes'
                  : 'Add Activity'}
            </button>
          </>
        }
      >
        <form id="activity-form" className="form-grid" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="info-banner danger form-col-full" role="alert">
              <AlertCircle size={16} />
              <span>{formError}</span>
            </div>
          )}
          <FormInput
            label="Activity Name"
            name="activityName"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Connection Detailing"
            error={errors.name}
            required
            fullWidth
          />
          <FormTextarea
            label="Description"
            name="description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Add any description or notes..."
            rows={3}
            fullWidth
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingAct)}
        onClose={() => {
          if (!deleting) setDeletingAct(null);
        }}
        onConfirm={handleDeleteConfirm}
        tone="danger"
        title="Delete Activity?"
        message={
          deletingAct
            ? `Are you sure you want to delete activity "${deletingAct.name}"?`
            : ''
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
      />
    </div>
  );
}
