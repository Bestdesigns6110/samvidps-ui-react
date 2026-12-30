import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  FileSpreadsheet,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Network,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ROLE_META } from '../../utils/constants';
import { Avatar } from '../Common/Avatar';
import samvidLogo from '../../assets/samvid-logo.png';
import './Sidebar.css';

export function BrandLogo({ size = 'md', className = '' }) {
  return (
    <span className={`brand-logo brand-logo-${size} ${className}`.trim()}>
      <img src={samvidLogo} alt="Samvid" className="brand-logo-img" />
    </span>
  );
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const { currentUser, roleType, logout } = useAuth();
  const { leaves, notifications, getSupervisorTeamIds } = useData();
  const navigate = useNavigate();
  const location = useLocation();
  const [openGroups, setOpenGroups] = useState({});

  const pendingLeaveBadge = React.useMemo(() => {
    if (!currentUser) return 0;
    if (roleType === 'lead') {
      const teamIds = new Set(getSupervisorTeamIds(currentUser.id));
      return leaves.filter((l) => l.status === 'Pending with Lead' && teamIds.has(l.employeeId)).length;
    }
    if (roleType === 'admin') {
      return leaves.filter((l) => l.status === 'Recommended by Lead').length;
    }
    if (roleType === 'employee') {
      return leaves.filter(
        (l) =>
          (l.status === 'Pending with Lead' || l.status === 'Recommended by Lead') &&
          l.employeeId === currentUser.id
      ).length;
    }
    return 0;
  }, [roleType, currentUser, leaves, getSupervisorTeamIds]);

  const unreadNotifBadge = React.useMemo(() => {
    if (!currentUser) return 0;
    return notifications.filter((n) => {
      if (n.read) return false;
      if (n.targetUserId) return n.targetUserId === currentUser.id;
      return (n.targetRoles || []).includes(roleType);
    }).length;
  }, [notifications, currentUser, roleType]);

  // Employee Dashboard sidebar menu
  const employeeSections = [
    {
      label: 'My Workspace',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/my-tasks', label: 'Assigned Projects / Tasks', icon: CheckSquare },
        { to: '/timesheet', label: 'Timesheet', icon: CalendarDays },
        {
          to: '/leaves',
          label: 'Leave Application',
          icon: CalendarClock,
          badge: pendingLeaveBadge > 0 ? pendingLeaveBadge : null,
        },
        { to: '/library', label: 'Library', icon: BookOpen },
        { to: '/calculator', label: 'Calculator', icon: Calculator },
      ],
    },
  ];

  // CEO, Admin (HR), and Lead (Supervisor) navigation sections

  const managementSections = [
    {
      // label: 'Workspace',
      items: [
        {
          to: '/dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
          roles: ['ceo', 'admin', 'lead'],
        },
        {
          to: '/employees',
          label: 'Employees',
          icon: Users,
          roles: ['ceo', 'admin'],
        },

        {
          to: '/clients',
          label: 'Clients',
          icon: Building2,
          roles: ['ceo'],
        },
        {
          to: '/bid-requests',
          label: 'Bid Requests',
          icon: FileSpreadsheet,
          roles: ['ceo'],
        },

        {
          to: '/projects',
          label: 'Projects',
          icon: Briefcase,
          roles: ['ceo', 'admin', 'lead'],
        },

        // {
        //   to: '/hierarchy',
        //   label: 'Org Hierarchy',
        //   icon: Network,
        //   roles: ['ceo', 'admin', 'lead'],
        // },



        {
          to: '/assignments',
          label: 'Project Assignment List',
          icon: GitBranch,
          roles: ['ceo', 'admin', 'lead'],
        },
        {
          to: '/tasks',
          label: 'Employee Activities',
          icon: CheckSquare,
          roles: ['ceo', 'admin', 'lead'],
        },
        {
          to: '/timesheet',
          label: 'Timesheet',
          icon: CalendarDays,
          roles: ['ceo', 'admin', 'lead'],
        },
        {
          to: '/leaves',
          label: 'Leave Management',
          icon: CalendarClock,
          roles: ['ceo', 'admin', 'lead'],
          badge: pendingLeaveBadge > 0 ? pendingLeaveBadge : null,
        },


        {
          key: 'project-setup',
          label: 'Project Setup',
          icon: Layers,
          roles: ['ceo', 'admin', 'lead'],
          children: [
            {
              to: '/packages',
              label: 'Packages',
              icon: Package,
              roles: ['ceo', 'admin', 'lead'],
            },
            {
              to: '/activities',
              label: 'Activities',
              icon: Activity,
              roles: ['ceo', 'admin', 'lead'],
            },
          ],
        },


      ],
    },
    // {
    //   label: 'Governance & Insights',
    //   items: [
    //     {
    //       to: '/roles',
    //       label: 'Roles & Permissions',
    //       icon: ShieldCheck,
    //       roles: ['ceo'],
    //     },
    //     {
    //       to: '/notifications',
    //       label: 'Notifications & Activity',
    //       icon: Bell,
    //       roles: ['ceo', 'admin', 'lead'],
    //       badge: unreadNotifBadge > 0 ? unreadNotifBadge : null,
    //     },
    //     {
    //       to: '/reports',
    //       label: 'Reports & Analytics',
    //       icon: BarChart3,
    //       roles: ['ceo', 'admin', 'lead'],
    //     },
    //     {
    //       to: '/settings',
    //       label: 'Settings',
    //       icon: Settings,
    //       roles: ['ceo', 'admin', 'lead'],
    //     },
    //   ],
    // },
  ];

  const navSections = roleType === 'employee' ? employeeSections : managementSections;
  const roleInfo = ROLE_META[roleType] || { label: roleType, designation: 'User' };

  // Auto-open dropdown group containing the active route
  useEffect(() => {
    const activeGroupKeys = [];
    navSections.forEach((section) => {
      section.items.forEach((item) => {
        if (Array.isArray(item.children)) {
          const matches = item.children.some((child) =>
            location.pathname.startsWith(child.to)
          );
          if (matches && item.key) activeGroupKeys.push(item.key);
        }
      });
    });
    if (activeGroupKeys.length > 0) {
      setOpenGroups((prev) => {
        const next = { ...prev };
        activeGroupKeys.forEach((k) => {
          next[k] = true;
        });
        return next;
      });
    }
  }, [location.pathname]);

  const toggleGroup = (key) => {
    if (collapsed && onToggleCollapse) {
      onToggleCollapse();
      setOpenGroups((prev) => ({ ...prev, [key]: true }));
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <aside
      className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
      aria-label="Primary Navigation"
    >
      <div className="sidebar-brand">
        <NavLink to="/dashboard" className="brand-link" onClick={onCloseMobile}>
          <BrandLogo size={collapsed ? 'sm' : 'md'} />
        </NavLink>

        {!collapsed && (
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={onToggleCollapse}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={16} />
          </button>
        )}

        <button
          type="button"
          className="sidebar-mobile-close"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
        >
          <X size={18} />
        </button>
      </div>

      {collapsed && (
        <div className="sidebar-expand-row">
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen size={16} />
          </button>
        </div>
      )}

      <nav className="sidebar-nav">
        {navSections.map((section) => {
          const visibleItems = section.items.filter(
            (item) => !item.roles || item.roles.includes(roleType)
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={section.label} className="nav-section">
              <div className="nav-section-label">{section.label}</div>
              {visibleItems.map((item) => {
                const Icon = item.icon;
                if (Array.isArray(item.children)) {
                  const visibleChildren = item.children.filter(
                    (child) => !child.roles || child.roles.includes(roleType)
                  );
                  if (visibleChildren.length === 0) return null;
                  const isOpen = Boolean(openGroups[item.key]);
                  const hasActiveChild = visibleChildren.some((child) =>
                    location.pathname.startsWith(child.to)
                  );
                  return (
                    <div key={item.key} className="nav-group">
                      <button
                        type="button"
                        title={collapsed ? item.label : undefined}
                        className={`nav-item nav-group-trigger ${hasActiveChild ? 'has-active' : ''}`}
                        aria-expanded={isOpen}
                        onClick={() => toggleGroup(item.key)}
                      >
                        <span className="nav-item-icon">
                          <Icon size={18} strokeWidth={1.9} />
                        </span>
                        {!collapsed && <span className="nav-item-label">{item.label}</span>}
                        {!collapsed && (
                          <ChevronDown
                            size={15}
                            className={`nav-group-chevron ${isOpen ? 'open' : ''}`}
                          />
                        )}
                      </button>
                      {!collapsed && isOpen && (
                        <div className="nav-submenu">
                          {visibleChildren.map((child) => {
                            const ChildIcon = child.icon;
                            return (
                              <NavLink
                                key={child.to}
                                to={child.to}
                                onClick={onCloseMobile}
                                className={({ isActive }) =>
                                  `nav-subitem ${isActive ? 'active' : ''}`
                                }
                              >
                                <span className="nav-subitem-icon">
                                  <ChildIcon size={15} strokeWidth={1.9} />
                                </span>
                                <span className="nav-item-label">{child.label}</span>
                              </NavLink>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onCloseMobile}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  >
                    <span className="nav-item-icon">
                      <Icon size={18} strokeWidth={1.9} />
                    </span>
                    {!collapsed && <span className="nav-item-label">{item.label}</span>}
                    {!collapsed && item.badge && (
                      <span className="nav-item-badge">{item.badge}</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-role-card">
          <Avatar name={currentUser?.fullName} src={currentUser?.profileImage} size="sm" />
          {!collapsed && (
            <>
              <div className="sidebar-role-info">
                <div className="sidebar-role-name">{currentUser?.fullName}</div>
                <div className="sidebar-role-tier">
                  {roleInfo.label} ({roleInfo.designation})
                </div>
              </div>
              <button
                type="button"
                className="sidebar-logout-btn"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
              >
                <LogOut size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
