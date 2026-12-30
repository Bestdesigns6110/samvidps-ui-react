import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Palmtree,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { listEmployees } from '../../services/employeeApi';
import { listTasks } from '../../services/taskApi';
import { TASK_STATUS_COLORS, TASK_STATUSES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { EmptyState } from '../../components/Common/EmptyState';
import { LoadingSkeleton } from '../../components/Common/LoadingSkeleton';
import { Modal } from '../../components/Modals/Modal';
import './Timesheet.css';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toIsoDate(dateObj) {
  return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
}

function parseIsoDate(isoStr) {
  const [y, m, d] = String(isoStr).split('T')[0].split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(isoStr, days) {
  const dt = parseIsoDate(isoStr);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

function getTodayDateStr() {
  return toIsoDate(new Date());
}

function getWeekDates(anchorIso) {
  const dt = parseIsoDate(anchorIso);
  const start = new Date(dt);
  start.setDate(dt.getDate() - dt.getDay()); // Sunday start
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return toIsoDate(d);
  });
}

function getTaskStartIso(task) {
  return String(task?.startDate || '').split('T')[0];
}

export function Timesheet() {
  const { currentUser, roleType } = useAuth();
  const { employees, leaves, getSupervisorTeamIds } = useData();

  const todayStr = getTodayDateStr();
  const canSwitchEmployee = roleType !== 'employee';

  const [apiEmployees, setApiEmployees] = useState([]);
  const [selectedEmpId, setSelectedEmpId] = useState(
    roleType === 'employee' ? currentUser?.id || '' : ''
  );

  // Calendar view: 'month' | 'week' | 'day'
  const [viewMode, setViewMode] = useState('week');
  const [focusDate, setFocusDate] = useState(todayStr);
  const [statusFilter, setStatusFilter] = useState('All');

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [selectedDate, setSelectedDate] = useState(null);

  const reloadTasks = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  // Load employees for CEO / Admin / Lead dropdown
  useEffect(() => {
    if (!canSwitchEmployee) return undefined;
    const controller = new AbortController();
    let active = true;
    listEmployees(
      { status: 'Active', page: 1, pageSize: 1000, sortBy: 'fullName', sortOrder: 'asc' },
      { signal: controller.signal }
    )
      .then((res) => {
        if (!active) return;
        setApiEmployees(res.items || []);
      })
      .catch(() => {
        // Fallback to DataContext employees if API call fails
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [canSwitchEmployee]);

  const selectableEmployees = useMemo(() => {
    if (!canSwitchEmployee) return currentUser ? [currentUser] : [];
    const source = apiEmployees.length > 0 ? apiEmployees : employees;
    if (roleType === 'lead' && currentUser) {
      const teamIds = new Set(getSupervisorTeamIds(currentUser.id).map(String));
      const filtered = source.filter((e) => teamIds.has(String(e.id)));
      return filtered.length > 0 ? filtered : source;
    }
    return source.filter((e) => e.roleType === 'employee' || e.roleType === 'lead' || !e.roleType);
  }, [canSwitchEmployee, apiEmployees, employees, roleType, currentUser, getSupervisorTeamIds]);

  const activeEmpId = canSwitchEmployee
    ? selectedEmpId || selectableEmployees[0]?.id || ''
    : currentUser?.id || '';

  // Fetch employee activities from API
  useEffect(() => {
    if (!activeEmpId) {
      setTasks([]);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    async function loadActivities() {
      setLoading(true);
      setApiError('');
      try {
        const res = await listTasks(
          {
            assignedTo: activeEmpId,
            isActive: 'true',
            page: 1,
            pageSize: 1000,
            sortBy: 'startDate',
            sortOrder: 'asc',
          },
          { signal: controller.signal }
        );
        if (!active) return;
        const items = (res.items || []).filter(
          (t) =>
            t.isActive !== false &&
            String(t.assignedTo || '') === String(activeEmpId)
        );
        setTasks(items);
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
        setApiError(err?.message || 'Failed to load activities.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadActivities();
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeEmpId, refreshKey]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'All') return tasks;
    return tasks.filter((t) => t.status === statusFilter);
  }, [tasks, statusFilter]);

  // Group activities strictly by task startDate
  const tasksByStartDate = useMemo(() => {
    const map = {};
    filteredTasks.forEach((t) => {
      const key = getTaskStartIso(t);
      if (!key) return;
      if (!map[key]) map[key] = [];
      map[key].push(t);
    });
    return map;
  }, [filteredTasks]);

  const approvedLeavesForEmp = useMemo(
    () =>
      leaves.filter(
        (l) => String(l.employeeId) === String(activeEmpId) && l.status === 'Approved'
      ),
    [leaves, activeEmpId]
  );

  const isDateOnApprovedLeave = (isoDate) =>
    approvedLeavesForEmp.find((l) => isoDate >= l.fromDate && isoDate <= l.toDate) || null;

  const focusDateObj = parseIsoDate(focusDate);
  const year = focusDateObj.getFullYear();
  const month = focusDateObj.getMonth();

  // Month grid cells
  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) {
      cells.push(`${year}-${pad2(month + 1)}-${pad2(d)}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [year, month]);

  const weekDates = useMemo(() => getWeekDates(focusDate), [focusDate]);

  // Period heading label
  const periodLabel = useMemo(() => {
    if (viewMode === 'month') {
      return new Date(year, month, 1).toLocaleString('en-US', {
        month: 'long',
        year: 'numeric',
      });
    }
    if (viewMode === 'week') {
      const start = parseIsoDate(weekDates[0]);
      const end = parseIsoDate(weekDates[6]);
      const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const endStr = end.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return `${startStr} – ${endStr}`;
    }
    return parseIsoDate(focusDate).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [viewMode, year, month, weekDates, focusDate]);

  const goPrev = () => {
    if (viewMode === 'month') {
      const prev = new Date(year, month - 1, 1);
      setFocusDate(toIsoDate(prev));
    } else if (viewMode === 'week') {
      setFocusDate(addDays(focusDate, -7));
    } else {
      setFocusDate(addDays(focusDate, -1));
    }
  };

  const goNext = () => {
    if (viewMode === 'month') {
      const next = new Date(year, month + 1, 1);
      setFocusDate(toIsoDate(next));
    } else if (viewMode === 'week') {
      setFocusDate(addDays(focusDate, 7));
    } else {
      setFocusDate(addDays(focusDate, 1));
    }
  };

  const goToday = () => {
    setFocusDate(todayStr);
  };

  const dayModalTasks = selectedDate ? tasksByStartDate[selectedDate] || [] : [];
  const dayModalLeave = selectedDate ? isDateOnApprovedLeave(selectedDate) : null;
  const dayModalHours = dayModalTasks.reduce((s, t) => s + Number(t.actualHours || 0), 0);

  const dayViewTasks = tasksByStartDate[focusDate] || [];
  const dayViewLeave = isDateOnApprovedLeave(focusDate);
  const dayViewHours = dayViewTasks.reduce((s, t) => s + Number(t.actualHours || 0), 0);

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Timesheet Calendar</h1>
          <p className="page-subtitle">
            View all assigned activities by start date in Month, Week, or Day calendar view.
          </p>
        </div>
        <div className="page-header-actions">
          {canSwitchEmployee && (
            <select
              className="filter-select"
              style={{ height: 38, minWidth: 220 }}
              value={activeEmpId}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              aria-label="Select employee timesheet"
            >
              {selectableEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.id})
                </option>
              ))}
            </select>
          )}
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

      {/* Navigation, View Toggle & Status Legend */}
      <div className="panel panel-padded">
        <div className="ts-header-bar">
          <div className="ts-month-nav">
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={goPrev}
              aria-label={`Previous ${viewMode}`}
            >
              <ChevronLeft size={18} />
            </button>
            <span className="ts-month-title" style={{ minWidth: 210 }}>
              {periodLabel}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={goNext}
              aria-label={`Next ${viewMode}`}
            >
              <ChevronRight size={18} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={goToday}>
              Today
            </button>
          </div>

          <div className="ts-view-toggle" role="group" aria-label="Calendar view mode">
            <button
              type="button"
              className={`ts-view-btn ${viewMode === 'month' ? 'active' : ''}`}
              onClick={() => setViewMode('month')}
            >
              <CalendarDays size={15} />
              Month
            </button>
            <button
              type="button"
              className={`ts-view-btn ${viewMode === 'week' ? 'active' : ''}`}
              onClick={() => setViewMode('week')}
            >
              <CalendarRange size={15} />
              Week
            </button>
            <button
              type="button"
              className={`ts-view-btn ${viewMode === 'day' ? 'active' : ''}`}
              onClick={() => setViewMode('day')}
            >
              <Calendar size={15} />
              Day
            </button>
          </div>
        </div>

        <div className="ts-subbar">
          <div className="ts-legend">
            {TASK_STATUSES.map((st) => (
              <span key={st} className="ts-legend-item">
                <span className="ts-legend-dot" style={{ background: TASK_STATUS_COLORS[st] }} />
                {st}
              </span>
            ))}
            <span className="ts-legend-item">
              <span className="ts-legend-dot ts-status-dot-legend-leave" />
              Approved Leave
            </span>
          </div>

          <div className="ts-datewise-filters">
            <input
              type="date"
              className="filter-select ts-date-jump"
              value={focusDate}
              onChange={(e) => {
                if (e.target.value) setFocusDate(e.target.value);
              }}
              aria-label="Jump to date"
              title="Jump to date"
            />
            <select
              className="filter-select ts-filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by task status"
            >
              <option value="All">All Statuses</option>
              {TASK_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Calendar Body */}
      {loading ? (
        <div className="panel panel-padded">
          <LoadingSkeleton variant="table" count={5} />
        </div>
      ) : viewMode === 'day' ? (
        /* Day-Wise Calendar View */
        <div className="ts-calendar-wrap ts-day-view">
          <div className="ts-day-head">
            <div>
              <div className="ts-day-title">{periodLabel}</div>
              <div className="person-cell-sub">
                {dayViewTasks.length}{' '}
                {dayViewTasks.length === 1 ? 'activity' : 'activities'} starting on this date
                {dayViewHours > 0 ? ` • ${dayViewHours.toFixed(1)}h logged` : ''}
              </div>
            </div>
            {focusDate === todayStr && <span className="ts-dw-tag today">Today</span>}
          </div>

          <div className="ts-day-body">
            {dayViewLeave && (
              <div className="ts-dw-leave-banner" style={{ marginBottom: 12 }}>
                <Palmtree size={15} />
                <span>
                  <strong>Approved {dayViewLeave.leaveType}</strong> — {dayViewLeave.reason}
                </span>
              </div>
            )}

            {dayViewTasks.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No activities scheduled"
                description="No activities have this start date."
              />
            ) : (
              <div className="ts-dw-entries">
                {dayViewTasks.map((t) => (
                  <div
                    key={t.id}
                    className="ts-dw-entry"
                    style={{
                      borderLeftColor: TASK_STATUS_COLORS[t.status] || '#64748B',
                    }}
                    onClick={() => setSelectedDate(focusDate)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDate(focusDate);
                      }
                    }}
                  >
                    <div className="ts-dw-entry-top">
                      <span className="ts-dw-entry-title">{t.activityName || t.title}</span>
                      <div className="ts-dw-entry-meta">
                        <StatusBadge status={t.status} />
                        <span className="mono-id">
                          {t.actualHours ?? 0}h / {t.estimatedHours ?? 0}h
                        </span>
                      </div>
                    </div>
                    <div className="ts-dw-entry-sub">
                      <span className="person-cell-sub">
                        {[
                          t.taskCode || t.id,
                          t.projectName || t.projectCode || t.projectId,
                          t.packageName,
                          t.dueDate ? `Due ${formatDate(t.dueDate)}` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </span>
                      {t.description && (
                        <span className="ts-dw-entry-desc">{t.description}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : viewMode === 'week' ? (
        /* Weekly Calendar Grid */
        <div className="ts-calendar-wrap">
          <div className="ts-week-grid">
            {weekDates.map((isoDate, idx) => {
              const dt = parseIsoDate(isoDate);
              const dayItems = tasksByStartDate[isoDate] || [];
              const totalHrs = dayItems.reduce((s, t) => s + Number(t.actualHours || 0), 0);
              const leaveObj = isDateOnApprovedLeave(isoDate);
              const isToday = isoDate === todayStr;
              const isFocused = isoDate === focusDate && !isToday;

              return (
                <button
                  key={isoDate}
                  type="button"
                  className={`ts-week-col ${isToday ? 'today' : ''} ${isFocused ? 'highlighted' : ''} ${leaveObj ? 'on-leave' : ''}`}
                  onClick={() => {
                    setFocusDate(isoDate);
                    setSelectedDate(isoDate);
                  }}
                >
                  <div className="ts-week-col-head">
                    <span className="ts-week-dayname">{WEEKDAYS[idx]}</span>
                    <span className={`ts-date-num ${isToday ? 'is-today' : ''}`}>
                      {dt.getDate()}
                    </span>
                    <span className="ts-week-month">
                      {dt.toLocaleString('en-US', { month: 'short' })}
                    </span>
                    {totalHrs > 0 && <span className="ts-daily-hours">{totalHrs}h</span>}
                  </div>

                  <div className="ts-week-col-body">
                    {leaveObj && (
                      <span className="ts-leave-pill" title={leaveObj.leaveType}>
                        Leave: {leaveObj.leaveType.replace(' Leave', '')}
                      </span>
                    )}

                    {dayItems.length === 0 && !leaveObj ? (
                      <span className="ts-week-empty">—</span>
                    ) : (
                      dayItems.map((item) => (
                        <div
                          key={item.id}
                          className="ts-week-event"
                          style={{
                            borderLeftColor: TASK_STATUS_COLORS[item.status] || '#64748B',
                          }}
                          title={`${item.activityName || item.title} (${item.status})`}
                        >
                          <div className="ts-week-event-title">
                            {item.activityName || item.title}
                          </div>
                          <div className="ts-week-event-meta">
                            <span>{item.projectCode || item.projectName || item.projectId}</span>
                            <span>{item.actualHours ?? 0}h</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Monthly Calendar Grid */
        <div className="ts-calendar-wrap">
          <div className="ts-weekdays">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="ts-weekday">
                {wd}
              </div>
            ))}
          </div>

          <div className="ts-grid">
            {calendarCells.map((isoDate, idx) => {
              if (!isoDate) {
                return <div key={`empty-${idx}`} className="ts-cell empty" />;
              }
              const dayNum = Number(isoDate.split('-')[2]);
              const dayItems = tasksByStartDate[isoDate] || [];
              const totalHrs = dayItems.reduce((s, t) => s + Number(t.actualHours || 0), 0);
              const leaveObj = isDateOnApprovedLeave(isoDate);
              const isToday = isoDate === todayStr;
              const isFocused = isoDate === focusDate && !isToday;

              return (
                <button
                  key={isoDate}
                  type="button"
                  className={`ts-cell ${isToday ? 'today' : ''} ${isFocused ? 'highlighted' : ''} ${leaveObj ? 'on-leave' : ''}`}
                  onClick={() => {
                    setFocusDate(isoDate);
                    setSelectedDate(isoDate);
                  }}
                >
                  <div className="ts-cell-head">
                    <span className="ts-date-num">{dayNum}</span>
                    {totalHrs > 0 && <span className="ts-daily-hours">{totalHrs}h</span>}
                  </div>

                  {leaveObj && (
                    <span className="ts-leave-pill" title={leaveObj.leaveType}>
                      Leave: {leaveObj.leaveType.replace(' Leave', '')}
                    </span>
                  )}

                  {dayItems.slice(0, 2).map((item) => (
                    <span
                      key={item.id}
                      className="ts-task-chip"
                      style={{ background: TASK_STATUS_COLORS[item.status] || '#64748B' }}
                      title={`${item.activityName || item.title} (${item.actualHours ?? 0}h) — ${item.status}`}
                    >
                      <span className="ts-task-chip-title">
                        {item.activityName || item.title}
                      </span>
                      <span className="ts-task-chip-hr">{item.actualHours ?? 0}h</span>
                    </span>
                  ))}

                  {dayItems.length > 2 && (
                    <span className="ts-more-pill">+{dayItems.length - 2} more</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Date Details Modal */}
      <Modal
        isOpen={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        title={selectedDate ? `Activities — ${formatDate(selectedDate)}` : ''}
        subtitle={
          selectedDate
            ? `${dayModalTasks.length} ${dayModalTasks.length === 1 ? 'activity' : 'activities'} • ${dayModalHours.toFixed(1)}h logged`
            : ''
        }
        size="md"
        footer={
          <>
            {selectedDate && viewMode !== 'day' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setFocusDate(selectedDate);
                  setViewMode('day');
                  setSelectedDate(null);
                }}
              >
                Open Day View
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setSelectedDate(null)}>
              Close
            </button>
          </>
        }
      >
        {dayModalLeave && (
          <div className="info-banner success" style={{ marginBottom: 14 }}>
            <Palmtree size={17} />
            <div>
              <strong>Approved {dayModalLeave.leaveType}</strong>: {dayModalLeave.reason}
            </div>
          </div>
        )}

        {dayModalTasks.length === 0 ? (
          <p className="text-muted" style={{ fontSize: 13.5, padding: '12px 0' }}>
            No activities starting on this date.
          </p>
        ) : (
          <div className="flex-col gap-3">
            {dayModalTasks.map((t) => (
              <div
                key={t.id}
                className="panel panel-padded"
                style={{
                  borderLeft: `4px solid ${TASK_STATUS_COLORS[t.status] || '#64748B'}`,
                  gap: 6,
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-semibold" style={{ fontSize: 14 }}>
                    {t.activityName || t.title}
                  </div>
                  <span className="mono-id">
                    {t.actualHours ?? 0}h / {t.estimatedHours ?? 0}h
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="person-cell-sub">
                    {[
                      t.taskCode || t.id,
                      t.projectName || t.projectCode || t.projectId,
                      t.packageName,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </span>
                  <StatusBadge status={t.status} />
                </div>
                <div className="person-cell-sub">
                  Start: {formatDate(t.startDate)} • Due: {formatDate(t.dueDate)}
                </div>
                {t.description && (
                  <p style={{ fontSize: 13, color: '#334155', lineHeight: 1.55, marginTop: 4 }}>
                    {t.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
