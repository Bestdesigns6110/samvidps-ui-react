import { REFERENCE_TODAY } from './constants';

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

export function calculateDaysInclusive(fromDate, toDate) {
  if (!fromDate || !toDate) return 0;
  const [y1, m1, d1] = fromDate.split('-').map(Number);
  const [y2, m2, d2] = toDate.split('-').map(Number);
  const start = new Date(y1, m1 - 1, d1);
  const end = new Date(y2, m2 - 1, d2);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  if (end < start) return 0;
  const diffMs = end.getTime() - start.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
}

export function getDaysUntil(dateStr, reference = REFERENCE_TODAY) {
  if (!dateStr) return null;
  const [y1, m1, d1] = reference.split('T')[0].split('-').map(Number);
  const [y2, m2, d2] = dateStr.split('T')[0].split('-').map(Number);
  const ref = new Date(y1, m1 - 1, d1);
  const target = new Date(y2, m2 - 1, d2);
  if (Number.isNaN(ref.getTime()) || Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
}

export function isOverdue(dueDate, status) {
  if (!dueDate || status === 'Completed' || status === 'Cancelled') return false;
  const days = getDaysUntil(dueDate);
  return days !== null && days < 0;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const ref = new Date('2026-12-24T19:30:00Z').getTime();
  const target = new Date(isoString).getTime();
  if (Number.isNaN(target)) return formatDate(isoString);
  const diffMin = Math.floor((ref - target) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatShortDate(isoString);
}

export function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAvatarColor(seed = '') {
  const palette = [
    '#2563EB',
    '#0F172A',
    '#0284C7',
    '#4F46E5',
    '#16A34A',
    '#7C3AED',
    '#D97706',
    '#0D9488',
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return palette[Math.abs(hash) % palette.length];
}

export function todayIso() {
  return REFERENCE_TODAY;
}

export function nowTimestampIso() {
  return new Date().toISOString();
}

export function isWithinDateRange(dateStr, fromDate, toDate) {
  if (!dateStr) return true;
  const d = dateStr.split('T')[0];
  if (fromDate && d < fromDate) return false;
  if (toDate && d > toDate) return false;
  return true;
}
