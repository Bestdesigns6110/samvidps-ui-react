import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Edit3,
  Eye,
  PauseCircle,
  Plus,
  Power,
  RefreshCw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { listClients } from '../../services/clientApi';
import { listEmployees } from '../../services/employeeApi';
import { listRoles } from '../../services/roleApi';
import {
  createProjectApi,
  listProjects,
  updateProjectApi,
  updateProjectStatusApi,
} from '../../services/projectApi';
import { PROJECT_PRIORITIES, PROJECT_STATUSES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { generateNextProjectId } from '../../utils/idGenerator';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { Avatar } from '../../components/Common/Avatar';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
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
  assignedTo: [],
  isActive: true,
};

export function Projects() {
  const { currentUser, roleType } = useAuth();
  const isLead = roleType === 'lead';
  const {
    roles: cachedRoles,
    logActivity,
    getProjectSupervisor,
    getProjectEmployees,
    getProjectProgress,
  } = useData();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'endDate', direction: 'asc' });
  const [page, setPage] = useState(1);
  const pageSize = 7;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProj, setEditingProj] = useState(null);
  const [sourceBidRequest, setSourceBidRequest] = useState(null);
  const [confirmProj, setConfirmProj] = useState(null);
  const [form, setForm] = useState(EMPTY_PROJECT);
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const [clients, setClients] = useState([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [clientsError, setClientsError] = useState('');

  // Assignable Leads & Employees multi-select state
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [assignUsersLoading, setAssignUsersLoading] = useState(true);
  const [assignUsersError, setAssignUsersError] = useState('');
  const [assignSearch, setAssignSearch] = useState('');

  const nextProjectId = useMemo(
    () => generateNextProjectId(rows, form.startDate),
    [rows, form.startDate]
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchProjects() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listProjects(
          {
            search: debouncedSearch,
            status: statusFilter,
            priority: priorityFilter,
            isActive:
              activeFilter === 'Active'
                ? 'true'
                : activeFilter === 'Inactive'
                  ? 'false'
                  : undefined,
            supervisorId: isLead ? currentUser?.id : undefined,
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
        setApiError(err?.message || 'Failed to load projects from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchProjects();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    debouncedSearch,
    statusFilter,
    priorityFilter,
    activeFilter,
    isLead,
    currentUser?.id,
    sortConfig.key,
    sortConfig.direction,
    page,
    pageSize,
    refreshKey,
  ]);

  const reloadProjects = useCallback(() => {
    setRefreshKey((k) => k + 1);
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
    const currentName = String(form.clientName || '').trim();
    if (currentName && !seen.has(currentName.toLowerCase())) {
      names.push(currentName);
    }
    return names.sort((a, b) => a.localeCompare(b));
  }, [clients, form.clientName]);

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
          if (!result.items.length || !added) {
            throw new Error('The complete client list could not be loaded.');
          }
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

  // Load active Leads and Employees for the multi-select Assign To field
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadAssignableUsers() {
      setAssignUsersLoading(true);
      setAssignUsersError('');
      try {
        const [empResult, roleResult] = await Promise.all([
          listEmployees(
            { status: 'Active', page: 1, pageSize: 1000, sortBy: 'fullName', sortOrder: 'asc' },
            { signal: controller.signal }
          ),
          listRoles({ page: 1, pageSize: 1000 }, { signal: controller.signal }).catch(() => ({
            items: cachedRoles,
          })),
        ]);
        if (!active) return;

        const roleMap = {};
        (roleResult.items || cachedRoles || []).forEach((r) => {
          if (r?.id) roleMap[String(r.id)] = r;
        });

        const members = (empResult.items || [])
          .filter((emp) => emp && emp.id && emp.status !== 'Inactive')
          .map((emp) => {
            const roleObj = roleMap[String(emp.roleId)];
            const rawType = String(roleObj?.systemType || emp.roleType || '').toLowerCase();
            const rawName = String(roleObj?.name || '').trim().toLowerCase();
            const isMemberLead = rawType === 'lead' || rawName === 'lead';
            const isMemberEmployee = rawType === 'employee' || rawName === 'employee';
            if (!isMemberLead && !isMemberEmployee) return null;
            return {
              ...emp,
              id: String(emp.id),
              assigneeTier: isMemberLead ? 'lead' : 'employee',
              assigneeRoleLabel: isMemberLead ? 'Lead' : 'Employee',
            };
          })
          .filter(Boolean)
          .sort((a, b) => {
            if (a.assigneeTier !== b.assigneeTier) {
              return a.assigneeTier === 'lead' ? -1 : 1;
            }
            return String(a.fullName || a.id).localeCompare(String(b.fullName || b.id));
          });

        setAssignableUsers(members);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setAssignUsersError(err?.message || 'Failed to load leads and employees.');
      } finally {
        if (active) setAssignUsersLoading(false);
      }
    }

    loadAssignableUsers();
    return () => {
      active = false;
      controller.abort();
    };
  }, [cachedRoles]);

  const assigneeMap = useMemo(() => {
    const map = {};
    assignableUsers.forEach((u) => {
      map[String(u.id)] = u;
    });
    return map;
  }, [assignableUsers]);

  const filteredAssignees = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    if (!q) return assignableUsers;
    return assignableUsers.filter(
      (u) =>
        String(u.fullName || '').toLowerCase().includes(q) ||
        String(u.id || '').toLowerCase().includes(q) ||
        String(u.assigneeRoleLabel || '').toLowerCase().includes(q) ||
        String(u.department || '').toLowerCase().includes(q) ||
        String(u.jobTitle || '').toLowerCase().includes(q)
    );
  }, [assignableUsers, assignSearch]);

  const toggleAssignee = (id) => {
    const key = String(id);
    setForm((prev) => {
      const exists = prev.assignedTo.includes(key);
      return {
        ...prev,
        assignedTo: exists
          ? prev.assignedTo.filter((item) => item !== key)
          : [...prev.assignedTo, key],
      };
    });
  };

  const handleSelectAllFilteredAssignees = () => {
    const ids = filteredAssignees.map((u) => String(u.id));
    if (ids.length === 0) return;
    setForm((prev) => {
      const next = new Set(prev.assignedTo);
      ids.forEach((id) => next.add(id));
      return { ...prev, assignedTo: Array.from(next) };
    });
  };

  const handleClearAllAssignees = () => {
    setForm((prev) => ({ ...prev, assignedTo: [] }));
  };

  const allFilteredAssigneesSelected =
    filteredAssignees.length > 0 &&
    filteredAssignees.every((u) => form.assignedTo.includes(String(u.id)));

  const stats = useMemo(() => {
    if (apiStats) {
      return {
        total: apiStats.total ?? totalCount,
        active:
          apiStats.active ??
          rows.filter((p) => p.status === 'In Progress' || p.status === 'Planning').length,
        completed:
          apiStats.completed ?? rows.filter((p) => p.status === 'Completed').length,
        onHold:
          apiStats.onHold ??
          apiStats.on_hold ??
          rows.filter((p) => p.status === 'On Hold').length,
      };
    }
    return {
      total: totalCount,
      active: rows.filter((p) => p.status === 'In Progress' || p.status === 'Planning').length,
      completed: rows.filter((p) => p.status === 'Completed').length,
      onHold: rows.filter((p) => p.status === 'On Hold').length,
    };
  }, [apiStats, rows, totalCount]);

  // If the backend ignores pagination and returns all items, slice client-side safely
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

  const openCreateModal = useCallback((bidRequest = null) => {
    setEditingProj(null);
    setSourceBidRequest(bidRequest);
    setForm(
      bidRequest
        ? {
          ...EMPTY_PROJECT,
          name: bidRequest.prospect_name || '',
          description:
            bidRequest.scope ||
            `Project created from awarded bid ${bidRequest.quotation_number}.`,
          clientName: bidRequest.prospect_name || '',
          budget:
            bidRequest.currency === 'USD'
              ? String(bidRequest.amount || '').replace(/,/g, '')
              : '',
          manHours:
            String(bidRequest.units || '').toLowerCase() === 'man hours'
              ? String(bidRequest.total_units || '')
              : '',
        }
        : EMPTY_PROJECT
    );
    setErrors({});
    setAssignSearch('');
    setModalError('');
    setModalOpen(true);
  }, []);

  useEffect(() => {
    const bidRequest = location.state?.createProjectFromBid;
    if (!bidRequest) return;
    openCreateModal(bidRequest);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.key, location.pathname, location.state, navigate, openCreateModal]);

  const closeProjectModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setSourceBidRequest(null);
    setAssignSearch('');
    setModalError('');
  };

  const openEditModal = (proj) => {
    setEditingProj(proj);
    setSourceBidRequest(null);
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
      assignedTo: Array.isArray(proj.assignedTo) ? proj.assignedTo.map(String) : [],
      isActive: proj.isActive !== false,
    });
    setAssignSearch('');
    setErrors({});
    setModalError('');
    setModalOpen(true);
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
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setModalError('');

    const matchedClient = clients.find(
      (c) => String(c.client_name || '').trim().toLowerCase() === form.clientName.trim().toLowerCase()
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
      assignedTo: form.assignedTo,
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
      if (editingProj) {
        const updated = await updateProjectApi(editingProj.id, payload);
        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          projectId: updated.id || editingProj.id,
          title: `Updated project ${updated.name || payload.name}`,
          description: `${updated.clientName || payload.clientName} • ${updated.status || payload.status}`,
        });
        toast.success(`Project "${updated.name || payload.name}" updated.`);
      } else {
        const created = await createProjectApi(payload);
        logActivity?.({
          actorId: currentUser?.id,
          category: 'project',
          projectId: created.id,
          title: `Created project ${created.id || ''} — ${created.name || payload.name}`.trim(),
          description: `${created.clientName || payload.clientName} • ${created.status || payload.status}`,
        });
        toast.success(
          `Created project ${created.id ? `${created.id} — ` : ''}${created.name || payload.name}.`
        );
      }
      setModalOpen(false);
      setSourceBidRequest(null);
      reloadProjects();
    } catch (err) {
      const msg = err?.message || 'Failed to save project.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleConfirm = async () => {
    if (!confirmProj || toggling) return;
    const nextIsActive = confirmProj.isActive === false;
    const nextLabel = nextIsActive ? 'Active' : 'Inactive';
    setToggling(true);
    try {
      await updateProjectStatusApi(confirmProj.id, nextIsActive);
      logActivity?.({
        actorId: currentUser?.id,
        category: 'project',
        projectId: confirmProj.id,
        title: `Marked project ${confirmProj.name} as ${nextLabel}`,
        description: `Project ID ${confirmProj.projectCode} status updated.`,
      });
      toast.success(`Project "${confirmProj.name}" marked as ${nextLabel}.`);
      setConfirmProj(null);
      reloadProjects();
    } catch (err) {
      toast.error(err?.message || 'Failed to update project status.');
    } finally {
      setToggling(false);
    }
  };

  const columns = [
    {
      key: 'id',
      label: 'Project ID',
      sortable: true,
      render: (row) => <span className="mono-id">{row.projectCode}</span>,
    },
    {
      key: 'name',
      label: 'Project Name',
      sortable: true,
      render: (row) => (
        <div
          style={{ cursor: 'pointer', maxWidth: 260 }}
          onClick={() => navigate(`/projects/${row.id}`)}
        >
          <div className="font-semibold truncate">{row.name}</div>
          {/* <div className="person-cell-sub flex items-center gap-2">
            <StatusBadge status={row.priority} showDot={false} />
            {row.isActive === false && <StatusBadge status="Inactive" showDot={false} />}
          </div> */}
        </div>
      ),
    },
    { key: 'clientName', label: 'Client Name', sortable: true },
    {
      key: 'startDate',
      label: 'Start Date',
      sortable: true,
      render: (row) => formatDate(row.startDate),
    },
    {
      key: 'endDate',
      label: 'End Date',
      sortable: true,
      render: (row) => formatDate(row.endDate),
    },
    // {
    //   key: 'supervisor',
    //   label: 'Assigned Lead',
    //   render: (row) => {
    //     const sup = row.supervisor || getProjectSupervisor(row.id);
    //     if (!sup) return <span className="text-subtle" style={{ fontSize: 12 }}>Unassigned</span>;
    //     return (
    //       <div className="person-cell">
    //         <Avatar name={sup.fullName || sup.name} src={sup.profileImage} size="xs" />
    //         <span style={{ fontSize: 13, fontWeight: 500 }}>{sup.fullName || sup.name}</span>
    //       </div>
    //     );
    //   },
    // },
    // {
    //   key: 'teamSize',
    //   label: 'Employees',
    //   render: (row) => {
    //     const count =
    //       typeof row.teamSize === 'number'
    //         ? row.teamSize
    //         : Array.isArray(row.teamMembers)
    //           ? row.teamMembers.length
    //           : getProjectEmployees(row.id).length;
    //     return <span className="tabular-nums font-semibold">{count}</span>;
    //   },
    // },
    // {
    //   key: 'progress',
    //   label: 'Progress',
    //   render: (row) => {
    //     const value =
    //       typeof row.progress === 'number' ? row.progress : getProjectProgress(row.id);
    //     return (
    //       <div style={{ minWidth: 120 }}>
    //         <ProgressBar value={value} size="sm" />
    //       </div>
    //     );
    //   },
    // },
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
            title="View project details"
            onClick={() => navigate(`/projects/${row.projectCode}`)}
          >
            <Eye size={16} />
          </button>
          {isLead && (
            <button
              type="button"
              className="action-btn primary"
              title="Assign employees"
              onClick={() => navigate(`/projects/${row.projectCode || row.id}?assign=1`)}
            >
              <UserPlus size={16} />
            </button>
          )}
          {!isLead && (
            <>
              <button
                type="button"
                className="action-btn primary"
                title="Edit project"
                onClick={() => openEditModal(row)}
              >
                <Edit3 size={16} />
              </button>
              <button
                type="button"
                className={`action-btn ${row.isActive !== false ? 'danger' : 'success'}`}
                title={row.isActive !== false ? 'Inactivate project' : 'Activate project'}
                onClick={() => setConfirmProj(row)}
              >
                <Power size={16} />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Project Management</h1>
          <p className="page-subtitle">
            Track enterprise initiatives, client deliverables, timelines, budgets, and live
            execution health.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadProjects}
            disabled={loading}
            title="Refresh projects"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
          {!isLead && (
            <button type="button" className="btn btn-primary" onClick={() => openCreateModal()}>
              <Plus size={16} />
              Add Project
            </button>
          )}
        </div>
      </div>

      <div className="grid-kpi-4">
        <StatCard label="Total Projects" value={stats.total} icon={Briefcase} tone="blue" hint="Entire portfolio" />
        <StatCard label="Active Delivery" value={stats.active} icon={Activity} tone="sky" hint="In progress / planning" />
        <StatCard label="Completed" value={stats.completed} icon={CheckCircle2} tone="green" hint="Signed-off initiatives" />
        <StatCard label="On Hold" value={stats.onHold} icon={PauseCircle} tone="amber" hint="Awaiting approval / client" />
      </div>

      <div className="panel">
        <div className="module-toolbar">
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search project name, ID, client..."
            />
            <FilterDropdown
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={PROJECT_STATUSES}
              allLabel="All Statuses"
            />
            <FilterDropdown
              value={priorityFilter}
              onChange={(val) => {
                setPriorityFilter(val);
                setPage(1);
              }}
              options={PROJECT_PRIORITIES}
              allLabel="All Priorities"
            />
            <FilterDropdown
              value={activeFilter}
              onChange={(val) => {
                setActiveFilter(val);
                setPage(1);
              }}
              options={['Active', 'Inactive']}
              allLabel="All Records"
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {totalCount} project(s)
          </span>
        </div>

        {apiError && (
          <div className="info-banner danger" role="alert" style={{ margin: '14px 18px 0' }}>
            <AlertCircle size={17} />
            <span style={{ flex: 1 }}>{apiError}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reloadProjects}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div style={{ padding: 20 }}>
            <LoadingSkeleton rows={6} />
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              data={displayedRows}
              sortConfig={sortConfig}
              onSort={handleSort}
              rowClassName={(r) => (r.isActive === false ? 'row-inactive' : '')}
              emptyTitle="No projects found"
              emptyDescription="Adjust filters or create a new project."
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

      {/* Add / Edit Project Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={closeProjectModal}
        title={editingProj ? `Edit Project — ${editingProj.projectCode}` : 'Create New Project'}
        subtitle={
          sourceBidRequest
            ? `Creating a project for awarded bid ${sourceBidRequest.quotation_number}.`
            : 'Project ID is automatically generated upon creation.'
        }
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeProjectModal}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="project-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? 'Saving...'
                : editingProj
                  ? 'Update Changes'
                  : 'Create Project'}
            </button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleSubmit} className="form-grid">
          {modalError && (
            <div className="info-banner danger form-col-full" role="alert">
              <AlertCircle size={16} />
              <span>{modalError}</span>
            </div>
          )}
          <FormInput
            label="Project ID (Auto Generated)"
            name="projectId"
            value={editingProj ? editingProj.projectCode : nextProjectId}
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

          <div className="form-group form-col-full">
            <div className="proj-assign-header">
              <label className="form-label" htmlFor="proj-assign-search">
                Assign To (Leads &amp; Employees)
                {form.assignedTo.length > 0 && (
                  <span className="proj-assign-count">{form.assignedTo.length} selected</span>
                )}
              </label>
              <div className="proj-assign-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleSelectAllFilteredAssignees}
                  disabled={filteredAssignees.length === 0 || allFilteredAssigneesSelected}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleClearAllAssignees}
                  disabled={form.assignedTo.length === 0}
                >
                  Clear
                </button>
              </div>
            </div>

            {form.assignedTo.length > 0 && (
              <div className="proj-assign-selected">
                {form.assignedTo.map((empId) => {
                  const member = assigneeMap[String(empId)];
                  const label = member?.fullName || empId;
                  const roleTag = member?.assigneeRoleLabel || '';
                  return (
                    <span
                      key={empId}
                      className={`proj-assign-chip ${member?.assigneeTier === 'lead' ? 'is-lead' : ''}`}
                    >
                      <span>{label}</span>
                      {roleTag && <span className="proj-assign-chip-role">{roleTag}</span>}
                      <button
                        type="button"
                        className="proj-assign-chip-remove"
                        onClick={() => toggleAssignee(empId)}
                        aria-label={`Remove ${label}`}
                        title={`Remove ${label}`}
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
                  id="proj-assign-search"
                  type="text"
                  className="proj-assign-search-input"
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Search leads or employees by name, ID, department..."
                />
                {assignSearch && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon-sm"
                    onClick={() => setAssignSearch('')}
                    aria-label="Clear assignee search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div
                className="proj-assign-list"
                role="group"
                aria-label="Leads and employees list"
              >
                {assignUsersLoading && assignableUsers.length === 0 ? (
                  <div className="proj-assign-empty">Loading leads and employees...</div>
                ) : assignUsersError && assignableUsers.length === 0 ? (
                  <div className="proj-assign-empty text-danger">{assignUsersError}</div>
                ) : filteredAssignees.length === 0 ? (
                  <div className="proj-assign-empty">
                    No matching leads or employees found.
                  </div>
                ) : (
                  filteredAssignees.map((member) => {
                    const idStr = String(member.id);
                    const checked = form.assignedTo.includes(idStr);
                    const metaParts = [idStr, member.jobTitle || member.department].filter(Boolean);
                    return (
                      <label
                        key={idStr}
                        className={`proj-assign-option ${checked ? 'checked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAssignee(idStr)}
                        />
                        <Avatar name={member.fullName || idStr} src={member.profileImage} size="xs" />
                        <span className="proj-assign-option-body">
                          <span className="proj-assign-option-name">
                            {member.fullName || idStr}
                          </span>
                          <span className="proj-assign-option-meta">{metaParts.join(' • ')}</span>
                        </span>
                        <StatusBadge
                          status={member.assigneeRoleLabel}
                          tone={member.assigneeTier === 'lead' ? 'purple' : 'info'}
                          showDot={false}
                        />
                      </label>
                    );
                  })
                )}
              </div>
            </div>
            {assignUsersError && assignableUsers.length > 0 && (
              <span className="form-error">{assignUsersError}</span>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmProj)}
        onClose={() => {
          if (!toggling) setConfirmProj(null);
        }}
        onConfirm={handleToggleConfirm}
        tone={confirmProj?.isActive !== false ? 'danger' : 'success'}
        title={confirmProj?.isActive !== false ? 'Inactivate Project?' : 'Activate Project?'}
        message={
          confirmProj
            ? `Mark "${confirmProj.name}" (${confirmProj.id}) as ${confirmProj.isActive !== false ? 'Inactive' : 'Active'
            }?`
            : ''
        }
        confirmLabel={
          toggling
            ? 'Updating...'
            : confirmProj?.isActive !== false
              ? 'Inactivate'
              : 'Activate'
        }
      />
    </div>
  );
}
