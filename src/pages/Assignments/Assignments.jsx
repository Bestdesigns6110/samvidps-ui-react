import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  GitBranch,
  Info,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  createAssignmentApi,
  listAssignments,
  updateAssignmentStatusApi,
} from '../../services/assignmentApi';
import { listEmployees } from '../../services/employeeApi';
import { listProjects } from '../../services/projectApi';
import { listRoles } from '../../services/roleApi';
import { formatDate, todayIso } from '../../utils/formatters';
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
  FormSelect,
  FormTextarea,
} from '../../components/Forms/FormControls';
import './Assignments.css';

export function Assignments() {
  const { currentUser, roleType } = useAuth();
  const { roles: cachedRoles, logActivity } = useData();
  const { toast } = useToast();

  const isManager = roleType === 'ceo' || roleType === 'admin';
  const [managerTab, setManagerTab] = useState('supervisor'); // supervisor | team-readonly

  // Dynamic API data state
  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [roles, setRoles] = useState([]);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modal & Confirm state
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmRow, setConfirmRow] = useState(null);
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const [form, setForm] = useState({
    projectId: '',
    supervisorId: '',
    supervisorIds: [],
    employeeIds: [],
    assignmentDate: todayIso(),
    deadline: '',
    notes: '',
  });
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [alreadyAssignedIds, setAlreadyAssignedIds] = useState(() => new Set());
  const [loadingProjectAssignees, setLoadingProjectAssignees] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load projects, active employees, and roles from backend APIs
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadLookups() {
      setProjectsLoading(true);
      try {
        const [projRes, empRes, roleRes] = await Promise.all([
          listProjects(
            {
              supervisorId: !isManager ? currentUser?.id : undefined,
              page: 1,
              pageSize: 1000,
              sortBy: 'name',
              sortOrder: 'asc',
            },
            { signal: controller.signal }
          ).catch(() => ({ items: [] })),
          listEmployees(
            { status: 'Active', page: 1, pageSize: 1000, sortBy: 'fullName', sortOrder: 'asc' },
            { signal: controller.signal }
          ).catch(() => ({ items: [] })),
          listRoles({ page: 1, pageSize: 1000 }, { signal: controller.signal }).catch(() => ({
            items: cachedRoles,
          })),
        ]);
        if (!active) return;
        setProjects(projRes.items || []);
        setEmployees(empRes.items || []);
        setRoles(roleRes.items || cachedRoles || []);
      } finally {
        if (active) setProjectsLoading(false);
      }
    }

    loadLookups();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isManager, currentUser?.id, cachedRoles, refreshKey]);

  const activeTabType = isManager
    ? managerTab === 'supervisor'
      ? 'supervisor'
      : 'employee'
    : 'employee';

  // Load assignments from backend API
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchAssignments() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listAssignments(
          {
            type: activeTabType,
            search: debouncedSearch,
            projectId: projectFilter || undefined,
            status: statusFilter || undefined,
            supervisorId: !isManager ? currentUser?.id : undefined,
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
        setApiError(err?.message || 'Failed to load project assignments from the server.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchAssignments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    activeTabType,
    debouncedSearch,
    projectFilter,
    statusFilter,
    isManager,
    currentUser?.id,
    page,
    pageSize,
    refreshKey,
  ]);

  const reloadAssignments = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const roleMap = useMemo(() => {
    const map = {};
    (roles.length > 0 ? roles : cachedRoles || []).forEach((r) => {
      if (r?.id) map[String(r.id)] = r;
    });
    return map;
  }, [roles, cachedRoles]);

  const projectMap = useMemo(() => {
    const map = {};
    projects.forEach((p) => {
      if (p?.id !== undefined && p?.id !== '') map[String(p.id)] = p;
      if (p?.projectCode) map[String(p.projectCode)] = p;
    });
    return map;
  }, [projects]);

  const employeeMap = useMemo(() => {
    const map = {};
    employees.forEach((e) => {
      if (e?.id) map[String(e.id)] = e;
    });
    return map;
  }, [employees]);

  const supervisors = useMemo(
    () =>
      employees.filter((e) => {
        if (e.status === 'Inactive') return false;
        const roleObj = roleMap[String(e.roleId)];
        const t = String(roleObj?.systemType || e.roleType || '').toLowerCase();
        const n = String(roleObj?.name || '').trim().toLowerCase();
        return t === 'lead' || n === 'lead';
      }),
    [employees, roleMap]
  );

  const assignableEmployees = useMemo(
    () =>
      employees.filter((e) => {
        if (e.status === 'Inactive') return false;
        const roleObj = roleMap[String(e.roleId)];
        const t = String(roleObj?.systemType || e.roleType || '').toLowerCase();
        const n = String(roleObj?.name || '').trim().toLowerCase();
        return t === 'employee' || n === 'employee';
      }),
    [employees, roleMap]
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => p.isActive !== false),
    [projects]
  );

  const stats = useMemo(() => {
    const activeSupervisorRows = rows.filter((a) => a.type === 'supervisor' && a.status === 'Active').length;
    const activeEmployeeRows = rows.filter((a) => a.type === 'employee' && a.status === 'Active').length;
    return {
      supervisorAllocations: apiStats?.supervisorAllocations ?? apiStats?.supervisor_allocations ?? activeSupervisorRows,
      supervisorTotal: apiStats?.supervisorTotal ?? apiStats?.supervisor_total ?? (activeTabType === 'supervisor' ? totalCount : 0),
      employeeAllocations: apiStats?.employeeAllocations ?? apiStats?.employee_allocations ?? activeEmployeeRows,
      employeeTotal: apiStats?.employeeTotal ?? apiStats?.employee_total ?? (activeTabType === 'employee' ? totalCount : 0),
    };
  }, [apiStats, rows, totalCount, activeTabType]);

  // Client-side fallback slicing if backend ignores pagination
  const displayedRows = useMemo(() => {
    if (rows.length > pageSize) {
      const start = (page - 1) * pageSize;
      return rows.slice(start, start + pageSize);
    }
    return rows;
  }, [rows, page, pageSize]);

  const isAssigningSupervisor = isManager && managerTab === 'supervisor';

  const isLeadMember = useCallback(
    (emp) => {
      if (!emp) return false;
      const roleObj = roleMap[String(emp.roleId)];
      const t = String(roleObj?.systemType || emp.roleType || '').toLowerCase();
      const n = String(roleObj?.name || '').trim().toLowerCase();
      return t === 'lead' || n === 'lead';
    },
    [roleMap]
  );

  const allAssignableMembers = useMemo(
    () =>
      employees
        .filter((e) => {
          if (!e || !e.id || e.status === 'Inactive') return false;
          const roleObj = roleMap[String(e.roleId)];
          const t = String(roleObj?.systemType || e.roleType || '').toLowerCase();
          const n = String(roleObj?.name || '').trim().toLowerCase();
          if (t === 'admin' || n === 'admin') return false;
          // Lead login only assigns Employees (hide Lead-role users)
          if (!isManager && isLeadMember(e)) return false;
          return true;
        })
        .map((e) => {
          const roleObj = roleMap[String(e.roleId)];
          const lead = isLeadMember(e);
          const roleLabel =
            roleObj?.name || (lead ? 'Lead' : e.roleType ? String(e.roleType) : 'Employee');
          return {
            ...e,
            _isLead: lead,
            _roleLabel: roleLabel,
          };
        })
        .sort((a, b) => {
          if (a._isLead !== b._isLead) return a._isLead ? -1 : 1;
          return String(a.fullName || a.id).localeCompare(String(b.fullName || b.id));
        }),
    [employees, roleMap, isLeadMember, isManager]
  );

  const allAssignableIdSet = useMemo(
    () => new Set(allAssignableMembers.map((p) => String(p.id))),
    [allAssignableMembers]
  );

  const currentPool = allAssignableMembers;
  const selectedIds = useMemo(
    () => form.employeeIds.filter((id) => allAssignableIdSet.has(String(id))),
    [form.employeeIds, allAssignableIdSet]
  );

  const filteredPool = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    if (!q) return currentPool;
    return currentPool.filter(
      (p) =>
        String(p.fullName || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q) ||
        String(p._roleLabel || '').toLowerCase().includes(q) ||
        String(p.department || '').toLowerCase().includes(q) ||
        String(p.jobTitle || p.designation || '').toLowerCase().includes(q)
    );
  }, [currentPool, assigneeSearch]);

  const allFilteredPoolSelected =
    filteredPool.length > 0 && filteredPool.every((p) => selectedIds.includes(String(p.id)));

  // Pre-check employees/leads already actively assigned to the selected project
  useEffect(() => {
    if (!modalOpen || !form.projectId) {
      setAlreadyAssignedIds(new Set());
      setLoadingProjectAssignees(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function loadExistingProjectAssignees() {
      setLoadingProjectAssignees(true);
      try {
        const result = await listAssignments(
          { projectId: form.projectId, status: 'Active', page: 1, pageSize: 1000 },
          { signal: controller.signal }
        );
        if (!active) return;

        const existingIds = new Set();
        (result.items || []).forEach((item) => {
          if (item.status === 'Inactive') return;
          if (item.projectId && String(item.projectId) !== String(form.projectId)) return;
          if (item.type === 'supervisor' && item.supervisorId) {
            existingIds.add(String(item.supervisorId));
          } else if (item.employeeId) {
            existingIds.add(String(item.employeeId));
          }
        });

        setAlreadyAssignedIds(existingIds);
        setForm((prev) => ({
          ...prev,
          employeeIds: Array.from(existingIds),
        }));
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setAlreadyAssignedIds(new Set());
      } finally {
        if (active) setLoadingProjectAssignees(false);
      }
    }

    loadExistingProjectAssignees();
    return () => {
      active = false;
      controller.abort();
    };
  }, [modalOpen, form.projectId]);

  const togglePoolId = (id) => {
    const key = String(id);
    if (alreadyAssignedIds.has(key)) return;
    setForm((prev) => {
      const list = prev.employeeIds || [];
      const exists = list.includes(key);
      return {
        ...prev,
        employeeIds: exists ? list.filter((item) => item !== key) : [...list, key],
      };
    });
  };

  const handleSelectAllFilteredPool = () => {
    const ids = filteredPool.map((p) => String(p.id));
    if (ids.length === 0) return;
    setForm((prev) => ({
      ...prev,
      employeeIds: Array.from(new Set([...(prev.employeeIds || []), ...ids])),
    }));
  };

  const handleClearPool = () => {
    setForm((prev) => ({
      ...prev,
      employeeIds: Array.from(alreadyAssignedIds),
    }));
  };

  const openModal = () => {
    setErrors({});
    setModalError('');
    setAssigneeSearch('');
    const pool = isManager ? activeProjects : projects;
    const firstProj = pool[0];
    setForm({
      projectId: firstProj ? String(firstProj.id) : '',
      supervisorId: currentUser?.id ? String(currentUser.id) : '',
      supervisorIds: [],
      employeeIds: [],
      assignmentDate: todayIso(),
      deadline: firstProj?.endDate || '',
      notes: '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.projectId) nextErrors.projectId = 'Select a project.';
    if (form.employeeIds.length === 0) {
      nextErrors.employeeIds = 'Select at least one employee.';
    }
    if (!form.assignmentDate) nextErrors.assignmentDate = 'Assignment date is required.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const newTargetIds = form.employeeIds.filter((id) => !alreadyAssignedIds.has(String(id)));
    if (newTargetIds.length === 0) {
      toast.info('Selected members are already assigned to this project.');
      setModalOpen(false);
      return;
    }

    setErrors({});
    setModalError('');

    setSubmitting(true);
    let createdCount = 0;
    const failedItems = [];

    try {
      for (const targetId of newTargetIds) {
        const person = employeeMap[String(targetId)];
        const memberIsLead = isLeadMember(person);
        const payload = memberIsLead
          ? {
              type: 'supervisor',
              projectId: form.projectId,
              supervisorId: targetId,
              employeeId: null,
              assignmentDate: form.assignmentDate,
              deadline: form.deadline || null,
              notes: form.notes.trim() || null,
            }
          : {
              type: 'employee',
              projectId: form.projectId,
              supervisorId: form.supervisorId || currentUser?.id,
              employeeId: targetId,
              assignmentDate: form.assignmentDate,
              deadline: form.deadline || null,
              notes: form.notes.trim() || null,
            };
        try {
          await createAssignmentApi(payload);
          createdCount += 1;
        } catch (itemErr) {
          const personName = person?.fullName || targetId;
          failedItems.push(`${personName} (${itemErr?.message || 'failed'})`);
        }
      }

      if (createdCount > 0) {
        logActivity?.({
          actorId: currentUser?.id,
          category: 'assignment',
          projectId: form.projectId,
          title: `Assigned ${createdCount} member(s) to project ${form.projectId}`,
          description: form.notes.trim() || 'Project assignment(s) created.',
        });
        reloadAssignments();
      }

      if (failedItems.length > 0 && createdCount === 0) {
        const msg = `Failed to assign: ${failedItems.join('; ')}`;
        setModalError(msg);
        toast.error(msg);
        return;
      }

      if (failedItems.length > 0) {
        toast.warning(
          `Assigned ${createdCount} member(s), but failed for: ${failedItems.join('; ')}.`
        );
      } else {
        toast.success(`Assigned ${createdCount} member(s) to project.`);
      }

      setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleConfirm = async () => {
    if (!confirmRow || toggling) return;
    const nextStatus = confirmRow.status === 'Inactive' ? 'Active' : 'Inactive';
    setToggling(true);
    try {
      await updateAssignmentStatusApi(confirmRow.id, nextStatus);
      logActivity?.({
        actorId: currentUser?.id,
        category: 'assignment',
        projectId: confirmRow.projectId,
        title: `Marked assignment ${confirmRow.id} as ${nextStatus}`,
        description: `Project ${confirmRow.projectCode || confirmRow.projectId} allocation updated.`,
      });
      toast.success(`Assignment ${confirmRow.id} marked as ${nextStatus}.`);
      setConfirmRow(null);
      reloadAssignments();
    } catch (err) {
      toast.error(err?.message || 'Failed to update assignment status.');
    } finally {
      setToggling(false);
    }
  };

  const columns = [
    {
      key: 'projectName',
      label: 'Project Name',
      render: (row) => {
        const proj = projectMap[String(row.projectId)];
        return (
          <div>
            <div className="font-semibold">{row.projectName || proj?.name || row.projectId}</div>
            {row.notes && <div className="assignment-notes truncate">{row.notes}</div>}
          </div>
        );
      },
    },
    {
      key: 'projectId',
      label: 'Project ID',
      render: (row) => {
        const proj = projectMap[String(row.projectId)];
        return <span className="mono-id">{row.projectCode || proj?.projectCode || row.projectId}</span>;
      },
    },
    {
      key: 'supervisor',
      label: 'Lead (Supervisor)',
      render: (row) => {
        const sup = employeeMap[String(row.supervisorId)];
        const name = row.supervisorName || sup?.fullName;
        if (!name && !row.supervisorId) return '—';
        return (
          <div className="person-cell">
            <Avatar
              name={name || row.supervisorId}
              src={row.supervisorImage || sup?.profileImage}
              size="xs"
            />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{name || row.supervisorId}</div>
              <div className="person-cell-sub">{row.supervisorId}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'employee',
      label: 'Employee',
      render: (row) => {
        if (!row.employeeId) {
          return <StatusBadge status="Supervisor Lead" tone="navy" showDot={false} />;
        }
        const emp = employeeMap[String(row.employeeId)];
        const name = row.employeeName || emp?.fullName;
        return (
          <div className="person-cell">
            <Avatar
              name={name || row.employeeId}
              src={row.employeeImage || emp?.profileImage}
              size="xs"
            />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{name || row.employeeId}</div>
              <div className="person-cell-sub">{row.employeeId}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'assignmentDate',
      label: 'Assignment Date',
      render: (row) => formatDate(row.assignmentDate),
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
      render: (row) => {
        const canModify = isManager || row.type === 'employee';
        if (!canModify) {
          return <span className="text-subtle" style={{ fontSize: 11.5 }}>View only</span>;
        }
        return (
          <div className="table-actions">
            <button
              type="button"
              className={`action-btn ${row.status === 'Inactive' ? 'success' : 'danger'}`}
              title={row.status === 'Inactive' ? 'Reactivate assignment' : 'Deactivate assignment'}
              onClick={() => setConfirmRow(row)}
            >
              <Power size={16} />
            </button>
          </div>
        );
      },
    },
  ];

  const availableFilterProjects = isManager ? projects : projects;

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Project Assignments</h1>
          <p className="page-subtitle">
            {isManager
              ? 'Assign company projects to Leads (Supervisors) and monitor enterprise delivery ownership.'
              : 'Allocate your assigned projects to team contributors. Only allocated projects are selectable.'}
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadAssignments}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openModal}
            disabled={!isManager && !projectsLoading && projects.length === 0}
          >
            <Plus size={16} />
            Assign Project
          </button>
        </div>
      </div>

      {/* Business Rule Banner */}
      <div className="info-banner">
        <ShieldCheck size={18} />
        <div>
          <strong>Role Governance:</strong>{' '}
          {isManager
            ? 'You can assign projects to both Leads (Supervisors) and Employees across all active projects.'
            : `You currently oversee ${projects.length} allocated project(s). Unallocated projects are strictly hidden.`}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-kpi-3">
        <StatCard
          label={isManager ? 'Supervisor Allocations' : 'My Allocated Projects'}
          value={isManager ? stats.supervisorAllocations : projects.length}
          icon={Briefcase}
          tone="blue"
          hint="Active ownership records"
        />
        <StatCard
          label="Team Assignments"
          value={stats.employeeAllocations}
          icon={Users}
          tone="green"
          hint="Active employee allocations"
        />
        <StatCard
          label={isManager ? 'Active Leads' : 'Available Employees'}
          value={isManager ? supervisors.length : assignableEmployees.length}
          icon={GitBranch}
          tone="purple"
          hint="Eligible for assignment"
        />
      </div>

      {/* Tabs (Manager only) */}
      {isManager && (
        <div className="assignment-tabs-row">
          <div className="tab-bar">
            <button
              type="button"
              className={`tab-btn ${managerTab === 'supervisor' ? 'active' : ''}`}
              onClick={() => {
                setManagerTab('supervisor');
                setPage(1);
              }}
            >
              Supervisor Allocations
              <span className="tab-count">{stats.supervisorTotal}</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${managerTab === 'team-readonly' ? 'active' : ''}`}
              onClick={() => {
                setManagerTab('team-readonly');
                setPage(1);
              }}
            >
              Employee Allocations
              <span className="tab-count">{stats.employeeTotal}</span>
            </button>
          </div>
          {managerTab === 'team-readonly' && (
            <span className="flex items-center gap-1 text-muted" style={{ fontSize: 12 }}>
              <Info size={14} /> Manage employee allocations directly
            </span>
          )}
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
              placeholder="Search project, lead, employee..."
            />
            <FilterDropdown
              value={projectFilter}
              onChange={(val) => {
                setProjectFilter(val);
                setPage(1);
              }}
              options={availableFilterProjects.map((p) => ({
                value: String(p.id),
                label: `${p.projectCode || p.id} — ${p.name}`,
              }))}
              allLabel="All Projects"
            />
            <FilterDropdown
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={['Active', 'Completed', 'Inactive']}
              allLabel="All Statuses"
            />
          </div>
          <span className="text-muted" style={{ fontSize: 12 }}>
            {totalCount} allocation(s)
          </span>
        </div>

        {apiError && (
          <div className="info-banner danger" role="alert" style={{ margin: '14px 18px 0' }}>
            <AlertCircle size={17} />
            <span style={{ flex: 1 }}>{apiError}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reloadAssignments}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div style={{ padding: 20 }}>
            <LoadingSkeleton variant="table" count={pageSize} />
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              data={displayedRows}
              rowClassName={(r) => (r.status === 'Inactive' ? 'row-inactive' : '')}
              emptyTitle="No assignments found"
              emptyDescription="Create a new project assignment using the action button above."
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

      {/* Create Assignment Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!submitting) {
            setModalOpen(false);
            setModalError('');
          }
        }}
        title="Assign Project"
        subtitle="Select a project and choose any employees (Leads or Employees) to assign."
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
              form="assignment-form"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Assigning...' : 'Confirm Assignment'}
            </button>
          </>
        }
      >
        <form id="assignment-form" onSubmit={handleSubmit} className="form-grid">
          {modalError && (
            <div className="info-banner danger form-col-full" role="alert">
              <AlertCircle size={16} />
              <span>{modalError}</span>
            </div>
          )}

          <FormSelect
            label={isManager ? 'Select Project' : 'Select Assigned Project'}
            name="projectId"
            value={form.projectId}
            onChange={(e) => {
              const selectedProj = projectMap[String(e.target.value)];
              setForm((prev) => ({
                ...prev,
                projectId: e.target.value,
                deadline: selectedProj?.endDate || prev.deadline,
              }));
            }}
            placeholder={projectsLoading ? 'Loading projects...' : 'Choose a project...'}
            options={(isManager ? activeProjects : projects).map((p) => ({
              value: String(p.id),
              label: `${p.projectCode || p.id} — ${p.name}`,
            }))}
            error={errors.projectId}
            required
            fullWidth
          />

          <div className="form-group form-col-full">
            <div className="asn-select-header">
              <label className="form-label" htmlFor="asn-assignee-search">
                Select Employees (All Roles)
                <span className="form-required">*</span>
                {selectedIds.length > 0 && (
                  <span className="asn-select-count">{selectedIds.length} selected</span>
                )}
              </label>
              <div className="asn-select-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleSelectAllFilteredPool}
                  disabled={filteredPool.length === 0 || allFilteredPoolSelected}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleClearPool}
                  disabled={selectedIds.length === 0}
                >
                  Clear
                </button>
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div className="asn-chips">
                {selectedIds.map((id) => {
                  const person = employeeMap[String(id)];
                  const label = person?.fullName || id;
                  const isExisting = alreadyAssignedIds.has(String(id));
                  return (
                    <span key={id} className="asn-chip">
                      <span>{label}</span>
                      {!isExisting && (
                        <button
                          type="button"
                          className="asn-chip-remove"
                          onClick={() => togglePoolId(id)}
                          aria-label={`Remove ${label}`}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="asn-box">
              <div className="asn-search">
                <Search size={14} className="text-muted" aria-hidden="true" />
                <input
                  id="asn-assignee-search"
                  type="text"
                  className="asn-search-input"
                  value={assigneeSearch}
                  onChange={(e) => setAssigneeSearch(e.target.value)}
                  placeholder="Search any employee by name, ID, role, department..."
                />
                {assigneeSearch && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon-sm"
                    onClick={() => setAssigneeSearch('')}
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="asn-list" role="group" aria-label="Assignable members list">
                {loadingProjectAssignees ? (
                  <div className="asn-empty">Checking existing project assignments...</div>
                ) : filteredPool.length === 0 ? (
                  <div className="asn-empty">No matching employees found.</div>
                ) : (
                  filteredPool.map((person) => {
                    const idStr = String(person.id);
                    const isExisting = alreadyAssignedIds.has(idStr);
                    const checked = selectedIds.includes(idStr);
                    const meta = [idStr, person.jobTitle || person.designation || person.department]
                      .filter(Boolean)
                      .join(' • ');
                    return (
                      <label
                        key={idStr}
                        className={`asn-option ${checked ? 'checked' : ''}`}
                        title={
                          isExisting
                            ? 'Already assigned to this project. Use the table action to deactivate.'
                            : undefined
                        }
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isExisting}
                          onChange={() => togglePoolId(idStr)}
                        />
                        <Avatar name={person.fullName || idStr} src={person.profileImage} size="xs" />
                        <span className="asn-option-body">
                          <span className="asn-option-name">{person.fullName || idStr}</span>
                          <span className="asn-option-meta">{meta}</span>
                        </span>
                        {isExisting && (
                          <StatusBadge status="Assigned" tone="success" showDot={false} />
                        )}
                        <StatusBadge
                          status={person._roleLabel}
                          tone={person._isLead ? 'purple' : 'info'}
                          showDot={false}
                        />
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {errors.employeeIds && <span className="form-error">{errors.employeeIds}</span>}
          </div>

          <DatePicker
            label="Assignment Date"
            name="assignmentDate"
            value={form.assignmentDate}
            onChange={(e) => setForm({ ...form, assignmentDate: e.target.value })}
            error={errors.assignmentDate}
            required
          />

          {isAssigningSupervisor && (
            <DatePicker
              label="Project Deadline"
              name="deadline"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              error={errors.deadline}
              required
            />
          )}

          <FormTextarea
            label="Additional Notes"
            name="notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Delivery expectations, handoff scope, or sprint milestones..."
            fullWidth
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmRow)}
        onClose={() => {
          if (!toggling) setConfirmRow(null);
        }}
        onConfirm={handleToggleConfirm}
        loading={toggling}
        tone={confirmRow?.status === 'Inactive' ? 'success' : 'danger'}
        title={confirmRow?.status === 'Inactive' ? 'Reactivate Assignment?' : 'Deactivate Assignment?'}
        message={`Toggle assignment ${confirmRow?.id} (${confirmRow?.projectCode || confirmRow?.projectId}) to ${
          confirmRow?.status === 'Inactive' ? 'Active' : 'Inactive'
        }?`}
        confirmLabel={confirmRow?.status === 'Inactive' ? 'Reactivate' : 'Deactivate'}
      />
    </div>
  );
}
