import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import initialRoles from '../data/roles.json';
import initialEmployees from '../data/employees.json';
import initialProjects from '../data/projects.json';
import initialAssignments from '../data/assignments.json';
import initialTasks from '../data/tasks.json';
import initialLeaves from '../data/leaves.json';
import initialTimesheets from '../data/timesheets.json';
import initialLibrary from '../data/library.json';
import initialActivities from '../data/activities.json';
import initialNotifications from '../data/notifications.json';
import { DEFAULT_LEAVE_QUOTA, STORAGE_KEYS } from '../utils/constants';
import { loadFromStorage, saveToStorage } from '../utils/storage';
import { generateNextId } from '../utils/idGenerator';
import { nowTimestampIso, todayIso } from '../utils/formatters';

const DEFAULT_PREFERENCES = {
  density: 'comfortable',
  emailAlerts: true,
  leaveDigest: true,
  taskReminders: true,
  weeklySummary: false,
};

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const [roles, setRoles] = useState(() => loadFromStorage(STORAGE_KEYS.ROLES, initialRoles));
  const [employees, setEmployees] = useState(() =>
    loadFromStorage(STORAGE_KEYS.EMPLOYEES, initialEmployees)
  );
  const [projects, setProjects] = useState(() =>
    loadFromStorage(STORAGE_KEYS.PROJECTS, initialProjects)
  );
  const [assignments, setAssignments] = useState(() =>
    loadFromStorage(STORAGE_KEYS.ASSIGNMENTS, initialAssignments)
  );
  const [tasks, setTasks] = useState(() => loadFromStorage(STORAGE_KEYS.TASKS, initialTasks));
  const [leaves, setLeaves] = useState(() => loadFromStorage(STORAGE_KEYS.LEAVES, initialLeaves));
  const [timesheets, setTimesheets] = useState(() =>
    loadFromStorage(STORAGE_KEYS.TIMESHEETS, initialTimesheets)
  );
  const [libraryDocs] = useState(initialLibrary);
  const [activities, setActivities] = useState(() =>
    loadFromStorage(STORAGE_KEYS.ACTIVITIES, initialActivities)
  );
  const [notifications, setNotifications] = useState(() =>
    loadFromStorage(STORAGE_KEYS.NOTIFICATIONS, initialNotifications)
  );
  const [preferences, setPreferences] = useState(() =>
    loadFromStorage(STORAGE_KEYS.PREFERENCES, DEFAULT_PREFERENCES)
  );

  // Sync every collection to localStorage
  useEffect(() => saveToStorage(STORAGE_KEYS.ROLES, roles), [roles]);
  useEffect(() => saveToStorage(STORAGE_KEYS.EMPLOYEES, employees), [employees]);
  useEffect(() => saveToStorage(STORAGE_KEYS.PROJECTS, projects), [projects]);
  useEffect(() => saveToStorage(STORAGE_KEYS.ASSIGNMENTS, assignments), [assignments]);
  useEffect(() => saveToStorage(STORAGE_KEYS.TASKS, tasks), [tasks]);
  useEffect(() => saveToStorage(STORAGE_KEYS.LEAVES, leaves), [leaves]);
  useEffect(() => saveToStorage(STORAGE_KEYS.TIMESHEETS, timesheets), [timesheets]);
  useEffect(() => saveToStorage(STORAGE_KEYS.ACTIVITIES, activities), [activities]);
  useEffect(() => saveToStorage(STORAGE_KEYS.NOTIFICATIONS, notifications), [notifications]);
  useEffect(() => {
    saveToStorage(STORAGE_KEYS.PREFERENCES, preferences);
    document.documentElement.setAttribute('data-density', preferences.density || 'comfortable');
  }, [preferences]);

  const logActivity = useCallback(({ actorId, category, title, description, projectId = null }) => {
    setActivities((prev) => {
      const nextId = generateNextId(prev, 'ACT');
      const entry = {
        id: nextId,
        actorId,
        category,
        title,
        description,
        projectId,
        timestamp: nowTimestampIso(),
      };
      return [entry, ...prev].slice(0, 100);
    });
  }, []);

  const pushNotification = useCallback(
    ({ targetRoles = [], targetUserId = null, title, message, category = 'system', link = '/dashboard' }) => {
      setNotifications((prev) => {
        const nextId = generateNextId(prev, 'NTF');
        const entry = {
          id: nextId,
          targetRoles,
          targetUserId,
          title,
          message,
          category,
          read: false,
          timestamp: nowTimestampIso(),
          link,
        };
        return [entry, ...prev].slice(0, 60);
      });
    },
    []
  );

  // Roles CRUD
  const addRole = useCallback(
    (payload, actorId) => {
      const nextId = generateNextId(roles, 'ROLE');
      const newRole = {
        ...payload,
        id: nextId,
        systemType: payload.systemType || 'employee',
        isSystem: false,
        createdDate: todayIso(),
      };
      setRoles((prev) => [newRole, ...prev]);
      logActivity({
        actorId,
        category: 'role',
        title: `Created role ${newRole.name} (${newRole.id})`,
        description: newRole.description,
      });
      return newRole;
    },
    [roles, logActivity]
  );

  const updateRole = useCallback(
    (roleId, updates, actorId) => {
      setRoles((prev) => prev.map((r) => (r.id === roleId ? { ...r, ...updates } : r)));
      logActivity({
        actorId,
        category: 'role',
        title: `Updated role ${updates.name || roleId}`,
        description: 'Role definition and module permissions updated',
      });
    },
    [logActivity]
  );

  const toggleRoleStatus = useCallback(
    (roleId, actorId) => {
      let updatedStatus = '';
      let roleName = roleId;
      setRoles((prev) =>
        prev.map((r) => {
          if (r.id !== roleId) return r;
          updatedStatus = r.status === 'Active' ? 'Inactive' : 'Active';
          roleName = r.name;
          return { ...r, status: updatedStatus };
        })
      );
      logActivity({
        actorId,
        category: 'role',
        title: `Marked role ${roleName} ${updatedStatus || 'updated'}`,
        description: `Role ${roleId} status changed to ${updatedStatus}`,
      });
    },
    [logActivity]
  );

  // Merge API-fetched role records without clobbering unrelated local entries
  const upsertRole = useCallback((role) => {
    if (!role || !role.id) return;
    setRoles((prev) => {
      const exists = prev.some((r) => r.id === role.id);
      if (exists) {
        return prev.map((r) => (r.id === role.id ? { ...r, ...role } : r));
      }
      return [{ ...role, systemType: role.systemType || 'employee' }, ...prev];
    });
  }, []);

  const upsertRoles = useCallback((list) => {
    if (!Array.isArray(list) || list.length === 0) return;
    setRoles((prev) => {
      const byId = new Map(prev.map((r) => [r.id, r]));
      list.forEach((item) => {
        if (!item || !item.id) return;
        const existing = byId.get(item.id);
        byId.set(item.id, {
          ...existing,
          ...item,
          systemType: item.systemType || existing?.systemType || 'employee',
        });
      });
      return Array.from(byId.values());
    });
  }, []);

  // Employees CRUD
  const addEmployee = useCallback(
    (payload, actorId) => {
      const nextId = generateNextId(employees, 'EMP');
      const matchedRole = roles.find((r) => r.id === payload.roleId);
      const newEmployee = {
        ...payload,
        id: nextId,
        roleType: matchedRole?.systemType || 'employee',
        password: payload.password || 'password123',
        leaveBalance: payload.leaveBalance || { ...DEFAULT_LEAVE_QUOTA },
        profileImage: payload.profileImage || '',
        skills: Array.isArray(payload.skills) ? payload.skills : [],
        qualification: payload.qualification || '',
        experience: payload.experience || '',
        reportingManagerId: payload.reportingManagerId || 'EMP001',
        resumeName: payload.resumeName || '',
        location: payload.location || 'Bengaluru, IN',
      };
      setEmployees((prev) => [newEmployee, ...prev]);
      logActivity({
        actorId,
        category: 'employee',
        title: `Registered employee ${newEmployee.fullName} (${newEmployee.id})`,
        description: `${newEmployee.designation} • ${newEmployee.department}`,
      });
      return newEmployee;
    },
    [employees, roles, logActivity]
  );

  const updateEmployee = useCallback(
    (employeeId, updates, actorId) => {
      const matchedRole = updates.roleId ? roles.find((r) => r.id === updates.roleId) : null;
      setEmployees((prev) =>
        prev.map((emp) =>
          emp.id === employeeId
            ? {
                ...emp,
                ...updates,
                roleType: matchedRole ? matchedRole.systemType : emp.roleType,
              }
            : emp
        )
      );
      if (actorId) {
        logActivity({
          actorId,
          category: 'employee',
          title: `Updated profile for ${updates.fullName || employeeId}`,
          description: updates.designation
            ? `Designation: ${updates.designation}`
            : 'Employee record updated',
        });
      }
    },
    [roles, logActivity]
  );

  const toggleEmployeeStatus = useCallback(
    (employeeId, actorId) => {
      let nextStatus = '';
      let empName = employeeId;
      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.id !== employeeId) return emp;
          nextStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
          empName = emp.fullName;
          return { ...emp, status: nextStatus };
        })
      );
      logActivity({
        actorId,
        category: 'employee',
        title: `Marked ${empName} (${employeeId}) ${nextStatus}`,
        description: `Account status switched to ${nextStatus}`,
      });
    },
    [logActivity]
  );

  // Merge API-fetched employee records without clobbering unrelated local entries
  const upsertEmployee = useCallback(
    (employee) => {
      if (!employee || !employee.id) return;
      const matchedRole = employee.roleId ? roles.find((r) => r.id === employee.roleId) : null;
      const mergedRoleType = employee.roleType || matchedRole?.systemType || 'employee';
      setEmployees((prev) => {
        const exists = prev.some((emp) => emp.id === employee.id);
        if (exists) {
          return prev.map((emp) =>
            emp.id === employee.id
              ? { ...emp, ...employee, roleType: employee.roleType || matchedRole?.systemType || emp.roleType }
              : emp
          );
        }
        return [{ ...employee, roleType: mergedRoleType }, ...prev];
      });
    },
    [roles]
  );

  const upsertEmployees = useCallback(
    (list) => {
      if (!Array.isArray(list) || list.length === 0) return;
      setEmployees((prev) => {
        const byId = new Map(prev.map((emp) => [emp.id, emp]));
        list.forEach((item) => {
          if (!item || !item.id) return;
          const existing = byId.get(item.id);
          const matchedRole = item.roleId ? roles.find((r) => r.id === item.roleId) : null;
          byId.set(item.id, {
            ...existing,
            ...item,
            roleType: item.roleType || matchedRole?.systemType || existing?.roleType || 'employee',
          });
        });
        return Array.from(byId.values());
      });
    },
    [roles]
  );

  // Projects CRUD
  const addProject = useCallback(
    (payload, actorId) => {
      const nextId = generateNextId(projects, 'PRJ');
      const newProject = {
        ...payload,
        id: nextId,
        isActive: payload.isActive !== undefined ? payload.isActive : true,
        createdDate: todayIso(),
      };
      setProjects((prev) => [newProject, ...prev]);
      logActivity({
        actorId,
        category: 'project',
        title: `Created project ${newProject.name} (${newProject.id})`,
        description: `Client: ${newProject.clientName} • Priority: ${newProject.priority}`,
        projectId: newProject.id,
      });
      return newProject;
    },
    [projects, logActivity]
  );

  const updateProject = useCallback(
    (projectId, updates, actorId) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, ...updates } : p))
      );
      logActivity({
        actorId,
        category: 'project',
        title: `Updated project ${updates.name || projectId}`,
        description: updates.status ? `Project status: ${updates.status}` : 'Project details updated',
        projectId,
      });
    },
    [logActivity]
  );

  const toggleProjectActive = useCallback(
    (projectId, actorId) => {
      let label = 'updated';
      let projectName = projectId;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const nextActive = !p.isActive;
          label = nextActive ? 'Active' : 'Inactive';
          projectName = p.name;
          return { ...p, isActive: nextActive };
        })
      );
      logActivity({
        actorId,
        category: 'project',
        title: `Marked project ${projectName} ${label}`,
        description: `Project ${projectId} availability changed to ${label}`,
        projectId,
      });
    },
    [logActivity]
  );

  // Assignments CRUD
  const addAssignment = useCallback(
    (payload, actorId) => {
      const nextId = generateNextId(assignments, 'ASN');
      const newAssignment = {
        ...payload,
        id: nextId,
        assignedBy: actorId,
        status: payload.status || 'Active',
      };
      setAssignments((prev) => [newAssignment, ...prev]);

      const proj = projects.find((p) => p.id === payload.projectId);
      const assigneeId = payload.type === 'supervisor' ? payload.supervisorId : payload.employeeId;
      const assignee = employees.find((e) => e.id === assigneeId);

      logActivity({
        actorId,
        category: 'assignment',
        title: `Assigned ${payload.projectId} to ${assignee?.fullName || assigneeId}`,
        description: `${proj?.name || payload.projectId} (${payload.type === 'supervisor' ? 'Lead' : 'Employee'} allocation)`,
        projectId: payload.projectId,
      });

      pushNotification({
        targetRoles: [payload.type === 'supervisor' ? 'lead' : 'employee'],
        targetUserId: assigneeId,
        title: 'New project allocation',
        message: `You were assigned to ${proj?.name || payload.projectId} (${payload.projectId}).`,
        category: 'project',
        link: payload.type === 'supervisor' ? '/assignments' : '/my-tasks',
      });

      return newAssignment;
    },
    [assignments, projects, employees, logActivity, pushNotification]
  );

  const toggleAssignmentStatus = useCallback(
    (assignmentId, actorId) => {
      let nextStatus = '';
      setAssignments((prev) =>
        prev.map((a) => {
          if (a.id !== assignmentId) return a;
          nextStatus = a.status === 'Inactive' ? 'Active' : 'Inactive';
          return { ...a, status: nextStatus };
        })
      );
      logActivity({
        actorId,
        category: 'assignment',
        title: `Marked assignment ${assignmentId} ${nextStatus}`,
        description: `Allocation record toggled to ${nextStatus}`,
      });
    },
    [logActivity]
  );

  // Tasks CRUD + Work Logging + Lead Review Workflow
  const addTask = useCallback(
    (payload, actorId) => {
      const nextId = generateNextId(tasks, 'TSK');
      const progress =
        payload.status === 'Completed'
          ? 100
          : payload.progress !== undefined
            ? Number(payload.progress)
            : payload.status === 'Submitted for Review'
              ? 90
              : payload.status === 'In Progress'
                ? 45
                : 0;
      const newTask = {
        ...payload,
        id: nextId,
        createdBy: actorId,
        progress,
        estimatedHours: Number(payload.estimatedHours) || 8,
        actualHours: Number(payload.actualHours) || 0,
        workLogs: [],
        reviewHistory: [],
        isActive: payload.isActive !== undefined ? payload.isActive : true,
      };
      setTasks((prev) => [newTask, ...prev]);
      const assignee = employees.find((e) => e.id === newTask.assignedTo);
      logActivity({
        actorId,
        category: 'task',
        title: `Created task ${newTask.id}`,
        description: `Assigned "${newTask.title}" to ${assignee?.fullName || newTask.assignedTo}`,
        projectId: newTask.projectId,
      });
      pushNotification({
        targetRoles: ['employee'],
        targetUserId: newTask.assignedTo,
        title: `New task assigned: ${newTask.id}`,
        message: `"${newTask.title}" is due on ${newTask.dueDate}.`,
        category: 'task',
        link: '/my-tasks',
      });
      return newTask;
    },
    [tasks, employees, logActivity, pushNotification]
  );

  const updateTask = useCallback(
    (taskId, updates, actorId) => {
      let projectId = updates.projectId || null;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          projectId = updates.projectId || t.projectId;
          const nextStatus = updates.status || t.status;
          let nextProgress = updates.progress !== undefined ? Number(updates.progress) : t.progress;
          if (nextStatus === 'Completed') nextProgress = 100;
          else if (nextStatus === 'Submitted for Review' && nextProgress < 85) nextProgress = 90;
          else if (updates.status && updates.progress === undefined && t.progress === 100) nextProgress = 75;
          return {
            ...t,
            ...updates,
            estimatedHours:
              updates.estimatedHours !== undefined ? Number(updates.estimatedHours) : t.estimatedHours,
            actualHours: updates.actualHours !== undefined ? Number(updates.actualHours) : t.actualHours,
            status: nextStatus,
            progress: nextProgress,
          };
        })
      );
      logActivity({
        actorId,
        category: 'task',
        title: `Updated task ${taskId}`,
        description: updates.status
          ? `Status moved to ${updates.status}`
          : updates.title || 'Task details updated',
        projectId,
      });
    },
    [logActivity]
  );

  const toggleTaskActive = useCallback(
    (taskId, actorId) => {
      let nextState = '';
      let projectId = null;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          projectId = t.projectId;
          const isActive = !t.isActive;
          nextState = isActive ? 'Active' : 'Inactive';
          return { ...t, isActive };
        })
      );
      logActivity({
        actorId,
        category: 'task',
        title: `Marked task ${taskId} ${nextState}`,
        description: `Task visibility switched to ${nextState}`,
        projectId,
      });
    },
    [logActivity]
  );

  // Employee logs work description + hours (and optionally submits for Lead review)
  const logTaskWork = useCallback(
    ({ taskId, description, hours, date = todayIso(), nextStatus }, actorId) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;
      const numericHours = Math.max(0.5, Number(hours) || 0);
      const statusToApply = nextStatus || target.status;

      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          const newLog = {
            id: `WL-${Date.now()}`,
            date,
            employeeId: actorId,
            description,
            hours: numericHours,
            statusAfter: statusToApply,
          };
          const reviewHistory =
            statusToApply === 'Submitted for Review'
              ? [
                  ...(t.reviewHistory || []),
                  {
                    id: `REV-${Date.now()}`,
                    reviewerId: t.createdBy || 'EMP002',
                    action: 'Submitted',
                    comment: description,
                    date,
                  },
                ]
              : t.reviewHistory || [];
          const nextProg =
            statusToApply === 'Submitted for Review'
              ? Math.max(t.progress || 0, 90)
              : statusToApply === 'Completed'
                ? 100
                : Math.min(95, Math.max(t.progress || 0, Math.round(((t.actualHours + numericHours) / Math.max(t.estimatedHours || 1, 1)) * 100)));
          return {
            ...t,
            actualHours: Number(((Number(t.actualHours) || 0) + numericHours).toFixed(1)),
            status: statusToApply,
            progress: nextProg,
            workLogs: [newLog, ...(t.workLogs || [])],
            reviewHistory,
          };
        })
      );

      // Mirror work entry onto monthly Timesheet calendar automatically!
      setTimesheets((prev) => [
        {
          id: generateNextId(prev, 'TS'),
          employeeId: actorId,
          date,
          taskId: target.id,
          projectId: target.projectId,
          taskTitle: target.title,
          workDescription: description,
          hours: numericHours,
          status: statusToApply,
        },
        ...prev,
      ]);

      logActivity({
        actorId,
        category: 'task',
        title:
          statusToApply === 'Submitted for Review'
            ? `Submitted ${taskId} for Lead review`
            : `Logged ${numericHours}h on ${taskId}`,
        description,
        projectId: target.projectId,
      });

      if (statusToApply === 'Submitted for Review') {
        const emp = employees.find((e) => e.id === actorId);
        pushNotification({
          targetRoles: ['lead'],
          targetUserId: target.createdBy || emp?.reportingManagerId || 'EMP002',
          title: `Task submitted for review: ${taskId}`,
          message: `${emp?.fullName || actorId} submitted "${target.title}" (${numericHours}h logged).`,
          category: 'task',
          link: '/tasks',
        });
      }
    },
    [tasks, employees, logActivity, pushNotification]
  );

  // Lead approves or returns a submitted task
  const reviewTask = useCallback(
    (taskId, decision, comment, reviewerId) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;
      const isApproved = decision === 'Approved';
      const nextStatus = isApproved ? 'Completed' : 'In Progress';

      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            status: nextStatus,
            progress: isApproved ? 100 : Math.min(t.progress, 75),
            reviewHistory: [
              ...(t.reviewHistory || []),
              {
                id: `REV-${Date.now()}`,
                reviewerId,
                action: isApproved ? 'Approved' : 'Returned',
                comment:
                  comment ||
                  (isApproved ? 'Approved and marked completed.' : 'Returned for updates.'),
                date: todayIso(),
              },
            ],
          };
        })
      );

      logActivity({
        actorId: reviewerId,
        category: 'task',
        title: isApproved
          ? `Approved task ${taskId}`
          : `Returned task ${taskId} for correction`,
        description: comment || `${target.title}`,
        projectId: target.projectId,
      });

      pushNotification({
        targetRoles: ['employee'],
        targetUserId: target.assignedTo,
        title: isApproved ? `Task approved: ${taskId}` : `Correction requested: ${taskId}`,
        message: comment || (isApproved ? `"${target.title}" marked Completed.` : `"${target.title}" returned to In Progress.`),
        category: 'task',
        link: '/my-tasks',
      });
    },
    [tasks, logActivity, pushNotification]
  );

  // Multi-stage Leave Workflow
  const applyLeave = useCallback(
    (payload, actorId) => {
      const nextId = generateNextId(leaves, 'LEV');
      const emp = employees.find((e) => e.id === actorId);
      const newLeave = {
        ...payload,
        id: nextId,
        employeeId: actorId,
        appliedDate: todayIso(),
        status: 'Pending with Lead',
        leadReviewedBy: null,
        leadReviewedDate: null,
        leadRemarks: '',
        adminReviewedBy: null,
        adminReviewedDate: null,
        adminRemarks: '',
      };
      setLeaves((prev) => [newLeave, ...prev]);

      const leadId = emp?.reportingManagerId || 'EMP002';
      logActivity({
        actorId,
        category: 'leave',
        title: `Submitted ${newLeave.leaveType} (${newLeave.id})`,
        description: `${newLeave.days} day(s) requested from ${newLeave.fromDate} to ${newLeave.toDate} — Pending with Lead`,
      });

      pushNotification({
        targetRoles: ['lead'],
        targetUserId: leadId,
        title: 'New leave request pending with Lead',
        message: `${emp?.fullName || actorId} requested ${newLeave.days} day(s) of ${newLeave.leaveType}.`,
        category: 'leave',
        link: '/leaves',
      });

      return newLeave;
    },
    [leaves, employees, logActivity, pushNotification]
  );

  // Lead recommends or declines leave
  const leadReviewLeave = useCallback(
    (leaveId, decision, remarks, reviewerId) => {
      // decision: 'Recommended by Lead' | 'Declined by Lead'
      const target = leaves.find((l) => l.id === leaveId);
      if (!target) return;
      setLeaves((prev) =>
        prev.map((l) =>
          l.id === leaveId
            ? {
                ...l,
                status: decision,
                leadReviewedBy: reviewerId,
                leadReviewedDate: todayIso(),
                leadRemarks: remarks || '',
              }
            : l
        )
      );
      const emp = employees.find((e) => e.id === target.employeeId);
      logActivity({
        actorId: reviewerId,
        category: 'leave',
        title: `${decision} (${leaveId})`,
        description: `${emp?.fullName || target.employeeId} • ${target.days} day(s) ${target.leaveType}`,
      });
      if (decision === 'Recommended by Lead') {
        pushNotification({
          targetRoles: ['admin'],
          targetUserId: null,
          title: `Leave recommended by Lead: ${leaveId}`,
          message: `${emp?.fullName || target.employeeId}'s ${target.leaveType} is ready for HR approval.`,
          category: 'leave',
          link: '/leaves',
        });
      }
      pushNotification({
        targetRoles: ['employee'],
        targetUserId: target.employeeId,
        title: `Leave update: ${decision}`,
        message: remarks || `Your request ${leaveId} was updated to ${decision}.`,
        category: 'leave',
        link: '/leaves',
      });
    },
    [leaves, employees, logActivity, pushNotification]
  );

  // Admin (HR) gives final Approved / Rejected by Admin decision
  const adminReviewLeave = useCallback(
    (leaveId, decision, remarks, reviewerId) => {
      // decision: 'Approved' | 'Rejected by Admin'
      const target = leaves.find((l) => l.id === leaveId);
      if (!target) return;
      setLeaves((prev) =>
        prev.map((l) =>
          l.id === leaveId
            ? {
                ...l,
                status: decision,
                adminReviewedBy: reviewerId,
                adminReviewedDate: todayIso(),
                adminRemarks: remarks || '',
              }
            : l
        )
      );
      if (decision === 'Approved') {
        setEmployees((prev) =>
          prev.map((emp) => {
            if (emp.id !== target.employeeId) return emp;
            const currentBal =
              emp.leaveBalance?.[target.leaveType] ?? DEFAULT_LEAVE_QUOTA[target.leaveType] ?? 0;
            return {
              ...emp,
              leaveBalance: {
                ...emp.leaveBalance,
                [target.leaveType]: Math.max(0, currentBal - target.days),
              },
            };
          })
        );
      }
      const emp = employees.find((e) => e.id === target.employeeId);
      logActivity({
        actorId: reviewerId,
        category: 'leave',
        title: `${decision} (${leaveId})`,
        description: `Final HR decision for ${emp?.fullName || target.employeeId} (${target.days} day(s))`,
      });
      pushNotification({
        targetRoles: ['employee'],
        targetUserId: target.employeeId,
        title: `Leave ${decision.toLowerCase()}: ${leaveId}`,
        message: remarks || `HR marked your ${target.leaveType} as ${decision}.`,
        category: 'leave',
        link: '/leaves',
      });
    },
    [leaves, employees, logActivity, pushNotification]
  );

  const cancelLeave = useCallback(
    (leaveId, actorId) => {
      setLeaves((prev) =>
        prev.filter((l) => !(l.id === leaveId && l.status === 'Pending with Lead'))
      );
      logActivity({
        actorId,
        category: 'leave',
        title: `Cancelled leave request ${leaveId}`,
        description: 'Pending leave application withdrawn by employee',
      });
    },
    [logActivity]
  );

  // Timesheet direct logging
  const addTimesheetEntry = useCallback(
    (entry, actorId) => {
      const nextEntry = {
        ...entry,
        id: generateNextId(timesheets, 'TS'),
        employeeId: actorId,
        hours: Number(entry.hours) || 1,
      };
      setTimesheets((prev) => [nextEntry, ...prev]);
      logActivity({
        actorId,
        category: 'task',
        title: `Logged ${nextEntry.hours}h on ${nextEntry.date}`,
        description: `${nextEntry.taskTitle} — ${nextEntry.workDescription}`,
        projectId: nextEntry.projectId,
      });
      return nextEntry;
    },
    [timesheets, logActivity]
  );

  // Notifications
  const markNotificationRead = useCallback((id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const toggleNotificationRead = useCallback((id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n)));
  }, []);

  const markAllNotificationsRead = useCallback((ids) => {
    const idSet = new Set(ids);
    setNotifications((prev) => prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n)));
  }, []);

  const updatePreferences = useCallback((updates) => {
    setPreferences((prev) => ({ ...prev, ...updates }));
  }, []);

  const resetDemoData = useCallback(() => {
    setRoles(initialRoles);
    setEmployees(initialEmployees);
    setProjects(initialProjects);
    setAssignments(initialAssignments);
    setTasks(initialTasks);
    setLeaves(initialLeaves);
    setTimesheets(initialTimesheets);
    setActivities(initialActivities);
    setNotifications(initialNotifications);
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  // Derived helper selectors
  const getProjectProgress = useCallback(
    (projectId) => {
      const projectTasks = tasks.filter((t) => t.projectId === projectId && t.isActive !== false);
      if (projectTasks.length === 0) {
        const proj = projects.find((p) => p.id === projectId);
        return proj?.status === 'Completed' ? 100 : 0;
      }
      const total = projectTasks.reduce((sum, t) => sum + (Number(t.progress) || 0), 0);
      return Math.round(total / projectTasks.length);
    },
    [tasks, projects]
  );

  const getSupervisorProjects = useCallback(
    (leadId) => {
      const projIds = assignments
        .filter((a) => a.type === 'supervisor' && a.supervisorId === leadId && a.status !== 'Inactive')
        .map((a) => a.projectId);
      const uniqueIds = new Set(projIds);
      return projects.filter((p) => uniqueIds.has(p.id));
    },
    [assignments, projects]
  );

  const getSupervisorTeamIds = useCallback(
    (leadId) => {
      const directReports = employees
        .filter((e) => e.reportingManagerId === leadId)
        .map((e) => e.id);
      const projIds = new Set(
        assignments
          .filter((a) => a.type === 'supervisor' && a.supervisorId === leadId && a.status !== 'Inactive')
          .map((a) => a.projectId)
      );
      const assignedEmpIds = assignments
        .filter((a) => a.type === 'employee' && projIds.has(a.projectId) && a.status !== 'Inactive')
        .map((a) => a.employeeId);
      return [...new Set([...directReports, ...assignedEmpIds].filter(Boolean))];
    },
    [employees, assignments]
  );

  const getEmployeeProjects = useCallback(
    (employeeId) => {
      const projIds = new Set(
        assignments
          .filter((a) => a.type === 'employee' && a.employeeId === employeeId && a.status !== 'Inactive')
          .map((a) => a.projectId)
      );
      return projects.filter((p) => projIds.has(p.id));
    },
    [assignments, projects]
  );

  const getProjectSupervisor = useCallback(
    (projectId) => {
      const asn = assignments.find(
        (a) => a.type === 'supervisor' && a.projectId === projectId && a.status !== 'Inactive'
      );
      if (!asn) return null;
      return employees.find((e) => e.id === asn.supervisorId) || null;
    },
    [assignments, employees]
  );

  const getProjectEmployees = useCallback(
    (projectId) => {
      const empIds = [
        ...new Set(
          assignments
            .filter((a) => a.type === 'employee' && a.projectId === projectId && a.status !== 'Inactive')
            .map((a) => a.employeeId)
            .filter(Boolean)
        ),
      ];
      return empIds.map((id) => employees.find((e) => e.id === id)).filter(Boolean);
    },
    [assignments, employees]
  );

  const value = useMemo(
    () => ({
      roles,
      employees,
      projects,
      assignments,
      tasks,
      leaves,
      timesheets,
      libraryDocs,
      activities,
      notifications,
      preferences,
      addRole,
      updateRole,
      toggleRoleStatus,
      upsertRole,
      upsertRoles,
      addEmployee,
      updateEmployee,
      toggleEmployeeStatus,
      upsertEmployee,
      upsertEmployees,
      logActivity,
      addProject,
      updateProject,
      toggleProjectActive,
      addAssignment,
      toggleAssignmentStatus,
      addTask,
      updateTask,
      toggleTaskActive,
      logTaskWork,
      reviewTask,
      applyLeave,
      leadReviewLeave,
      adminReviewLeave,
      cancelLeave,
      addTimesheetEntry,
      markNotificationRead,
      toggleNotificationRead,
      markAllNotificationsRead,
      updatePreferences,
      resetDemoData,
      getProjectProgress,
      getSupervisorProjects,
      getSupervisorTeamIds,
      getLeadProjects: getSupervisorProjects,
      getLeadTeamIds: getSupervisorTeamIds,
      getEmployeeProjects,
      getProjectSupervisor,
      getProjectEmployees,
    }),
    [
      roles,
      employees,
      projects,
      assignments,
      tasks,
      leaves,
      timesheets,
      libraryDocs,
      activities,
      notifications,
      preferences,
      addRole,
      updateRole,
      toggleRoleStatus,
      upsertRole,
      upsertRoles,
      addEmployee,
      updateEmployee,
      toggleEmployeeStatus,
      upsertEmployee,
      upsertEmployees,
      logActivity,
      addProject,
      updateProject,
      toggleProjectActive,
      addAssignment,
      toggleAssignmentStatus,
      addTask,
      updateTask,
      toggleTaskActive,
      logTaskWork,
      reviewTask,
      applyLeave,
      leadReviewLeave,
      adminReviewLeave,
      cancelLeave,
      addTimesheetEntry,
      markNotificationRead,
      toggleNotificationRead,
      markAllNotificationsRead,
      updatePreferences,
      resetDemoData,
      getProjectProgress,
      getSupervisorProjects,
      getSupervisorTeamIds,
      getEmployeeProjects,
      getProjectSupervisor,
      getProjectEmployees,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
