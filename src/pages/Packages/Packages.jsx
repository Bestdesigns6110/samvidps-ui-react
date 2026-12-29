import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Edit3,
  Package as PackageIcon,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { listActivities } from '../../services/activityApi';
import { listProjects } from '../../services/projectApi';
import {
  createPackageApi,
  deletePackageApi,
  listPackages,
  updatePackageApi,
} from '../../services/packageApi';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import { Modal } from '../../components/Modals/Modal';
import {
  FormInput,
  FormTextarea,
  SearchableSelect,
} from '../../components/Forms/FormControls';
import './Packages.css';

const EMPTY_FORM = {
  projectId: '',
  name: '',
  activityIds: [],
  remarks: '',
};

export function Packages() {
  const { currentUser } = useAuth();
  const { logActivity } = useData();
  const { toast } = useToast();

  // Projects dropdown state
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState('');

  // Activities bulk multi-select state
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);
  const [activitiesError, setActivitiesError] = useState('');
  const [activitySearch, setActivitySearch] = useState('');

  // Packages list state
  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
  const [page, setPage] = useState(1);
  const pageSize = 7;

  // Add / Edit Package modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingPkg, setEditingPkg] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation state
  const [deletingPkg, setDeletingPkg] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load projects for dropdown and project filter
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchProjects() {
      setProjectsLoading(true);
      setProjectsError('');
      try {
        const result = await listProjects(
          { page: 1, pageSize: 1000, sortBy: 'name', sortOrder: 'asc' },
          { signal: controller.signal }
        );
        if (active) setProjects(result.items || []);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setProjectsError(err?.message || 'Failed to load projects.');
      } finally {
        if (active) setProjectsLoading(false);
      }
    }

    fetchProjects();
    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshKey]);

  // Load activities for bulk multi-select and table badges
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchActivities() {
      setActivitiesLoading(true);
      setActivitiesError('');
      try {
        const result = await listActivities(
          { page: 1, pageSize: 1000, sortBy: 'name', sortOrder: 'asc' },
          { signal: controller.signal }
        );
        if (active) setActivities(result.items || []);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setActivitiesError(err?.message || 'Failed to load activities.');
      } finally {
        if (active) setActivitiesLoading(false);
      }
    }

    fetchActivities();
    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshKey]);

  // Load packages list
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchPackages() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listPackages(
          {
            search: debouncedSearch,
            projectId: projectFilter || undefined,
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
        setApiError(err?.message || 'Failed to load packages from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchPackages();
    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedSearch, projectFilter, sortConfig.key, sortConfig.direction, page, pageSize, refreshKey]);

  const reloadPackages = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const activityMap = useMemo(() => {
    const map = {};
    activities.forEach((a) => {
      if (a?.id !== undefined && a?.id !== '') {
        map[String(a.id)] = a;
      }
    });
    return map;
  }, [activities]);

  const filteredActivities = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    if (!q) return activities;
    return activities.filter(
      (a) =>
        String(a.name || '').toLowerCase().includes(q) ||
        String(a.description || '').toLowerCase().includes(q)
    );
  }, [activities, activitySearch]);

  const toggleActivity = (id) => {
    const key = String(id);
    setForm((prev) => {
      const exists = prev.activityIds.includes(key);
      return {
        ...prev,
        activityIds: exists
          ? prev.activityIds.filter((item) => item !== key)
          : [...prev.activityIds, key],
      };
    });
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredActivities.map((a) => String(a.id));
    if (filteredIds.length === 0) return;
    setForm((prev) => {
      const nextSet = new Set(prev.activityIds);
      filteredIds.forEach((id) => nextSet.add(id));
      return { ...prev, activityIds: Array.from(nextSet) };
    });
  };

  const handleClearAllActivities = () => {
    setForm((prev) => ({ ...prev, activityIds: [] }));
  };

  const allFilteredSelected =
    filteredActivities.length > 0 &&
    filteredActivities.every((a) => form.activityIds.includes(String(a.id)));

  const projectMap = useMemo(() => {
    const map = {};
    projects.forEach((p) => {
      if (p?.id !== undefined && p?.id !== '') {
        map[String(p.id)] = p;
      }
    });
    return map;
  }, [projects]);

  const projectOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: String(p.id),
        label: p.name ? `${p.projectCode} — ${p.name}` : String(p.id),
      })),
    [projects]
  );

  const filterProjectOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: String(p.id),
        label: p.name ? `${p.id} — ${p.name}` : String(p.id),
      })),
    [projects]
  );

  const stats = useMemo(() => {
    const uniqueProjects = new Set(rows.map((r) => String(r.projectId)).filter(Boolean)).size;
    const withRemarks = rows.filter((r) => String(r.remarks || '').trim().length > 0).length;
    if (apiStats) {
      return {
        total: apiStats.total ?? totalCount,
        projectsCovered:
          apiStats.projectsCovered ?? apiStats.projects_covered ?? uniqueProjects,
        withRemarks: apiStats.withRemarks ?? apiStats.with_remarks ?? withRemarks,
      };
    }
    return {
      total: totalCount,
      projectsCovered: uniqueProjects,
      withRemarks,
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
    setEditingPkg(null);
    setForm(EMPTY_FORM);
    setActivitySearch('');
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

  const handleStartEdit = (pkg) => {
    setEditingPkg(pkg);
    setForm({
      projectId: String(pkg.projectId ?? ''),
      name: pkg.name || '',
      activityIds: Array.isArray(pkg.activityIds) ? pkg.activityIds.map(String) : [],
      remarks: pkg.remarks || '',
    });
    setActivitySearch('');
    setErrors({});
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!String(form.projectId || '').trim()) {
      nextErrors.projectId = 'Please select a project.';
    }
    if (!form.name.trim()) {
      nextErrors.name = 'Package name is required.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');

    const selectedProject = projectMap[String(form.projectId)];
    const payload = {
      projectId: form.projectId,
      projectName: selectedProject?.name || '',
      name: form.name.trim(),
      activityIds: form.activityIds,
      remarks: form.remarks.trim() || null,
    };

    setSubmitting(true);
    try {
      if (editingPkg) {
        const updated = await updatePackageApi(editingPkg.id, payload);
        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          projectId: updated.projectId || payload.projectId,
          title: `Updated package ${updated.name || payload.name}`,
          description: selectedProject?.name || payload.projectName || payload.projectId,
        });
        toast.success(`Package "${updated.name || payload.name}" updated.`);
      } else {
        const created = await createPackageApi(payload);
        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          projectId: created.projectId || payload.projectId,
          title: `Added package ${created.name || payload.name}`,
          description: selectedProject?.name || payload.projectName || payload.projectId,
        });
        toast.success(`Package "${created.name || payload.name}" added.`);
      }
      resetForm();
      setModalOpen(false);
      reloadPackages();
    } catch (err) {
      const msg = err?.message || 'Failed to save package.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingPkg || deleting) return;
    setDeleting(true);
    try {
      await deletePackageApi(deletingPkg.id);
      toast.success(`Package "${deletingPkg.name}" deleted.`);
      if (editingPkg?.id === deletingPkg.id) resetForm();
      setDeletingPkg(null);
      reloadPackages();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete package.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Package Name',
      sortable: true,
      render: (row) => <span className="font-semibold">{row.name}</span>,
    },
    {
      key: 'projectName',
      label: 'Project',
      sortable: true,
      render: (row) => {
        const proj = projectMap[String(row.projectId)];
        const label = row.projectName || proj?.name || '—';
        return (
          <div>
            <div className="font-semibold">{label}</div>
            {row.projectId && <div className="person-cell-sub mono-id">{row.projectId}</div>}
          </div>
        );
      },
    },
    {
      key: 'activities',
      label: 'Activities',
      render: (row) => {
        const inlineNames = {};
        if (Array.isArray(row.activities)) {
          row.activities.forEach((a) => {
            if (a && typeof a === 'object') {
              const id = a.id ?? a.activity_id ?? a.activityId;
              const name = a.name ?? a.activity_name ?? a.activityName;
              if (id !== undefined && name) inlineNames[String(id)] = name;
            }
          });
        }
        const ids = Array.isArray(row.activityIds) ? row.activityIds : [];
        if (ids.length === 0) return <span className="text-muted">—</span>;
        const labels = ids.map((id) => activityMap[String(id)]?.name || inlineNames[String(id)] || id);
        return (
          <div className="pkg-activity-chips" title={labels.join(', ')}>
            {labels.slice(0, 2).map((lbl, idx) => (
              <span key={`${ids[idx]}-${idx}`} className="pkg-activity-chip">
                {lbl}
              </span>
            ))}
            {labels.length > 2 && (
              <span className="pkg-activity-chip pkg-activity-chip-more">
                +{labels.length - 2}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'remarks',
      label: 'Remarks',
      render: (row) =>
        row.remarks ? (
          <div className="pkg-remarks-preview" title={row.remarks}>
            {row.remarks}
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
            title="Edit package"
            onClick={() => handleStartEdit(row)}
          >
            <Edit3 size={16} />
          </button>
          <button
            type="button"
            className="action-btn danger"
            title="Delete package"
            onClick={() => setDeletingPkg(row)}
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
          <h1 className="page-title">Packages</h1>
          <p className="page-subtitle">
            Add and manage project packages with remarks in one place.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadPackages}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            Add Package
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid-kpi-4 justify-content-center">
        <StatCard
          label="Total Packages"
          value={stats.total}
          icon={PackageIcon}
          tone="blue"
          hint="All registered packages"
        />
        <StatCard
          label="Projects Covered"
          value={stats.projectsCovered}
          icon={Briefcase}
          tone="sky"
          hint="Distinct projects"
        />

      </div>

      {/* Packages List Table */}
      <div className="panel">
        <div className="module-toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search package name, project, remarks..."
            />
            <FilterDropdown
              value={projectFilter}
              onChange={(val) => {
                setProjectFilter(val);
                setPage(1);
              }}
              options={filterProjectOptions}
              allLabel="All Projects"
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {totalCount} package(s)
          </span>
        </div>

        {apiError && (
          <div className="info-banner danger" role="alert" style={{ margin: '14px 18px 0' }}>
            <AlertCircle size={17} />
            <span style={{ flex: 1 }}>{apiError}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reloadPackages}>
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
              emptyTitle="No packages found"
              emptyDescription="Use the form above to add your first package."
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

      {/* Add / Edit Package Popup Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingPkg ? `Edit Package — ${editingPkg.name}` : 'Add Package'}
        subtitle={
          editingPkg
            ? 'Update the package details and Update Changes.'
            : 'Select a project, enter the package name, and add optional remarks.'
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
              form="package-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? 'Saving...'
                : editingPkg
                  ? 'Update Changes'
                  : 'Add Package'}
            </button>
          </>
        }
      >
        <form id="package-form" className="form-grid" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div className="info-banner danger form-col-full" role="alert">
              <AlertCircle size={16} />
              <span>{formError}</span>
            </div>
          )}
          <SearchableSelect
            label="Select Project"
            name="projectId"
            value={form.projectId}
            onChange={(e) => setForm({ ...form, projectId: e.target.value })}
            options={projectOptions}
            placeholder={projectsLoading ? 'Loading projects...' : 'Select a project'}
            searchPlaceholder="Search projects..."
            emptyText={projectsLoading ? 'Loading projects...' : 'No matching projects found'}
            disabled={projectsLoading && projectOptions.length === 0}
            error={errors.projectId || projectsError}
            required
            fullWidth
          />
          <FormInput
            label="Package Name"
            name="packageName"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Structural Steel Fabrication"
            error={errors.name}
            required
            fullWidth
          />

          <div className="form-group form-col-full">
            <div className="pkg-activities-header">
              <label className="form-label" htmlFor="pkg-activity-search">
                Activities
                {form.activityIds.length > 0 && (
                  <span className="pkg-activities-count">{form.activityIds.length} selected</span>
                )}
              </label>
              <div className="pkg-activities-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleSelectAllFiltered}
                  disabled={filteredActivities.length === 0 || allFilteredSelected}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleClearAllActivities}
                  disabled={form.activityIds.length === 0}
                >
                  Clear
                </button>
              </div>
            </div>

            {form.activityIds.length > 0 && (
              <div className="pkg-activities-selected">
                {form.activityIds.map((actId) => {
                  const actName = activityMap[String(actId)]?.name || actId;
                  return (
                    <span key={actId} className="pkg-activity-chip">
                      {actName}
                      <button
                        type="button"
                        className="pkg-activity-chip-remove"
                        onClick={() => toggleActivity(actId)}
                        aria-label={`Remove ${actName}`}
                        title={`Remove ${actName}`}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="pkg-activities-box">
              <div className="pkg-activities-search">
                <Search size={14} className="text-muted" aria-hidden="true" />
                <input
                  id="pkg-activity-search"
                  type="text"
                  className="pkg-activities-search-input"
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  placeholder="Search activities to select..."
                />
                {activitySearch && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon-sm"
                    onClick={() => setActivitySearch('')}
                    aria-label="Clear activity search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="pkg-activities-list" role="group" aria-label="Activities list">
                {activitiesLoading && activities.length === 0 ? (
                  <div className="pkg-activities-empty">Loading activities...</div>
                ) : activitiesError && activities.length === 0 ? (
                  <div className="pkg-activities-empty text-danger">{activitiesError}</div>
                ) : filteredActivities.length === 0 ? (
                  <div className="pkg-activities-empty">No matching activities found.</div>
                ) : (
                  filteredActivities.map((act) => {
                    const idStr = String(act.id);
                    const checked = form.activityIds.includes(idStr);
                    return (
                      <label
                        key={idStr}
                        className={`pkg-activity-option ${checked ? 'checked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleActivity(idStr)}
                        />
                        <span className="pkg-activity-option-body">
                          <span className="pkg-activity-option-name">{act.name}</span>
                          {act.description && (
                            <span className="pkg-activity-option-desc">{act.description}</span>
                          )}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
            {activitiesError && activities.length > 0 && (
              <span className="form-error">{activitiesError}</span>
            )}
          </div>

          <FormTextarea
            label="Remarks"
            name="remarks"
            value={form.remarks}
            onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            placeholder="Add any notes, scope details, or remarks..."
            rows={3}
            fullWidth
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingPkg)}
        onClose={() => {
          if (!deleting) setDeletingPkg(null);
        }}
        onConfirm={handleDeleteConfirm}
        tone="danger"
        title="Delete Package?"
        message={
          deletingPkg
            ? `Are you sure you want to delete package "${deletingPkg.name}"?`
            : ''
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
      />
    </div>
  );
}
