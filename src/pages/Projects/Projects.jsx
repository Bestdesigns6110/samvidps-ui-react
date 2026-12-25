import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  CheckCircle2,
  Edit3,
  Eye,
  PauseCircle,
  Plus,
  Power,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { listClients } from '../../services/clientApi';
import { PROJECT_PRIORITIES, PROJECT_STATUSES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { generateNextId } from '../../utils/idGenerator';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { Avatar } from '../../components/Common/Avatar';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  DatePicker,
  FormInput,
  FormTextarea,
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

export function Projects() {
  const { currentUser, roleType } = useAuth();
  const isLead = roleType === 'lead';
  const {
    projects,
    addProject,
    updateProject,
    toggleProjectActive,
    getProjectSupervisor,
    getProjectEmployees,
    getProjectProgress,
    getSupervisorProjects,
  } = useData();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [search, setSearch] = useState('');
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
  const [clients, setClients] = useState([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [clientsError, setClientsError] = useState('');

  const nextProjectId = useMemo(() => generateNextId(projects, 'PRJ'), [projects]);
  const clientNames = useMemo(() => {
    const names = clients.map((client) => client.client_name).filter(Boolean);
    if (form.clientName && !names.some((name) => name.toLowerCase() === form.clientName.toLowerCase())) {
      names.push(form.clientName);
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
        let page = 1;

        while (allClients.length < total) {
          const result = await listClients(
            { page, pageSize: 1000, sortBy: 'client_name', sortOrder: 'asc' },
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
          page += 1;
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

  const visibleProjects = useMemo(
    () => (isLead && currentUser ? getSupervisorProjects(currentUser.id) : projects),
    [isLead, currentUser, getSupervisorProjects, projects]
  );

  const stats = useMemo(() => {
    const active = visibleProjects.filter((p) => p.status === 'In Progress' || p.status === 'Planning').length;
    const completed = visibleProjects.filter((p) => p.status === 'Completed').length;
    const onHold = visibleProjects.filter((p) => p.status === 'On Hold').length;
    return { total: visibleProjects.length, active, completed, onHold };
  }, [visibleProjects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = visibleProjects.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q);
      const matchesStatus = !statusFilter || p.status === statusFilter;
      const matchesPriority = !priorityFilter || p.priority === priorityFilter;
      const matchesActive =
        !activeFilter || (activeFilter === 'Active' ? p.isActive !== false : p.isActive === false);
      return matchesSearch && matchesStatus && matchesPriority && matchesActive;
    });

    return [...list].sort((a, b) => {
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      return String(a[sortConfig.key] || '').localeCompare(String(b[sortConfig.key] || '')) * dir;
    });
  }, [visibleProjects, search, statusFilter, priorityFilter, activeFilter, sortConfig]);

  const paginatedProjects = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredProjects.slice(start, start + pageSize);
  }, [filteredProjects, page]);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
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
              bidRequest.scope || `Project created from awarded bid ${bidRequest.quotation_number}.`,
            clientName: bidRequest.prospect_name || '',
            budget:
              bidRequest.currency === 'USD' ? String(bidRequest.amount || '').replace(/,/g, '') : '',
            manHours:
              String(bidRequest.units || '').toLowerCase() === 'man hours'
                ? String(bidRequest.total_units || '')
                : '',
          }
        : EMPTY_PROJECT
    );
    setErrors({});
    setModalOpen(true);
  }, []);

  useEffect(() => {
    const bidRequest = location.state?.createProjectFromBid;
    if (!bidRequest) return;
    openCreateModal(bidRequest);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.key, location.pathname, location.state, navigate, openCreateModal]);

  const closeProjectModal = () => {
    setModalOpen(false);
    setSourceBidRequest(null);
  };

  const openEditModal = (proj) => {
    setEditingProj(proj);
    setSourceBidRequest(null);
    setForm({
      name: proj.name,
      description: proj.description,
      clientName: proj.clientName,
      startDate: proj.startDate,
      endDate: proj.endDate,
      priority: proj.priority,
      status: proj.status,
      budget: proj.budget ? String(proj.budget) : '',
      manHours: proj.manHours === undefined || proj.manHours === null ? '' : String(proj.manHours),
      isActive: proj.isActive !== false,
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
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

    if (editingProj) {
      updateProject(editingProj.id, form, currentUser?.id);
      toast.success(`Project "${form.name}" updated.`);
    } else {
      const created = addProject(
        sourceBidRequest
          ? {
              ...form,
              bidRequestId: sourceBidRequest.id,
              bidQuotationNumber: sourceBidRequest.quotation_number,
            }
          : form,
        currentUser?.id
      );
      toast.success(`Created project ${created.id} — ${created.name}.`);
    }
    setModalOpen(false);
    setSourceBidRequest(null);
  };

  const handleToggleConfirm = () => {
    if (!confirmProj) return;
    const nextLabel = confirmProj.isActive !== false ? 'Inactive' : 'Active';
    toggleProjectActive(confirmProj.id, currentUser?.id);
    toast.success(`Project "${confirmProj.name}" marked as ${nextLabel}.`);
    setConfirmProj(null);
  };

  const columns = [
    {
      key: 'id',
      label: 'Project ID',
      sortable: true,
      render: (row) => <span className="mono-id">{row.id}</span>,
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
          <div className="person-cell-sub flex items-center gap-2">
            <StatusBadge status={row.priority} showDot={false} />
            {row.isActive === false && <StatusBadge status="Inactive" showDot={false} />}
          </div>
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
    {
      key: 'supervisor',
      label: 'Assigned Lead',
      render: (row) => {
        const sup = getProjectSupervisor(row.id);
        if (!sup) return <span className="text-subtle" style={{ fontSize: 12 }}>Unassigned</span>;
        return (
          <div className="person-cell">
            <Avatar name={sup.fullName} src={sup.profileImage} size="xs" />
            <span style={{ fontSize: 13, fontWeight: 500 }}>{sup.fullName}</span>
          </div>
        );
      },
    },
    {
      key: 'teamSize',
      label: 'Employees',
      render: (row) => (
        <span className="tabular-nums font-semibold">
          {getProjectEmployees(row.id).length}
        </span>
      ),
    },
    {
      key: 'progress',
      label: 'Progress',
      render: (row) => (
        <div style={{ minWidth: 120 }}>
          <ProgressBar value={getProjectProgress(row.id)} size="sm" />
        </div>
      ),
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
            title="View project details"
            onClick={() => navigate(`/projects/${row.id}`)}
          >
            <Eye size={16} />
          </button>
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
        {!isLead && (
          <div className="page-header-actions">
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              <Plus size={16} />
              Add Project
            </button>
          </div>
        )}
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
              allLabel="All States"
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {filteredProjects.length} project(s)
          </span>
        </div>

        <DataTable
          columns={columns}
          data={paginatedProjects}
          sortConfig={sortConfig}
          onSort={handleSort}
          rowClassName={(r) => (r.isActive === false ? 'row-inactive' : '')}
          emptyTitle="No projects found"
          emptyDescription="Adjust filters or create a new project."
        />

        <Pagination
          currentPage={page}
          totalItems={filteredProjects.length}
          pageSize={pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Project Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={closeProjectModal}
        title={editingProj ? `Edit Project — ${editingProj.id}` : 'Create New Project'}
        subtitle={
          sourceBidRequest
            ? `Creating a project for awarded bid ${sourceBidRequest.quotation_number}.`
            : 'Project ID is automatically generated upon creation.'
        }
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeProjectModal}>
              Cancel
            </button>
            <button type="submit" form="project-form" className="btn btn-primary">
              {editingProj ? 'Save Changes' : 'Create Project'}
            </button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleSubmit} className="form-grid">
          <FormInput
            label="Project ID (Auto Generated)"
            name="projectId"
            value={editingProj ? editingProj.id : nextProjectId}
            readOnly
            disabled
          />
          <FormInput
            label="Client Name"
            name="clientName"
            list="project-client-options"
            value={form.clientName}
            onChange={(e) => setForm({ ...form, clientName: e.target.value })}
            placeholder={clientsLoading ? 'Loading clients...' : 'Type to search clients...'}
            error={errors.clientName}
            required
          />
          <datalist id="project-client-options">
            {clientNames.map((clientName) => (
              <option key={clientName} value={clientName} />
            ))}
          </datalist>
          {clientsError && (
            <span className="form-error" role="alert">
              {clientsError}
            </span>
          )}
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
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmProj)}
        onClose={() => setConfirmProj(null)}
        onConfirm={handleToggleConfirm}
        tone={confirmProj?.isActive !== false ? 'danger' : 'success'}
        title={confirmProj?.isActive !== false ? 'Inactivate Project?' : 'Activate Project?'}
        message={
          confirmProj
            ? `Mark "${confirmProj.name}" (${confirmProj.id}) as ${
                confirmProj.isActive !== false ? 'Inactive' : 'Active'
              }?`
            : ''
        }
        confirmLabel={confirmProj?.isActive !== false ? 'Inactivate' : 'Activate'}
      />
    </div>
  );
}
