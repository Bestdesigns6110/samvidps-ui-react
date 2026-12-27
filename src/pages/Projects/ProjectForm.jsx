import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Package as PackageIcon,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { createActivityApi, listActivities } from '../../services/activityApi';
import { listClients } from '../../services/clientApi';
import {
  createPackageApi,
  deletePackageApi,
  listPackages,
  updatePackageApi,
} from '../../services/packageApi';
import {
  createProjectApi,
  getProjectById,
  listProjects,
  updateProjectApi,
} from '../../services/projectApi';
import { generateNextProjectId } from '../../utils/idGenerator';
import { EmptyState } from '../../components/Common/EmptyState';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import {
  DatePicker,
  FormInput,
  FormTextarea,
  SearchableSelect,
} from '../../components/Forms/FormControls';
import './Projects.css';

const EMPTY_PROJECT = {
  name: '',
  description: '',
  clientName: '',
  startDate: '2026-12-22',
  endDate: '2027-03-31',
  priority: 'High',
  status: 'Planning',
  budget: '',
  manHours: '',
  isActive: true,
};

export function ProjectForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { logActivity } = useData();
  const { toast } = useToast();

  const sourceBidRequest = !isEdit ? location.state?.createProjectFromBid || null : null;

  const [existingProjects, setExistingProjects] = useState([]);
  const [editingProj, setEditingProj] = useState(null);
  const [pageLoading, setPageLoading] = useState(isEdit);
  const [pageError, setPageError] = useState('');

  const [form, setForm] = useState(() =>
    sourceBidRequest
      ? {
          ...EMPTY_PROJECT,
          name: '',
          description: '',
          clientName: '',
          budget:
            sourceBidRequest.currency === 'USD'
              ? String(sourceBidRequest.amount || '').replace(/,/g, '')
              : '',
          manHours:
            String(sourceBidRequest.units || '').toLowerCase() === 'man hours'
              ? String(sourceBidRequest.total_units || '')
              : '',
        }
      : EMPTY_PROJECT
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Clients dropdown
  const [clients, setClients] = useState([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [clientsError, setClientsError] = useState('');

  // Inline Packages (Create & Edit modes)
  const [draftPackages, setDraftPackages] = useState([]);
  const [removedPackageIds, setRemovedPackageIds] = useState([]);
  const [packageActivities, setPackageActivities] = useState([]);
  const [pkgActivitiesLoading, setPkgActivitiesLoading] = useState(false);
  const [pkgActivitiesError, setPkgActivitiesError] = useState('');

  // Quick-create Activity modal state
  const [newActTargetPkgId, setNewActTargetPkgId] = useState(null);
  const [newActForm, setNewActForm] = useState({ name: '', description: '' });
  const [newActError, setNewActError] = useState('');
  const [newActSaving, setNewActSaving] = useState(false);

  const nextProjectId = useMemo(
    () => generateNextProjectId(existingProjects, form.startDate),
    [existingProjects, form.startDate]
  );

  // Load existing projects for auto-generated preview ID on create
  useEffect(() => {
    if (isEdit) return undefined;
    const controller = new AbortController();
    let active = true;

    async function fetchIds() {
      try {
        const result = await listProjects(
          { page: 1, pageSize: 1000 },
          { signal: controller.signal }
        );
        if (active) setExistingProjects(result.items || []);
      } catch {
        // Preview ID falls back gracefully if list request fails
      }
    }

    fetchIds();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isEdit]);

  // Load project data on edit
  useEffect(() => {
    if (!isEdit) return undefined;
    const controller = new AbortController();
    let active = true;

    async function loadProject() {
      setPageLoading(true);
      setPageError('');
      try {
        const proj = await getProjectById(id, { signal: controller.signal });
        if (!active) return;
        setEditingProj(proj);
        setForm({
          name: proj.name || '',
          description: proj.description || '',
          clientName: proj.clientName || '',
          startDate: proj.startDate || '',
          endDate: proj.endDate || '',
          priority: proj.priority || 'High',
          status: proj.status || 'Planning',
          budget: proj.budget === undefined || proj.budget === null ? '' : String(proj.budget),
          manHours: proj.manHours === undefined || proj.manHours === null ? '' : String(proj.manHours),
          isActive: proj.isActive !== false,
        });

        // Load existing packages for this project
        try {
          const pkgResult = await listPackages(
            { projectId: proj.id, page: 1, pageSize: 1000, sortBy: 'name', sortOrder: 'asc' },
            { signal: controller.signal }
          );
          if (!active) return;
          const mapped = (pkgResult.items || [])
            .filter((pkg) => !pkg.projectId || String(pkg.projectId) === String(proj.id))
            .map((pkg) => ({
              id: pkg.id,
              tempId: `existing-${pkg.id}`,
              name: pkg.name || '',
              activityIds: Array.isArray(pkg.activityIds) ? pkg.activityIds.map(String) : [],
              remarks: pkg.remarks || '',
              activitySearch: '',
            }));
          setDraftPackages(mapped);
          setRemovedPackageIds([]);
        } catch (pkgErr) {
          if (pkgErr?.name === 'AbortError') return;
          setDraftPackages([]);
        }
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setPageError(err?.message || `Unable to load project "${id}".`);
      } finally {
        if (active) setPageLoading(false);
      }
    }

    loadProject();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isEdit, id]);

  // Load clients list
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadClients() {
      setClientsLoading(true);
      setClientsError('');
      try {
        const allClients = [];
        const seen = new Set();
        let total = Infinity;
        let clientPage = 1;

        while (allClients.length < total) {
          const result = await listClients(
            { page: clientPage, pageSize: 1000, sortBy: 'client_name', sortOrder: 'asc' },
            { signal: controller.signal }
          );
          if (!active) return;
          total = result.total;

          let added = 0;
          result.items.forEach((client) => {
            const key = String(client.id ?? client.client_name ?? '').trim().toLowerCase();
            if (!key || seen.has(key)) return;
            seen.add(key);
            allClients.push(client);
            added += 1;
          });

          if (allClients.length >= total) break;
          if (!result.items.length || !added) break;
          clientPage += 1;
        }

        if (active) setClients(allClients);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setClientsError(err?.message || 'Failed to load clients.');
      } finally {
        if (active) setClientsLoading(false);
      }
    }

    loadClients();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Load activities for inline Packages on Create and Edit
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadPkgActivities() {
      setPkgActivitiesLoading(true);
      setPkgActivitiesError('');
      try {
        const result = await listActivities(
          { page: 1, pageSize: 1000, sortBy: 'name', sortOrder: 'asc' },
          { signal: controller.signal }
        );
        if (active) setPackageActivities(result.items || []);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setPkgActivitiesError(err?.message || 'Failed to load activities.');
      } finally {
        if (active) setPkgActivitiesLoading(false);
      }
    }

    loadPkgActivities();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const clientNames = useMemo(() => {
    const seen = new Set();
    const names = [];
    clients.forEach((client) => {
      const name = String(client.client_name || '').trim();
      const key = name.toLowerCase();
      if (!name || seen.has(key)) return;
      seen.add(key);
      names.push(name);
    });
    if (isEdit) {
      const currentName = String(form.clientName || '').trim();
      if (currentName && !seen.has(currentName.toLowerCase())) {
        names.push(currentName);
      }
    }
    return names.sort((a, b) => a.localeCompare(b));
  }, [clients, form.clientName, isEdit]);

  const pkgActivityMap = useMemo(() => {
    const map = {};
    packageActivities.forEach((a) => {
      if (a?.id !== undefined && a?.id !== '') {
        map[String(a.id)] = a;
      }
    });
    return map;
  }, [packageActivities]);

  const addDraftPackage = () => {
    setDraftPackages((prev) => [
      ...prev,
      {
        tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: '',
        activityIds: [],
        remarks: '',
        activitySearch: '',
      },
    ]);
  };

  const updateDraftPackage = (tempId, updates) => {
    setDraftPackages((prev) =>
      prev.map((pkg) => (pkg.tempId === tempId ? { ...pkg, ...updates } : pkg))
    );
  };

  const toggleDraftPackageActivity = (tempId, activityId) => {
    const key = String(activityId);
    setDraftPackages((prev) =>
      prev.map((pkg) => {
        if (pkg.tempId !== tempId) return pkg;
        const exists = pkg.activityIds.includes(key);
        return {
          ...pkg,
          activityIds: exists
            ? pkg.activityIds.filter((actId) => actId !== key)
            : [...pkg.activityIds, key],
        };
      })
    );
  };

  const removeDraftPackage = (tempId) => {
    setDraftPackages((prev) => {
      const target = prev.find((pkg) => pkg.tempId === tempId);
      if (target?.id !== undefined && target?.id !== '') {
        setRemovedPackageIds((ids) => Array.from(new Set([...ids, target.id])));
      }
      return prev.filter((pkg) => pkg.tempId !== tempId);
    });
    setErrors((prev) => {
      if (!prev[`pkg_${tempId}_name`]) return prev;
      const next = { ...prev };
      delete next[`pkg_${tempId}_name`];
      return next;
    });
  };

  const openNewActivityModal = (tempId) => {
    setNewActTargetPkgId(tempId);
    setNewActForm({ name: '', description: '' });
    setNewActError('');
  };

  const closeNewActivityModal = () => {
    if (newActSaving) return;
    setNewActTargetPkgId(null);
    setNewActForm({ name: '', description: '' });
    setNewActError('');
  };

  const handleCreateActivity = async (e) => {
    e.preventDefault();
    const name = newActForm.name.trim();
    if (!name) {
      setNewActError('Activity name is required.');
      return;
    }

    setNewActError('');
    setNewActSaving(true);
    try {
      const created = await createActivityApi({
        name,
        description: newActForm.description.trim() || null,
      });

      setPackageActivities((prev) => {
        const exists = prev.some((a) => String(a.id) === String(created.id));
        const next = exists ? prev : [...prev, created];
        return [...next].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      });

      if (newActTargetPkgId && created?.id !== undefined && created?.id !== '') {
        const createdId = String(created.id);
        setDraftPackages((prev) =>
          prev.map((pkg) =>
            pkg.tempId === newActTargetPkgId && !pkg.activityIds.includes(createdId)
              ? { ...pkg, activityIds: [...pkg.activityIds, createdId] }
              : pkg
          )
        );
      }

      logActivity?.({
        actorId: currentUser?.id,
        category: 'project',
        title: `Added activity ${created.name || name}`,
        description: created.description || newActForm.description.trim() || 'New activity created.',
      });
      toast.success(`Activity "${created.name || name}" created and selected.`);
      closeNewActivityModal();
    } catch (err) {
      setNewActError(err?.message || 'Failed to create activity.');
    } finally {
      setNewActSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Project name is required.';
    if (!form.description.trim()) nextErrors.description = 'Description is required.';
    if (!form.clientName.trim()) nextErrors.clientName = 'Client name is required.';
    if (!form.startDate) nextErrors.startDate = 'Start date is required.';
    if (!form.endDate) nextErrors.endDate = 'End date is required.';
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      nextErrors.endDate = 'End date must be on or after start date.';
    }
    draftPackages.forEach((pkg) => {
      if (!pkg.name.trim()) {
        nextErrors[`pkg_${pkg.tempId}_name`] = 'Package name is required.';
      }
    });
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');

    const matchedClient = clients.find(
      (c) =>
        String(c.client_name || '').trim().toLowerCase() === form.clientName.trim().toLowerCase()
    );

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      clientName: form.clientName.trim(),
      ...(matchedClient?.id !== undefined ? { clientId: matchedClient.id } : {}),
      startDate: form.startDate,
      endDate: form.endDate,
      priority: form.priority,
      status: form.status,
      budget: form.budget === '' ? null : Number(form.budget),
      manHours: form.manHours === '' ? null : Number(form.manHours),
      isActive: form.isActive !== false,
      ...(sourceBidRequest
        ? {
            bidRequestId: sourceBidRequest.id,
            bidQuotationNumber: sourceBidRequest.quotation_number,
          }
        : {}),
    };

    setSubmitting(true);
    try {
      if (isEdit && editingProj) {
        const updated = await updateProjectApi(editingProj.id, payload);
        const targetProjectId = updated.id || editingProj.id;
        const targetProjectName = updated.name || payload.name;
        const failedPkgMessages = [];

        for (const removedId of removedPackageIds) {
          try {
            await deletePackageApi(removedId);
          } catch (delErr) {
            failedPkgMessages.push(`Remove #${removedId} (${delErr?.message || 'failed'})`);
          }
        }

        for (const pkg of draftPackages) {
          const pkgPayload = {
            projectId: targetProjectId,
            projectName: targetProjectName,
            name: pkg.name.trim(),
            activityIds: pkg.activityIds,
            remarks: pkg.remarks.trim() || null,
          };
          try {
            if (pkg.id !== undefined && pkg.id !== '') {
              await updatePackageApi(pkg.id, pkgPayload);
            } else {
              await createPackageApi(pkgPayload);
            }
          } catch (pkgErr) {
            const reason = pkgErr?.message ? ` (${pkgErr.message})` : '';
            failedPkgMessages.push(`${pkg.name.trim()}${reason}`);
          }
        }

        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          projectId: targetProjectId,
          title: `Updated project ${targetProjectName}`,
          description: `${updated.clientName || payload.clientName} • ${updated.status || payload.status}`,
        });

        if (failedPkgMessages.length > 0) {
          toast.warning(
            `Project updated, but some package changes failed: ${failedPkgMessages.join(', ')}.`
          );
        } else {
          toast.success(`Project "${targetProjectName}" updated.`);
        }
        navigate('/projects');
      } else {
        const created = await createProjectApi(payload);
        let savedPkgCount = 0;
        const failedPkgNames = [];

        if (draftPackages.length > 0) {
          for (const pkg of draftPackages) {
            try {
              await createPackageApi({
                projectId: created.id,
                projectName: created.name || payload.name,
                name: pkg.name.trim(),
                activityIds: pkg.activityIds,
                remarks: pkg.remarks.trim() || null,
              });
              savedPkgCount += 1;
            } catch (pkgErr) {
              const reason = pkgErr?.message ? ` (${pkgErr.message})` : '';
              failedPkgNames.push(`${pkg.name.trim()}${reason}`);
            }
          }
        }

        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          projectId: created.id,
          title: `Created project ${created.id || ''} — ${created.name || payload.name}`.trim(),
          description: `${created.clientName || payload.clientName} • ${created.status || payload.status}${
            savedPkgCount > 0 ? ` • ${savedPkgCount} package(s) added` : ''
          }`,
        });

        if (failedPkgNames.length > 0) {
          toast.warning(
            `Project created, but failed to save package(s): ${failedPkgNames.join(', ')}. You can add them from the Packages page.`
          );
        } else {
          toast.success(
            `Created project ${created.id ? `${created.id} — ` : ''}${created.name || payload.name}${
              savedPkgCount > 0 ? ` with ${savedPkgCount} package(s)` : ''
            }.`
          );
        }
        navigate('/projects');
      }
    } catch (err) {
      const msg = err?.message || 'Failed to save project.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (pageLoading) {
    return (
      <div className="panel panel-padded">
        <LoadingSkeleton variant="table" count={6} />
      </div>
    );
  }

  if (isEdit && pageError) {
    return (
      <div className="flex-col gap-5 animate-fade">
        <Link to="/projects" className="back-link">
          <ArrowLeft size={14} />
          Back to Projects
        </Link>
        <div className="panel panel-padded">
          <EmptyState
            icon={AlertCircle}
            title="Unable to load project"
            description={pageError}
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/projects')}
              >
                Back to Projects
              </button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-col gap-5 animate-fade">
      <Link to="/projects" className="back-link">
        <ArrowLeft size={14} />
        Back to Projects
      </Link>

      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">
            {isEdit
              ? `Edit Project — ${editingProj?.projectCode || editingProj?.id || id}`
              : 'Create New Project'}
          </h1>
          <p className="page-subtitle">
            {sourceBidRequest
              ? `Creating a project for awarded bid ${sourceBidRequest.quotation_number}. Select a client from the Clients directory.`
              : isEdit
                ? 'Update project details, timeline, and budget.'
                : 'Fill in project details and optionally add packages with activities.'}
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/projects')}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="project-page-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            <Save size={16} />
            {submitting ? 'Saving...' : isEdit ? 'Update Project' : 'Create Project'}
          </button>
        </div>
      </div>

      <form id="project-page-form" onSubmit={handleSubmit} className="flex-col gap-5">
        {formError && (
          <div className="info-banner danger" role="alert">
            <AlertCircle size={16} />
            <span>{formError}</span>
          </div>
        )}

        {/* Section 1: Project Details */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Project Details</h3>
              <p className="panel-subtitle">Core identification, client, schedule, and commercial values</p>
            </div>
          </div>
          <div className="panel-body">
            <div className="form-grid">
              <FormInput
                label="Project ID (Auto Generated)"
                name="projectId"
                value={isEdit ? editingProj?.projectCode || editingProj?.id || id : nextProjectId}
                readOnly
                disabled
              />
              <SearchableSelect
                label="Client Name"
                name="clientName"
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                options={clientNames}
                placeholder={clientsLoading ? 'Loading clients...' : 'Select a client'}
                searchPlaceholder="Search clients..."
                emptyText={clientsLoading ? 'Loading clients...' : 'No matching clients found'}
                disabled={clientsLoading && clientNames.length === 0}
                error={errors.clientName || clientsError}
                required
              />
              <FormInput
                label="Project Name"
                name="projectName"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Treasury Automation v4"
                error={errors.name}
                required
                fullWidth
              />
              <FormTextarea
                label="Project Description"
                name="description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Summarize scope, deliverables, and business objectives..."
                error={errors.description}
                rows={3}
                required
                fullWidth
              />
              <DatePicker
                label="Start Date"
                name="startDate"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                error={errors.startDate}
                required
              />
              <DatePicker
                label="End Date"
                name="endDate"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                error={errors.endDate}
                required
              />
              <FormInput
                label="Man Hours"
                name="manHours"
                type="number"
                min="0"
                step="0.01"
                value={form.manHours}
                onChange={(e) => setForm({ ...form, manHours: e.target.value })}
                placeholder="e.g. 1200"
              />
              <FormInput
                label="Project Value"
                name="budget"
                type="number"
                min="0"
                step="1000"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                placeholder="e.g. 150000"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Inline Packages (Create & Edit modes) */}
        <div className="panel">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <PackageIcon size={18} className="text-primary" />
                <div>
                  <h3 className="panel-title">Packages (Optional)</h3>
                  <p className="panel-subtitle">
                    Add packages and link activities right away with this project
                  </p>
                </div>
              </div>
              <div className="proj-assign-actions">
                {draftPackages.length > 0 && (
                  <span className="proj-assign-count">{draftPackages.length} added</span>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={addDraftPackage}
                >
                  <Plus size={14} />
                  Add Package
                </button>
              </div>
            </div>
            <div className="panel-body flex-col gap-3">
              {draftPackages.length === 0 ? (
                <div className="proj-packages-empty">
                  No packages added yet. Click <strong>Add Package</strong> to create packages with
                  activities along with this project.
                </div>
              ) : (
                draftPackages.map((pkg, idx) => {
                  const q = (pkg.activitySearch || '').trim().toLowerCase();
                  const filteredPkgActs = q
                    ? packageActivities.filter(
                        (a) =>
                          String(a.name || '').toLowerCase().includes(q) ||
                          String(a.description || '').toLowerCase().includes(q)
                      )
                    : packageActivities;
                  const allActsSelected =
                    filteredPkgActs.length > 0 &&
                    filteredPkgActs.every((a) => pkg.activityIds.includes(String(a.id)));

                  return (
                    <div key={pkg.tempId} className="proj-pkg-card">
                      <div className="proj-pkg-card-head">
                        <span className="proj-pkg-card-label">Package #{idx + 1}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-danger"
                          onClick={() => removeDraftPackage(pkg.tempId)}
                          title="Remove package"
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      </div>

                      <div className="form-grid">
                        <FormInput
                          label="Package Name"
                          name={`pkg_name_${pkg.tempId}`}
                          value={pkg.name}
                          onChange={(e) => {
                            updateDraftPackage(pkg.tempId, { name: e.target.value });
                            if (errors[`pkg_${pkg.tempId}_name`]) {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next[`pkg_${pkg.tempId}_name`];
                                return next;
                              });
                            }
                          }}
                          placeholder="e.g. Structural Steel Fabrication"
                          error={errors[`pkg_${pkg.tempId}_name`]}
                          required
                          fullWidth
                        />

                        <div className="form-group form-col-full">
                          <div className="proj-assign-header">
                            <span className="form-label">
                              Activities
                              {pkg.activityIds.length > 0 && (
                                <span className="proj-assign-count">
                                  {pkg.activityIds.length} selected
                                </span>
                              )}
                            </span>
                            <div className="proj-assign-actions">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openNewActivityModal(pkg.tempId)}
                              >
                                <Plus size={13} />
                                New Activity
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  const ids = filteredPkgActs.map((a) => String(a.id));
                                  updateDraftPackage(pkg.tempId, {
                                    activityIds: Array.from(new Set([...pkg.activityIds, ...ids])),
                                  });
                                }}
                                disabled={filteredPkgActs.length === 0 || allActsSelected}
                              >
                                Select all
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => updateDraftPackage(pkg.tempId, { activityIds: [] })}
                                disabled={pkg.activityIds.length === 0}
                              >
                                Clear
                              </button>
                            </div>
                          </div>

                          {pkg.activityIds.length > 0 && (
                            <div className="proj-assign-selected">
                              {pkg.activityIds.map((actId) => {
                                const actName = pkgActivityMap[String(actId)]?.name || actId;
                                return (
                                  <span key={actId} className="proj-assign-chip">
                                    <span>{actName}</span>
                                    <button
                                      type="button"
                                      className="proj-assign-chip-remove"
                                      onClick={() => toggleDraftPackageActivity(pkg.tempId, actId)}
                                      aria-label={`Remove ${actName}`}
                                    >
                                      <X size={11} />
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          <div className="proj-assign-box">
                            <div className="proj-assign-search">
                              <Search size={14} className="text-muted" aria-hidden="true" />
                              <input
                                type="text"
                                className="proj-assign-search-input"
                                value={pkg.activitySearch || ''}
                                onChange={(e) =>
                                  updateDraftPackage(pkg.tempId, { activitySearch: e.target.value })
                                }
                                placeholder="Search activities to select..."
                              />
                              {pkg.activitySearch && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-icon-sm"
                                  onClick={() =>
                                    updateDraftPackage(pkg.tempId, { activitySearch: '' })
                                  }
                                  aria-label="Clear activity search"
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>

                            <div className="proj-assign-list" style={{ maxHeight: 180 }}>
                              {pkgActivitiesLoading && packageActivities.length === 0 ? (
                                <div className="proj-assign-empty">Loading activities...</div>
                              ) : pkgActivitiesError && packageActivities.length === 0 ? (
                                <div className="proj-assign-empty text-danger">
                                  {pkgActivitiesError}
                                </div>
                              ) : filteredPkgActs.length === 0 ? (
                                <div className="proj-assign-empty">
                                  No matching activities found.
                                </div>
                              ) : (
                                filteredPkgActs.map((act) => {
                                  const actId = String(act.id);
                                  const checked = pkg.activityIds.includes(actId);
                                  return (
                                    <label
                                      key={actId}
                                      className={`proj-assign-option ${checked ? 'checked' : ''}`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          toggleDraftPackageActivity(pkg.tempId, actId)
                                        }
                                      />
                                      <span className="proj-assign-option-body">
                                        <span className="proj-assign-option-name">{act.name}</span>
                                        {act.description && (
                                          <span className="proj-assign-option-meta">
                                            {act.description}
                                          </span>
                                        )}
                                      </span>
                                    </label>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </div>

                        <FormTextarea
                          label="Remarks (Optional)"
                          name={`pkg_remarks_${pkg.tempId}`}
                          value={pkg.remarks}
                          onChange={(e) =>
                            updateDraftPackage(pkg.tempId, { remarks: e.target.value })
                          }
                          placeholder="Add any notes or scope details..."
                          rows={2}
                          fullWidth
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

        {/* Bottom Action Bar */}
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/projects')}
            disabled={submitting}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Save size={16} />
            {submitting ? 'Saving...' : isEdit ? 'Update Project' : 'Create Project'}
          </button>
        </div>
      </form>

      {/* Quick-Create New Activity Modal */}
      <Modal
        isOpen={Boolean(newActTargetPkgId)}
        onClose={closeNewActivityModal}
        title="New Activity"
        subtitle="Create a new activity and automatically attach it to this package."
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeNewActivityModal}
              disabled={newActSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="quick-activity-form"
              className="btn btn-primary"
              disabled={newActSaving}
            >
              {newActSaving ? 'Creating...' : 'Create & Select'}
            </button>
          </>
        }
      >
        <form id="quick-activity-form" onSubmit={handleCreateActivity} className="form-grid" noValidate>
          {newActError && (
            <div className="info-banner danger form-col-full" role="alert">
              <AlertCircle size={16} />
              <span>{newActError}</span>
            </div>
          )}
          <FormInput
            label="Activity Name"
            name="quickActivityName"
            value={newActForm.name}
            onChange={(e) => setNewActForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="e.g. Connection Detailing"
            required
            fullWidth
          />
          <FormTextarea
            label="Description (Optional)"
            name="quickActivityDescription"
            value={newActForm.description}
            onChange={(e) => setNewActForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Add any description or notes..."
            rows={3}
            fullWidth
          />
        </form>
      </Modal>
    </div>
  );
}
