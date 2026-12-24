import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { DEMO_ACCOUNTS } from '../../utils/constants';
import { formatRelativeTime } from '../../utils/formatters';
import { Avatar } from '../Common/Avatar';
import { Modal } from '../Modals/Modal';
import './Header.css';

const ROUTE_LABELS = {
  dashboard: 'Dashboard',
  roles: 'Roles & Permissions',
  employees: 'Employees',
  hierarchy: 'Organizational Hierarchy',
  projects: 'Projects',
  assignments: 'Project Assignments',
  tasks: 'Task Management',
  'my-tasks': 'Assigned Projects / Tasks',
  timesheet: 'Timesheet Calendar',
  leaves: 'Leave Management',
  library: 'Library',
  calculator: 'Calculator',
  notifications: 'Notifications & Activity',
  reports: 'Reports & Analytics',
  settings: 'Settings',
};

export function Header({ onOpenMobile }) {
  const { currentUser, roleType, logout } = useAuth();
  const {
    employees,
    projects,
    tasks,
    roles,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    getSupervisorProjects,
  } = useData();

  const location = useLocation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  // Close popovers on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Build Breadcrumbs dynamically
  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    const items = [{ label: 'SamvidTrax', to: '/dashboard' }];
    parts.forEach((part, idx) => {
      const to = `/${parts.slice(0, idx + 1).join('/')}`;
      if (ROUTE_LABELS[part]) {
        items.push({ label: ROUTE_LABELS[part], to });
      } else if (parts[idx - 1] === 'employees') {
        const emp = employees.find((e) => e.id === part);
        items.push({ label: emp ? `${emp.fullName}` : part, to });
      } else if (parts[idx - 1] === 'projects') {
        const proj = projects.find((p) => p.id === part);
        items.push({ label: proj ? proj.name : part, to });
      } else {
        items.push({ label: part, to });
      }
    });
    return items;
  }, [location.pathname, employees, projects]);

  // Role-scoped notifications
  const visibleNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => {
      if (n.targetUserId) return n.targetUserId === currentUser.id;
      return (n.targetRoles || []).includes(roleType);
    });
  }, [notifications, currentUser, roleType]);

  const unreadIds = useMemo(
    () => visibleNotifications.filter((n) => !n.read).map((n) => n.id),
    [visibleNotifications]
  );

  // Role-scoped global search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results = [];

    if (roleType === 'ceo' || roleType === 'admin') {
      employees.forEach((e) => {
        if (
          e.fullName.toLowerCase().includes(q) ||
          e.id.toLowerCase().includes(q) ||
          e.department.toLowerCase().includes(q)
        ) {
          results.push({
            id: `emp-${e.id}`,
            title: e.fullName,
            meta: `${e.id} • ${e.jobTitle || e.designation}`,
            tag: 'Employee',
            to: `/employees/${e.id}`,
          });
        }
      });
      projects.forEach((p) => {
        if (
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          p.clientName.toLowerCase().includes(q)
        ) {
          results.push({
            id: `prj-${p.id}`,
            title: p.name,
            meta: `${p.id} • ${p.clientName}`,
            tag: 'Project',
            to: `/projects/${p.id}`,
          });
        }
      });
      if (roleType === 'ceo') {
        roles.forEach((r) => {
          if (r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q)) {
            results.push({
              id: `role-${r.id}`,
              title: r.name,
              meta: r.description,
              tag: 'Role',
              to: '/roles',
            });
          }
        });
      }
    } else if (roleType === 'lead' && currentUser) {
      const leadProjects = getSupervisorProjects(currentUser.id);
      const leadProjIds = new Set(leadProjects.map((p) => p.id));
      leadProjects.forEach((p) => {
        if (p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)) {
          results.push({
            id: `prj-${p.id}`,
            title: p.name,
            meta: `${p.id} • ${p.clientName}`,
            tag: 'Project',
            to: `/projects/${p.id}`,
          });
        }
      });
      tasks.forEach((t) => {
        if (
          leadProjIds.has(t.projectId) &&
          (t.title.toLowerCase().includes(q) || t.id.toLowerCase().includes(q))
        ) {
          results.push({
            id: `tsk-${t.id}`,
            title: t.title,
            meta: `${t.id} • ${t.status}`,
            tag: 'Task',
            to: '/tasks',
          });
        }
      });
    } else if (roleType === 'employee' && currentUser) {
      tasks.forEach((t) => {
        if (
          t.assignedTo === currentUser.id &&
          (t.title.toLowerCase().includes(q) || t.id.toLowerCase().includes(q))
        ) {
          results.push({
            id: `tsk-${t.id}`,
            title: t.title,
            meta: `${t.id} • Due ${t.dueDate}`,
            tag: 'My Task',
            to: '/my-tasks',
          });
        }
      });
    }

    return results.slice(0, 7);
  }, [searchQuery, roleType, employees, projects, roles, tasks, currentUser, getSupervisorProjects]);

  const handleLogout = () => {
    setProfileOpen(false);
    logout();
    navigate('/login');
  };

  return (
    <>
      <header className="top-header">
        <div className="header-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onOpenMobile}
            aria-label="Open navigation menu"
          >
            <Menu size={19} />
          </button>

          <nav className="breadcrumbs" aria-label="Breadcrumb">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={crumb.to + idx}>
                  {idx > 0 && (
                    <span className="breadcrumb-sep" aria-hidden="true">
                      <ChevronRight size={14} />
                    </span>
                  )}
                  {isLast ? (
                    <span className="breadcrumb-current">{crumb.label}</span>
                  ) : (
                    <Link to={crumb.to} className="breadcrumb-link">
                      {crumb.label}
                    </Link>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        <div className="header-right">
          {/* Global Search */}
          <div className="global-search" ref={searchRef}>
            <span className="global-search-icon">
              <Search size={15} />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              className="global-search-input"
              placeholder="Search workspace..."
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              aria-label="Global search"
            />
            <span className="global-search-kbd">⌘K</span>

            {searchOpen && searchQuery.trim().length > 0 && (
              <div className="search-results-popover">
                {searchResults.length === 0 ? (
                  <div style={{ padding: '14px 12px', fontSize: 12, color: '#64748B', textAlign: 'center' }}>
                    No permitted results for &ldquo;{searchQuery}&rdquo;
                  </div>
                ) : (
                  searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      className="search-result-item"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        navigate(res.to);
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="search-result-title truncate">{res.title}</div>
                        <div className="search-result-meta truncate">{res.meta}</div>
                      </div>
                      <span className="search-result-tag">{res.tag}</span>
                    </button>
                  ))
                )}
                <div style={{ padding: '10px 14px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm w-full"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate('/notifications');
                    }}
                  >
                    View All Notifications &amp; Activity
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Notifications */}
          <div className="header-dropdown-wrap" ref={notifRef}>
            <button
              type="button"
              className="header-icon-btn"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
              }}
              aria-label="Notifications"
            >
              <Bell size={18} />
              {unreadIds.length > 0 && <span className="notif-badge">{unreadIds.length}</span>}
            </button>

            {notifOpen && (
              <div className="header-popover">
                <div className="popover-head">
                  <span className="popover-title">Notifications</span>
                  {unreadIds.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => markAllNotificationsRead(unreadIds)}
                    >
                      <CheckCheck size={14} />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="popover-list">
                  {visibleNotifications.length === 0 ? (
                    <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: 13, color: '#64748B' }}>
                      You&apos;re all caught up.
                    </div>
                  ) : (
                    visibleNotifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className={`notif-item ${!n.read ? 'unread' : ''}`}
                        onClick={() => {
                          markNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.link) navigate(n.link);
                        }}
                      >
                        <span className={`notif-dot ${n.read ? 'read' : ''}`} />
                        <div className="notif-content">
                          <div className="notif-title">{n.title}</div>
                          <div className="notif-msg">{n.message}</div>
                          <div className="notif-time">{formatRelativeTime(n.timestamp)}</div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
                <div style={{ padding: '10px 14px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm w-full"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate('/notifications');
                    }}
                  >
                    View All Notifications &amp; Activity
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Help & Support */}
          <button
            type="button"
            className="header-icon-btn"
            onClick={() => setHelpOpen(true)}
            title="Help & Support"
            aria-label="Help & Support"
          >
            <HelpCircle size={18} />
          </button>

          <span className="header-divider" aria-hidden="true" />

          {/* User Profile Dropdown */}
          <div className="header-dropdown-wrap" ref={profileRef}>
            <button
              type="button"
              className="profile-trigger"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-haspopup="menu"
            >
              <Avatar
                name={currentUser?.fullName}
                src={currentUser?.profileImage}
                size="sm"
              />
              <div className="profile-meta">
                <span className="profile-name">{currentUser?.fullName}</span>
                <span className="profile-role">{currentUser?.designation}</span>
              </div>
              <ChevronDown size={15} className="text-muted" />
            </button>

            {profileOpen && (
              <div className="header-popover narrow">
                <div className="profile-menu-head">
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>
                    {currentUser?.fullName}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                    {currentUser?.id} • {currentUser?.email}
                  </div>
                </div>
                <div className="profile-menu-list">
                  <button
                    type="button"
                    className="profile-menu-btn"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                  >
                    <User size={16} />
                    My Profile
                  </button>
                  <button
                    type="button"
                    className="profile-menu-btn"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings?tab=preferences');
                    }}
                  >
                    <Settings size={16} />
                    Workspace Settings
                  </button>
                  <button
                    type="button"
                    className="profile-menu-btn"
                    onClick={() => {
                      setProfileOpen(false);
                      setHelpOpen(true);
                    }}
                  >
                    <ShieldCheck size={16} />
                    Access Guide
                  </button>
                  <hr className="divider" style={{ margin: '6px 0' }} />
                  <button
                    type="button"
                    className="profile-menu-btn danger"
                    onClick={handleLogout}
                  >
                    <LogOut size={16} />
                    Sign Out
                  </button>
                </div>
                <div style={{ padding: '10px 14px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm w-full"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate('/notifications');
                    }}
                  >
                    View All Notifications &amp; Activity
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Help & Support Modal */}
      <Modal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Help & Support"
        subtitle="SamvidTrax Enterprise Platform — Role Access & Quick Reference"
        size="md"
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setHelpOpen(false)}>
            Got it
          </button>
        }
      >
        <div className="info-banner" style={{ marginBottom: 14 }}>
          <ShieldCheck size={18} />
          <div>
            <strong>Active Role: {roleType.toUpperCase()}</strong> ({currentUser?.id}). Navigation
            and data views are strictly scoped by your organization&apos;s RBAC policy.
          </div>
        </div>
        <div className="help-grid">
          <div className="help-card">
            <h4>Local Persistence</h4>
            <p>
              All creates, edits, approvals, and status updates are persisted in your browser&apos;s
              LocalStorage. Reset demo data anytime under Settings.
            </p>
          </div>
          <div className="help-card">
            <h4>Global Search Shortcut</h4>
            <p>
              Press <strong>Ctrl + K</strong> (or <strong>Cmd + K</strong>) anywhere inside the
              app to jump directly to permitted employees, projects, or tasks.
            </p>
          </div>
          <div className="help-card" style={{ gridColumn: '1 / -1' }}>
            <h4>Demo Role Credentials</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <div
                  key={acc.employeeId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    padding: '6px 10px',
                    background: '#FFFFFF',
                    borderRadius: 6,
                    border: '1px solid #E2E8F0',
                  }}
                >
                  <span>
                    <strong>{acc.label}:</strong> {acc.name}
                  </span>
                  <span className="mono-id">
                    {acc.employeeId} / {acc.password}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="help-card" style={{ gridColumn: '1 / -1' }}>
            <h4>Internal IT Operations Desk</h4>
            <p>
              For account activation, policy exceptions, or access upgrades, reach out to{' '}
              <strong>ops-helpdesk@samvidtrax.com</strong> or extension <strong>4410</strong>.
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
}
