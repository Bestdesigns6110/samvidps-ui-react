import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Briefcase,
  CalendarClock,
  CheckCheck,
  CheckSquare,
  MailOpen,
  Mail,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { formatRelativeTime } from '../../utils/formatters';
import { Avatar } from '../../components/Common/Avatar';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { EmptyState } from '../../components/Common/EmptyState';
import './Notifications.css';

const CAT_ICONS = {
  employee: Users,
  project: Briefcase,
  task: CheckSquare,
  leave: CalendarClock,
};

export function Notifications() {
  const { currentUser, roleType } = useAuth();
  const {
    notifications,
    activities,
    employees,
    toggleNotificationRead,
    markAllNotificationsRead,
  } = useData();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('all'); // all | unread | employee | project | task | leave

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

  const filteredNotifications = useMemo(() => {
    if (filter === 'all') return visibleNotifications;
    if (filter === 'unread') return visibleNotifications.filter((n) => !n.read);
    return visibleNotifications.filter((n) => n.category === filter);
  }, [visibleNotifications, filter]);

  const filteredActivities = useMemo(() => {
    if (['employee', 'project', 'task', 'leave'].includes(filter)) {
      return activities.filter((a) => a.category === filter);
    }
    return activities;
  }, [activities, filter]);

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1 className="page-title">Notifications &amp; Activity</h1>
            {unreadIds.length > 0 && (
              <StatusBadge status={`${unreadIds.length} Unread`} tone="danger" />
            )}
          </div>
          <p className="page-subtitle">
            Stay updated on employee registrations, project assignments, task reviews, and leave
            approvals.
          </p>
        </div>
        {unreadIds.length > 0 && (
          <div className="page-header-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => markAllNotificationsRead(unreadIds)}
            >
              <CheckCheck size={16} />
              Mark All Read
            </button>
          </div>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="tab-bar">
        {[
          { key: 'all', label: 'All' },
          { key: 'unread', label: `Unread (${unreadIds.length})` },
          { key: 'employee', label: 'Employee' },
          { key: 'project', label: 'Project' },
          { key: 'task', label: 'Task' },
          { key: 'leave', label: 'Leave' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            className={`tab-btn ${filter === t.key ? 'active' : ''}`}
            onClick={() => setFilter(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid-asymmetric">
        {/* Notifications List */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Notification Inbox</h3>
              <p className="panel-subtitle">Click read/unread icons to toggle status</p>
            </div>
          </div>
          {filteredNotifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No notifications"
              description="You are completely caught up in this category."
            />
          ) : (
            <div className="notif-page-list">
              {filteredNotifications.map((n) => {
                const Icon = CAT_ICONS[n.category] || Bell;
                return (
                  <div key={n.id} className={`notif-page-row ${!n.read ? 'unread' : ''}`}>
                    <div
                      className="notif-page-row-left"
                      style={{ cursor: n.link ? 'pointer' : 'default' }}
                      onClick={() => n.link && navigate(n.link)}
                    >
                      <span className={`activity-icon ${n.category}`}>
                        <Icon size={15} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="notif-title">{n.title}</span>
                          {!n.read && <span className="badge badge-primary" style={{ height: 18, fontSize: 10 }}>New</span>}
                        </div>
                        <div className="notif-msg">{n.message}</div>
                        <div className="notif-time">{formatRelativeTime(n.timestamp)}</div>
                      </div>
                    </div>
                    <div className="notif-page-actions">
                      <button
                        type="button"
                        className="action-btn primary"
                        title={n.read ? 'Mark as unread' : 'Mark as read'}
                        onClick={() => toggleNotificationRead(n.id)}
                      >
                        {n.read ? <Mail size={15} /> : <MailOpen size={15} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Activity Timeline */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Activity Timeline</h3>
              <p className="panel-subtitle">Chronological employee, project, task &amp; leave events</p>
            </div>
          </div>
          <div className="panel-body">
            {filteredActivities.length === 0 ? (
              <EmptyState icon={Activity} title="No events" description="No activity matches this filter." />
            ) : (
              <div className="activity-list">
                {filteredActivities.map((act) => {
                  const actor = employees.find((e) => e.id === act.actorId);
                  return (
                    <div key={act.id} className="activity-item">
                      {actor ? (
                        <Avatar name={actor.fullName} src={actor.profileImage} size="sm" />
                      ) : (
                        <span className={`activity-icon ${act.category}`}>
                          <Activity size={14} />
                        </span>
                      )}
                      <div className="activity-body">
                        <div className="activity-title">{act.title}</div>
                        <div className="activity-desc">{act.description}</div>
                        <div className="activity-meta">
                          <StatusBadge status={act.category} showDot={false} />
                          <span>{formatRelativeTime(act.timestamp)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
