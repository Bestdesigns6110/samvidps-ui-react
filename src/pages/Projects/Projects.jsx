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
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { listProjects, updateProjectStatusApi } from '../../services/projectApi';
import { PROJECT_PRIORITIES, PROJECT_STATUSES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import './Projects.css';

export function Projects() {
  const { currentUser, roleType } = useAuth();
  const isLead = roleType === 'lead';
  const { logActivity } = useData();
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

  const [confirmProj, setConfirmProj] = useState(null);
  const [toggling, setToggling] = useState(false);

  // Forward awarded bid redirect straight to the dedicated /projects/new page
  useEffect(() => {
    const bidRequest = location.state?.createProjectFromBid;
    if (!bidRequest) return;
    navigate('/projects/new', { replace: true, state: { createProjectFromBid: bidRequest } });
  }, [location.state, navigate]);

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

  const stats = useMemo(() => {
    if (apiStats) {
      return {
        total: apiStats.total ?? totalCount,
        active:
          apiStats.active ??
          rows.filter((p) => p.status === 'In Progress' || p.status === 'Planning').length,
        completed: apiStats.completed ?? rows.filter((p) => p.status === 'Completed').length,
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
        description: `Project ID ${confirmProj.id} status updated.`,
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
      render: (row) => <span className="mono-id">{row.projectCode || row.id}</span>,
    },
    {
      key: 'name',
      label: 'Project Name',
      sortable: true,
      render: (row) => (
        <div
          style={{ cursor: 'pointer', maxWidth: 260 }}
          onClick={() => navigate(`/projects/${row.projectCode || row.id}`)}
        >
          <div className="font-semibold truncate">{row.name}</div>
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
            onClick={() => navigate(`/projects/${row.projectCode || row.id}`)}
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
                onClick={() => navigate(`/projects/${row.projectCode || row.id}/edit`)}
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
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/projects/new')}
            >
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
            <LoadingSkeleton variant="table" count={6} />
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
            ? `Mark "${confirmProj.name}" (${confirmProj.id}) as ${
                confirmProj.isActive !== false ? 'Inactive' : 'Active'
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
