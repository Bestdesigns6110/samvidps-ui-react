import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Briefcase,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  CheckSquare,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { listTasks } from '../../services/taskApi';
import { formatDate } from '../../utils/formatters';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { ProgressBar } from '../../components/Common/ProgressBar';
import { EmptyState } from '../../components/Common/EmptyState';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';

function getTodayDateStr() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function EmployeeDashboard() {
  const { currentUser } = useAuth();
  const { leaves } = useData();
  const navigate = useNavigate();

  const todayStr = getTodayDateStr();

  const [myTasks, setMyTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const reloadTasks = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!currentUser?.id) {
      setMyTasks([]);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function loadMyTasks() {
      setLoading(true);
      setApiError('');
      try {
        const result = await listTasks(
          {
            assignedTo: currentUser.id,
            isActive: 'true',
            page: 1,
            pageSize: 1000,
            sortBy: 'dueDate',
            sortOrder: 'asc',
          },
          { signal: controller.signal }
        );
        if (!active) return;
        const items = (result.items || []).filter(
          (t) =>
            t.isActive !== false &&
            String(t.assignedTo || '') === String(currentUser.id)
        );
        setMyTasks(items);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load assigned projects and tasks.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadMyTasks();
    return () => {
      active = false;
      controller.abort();
    };
  }, [currentUser?.id, refreshKey]);

  const myLeaves = useMemo(
    () => leaves.filter((l) => currentUser && String(l.employeeId) === String(currentUser.id)),
    [leaves, currentUser]
  );

  // Today's assigned tasks: assigned/created today, starting today, or due today
  const todayAssignedTasks = useMemo(
    () =>
      myTasks.filter((t) => {
        const createdDate = String(t.createdAt || '').split('T')[0];
        const startDate = String(t.startDate || '').split('T')[0];
        const dueDate = String(t.dueDate || '').split('T')[0];
        return (
          createdDate === todayStr ||
          startDate === todayStr ||
          dueDate === todayStr
        );
      }),
    [myTasks, todayStr]
  );

  // Pending & In Progress tasks
  const activeWorkTasks = useMemo(
    () =>
      myTasks
        .filter((t) => t.status === 'Pending' || t.status === 'In Progress')
        .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || ''))),
    [myTasks]
  );

  // Distinct projects currently assigned via active tasks
  const assignedProjects = useMemo(() => {
    const map = new Map();
    myTasks.forEach((t) => {
      const key = String(t.projectId || t.projectCode || '');
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          code: t.projectCode || key,
          name: t.projectName || key,
        });
      }
    });
    return Array.from(map.values());
  }, [myTasks]);

  const renderTaskRow = (t) => (
    <div
      key={t.id}
      className="deadline-item"
      style={{ cursor: 'pointer', alignItems: 'flex-start', gap: 12 }}
      onClick={() => navigate('/my-tasks')}
    >
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="font-semibold truncate" style={{ fontSize: 13.5 }}>
          {t.activityName || t.title}
        </div>
        <div className="person-cell-sub truncate">
          {[t.projectCode || t.projectId, t.projectName, t.packageName]
            .filter(Boolean)
            .join(' • ')}
        </div>
        <div className="person-cell-sub" style={{ marginTop: 2 }}>
          Start {formatDate(t.startDate)} • Due {formatDate(t.dueDate)}
        </div>
        <div style={{ marginTop: 6 }}>
          <ProgressBar value={t.progress ?? 0} size="sm" />
        </div>
      </div>
      <StatusBadge status={t.status} />
    </div>
  );

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="dash-welcome">
        <div className="dash-welcome-copy">
          <h1>Welcome, {currentUser?.fullName?.split(' ')[0]}</h1>
          <p>
            Here are your assigned projects and tasks for {formatDate(todayStr)}.
          </p>
        </div>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={reloadTasks}
            disabled={loading}
            title="Refresh dashboard"
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/timesheet')}>
            <CalendarDays size={16} />
            Timesheet
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/leaves?action=apply')}
          >
            <CalendarPlus size={16} />
            Apply Leave
          </button>
        </div>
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

      {/* Today's Assigned & Pending / In Progress Tasks */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Today&apos;s Assigned Tasks</h3>
              <p className="panel-subtitle">
                Activities assigned, starting, or due today
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/my-tasks')}>
              View all
            </button>
          </div>
          <div className="panel-body">
            {loading ? (
              <LoadingSkeleton variant="card" count={3} />
            ) : todayAssignedTasks.length === 0 ? (
              <EmptyState
                icon={CheckSquare}
                title="No tasks scheduled for today"
                description="Tasks assigned, starting, or due today will appear here."
              />
            ) : (
              <div className="deadline-list">
                {todayAssignedTasks.slice(0, 6).map(renderTaskRow)}
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Pending &amp; In Progress Tasks</h3>
              <p className="panel-subtitle">Open tasks sorted by nearest due date</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/my-tasks')}>
              Open tasks
            </button>
          </div>
          <div className="panel-body">
            {loading ? (
              <LoadingSkeleton variant="card" count={3} />
            ) : activeWorkTasks.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="All caught up"
                description="You have no pending or in-progress tasks."
              />
            ) : (
              <div className="deadline-list">
                {activeWorkTasks.slice(0, 6).map(renderTaskRow)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Assigned Projects + Leave Status */}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">My Assigned Projects</h3>
              <p className="panel-subtitle">Projects currently assigned to you</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/my-tasks')}>
              View all
            </button>
          </div>
          <div className="panel-body">
            {loading ? (
              <LoadingSkeleton variant="card" count={2} />
            ) : assignedProjects.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No assigned projects"
                description="Projects assigned to you will appear here."
              />
            ) : (
              <div className="deadline-list">
                {assignedProjects.slice(0, 6).map((proj) => (
                  <div
                    key={proj.id}
                    className="deadline-item"
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate('/my-tasks')}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="font-semibold truncate" style={{ fontSize: 13.5 }}>
                        {proj.name}
                      </div>
                      <div className="person-cell-sub">{proj.code}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Leave Status</h3>
              <p className="panel-subtitle">Recent applications &amp; stage</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/leaves')}>
              Manage
            </button>
          </div>
          <div className="panel-body">
            {myLeaves.length === 0 ? (
              <EmptyState icon={CalendarClock} title="No requests" description="No leave history yet." />
            ) : (
              <div className="deadline-list">
                {myLeaves.slice(0, 4).map((l) => (
                  <div key={l.id} className="deadline-item">
                    <div>
                      <div className="font-semibold" style={{ fontSize: 13 }}>
                        {l.leaveType}
                      </div>
                      <div className="person-cell-sub">
                        {formatDate(l.fromDate)} – {formatDate(l.toDate)} ({l.days}d)
                      </div>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
