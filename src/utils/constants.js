export const STORAGE_KEYS = {
  AUTH: 'samvidtrax_auth_v2',
  ROLES: 'samvidtrax_roles_v2',
  EMPLOYEES: 'samvidtrax_employees_v2',
  PROJECTS: 'samvidtrax_projects_v2',
  ASSIGNMENTS: 'samvidtrax_assignments_v2',
  TASKS: 'samvidtrax_tasks_v2',
  LEAVES: 'samvidtrax_leaves_v2',
  TIMESHEETS: 'samvidtrax_timesheets_v2',
  ACTIVITIES: 'samvidtrax_activities_v2',
  NOTIFICATIONS: 'samvidtrax_notifications_v2',
  PREFERENCES: 'samvidtrax_prefs_v2',
};

export const ROLE_META = {
  ceo: { label: 'CEO', designation: 'Overall', badgeTone: 'navy' },
  admin: { label: 'Admin', designation: 'HR', badgeTone: 'purple' },
  lead: { label: 'Lead', designation: 'Supervisor', badgeTone: 'primary' },
  employee: { label: 'Employee', designation: 'Employee', badgeTone: 'info' },
};

export const APP_MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'roles', label: 'Roles & Permissions' },
  { key: 'employees', label: 'Employees' },
  { key: 'hierarchy', label: 'Org Hierarchy' },
  { key: 'projects', label: 'Projects' },
  { key: 'assignments', label: 'Project Assignments' },
  { key: 'tasks', label: 'Employee Activities' },
  { key: 'timesheet', label: 'Timesheet' },
  { key: 'leaves', label: 'Leave Management' },
  { key: 'notifications', label: 'Notifications & Activity' },
  { key: 'reports', label: 'Reports & Analytics' },
  { key: 'library', label: 'Document Library' },
  { key: 'calculator', label: 'Calculator Utility' },
  { key: 'settings', label: 'Settings' },
];

export const PERMISSION_ACTIONS = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'manage', label: 'Manage' },
];

export const DEPARTMENTS = [
  'Executive Leadership',
  'Human Resources',
  'Engineering',
  'Product Design',
  'Cloud Ops',
  'QA & Testing',
  'Data Analytics',
];

export const PROJECT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

export const PROJECT_STATUSES = [
  'Planning',
  'In Progress',
  'On Hold',
  'Completed',
  'Cancelled',
];

// Required Task Statuses with exact color semantics
export const TASK_STATUSES = [
  'Pending',
  'In Progress',
  'Submitted for Review',
  'Completed',
  'On Hold',
];

export const TASK_STATUS_COLORS = {
  Completed: '#16A34A',            // Green
  'In Progress': '#2563EB',        // Blue
  Pending: '#64748B',              // Grey
  'Submitted for Review': '#EA580C', // Orange
  'On Hold': '#EAB308',            // Yellow
};

export const LEAVE_TYPES = [
  'Casual Leave',
  'Sick Leave',
  'Earned Leave',
  'Personal Leave',
];

export const LEAVE_STATUSES = [
  'Pending with Lead',
  'Recommended by Lead',
  'Declined by Lead',
  'Approved',
  'Rejected by Admin',
];

export const DEFAULT_LEAVE_QUOTA = {
  'Casual Leave': 12,
  'Sick Leave': 10,
  'Earned Leave': 15,
  'Personal Leave': 5,
};

export const LIBRARY_CATEGORIES = [
  'HR Policies',
  'Engineering Specs',
  'Onboarding Guides',
  'Brand & Templates',
  'Operations SOPs',
];

// Reference date aligned to current date so calendars & overdue highlights match cleanly
export const REFERENCE_TODAY = '2026-12-24';

export const CHART_COLORS = {
  primary: '#004071',
  indigo: '#005B9E',
  sky: '#0284C7',
  success: '#16A34A',
  orange: '#EA580C',
  warning: '#EAB308',
  danger: '#C4161C',
  purple: '#7C3AED',
  slate: '#64748B',
  navy: '#002847',
};

export const DEMO_ACCOUNTS = [
  {
    employeeId: 'EMP001',
    password: 'password123',
    roleType: 'ceo',
    label: 'CEO',
    displayDesignation: 'Overall',
    name: 'Aarav Mehta',
  },
  {
    employeeId: 'EMP013',
    password: 'password123',
    roleType: 'admin',
    label: 'Admin',
    displayDesignation: 'HR',
    name: 'Kavya Krishnan',
  },
  {
    employeeId: 'EMP002',
    password: 'password123',
    roleType: 'lead',
    label: 'Lead',
    displayDesignation: 'Supervisor',
    name: 'Priya Nair',
  },
  {
    employeeId: 'EMP003',
    password: 'password123',
    roleType: 'employee',
    label: 'Employee',
    displayDesignation: 'Employee',
    name: 'Rohan Kulkarni',
  },
];
