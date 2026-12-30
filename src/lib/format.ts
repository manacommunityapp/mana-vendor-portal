import type { BadgeVariant } from '@manacommunityapp/ui-kit';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function formatInr(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return String(value);
  return inrFormatter.format(num);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusBadgeVariant(status: string | null | undefined): BadgeVariant {
  const s = (status ?? '').trim().toUpperCase();
  if (
    [
      'ACTIVE',
      'APPROVED',
      'VERIFIED',
      'COMPLETED',
      'SETTLED',
      'PAID',
      'CONFIRMED',
      'DELIVERED',
      'RELEASED',
      'FULFILLED',
      'READY',
      'IN_STOCK',
      'HEALTHY',
    ].includes(s)
  ) {
    return 'success';
  }
  if (
    [
      'CANCELLED',
      'FAILED',
      'REJECTED',
      'QUARANTINED',
      'REVERSED',
      'SOLD_OUT',
      'DELETED',
      'CLOSED',
    ].includes(s)
  ) {
    return 'danger';
  }
  if (
    [
      'PENDING',
      'PAUSED',
      'PROCESSING',
      'UNDER_REVIEW',
      'SHORTLISTED',
      'SCHEDULED',
      'AWAITING',
      'SOLD',
    ].includes(s)
  ) {
    return 'warning';
  }
  if (['SHIPPED', 'DISPATCHED', 'IN_TRANSIT', 'OPEN', 'SUBMITTED'].includes(s)) {
    return 'info';
  }
  return 'default';
}

export function humanizeEnum(value: string | null | undefined): string {
  if (!value) return '—';
  return value.replaceAll('_', ' ');
}
