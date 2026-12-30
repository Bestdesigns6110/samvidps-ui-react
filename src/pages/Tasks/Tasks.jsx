import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Edit3,
  Eye,
  Kanban,
  List,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { listActivities } from '../../services/activityApi';
import { listEmployees } from '../../services/employeeApi';
import { listPackages } from '../../services/packageApi';
import { listProjects } from '../../services/projectApi';
import {
  createTaskApi,
  listTasks,
  reviewTaskApi,
  setTaskActiveApi,
  updateTaskApi,
} from '../../services/taskApi';
import {
  PROJECT_PRIORITIES,
  TASK_STATUS_COLORS,
  TASK_STATUSES,
} from '../../utils/constants';
import { formatDate, formatShortDate, isOverdue, todayIso } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { DataTable } from '../../components/Tables/DataTable';
import { SearchBar } from '../../components/Tables/SearchBar';
import { FilterDropdown } from '../../components/Tables/FilterDropdown';
import { Pagination } from '../../components/Tables/Pagination';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Avatar } from '../../components/Common/Avatar';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import { ConfirmDialog } from '../../components/Modals/ConfirmDialog';
import {
  DatePicker,
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/Forms/FormControls';
import './Tasks.css';

function getTodayDateStr() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function Tasks() {
  const todayStr = getTodayDateStr();
  const { currentUser, roleType } = useAuth();
  const isLead = roleType === 'lead';
  const isExec = roleType === 'ceo' || roleType === 'admin';

  const {
    projects,
    employees,
    getSupervisorProjects,
    getProjectEmployees,
  } = useData();
  const { toast } = useToast();

  const [tab, setTab] = useState('all'); // all | review
  const [viewMode, setViewMode] = useState('list'); // list | kanban
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('Active');
  const [sortConfig, setSortConfig] = useState({ key: 'dueDate', direction: 'asc' });
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // API list state
  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [apiStats, setApiStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [dragTaskId, setDragTaskId] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [confirmTask, setConfirmTask] = useState(null);
  const [detailTask, setDetailTask] = useState(null);
  const [reviewDialog, setReviewDialog] = useState(null); // { task, decision }
  const [reviewComment, setReviewComment] = useState('');
  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);

  const reloadTasks = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // API-backed data for cascading Project -> Package -> Activity -> Employee selection
  const [apiProjects, setApiProjects] = useState(null);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState('');

  const [apiEmployees, setApiEmployees] = useState([]);
  const [apiActivities, setApiActivities] = useState([]);

  const [projectPackages, setProjectPackages] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState('');

  // Load projects (scoped to Lead's assigned projects), employees, and activities from API
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadTaskLookups() {
      setProjectsLoading(true);
      setProjectsError('');
      try {
        const [projRes, empRes, actRes] = await Promise.all([
          listProjects(
            {
              supervisorId: isLead ? currentUser?.id : undefined,
              page: 1,
              pageSize: 1000,
              sortBy: 'name',
              sortOrder: 'asc',
            },
            { signal: controller.signal }
          ),
          listEmployees(
            { status: 'Active', page: 1, pageSize: 1000, sortBy: 'fullName', sortOrder: 'asc' },
            { signal: controller.signal }
          ).catch(() => ({ items: [] })),
          listActivities(
            { page: 1, pageSize: 1000, sortBy: 'name', sortOrder: 'asc' },
            { signal: controller.signal }
          ).catch(() => ({ items: [] })),
        ]);
        if (!active) return;
        setApiProjects(projRes.items || []);
        setApiEmployees(empRes.items || []);
        setApiActivities(actRes.items || []);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setProjectsError(err?.message || 'Failed to load assigned projects.');
      } finally {
        if (active) setProjectsLoading(false);
      }
    }

    loadTaskLookups();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isLead, currentUser?.id]);

  const allProjects = useMemo(() => {
    if (apiProjects !== null) return apiProjects;
    return isLead && currentUser ? getSupervisorProjects(currentUser.id) : projects;
  }, [apiProjects, isLead, currentUser, getSupervisorProjects, projects]);

  const allEmployees = useMemo(() => {
    const byId = new Map();
    employees.forEach((e) => {
      if (e?.id) byId.set(String(e.id), e);
    });
    apiEmployees.forEach((e) => {
      if (e?.id) byId.set(String(e.id), { ...(byId.get(String(e.id)) || {}), ...e });
    });
    return Array.from(byId.values());
  }, [employees, apiEmployees]);

  const employeeMap = useMemo(() => {
    const map = {};
    allEmployees.forEach((e) => {
      map[String(e.id)] = e;
    });
    return map;
  }, [allEmployees]);

  const activityMap = useMemo(() => {
    const map = {};
    apiActivities.forEach((a) => {
      if (a?.id !== undefined && a?.id !== '') {
        map[String(a.id)] = a;
      }
    });
    return map;
  }, [apiActivities]);

  const visibleProjects = allProjects;

  // Fetch tasks (employee activities) from backend API
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchTasks() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listTasks(
          {
            tab,
            search: debouncedSearch || undefined,
            projectId: projectFilter || undefined,
            assignedTo: employeeFilter || undefined,
            priority: priorityFilter || undefined,
            status: tab === 'review' ? 'Submitted for Review' : statusFilter || undefined,
            isActive:
              tab === 'review'
                ? 'true'
                : activeFilter === 'Active'
                  ? 'true'
                  : activeFilter === 'Inactive'
                    ? 'false'
                    : undefined,
            supervisorId: isLead ? currentUser?.id : undefined,
            sortBy: sortConfig.key,
            sortOrder: sortConfig.direction,
            page: viewMode === 'kanban' ? 1 : page,
            pageSize: viewMode === 'kanban' ? 1000 : pageSize,
          },
          { signal: controller.signal }
        );
        if (!active) return;
        setRows(result.items || []);
        setTotalCount(
          typeof result.total === 'number' ? result.total : (result.items || []).length
        );
        setApiStats(result.stats || null);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load employee activities.');
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchTasks();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    tab,
    viewMode,
    debouncedSearch,
    projectFilter,
    employeeFilter,
    priorityFilter,
    statusFilter,
    activeFilter,
    isLead,
    currentUser?.id,
    sortConfig.key,
    sortConfig.direction,
    page,
    pageSize,
    refreshKey,
  ]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    projectId: '',
    packageId: '',
    activityId: '',
    assignedTo: '',
    startDate: todayIso(),
    dueDate: '2027-01-15',
    priority: 'High',
    status: 'Pending',
    estimatedHours: 8,
    actualHours: 0,
    progress: 0,
  });

  // Load packages belonging to the selected project whenever modalOpen or form.projectId changes
  useEffect(() => {
    if (!modalOpen || !form.projectId) {
      setProjectPackages([]);
      setPackagesError('');
      setPackagesLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function loadPackagesForProject() {
      setPackagesLoading(true);
      setPackagesError('');
      try {
        const result = await listPackages(
          {
            projectId: form.projectId,
            page: 1,
            pageSize: 1000,
            sortBy: 'name',
            sortOrder: 'asc',
          },
          { signal: controller.signal }
        );
        if (!active) return;
        const items = (result.items || []).filter(
          (pkg) => !pkg.projectId || String(pkg.projectId) === String(form.projectId)
        );
        setProjectPackages(items);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setProjectPackages([]);
        setPackagesError(err?.message || 'Failed to load packages for this project.');
      } finally {
        if (active) setPackagesLoading(false);
      }
    }

    loadPackagesForProject();
    return () => {
      active = false;
      controller.abort();
    };
  }, [modalOpen, form.projectId]);

  const selectedPackage = useMemo(
    () => projectPackages.find((pkg) => String(pkg.id) === String(form.packageId)) || null,
    [projectPackages, form.packageId]
  );

  // Derive selectable activities from the selected package
  const packageActivityOptions = useMemo(() => {
    if (!selectedPackage) return [];
    const inlineMap = {};
    if (Array.isArray(selectedPackage.activities)) {
      selectedPackage.activities.forEach((a) => {
        if (a && typeof a === 'object') {
          const id = a.id ?? a.activity_id ?? a.activityId;
          const name = a.name ?? a.activity_name ?? a.activityName;
          if (id !== undefined && name) inlineMap[String(id)] = name;
        }
      });
    }
    const ids = Array.isArray(selectedPackage.activityIds)
      ? selectedPackage.activityIds.map(String)
      : Object.keys(inlineMap);

    return ids.map((id) => ({
      value: id,
      label: inlineMap[id] || activityMap[id]?.name || id,
    }));
  }, [selectedPackage, activityMap]);

  // Helper to resolve employees assigned to a specific project
  const getAssignedEmployeesForProject = (projectId) => {
    if (!projectId) return [];
    const proj = visibleProjects.find((p) => String(p.id) === String(projectId));
    if (proj) {
      if (Array.isArray(proj.teamMembers) && proj.teamMembers.length > 0) {
        return proj.teamMembers
          .filter((m) => m && m.id && String(m.roleType || '').toLowerCase() !== 'lead')
          .map((m) => ({
            ...employeeMap[String(m.id)],
            ...m,
            id: String(m.id),
            fullName: m.fullName || m.name || employeeMap[String(m.id)]?.fullName || String(m.id),
          }));
      }
      if (Array.isArray(proj.assignedTo) && proj.assignedTo.length > 0) {
        const members = proj.assignedTo
          .map((id) => employeeMap[String(id)])
          .filter((e) => e && String(e.roleType || '').toLowerCase() !== 'lead');
        if (members.length > 0) return members;
      }
    }
    return getProjectEmployees(projectId);
  };

  const teamEmployees = useMemo(() => {
    if (isExec) return allEmployees.filter((e) => e.roleType === 'employee');
    const map = new Map();
    visibleProjects.forEach((p) => {
      getAssignedEmployeesForProject(p.id).forEach((e) => map.set(String(e.id), e));
    });
    return [...map.values()];
  }, [isExec, allEmployees, visibleProjects, employeeMap, getProjectEmployees]);

  const formAssignableEmployees = useMemo(() => {
    if (!form.projectId) return [];
    return getAssignedEmployeesForProject(form.projectId);
  }, [form.projectId, visibleProjects, employeeMap, getProjectEmployees]);

  const stats = useMemo(() => {
    if (apiStats) {
      return {
        total: Number(apiStats.total ?? 0),
        inProgress: Number(apiStats.inProgress ?? apiStats.in_progress ?? 0),
        submitted: Number(apiStats.submitted ?? apiStats.submittedForReview ?? apiStats.submitted_for_review ?? 0),
        completed: Number(apiStats.completed ?? 0),
      };
    }
    const active = rows.filter((t) => t.isActive !== false);
    return {
      total: active.length,
      inProgress: active.filter((t) => t.status === 'In Progress').length,
      submitted: active.filter((t) => t.status === 'Submitted for Review').length,
      completed: active.filter((t) => t.status === 'Completed').length,
    };
  }, [apiStats, rows]);

  const paginatedTasks = useMemo(() => {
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
  };

  const openCreateModal = (defaultStatus = 'Pending') => {
    const today = getTodayDateStr();
    const firstProj = visibleProjects[0];
    const firstEmp = firstProj ? getAssignedEmployeesForProject(firstProj.id)[0] : null;
    setEditingTask(null);
    setForm({
      title: '',
      description: '',
      projectId: firstProj ? String(firstProj.id) : '',
      packageId: '',
      activityId: '',
      assignedTo: firstEmp ? String(firstEmp.id) : '',
      startDate: today,
      dueDate: today,
      priority: 'High',
      status: defaultStatus,
      estimatedHours: 8,
      actualHours: 0,
      progress: defaultStatus === 'Completed' ? 100 : defaultStatus === 'In Progress' ? 35 : 0,
    });
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description,
      projectId: String(task.projectId || ''),
      packageId: task.packageId ? String(task.packageId) : '',
      activityId: task.activityId ? String(task.activityId) : '',
      assignedTo: String(task.assignedTo || ''),
      startDate: task.startDate,
      dueDate: task.dueDate,
      priority: task.priority,
      status: task.status,
      estimatedHours: task.estimatedHours ?? 8,
      actualHours: task.actualHours ?? 0,
      progress: task.progress,
    });
    setErrors({});
    setModalError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.description.trim()) nextErrors.description = 'Activity description is required.';
    if (!form.projectId) nextErrors.projectId = 'Select a project.';
    if (projectPackages.length > 0 && !form.packageId) {
      nextErrors.packageId = 'Select a package.';
    }
    if (packageActivityOptions.length > 0 && !form.activityId) {
      nextErrors.activityId = 'Select an activity.';
    }
    if (!form.assignedTo) nextErrors.assignedTo = 'Assign an employee.';
    if (!form.startDate) nextErrors.startDate = 'Start date is required.';
    if (!form.dueDate) nextErrors.dueDate = 'Due date is required.';
    if (!editingTask) {
      const today = getTodayDateStr();
      if (form.startDate && form.startDate < today) {
        nextErrors.startDate = 'Start date must be today or a future date.';
      }
      if (form.dueDate && form.dueDate < today) {
        nextErrors.dueDate = 'Due date must be today or a future date.';
      }
    }
    if (form.startDate && form.dueDate && form.dueDate < form.startDate) {
      nextErrors.dueDate = 'Due date must be on or after start date.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const selectedActivityLabel =
      packageActivityOptions.find((a) => a.value === String(form.activityId))?.label || '';

    const payload = {
      title: selectedActivityLabel || editingTask?.title || form.description.trim().slice(0, 80),
      description: form.description.trim(),
      projectId: form.projectId,
      packageId: form.packageId || null,
      packageName: selectedPackage?.name || '',
      activityId: form.activityId || null,
      activityName: selectedActivityLabel,
      assignedTo: form.assignedTo,
      startDate: form.startDate,
      dueDate: form.dueDate,
      priority: form.priority || 'High',
      status: editingTask ? form.status : 'Pending',
      progress: editingTask ? Number(form.progress ?? 0) : 0,
      estimatedHours: Number(form.estimatedHours ?? 0),
      actualHours: Number(form.actualHours ?? 0),
    };

    setSubmitting(true);
    setModalError('');
    try {
      if (editingTask) {
        const updated = await updateTaskApi(editingTask.id, payload);
        toast.success(`Updated activity ${updated.taskCode || updated.id}.`);
      } else {
        const created = await createTaskApi(payload);
        toast.success(
          `Assigned activity ${created.taskCode || created.id}${created.title ? ` — ${created.title}` : ''}.`
        );
      }
      setModalOpen(false);
      reloadTasks();
    } catch (err) {
      setModalError(err?.message || 'Failed to save activity.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusChange = async (taskId, newStatus) => {
    try {
      await updateTaskApi(taskId, { status: newStatus });
      toast.success(`Moved ${taskId} to ${newStatus}.`);
      reloadTasks();
    } catch (err) {
      toast.error(err?.message || 'Failed to update activity status.');
    }
  };

  const handleReviewConfirm = async () => {
    if (!reviewDialog) return;
    setReviewSubmitting(true);
    try {
      await reviewTaskApi(reviewDialog.task.id, {
        decision: reviewDialog.decision,
        comment: reviewComment.trim(),
      });
      const label = reviewDialog.task.taskCode || reviewDialog.task.id;
      toast.success(
        reviewDialog.decision === 'Approved'
          ? `Approved ${label} and marked Completed.`
          : `Returned ${label} for correction.`
      );
      setReviewDialog(null);
      setReviewComment('');
      reloadTasks();
    } catch (err) {
      toast.error(err?.message || 'Failed to submit review decision.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleToggleConfirm = async () => {
    if (!confirmTask) return;
    const nextIsActive = confirmTask.isActive === false;
    const nextLabel = nextIsActive ? 'Active' : 'Inactive';
    setToggling(true);
    try {
      await setTaskActiveApi(confirmTask.id, nextIsActive);
      toast.success(`Activity ${confirmTask.taskCode || confirmTask.id} marked as ${nextLabel}.`);
      setConfirmTask(null);
      reloadTasks();
    } catch (err) {
      toast.error(err?.message || 'Failed to update activity state.');
    } finally {
      setToggling(false);
    }
  };

  const onDragStart = (e, taskId) => {
    setDragTaskId(taskId);
    e.dataTransfer.setData('text/plain', String(taskId));
    e.dataTransfer.effectAllowed = 'move';
  };

  const onDropOnColumn = (e, targetStatus) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || dragTaskId;
    setDragOverStatus(null);
    setDragTaskId(null);
    if (!id) return;
    const task = rows.find((t) => String(t.id) === String(id));
    if (task && task.status !== targetStatus) {
      handleQuickStatusChange(task.id, targetStatus);
    }
  };

  const columns = [
    {
      key: 'id',
      label: 'Task ID',
      sortable: true,
      render: (row) => <span className="mono-id">{row.taskCode || row.id}</span>,
    },
    {
      key: 'title',
      label: 'Task Title',
      sortable: true,
      render: (row) => (
        <div style={{ maxWidth: 260, cursor: 'pointer' }} onClick={() => setDetailTask(row)}>
          <div className="font-semibold flex items-center gap-2 flex-wrap">
            <span>{row.title}</span>
            {isOverdue(row.dueDate, row.status) && <span className="overdue-chip">Overdue</span>}
          </div>
          <div className="person-cell-sub truncate">{row.description}</div>
        </div>
      ),
    },
    {
      key: 'projectId',
      label: 'Project',
      sortable: true,
      render: (row) => {
        const proj =
          visibleProjects.find((p) => String(p.id) === String(row.projectId)) ||
          projects.find((p) => String(p.id) === String(row.projectId));
        return (
          <div>
            <span className="mono-id">{row.projectCode || proj?.projectCode || row.projectId}</span>
            <div className="person-cell-sub truncate" style={{ maxWidth: 160 }}>
              {row.projectName || proj?.name}
            </div>
            {(row.packageName || row.activityName) && (
              <div className="person-cell-sub truncate" style={{ maxWidth: 160 }}>
                {[row.packageName, row.activityName].filter(Boolean).join(' • ')}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'assignedTo',
      label: 'Assigned Employee',
      render: (row) => {
        const emp = employeeMap[String(row.assignedTo)];
        const name = row.assignedToName || emp?.fullName;
        const image = row.assignedToImage || emp?.profileImage;
        return name ? (
          <div className="person-cell">
            <Avatar name={name} src={image} size="xs" />
            <span style={{ fontSize: 13, fontWeight: 500 }}>{name}</span>
          </div>
        ) : (
          row.assignedTo
        );
      },
    },
    {
      key: 'hours',
      label: 'Hours (Act / Est)',
      render: (row) => (
        <span className="tabular-nums font-semibold" style={{ fontSize: 12.5 }}>
          {row.actualHours ?? 0}h / {row.estimatedHours ?? 0}h
        </span>
      ),
    },
    {
      key: 'dueDate',
      label: 'Due Date',
      sortable: true,
      render: (row) => (
        <span className={isOverdue(row.dueDate, row.status) ? 'text-danger font-semibold' : ''}>
          {formatDate(row.dueDate)}
        </span>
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
            title="View task details & review history"
            onClick={() => setDetailTask(row)}
          >
            <Eye size={16} />
          </button>
          {isLead && row.status === 'Submitted for Review' && (
            <>
              <button
                type="button"
                className="action-btn success"
                title="Approve & complete"
                onClick={() => {
                  setReviewComment('');
                  setReviewDialog({ task: row, decision: 'Approved' });
                }}
              >
                <Check size={16} />
              </button>
              <button
                type="button"
                className="action-btn danger"
                title="Return for correction"
                onClick={() => {
                  setReviewComment('');
                  setReviewDialog({ task: row, decision: 'Returned' });
                }}
              >
                <RotateCcw size={15} />
              </button>
            </>
          )}
          {isLead && (
            <>
              <button
                type="button"
                className="action-btn primary"
                title="Edit task"
                onClick={() => openEditModal(row)}
              >
                <Edit3 size={16} />
              </button>
              <button
                type="button"
                className={`action-btn ${row.isActive !== false ? 'danger' : 'success'}`}
                title={row.isActive !== false ? 'Inactivate task' : 'Reactivate task'}
                onClick={() => setConfirmTask(row)}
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
          <h1 className="page-title">Employee Activities</h1>
          <p className="page-subtitle">
            {isLead
              ? 'Assign tasks, track estimated vs. actual hours, and approve or return submitted deliverables.'
              : 'Company-wide visibility across project tasks, hours logged, and Lead review history.'}
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadTasks}
            disabled={loading}
            title="Refresh activities"
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <div className="view-toggle" role="tablist" aria-label="Task view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <List size={15} />
              List
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'kanban'}
              className={`view-toggle-btn ${viewMode === 'kanban' ? 'active' : ''}`}
              onClick={() => {
                setTab('all');
                setViewMode('kanban');
              }}
            >
              <Kanban size={15} />
              Kanban
            </button>
          </div>
          {isLead && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openCreateModal('Pending')}
              disabled={visibleProjects.length === 0}
            >
              <Plus size={16} />
              Assign Activity
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid-kpi-4">
        <StatCard label="Total Active Tasks" value={stats.total} icon={CheckSquare} tone="blue" hint="In current scope" />
        <StatCard label="In Progress" value={stats.inProgress} icon={Clock} tone="sky" hint="Actively worked" />
        <StatCard label="Submitted for Review" value={stats.submitted} icon={Send} tone="amber" hint="Pending Lead check" onClick={() => { setViewMode('list'); setTab('review'); setPage(1); }} />
        <StatCard label="Completed Tasks" value={stats.completed} icon={CheckCircle2} tone="green" hint="Approved deliverables" />
      </div>

      {/* Tabs: All Tasks / Lead Review Queue */}
      <div className="tab-bar">
        <button
          type="button"
          className={`tab-btn ${tab === 'all' ? 'active' : ''}`}
          onClick={() => {
            setTab('all');
            setPage(1);
          }}
        >
          All Tasks
          <span className="tab-count">{stats.total}</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'review' ? 'active' : ''}`}
          onClick={() => {
            setViewMode('list');
            setTab('review');
            setPage(1);
          }}
        >
          Lead Review Queue
          <span className="tab-count">{stats.submitted}</span>
        </button>
      </div>

      {apiError && (
        <div
          className="panel"
          style={{
            padding: '12px 16px',
            borderColor: 'rgba(239, 68, 68, 0.35)',
            background: '#fef2f2',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div className="flex items-center gap-2" style={{ color: '#b91c1c', fontSize: 13.5 }}>
            <AlertCircle size={16} />
            <span>{apiError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reloadTasks}>
            Retry
          </button>
        </div>
      )}

      {/* Filters + List */}
      <div className="panel">
        <div className="module-toolbar" style={{ borderBottom: viewMode === 'list' ? undefined : 'none' }}>
          <div className="toolbar-filters">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search task ID, title, employee..."
            />
            <FilterDropdown
              value={projectFilter}
              onChange={(val) => {
                setProjectFilter(val);
                setPage(1);
              }}
              options={visibleProjects.map((p) => ({ value: p.id, label: p.id }))}
              allLabel="All Projects"
            />
            <FilterDropdown
              value={employeeFilter}
              onChange={(val) => {
                setEmployeeFilter(val);
                setPage(1);
              }}
              options={teamEmployees.map((e) => ({ value: e.id, label: e.fullName }))}
              allLabel="All Employees"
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
            {tab === 'all' && (
              <>
                <FilterDropdown
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                  options={TASK_STATUSES}
                  allLabel="All Statuses"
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
              </>
            )}
          </div>
        </div>

        {viewMode === 'list' && (
          <>
            {loading ? (
              <div style={{ padding: 16 }}>
                <LoadingSkeleton variant="table" count={pageSize} />
              </div>
            ) : (
              <>
                <DataTable
                  columns={columns}
                  data={paginatedTasks}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  rowClassName={(r) =>
                    r.isActive === false
                      ? 'row-inactive'
                      : isOverdue(r.dueDate, r.status)
                        ? 'row-overdue'
                        : ''
                  }
                  emptyTitle={tab === 'review' ? 'No tasks awaiting review' : 'No tasks found'}
                  emptyDescription={
                    tab === 'review'
                      ? 'All submitted deliverables have been reviewed.'
                      : 'Adjust filters or create a new task.'
                  }
                />
                <Pagination
                  currentPage={page}
                  totalItems={totalCount}
                  pageSize={pageSize}
                  onPageChange={setPage}
                />
              </>
            )}
          </>
        )}
      </div>

      {/* Kanban Board (exact 5 required statuses + color dots) */}
      {viewMode === 'kanban' && (
        <div className="kanban-board">
          {TASK_STATUSES.map((colStatus) => {
            const colTasks = rows.filter((t) => t.status === colStatus);
            const isOver = dragOverStatus === colStatus;
            return (
              <div
                key={colStatus}
                className={`kanban-col ${isOver ? 'drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStatus(colStatus);
                }}
                onDragLeave={() => setDragOverStatus(null)}
                onDrop={(e) => onDropOnColumn(e, colStatus)}
              >
                <div className="kanban-col-head">
                  <span className="kanban-col-title">
                    <span
                      className="kanban-dot"
                      style={{ background: TASK_STATUS_COLORS[colStatus] }}
                    />
                    {colStatus}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="kanban-col-count">{colTasks.length}</span>
                    {isLead && (
                      <button
                        type="button"
                        className="action-btn primary"
                        style={{ width: 24, height: 24 }}
                        title={`Add task to ${colStatus}`}
                        onClick={() => openCreateModal(colStatus)}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="kanban-col-body">
                  {colTasks.length === 0 ? (
                    <div className="kanban-empty">Drop tasks here</div>
                  ) : (
                    colTasks.map((task) => {
                      const emp = employeeMap[String(task.assignedTo)];
                      const empName = task.assignedToName || emp?.fullName || task.assignedTo;
                      const empImg = task.assignedToImage || emp?.profileImage;
                      const overdue = isOverdue(task.dueDate, task.status);
                      return (
                        <div
                          key={task.id}
                          className={`kanban-card ${overdue ? 'overdue' : ''} ${task.isActive === false ? 'inactive' : ''
                            }`}
                          draggable={isLead}
                          onDragStart={(e) => isLead && onDragStart(e, task.id)}
                          onDragEnd={() => {
                            setDragTaskId(null);
                            setDragOverStatus(null);
                          }}
                          onClick={() => setDetailTask(task)}
                        >
                          <div className="kanban-card-top">
                            <span className="mono-id">{task.taskCode || task.id}</span>
                            <StatusBadge status={task.priority} showDot={false} />
                          </div>
                          <div className="kanban-card-title">{task.title}</div>
                          <div className="kanban-card-meta">
                            <span>
                              {task.actualHours ?? 0}h / {task.estimatedHours ?? 0}h
                            </span>
                            <span className={`flex items-center gap-1 ${overdue ? 'text-danger font-semibold' : ''}`}>
                              <Calendar size={12} />
                              {formatShortDate(task.dueDate)}
                            </span>
                          </div>
                          <ProgressBar value={task.progress} size="sm" />
                          <div
                            className="kanban-card-footer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Avatar name={empName} src={empImg} size="xs" />
                            {isLead && (
                              <select
                                className="kanban-status-mini"
                                aria-label={`Change status for ${task.taskCode || task.id}`}
                                value={task.status}
                                onChange={(e) => handleQuickStatusChange(task.id, e.target.value)}
                              >
                                {TASK_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Details & Review History Modal */}
      <Modal
        isOpen={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask ? `${detailTask.taskCode || detailTask.id} — ${detailTask.title}` : ''}
        subtitle={
          detailTask
            ? detailTask.projectName ||
              visibleProjects.find((p) => String(p.id) === String(detailTask.projectId))?.name ||
              projects.find((p) => String(p.id) === String(detailTask.projectId))?.name ||
              detailTask.projectId
            : ''
        }
        size="lg"
        footer={
          <>
            {isLead && detailTask?.status === 'Submitted for Review' && (
              <>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={() => {
                    const target = detailTask;
                    setDetailTask(null);
                    setReviewComment('');
                    setReviewDialog({ task: target, decision: 'Returned' });
                  }}
                >
                  <RotateCcw size={15} />
                  Return for Correction
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  onClick={() => {
                    const target = detailTask;
                    setDetailTask(null);
                    setReviewComment('');
                    setReviewDialog({ task: target, decision: 'Approved' });
                  }}
                >
                  <Check size={15} />
                  Approve Task
                </button>
              </>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setDetailTask(null)}>
              Close
            </button>
          </>
        }
      >
        {detailTask && (
          <div className="flex-col gap-5">
            <p style={{ fontSize: 14, color: '#334155', lineHeight: 1.65 }}>
              {detailTask.description}
            </p>
            <div className="meta-grid">
              <div className="meta-item">
                <span className="meta-label">Assigned Employee</span>
                <span className="meta-value">
                  {detailTask.assignedToName ||
                    employeeMap[String(detailTask.assignedTo)]?.fullName ||
                    detailTask.assignedTo}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Status</span>
                <StatusBadge status={detailTask.status} />
              </div>
              {detailTask.packageName && (
                <div className="meta-item">
                  <span className="meta-label">Package</span>
                  <span className="meta-value">{detailTask.packageName}</span>
                </div>
              )}
              {detailTask.activityName && (
                <div className="meta-item">
                  <span className="meta-label">Activity</span>
                  <span className="meta-value">{detailTask.activityName}</span>
                </div>
              )}
              <div className="meta-item">
                <span className="meta-label">Timeline</span>
                <span className="meta-value">
                  {formatDate(detailTask.startDate)} → {formatDate(detailTask.dueDate)}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Working Hours (Actual / Estimated)</span>
                <span className="meta-value tabular-nums font-bold">
                  {detailTask.actualHours ?? 0} hrs / {detailTask.estimatedHours ?? 0} hrs
                </span>
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: 13.5, marginBottom: 8 }}>Work Log Entries</h4>
              {(detailTask.workLogs || []).length === 0 ? (
                <p className="text-muted" style={{ fontSize: 12.5 }}>
                  No work log entries recorded yet.
                </p>
              ) : (
                <div className="flex-col gap-2">
                  {detailTask.workLogs.map((wl) => (
                    <div key={wl.id} className="deadline-item">
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{wl.description}</div>
                        <div className="person-cell-sub">{formatDate(wl.date)}</div>
                      </div>
                      <span className="mono-id">{wl.hours}h</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 style={{ fontSize: 13.5, marginBottom: 8 }}>Review Comments &amp; History</h4>
              {(detailTask.reviewHistory || []).length === 0 ? (
                <p className="text-muted" style={{ fontSize: 12.5 }}>
                  No Lead review actions recorded yet.
                </p>
              ) : (
                <div className="flex-col gap-2">
                  {detailTask.reviewHistory.map((rev) => (
                    <div key={rev.id} className="deadline-item">
                      <div>
                        <div className="flex items-center gap-2">
                          <StatusBadge
                            status={rev.action}
                            tone={
                              rev.action === 'Approved'
                                ? 'success'
                                : rev.action === 'Returned'
                                  ? 'orange'
                                  : 'primary'
                            }
                            showDot={false}
                          />
                          <span className="person-cell-sub">{formatDate(rev.date)}</span>
                        </div>
                        <div style={{ fontSize: 13, marginTop: 4 }}>{rev.comment}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Task Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={submitting ? () => {} : () => setModalOpen(false)}
        title={
          editingTask
            ? `Edit Activity — ${editingTask.taskCode || editingTask.id}`
            : 'Assign the Activity'
        }
        subtitle="Include estimated working hours and clear deliverable scope."
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setModalOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" form="task-form" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? 'Saving...'
                : editingTask
                  ? 'Save Changes'
                  : 'Assign Activity'}
            </button>
          </>
        }
      >
        <form id="task-form" onSubmit={handleSubmit} className="form-grid">
          {modalError && (
            <div
              className="form-full-width"
              style={{
                gridColumn: '1 / -1',
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid rgba(239, 68, 68, 0.35)',
                background: '#fef2f2',
                color: '#b91c1c',
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={15} />
              <span>{modalError}</span>
            </div>
          )}
          <FormInput
            label="Task ID (Auto Generated)"
            name="taskId"
            value={editingTask ? editingTask.taskCode || editingTask.id : 'Auto-generated'}
            readOnly
            disabled
          />
          <FormSelect
            label="Project"
            name="projectId"
            value={form.projectId}
            placeholder={projectsLoading ? 'Loading assigned projects...' : 'Select a project'}
            hint={projectsError || undefined}
            onChange={(e) => {
              const projId = e.target.value;
              const projTeam = getAssignedEmployeesForProject(projId);
              setForm((prev) => ({
                ...prev,
                projectId: projId,
                packageId: '',
                activityId: '',
                assignedTo: projTeam[0] ? String(projTeam[0].id) : '',
              }));
            }}
            options={visibleProjects.map((p) => ({ value: String(p.id), label: `${p.projectCode} — ${p.name}` }))}
            error={errors.projectId}
            required
          />
          <FormSelect
            label="Package"
            name="packageId"
            value={form.packageId}
            placeholder={
              !form.projectId
                ? 'Select a project first'
                : packagesLoading
                  ? 'Loading packages...'
                  : projectPackages.length === 0
                    ? 'No packages for this project'
                    : 'Select a package'
            }
            hint={packagesError || undefined}
            disabled={!form.projectId || packagesLoading || projectPackages.length === 0}
            onChange={(e) => {
              const nextPackageId = e.target.value;
              setForm((prev) => ({
                ...prev,
                packageId: nextPackageId,
                activityId: '',
              }));
            }}
            options={projectPackages.map((pkg) => ({
              value: String(pkg.id),
              label: pkg.name,
            }))}
            error={errors.packageId}
            required={projectPackages.length > 0}
          />
          <FormSelect
            label="Activity"
            name="activityId"
            value={form.activityId}
            placeholder={
              !form.packageId
                ? 'Select a package first'
                : packageActivityOptions.length === 0
                  ? 'No activities in this package'
                  : 'Select an activity'
            }
            disabled={!form.packageId || packageActivityOptions.length === 0}
            onChange={(e) => setForm({ ...form, activityId: e.target.value })}
            options={packageActivityOptions}
            error={errors.activityId}
            required={packageActivityOptions.length > 0}
          />
          <FormSelect
            label="Assign Employee"
            name="assignedTo"
            value={form.assignedTo}
            placeholder={
              !form.projectId
                ? 'Select a project first'
                : formAssignableEmployees.length === 0
                  ? 'No employees assigned to this project'
                  : 'Select an employee'
            }
            disabled={!form.projectId || formAssignableEmployees.length === 0}
            onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
            options={formAssignableEmployees.map((emp) => ({
              value: String(emp.id),
              label: `${emp.fullName} (${emp.id})`,
            }))}
            error={errors.assignedTo}
            required
          />
          <FormTextarea
            label="Activity Description"
            name="description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe acceptance criteria and deliverables..."
            error={errors.description}
            required
            fullWidth
          />
          <DatePicker
            label="Start Date"
            name="startDate"
            value={form.startDate}
            min={editingTask ? undefined : todayStr}
            onChange={(e) => {
              const nextStart = e.target.value;
              setForm((prev) => ({
                ...prev,
                startDate: nextStart,
                dueDate:
                  prev.dueDate && nextStart && prev.dueDate < nextStart
                    ? nextStart
                    : prev.dueDate,
              }));
              setErrors((prev) => ({ ...prev, startDate: undefined }));
            }}
            error={errors.startDate}
            required
          />
          <DatePicker
            label="Due Date"
            name="dueDate"
            value={form.dueDate}
            min={
              editingTask
                ? form.startDate || undefined
                : form.startDate && form.startDate > todayStr
                  ? form.startDate
                  : todayStr
            }
            onChange={(e) => {
              setForm({ ...form, dueDate: e.target.value });
              setErrors((prev) => ({ ...prev, dueDate: undefined }));
            }}
            error={errors.dueDate}
            required
          />
          <FormInput
            label="Estimated Hours"
            name="estimatedHours"
            type="number"
            min="1"
            step="0.5"
            value={form.estimatedHours}
            onChange={(e) => setForm({ ...form, estimatedHours: Number(e.target.value) })}
          />
          <FormInput
            label="Actual Working Hours"
            name="actualHours"
            type="number"
            min="0"
            step="0.5"
            value={form.actualHours}
            onChange={(e) => setForm({ ...form, actualHours: Number(e.target.value) })}
          />
        </form>
      </Modal>

      {/* Lead Approve / Return for Correction Dialog */}
      <ConfirmDialog
        isOpen={Boolean(reviewDialog)}
        onClose={() => setReviewDialog(null)}
        onConfirm={handleReviewConfirm}
        loading={reviewSubmitting}
        tone={reviewDialog?.decision === 'Approved' ? 'success' : 'warning'}
        title={
          reviewDialog?.decision === 'Approved'
            ? 'Approve Submitted Task?'
            : 'Return Task for Correction?'
        }
        message={
          reviewDialog
            ? reviewDialog.decision === 'Approved'
              ? `Approve "${reviewDialog.task.title}" (${reviewDialog.task.taskCode || reviewDialog.task.id}) and mark it Completed?`
              : `Return "${reviewDialog.task.title}" (${reviewDialog.task.taskCode || reviewDialog.task.id}) to In Progress with feedback for the employee?`
            : ''
        }
        confirmLabel={
          reviewDialog?.decision === 'Approved' ? 'Approve & Complete' : 'Return for Correction'
        }
      >
        <div className="w-full" style={{ marginTop: 4 }}>
          <FormTextarea
            label="Review Comment"
            name="reviewComment"
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder={
              reviewDialog?.decision === 'Approved'
                ? 'Optional sign-off note...'
                : 'Explain what needs correction before resubmission...'
            }
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={Boolean(confirmTask)}
        onClose={() => setConfirmTask(null)}
        onConfirm={handleToggleConfirm}
        loading={toggling}
        tone={confirmTask?.isActive !== false ? 'danger' : 'success'}
        title={confirmTask?.isActive !== false ? 'Inactivate Task?' : 'Reactivate Task?'}
        message={`Mark "${confirmTask?.title}" (${confirmTask?.taskCode || confirmTask?.id}) as ${confirmTask?.isActive !== false ? 'Inactive' : 'Active'
          }?`}
        confirmLabel={confirmTask?.isActive !== false ? 'Inactivate' : 'Reactivate'}
      />
    </div>
  );
}
