import React from 'react';
import './Common.css';

const STATUS_TONE_MAP = {
  // General & entity statuses
  active: 'success',
  inactive: 'neutral',
  planning: 'info',
  cancelled: 'danger',
  overdue: 'danger',
  // Task statuses (exact required colors: Completed=Green, In Progress=Blue, Pending=Grey, Submitted for Review=Orange, On Hold=Yellow)
  completed: 'success',
  'in progress': 'primary',
  pending: 'neutral',
  'submitted for review': 'orange',
  'on hold': 'yellow',
  'to do': 'neutral',
  'in review': 'orange',
  // Leave statuses (multi-stage workflow)
  'pending with lead': 'warning',
  'recommended by lead': 'primary',
  'declined by lead': 'orange',
  approved: 'success',
  'rejected by admin': 'danger',
  rejected: 'danger',
  // Priorities
  critical: 'danger',
  high: 'orange',
  medium: 'primary',
  low: 'neutral',
  // Bid Request award statuses
  awarded: 'success',
  'not awarded': 'danger',
  // Roles
  ceo: 'navy',
  admin: 'purple',
  lead: 'primary',
  supervisor: 'primary',
  employee: 'info',
  hr: 'purple',
  overall: 'navy',
};

export function StatusBadge({ status, tone, showDot = true, className = '' }) {
  const normalized = String(status || '').trim().toLowerCase();
  const resolvedTone = tone || STATUS_TONE_MAP[normalized] || 'neutral';

  return (
    <span className={`badge badge-${resolvedTone} ${className}`}>
      {showDot && <span className="badge-dot" aria-hidden="true" />}
      {status}
    </span>
  );
}
