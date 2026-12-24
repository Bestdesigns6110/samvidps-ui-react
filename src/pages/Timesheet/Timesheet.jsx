import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Hourglass,
  Palmtree,
  Plus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  REFERENCE_TODAY,
  TASK_STATUS_COLORS,
  TASK_STATUSES,
} from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { StatCard } from '../../components/Cards/StatCard';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { Modal } from '../../components/Modals/Modal';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/Forms/FormControls';
import './Timesheet.css';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function Timesheet() {
  const { currentUser, roleType } = useAuth();
  const {
    timesheets,
    employees,
    projects,
    tasks,
    leaves,
    addTimesheetEntry,
    getSupervisorTeamIds,
  } = useData();
  const { toast } = useToast();

  const canSwitchEmployee = roleType !== 'employee';
  const selectableEmployees = useMemo(() => {
    if (roleType === 'employee') return currentUser ? [currentUser] : [];
    if (roleType === 'lead' && currentUser) {
      const teamIds = new Set(getSupervisorTeamIds(currentUser.id));
      return employees.filter((e) => teamIds.has(e.id));
    }
    return employees.filter((e) => e.roleType === 'employee' || e.roleType === 'lead');
  }, [roleType, currentUser, employees, getSupervisorTeamIds]);

  const [selectedEmpId, setSelectedEmpId] = useState(
    roleType === 'employee' ? currentUser?.id : 'EMP003'
  );

  // Start on December 2026 matching REFERENCE_TODAY
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(11); // 0-indexed (11 = December)

  const [selectedDate, setSelectedDate] = useState(null);
  const [logOpen, setLogOpen] = useState(false);
  const [logForm, setLogForm] = useState({
    taskId: '',
    hours: '2',
    status: 'In Progress',
    workDescription: '',
  });

  const activeEmpId = canSwitchEmployee
    ? selectedEmpId || selectableEmployees[0]?.id || 'EMP003'
    : currentUser?.id;

  const monthKey = `${year}-${pad2(month + 1)}`;
  const monthLabel = new Date(year, month, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const employeeEntries = useMemo(
    () =>
      timesheets.filter(
        (ts) => ts.employeeId === activeEmpId && ts.date.startsWith(monthKey)
      ),
    [timesheets, activeEmpId, monthKey]
  );

  const approvedLeavesForEmp = useMemo(
    () => leaves.filter((l) => l.employeeId === activeEmpId && l.status === 'Approved'),
    [leaves, activeEmpId]
  );

  const isDateOnApprovedLeave = (isoDate) =>
    approvedLeavesForEmp.find((l) => isoDate >= l.fromDate && isoDate <= l.toDate) || null;

  const entriesByDate = useMemo(() => {
    const map = {};
    employeeEntries.forEach((e) => {
      if (!map[e.date]) map[e.date] = [];
      map[e.date].push(e);
    });
    return map;
  }, [employeeEntries]);

  // Calendar Grid cells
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

  const monthlyStats = useMemo(() => {
    const totalHours = employeeEntries.reduce((s, e) => s + Number(e.hours || 0), 0);
    const activeDays = Object.keys(entriesByDate).length;
    const leaveDays = calendarCells.filter((d) => d && isDateOnApprovedLeave(d)).length;
    return {
      totalHours: Number(totalHours.toFixed(1)),
      activeDays,
      avgHours: activeDays > 0 ? Number((totalHours / activeDays).toFixed(1)) : 0,
      leaveDays,
    };
  }, [employeeEntries, entriesByDate, calendarCells, approvedLeavesForEmp]);

  const goPrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setYear(2026);
    setMonth(11);
  };

  const employeeTasks = useMemo(
    () => tasks.filter((t) => t.assignedTo === activeEmpId && t.isActive !== false),
    [tasks, activeEmpId]
  );

  const handleOpenAddLog = () => {
    setLogForm({
      taskId: employeeTasks[0]?.id || '',
      hours: '2',
      status: 'In Progress',
      workDescription: '',
    });
    setLogOpen(true);
  };

  const handleAddLog = (e) => {
    e.preventDefault();
    if (!selectedDate || !logForm.workDescription.trim()) return;
    const taskObj = tasks.find((t) => t.id === logForm.taskId);
    addTimesheetEntry(
      {
        date: selectedDate,
        taskId: taskObj?.id || 'CUSTOM',
        projectId: taskObj?.projectId || 'PRJ001',
        taskTitle: taskObj?.title || 'General Project Activity',
        workDescription: logForm.workDescription.trim(),
        hours: Number(logForm.hours) || 1,
        status: logForm.status,
      },
      activeEmpId
    );
    toast.success(`Logged ${logForm.hours}h on ${formatDate(selectedDate)}.`);
    setLogOpen(false);
  };

  const dayEntries = selectedDate ? entriesByDate[selectedDate] || [] : [];
  const dayLeave = selectedDate ? isDateOnApprovedLeave(selectedDate) : null;
  const dayTotal = dayEntries.reduce((s, e) => s + Number(e.hours || 0), 0);

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <h1 className="page-title">Monthly Timesheet Calendar</h1>
          <p className="page-subtitle">
            Click any date to inspect daily tasks, working hours, project details, and approved
            leave indicators.
          </p>
        </div>
        {canSwitchEmployee && (
          <div className="page-header-actions">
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
          </div>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid-kpi-4">
        <StatCard label="Monthly Total Hours" value={`${monthlyStats.totalHours}h`} icon={Hourglass} tone="blue" hint={monthLabel} />
        <StatCard label="Days Logged" value={monthlyStats.activeDays} icon={CalendarDays} tone="purple" hint="Active working days" />
        <StatCard label="Avg Daily Hours" value={`${monthlyStats.avgHours}h`} icon={Clock} tone="sky" hint="Per logged day" />
        <StatCard label="Approved Leave Days" value={monthlyStats.leaveDays} icon={Palmtree} tone="green" hint="In selected month" />
      </div>

      {/* Controls & Status Color Legend */}
      <div className="panel panel-padded">
        <div className="ts-header-bar">
          <div className="ts-month-nav">
            <button type="button" className="btn btn-secondary btn-icon" onClick={goPrevMonth} aria-label="Previous month">
              <ChevronLeft size={18} />
            </button>
            <span className="ts-month-title">{monthLabel}</span>
            <button type="button" className="btn btn-secondary btn-icon" onClick={goNextMonth} aria-label="Next month">
              <ChevronRight size={18} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={goToday}>
              Today
            </button>
          </div>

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
        </div>
      </div>

      {/* Monthly Calendar Grid */}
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
            const dayItems = entriesByDate[isoDate] || [];
            const totalHrs = dayItems.reduce((s, e) => s + Number(e.hours || 0), 0);
            const leaveObj = isDateOnApprovedLeave(isoDate);
            const isToday = isoDate === REFERENCE_TODAY;

            return (
              <button
                key={isoDate}
                type="button"
                className={`ts-cell ${isToday ? 'today' : ''} ${leaveObj ? 'on-leave' : ''}`}
                onClick={() => setSelectedDate(isoDate)}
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
                    title={`${item.taskTitle} (${item.hours}h) — ${item.status}`}
                  >
                    <span className="ts-task-chip-title">{item.taskTitle}</span>
                    <span className="ts-task-chip-hr">{item.hours}h</span>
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

      {/* Date Details Modal */}
      <Modal
        isOpen={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        title={selectedDate ? `Timesheet — ${formatDate(selectedDate)}` : ''}
        subtitle={
          selectedDate
            ? `Daily Total: ${dayTotal.toFixed(1)} hr(s) • ${dayEntries.length} task entry(s)`
            : ''
        }
        size="md"
        footer={
          <>
            {roleType === 'employee' && (
              <button type="button" className="btn btn-secondary" onClick={handleOpenAddLog}>
                <Plus size={15} />
                Add Work Entry
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setSelectedDate(null)}>
              Close
            </button>
          </>
        }
      >
        {dayLeave && (
          <div className="info-banner success" style={{ marginBottom: 14 }}>
            <Palmtree size={17} />
            <div>
              <strong>Approved {dayLeave.leaveType}</strong> ({dayLeave.id}): {dayLeave.reason}
            </div>
          </div>
        )}

        {dayEntries.length === 0 ? (
          <p className="text-muted" style={{ fontSize: 13.5, padding: '12px 0' }}>
            No task activity recorded on this date.
          </p>
        ) : (
          <div className="flex-col gap-3">
            {dayEntries.map((entry) => {
              const proj = projects.find((p) => p.id === entry.projectId);
              return (
                <div
                  key={entry.id}
                  className="panel panel-padded"
                  style={{
                    borderLeft: `4px solid ${TASK_STATUS_COLORS[entry.status] || '#64748B'}`,
                    gap: 6,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold" style={{ fontSize: 14 }}>
                      {entry.taskTitle}
                    </div>
                    <span className="mono-id">{entry.hours} hr(s)</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="person-cell-sub">
                      {proj ? `${proj.name} (${proj.id})` : entry.projectId}
                    </span>
                    <StatusBadge status={entry.status} />
                  </div>
                  <p style={{ fontSize: 13, color: '#334155', lineHeight: 1.55, marginTop: 4 }}>
                    {entry.workDescription}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Quick Add Work Entry Modal */}
      <Modal
        isOpen={logOpen}
        onClose={() => setLogOpen(false)}
        title={`Add Timesheet Entry — ${formatDate(selectedDate)}`}
        size="sm"
        layer="confirm"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setLogOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="ts-log-form" className="btn btn-primary">
              Save Entry
            </button>
          </>
        }
      >
        <form id="ts-log-form" onSubmit={handleAddLog} className="flex-col gap-4">
          <FormSelect
            label="Task"
            name="taskId"
            value={logForm.taskId}
            onChange={(e) => setLogForm({ ...logForm, taskId: e.target.value })}
            options={employeeTasks.map((t) => ({ value: t.id, label: `${t.id} — ${t.title}` }))}
            placeholder="General Activity"
          />
          <FormInput
            label="Working Hours"
            name="hours"
            type="number"
            min="0.5"
            max="12"
            step="0.5"
            value={logForm.hours}
            onChange={(e) => setLogForm({ ...logForm, hours: e.target.value })}
            required
          />
          <FormSelect
            label="Task Status"
            name="status"
            value={logForm.status}
            onChange={(e) => setLogForm({ ...logForm, status: e.target.value })}
            options={TASK_STATUSES}
            required
          />
          <FormTextarea
            label="Work Description"
            name="workDescription"
            value={logForm.workDescription}
            onChange={(e) => setLogForm({ ...logForm, workDescription: e.target.value })}
            placeholder="Describe work completed..."
            required
          />
        </form>
      </Modal>
    </div>
  );
}
