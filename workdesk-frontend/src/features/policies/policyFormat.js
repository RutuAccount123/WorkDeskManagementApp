import { fmtDate, isoDay } from '@/utils/format.js';

export const money = (v) => (v == null || v === '' ? '—' : `₹${Number(v).toLocaleString('en-IN')}`);
export const day = (iso) => (iso ? fmtDate(`${iso}T00:00`) : '—');
export const daysUntil = (iso) => Math.round((new Date(`${iso}T00:00`) - new Date(`${isoDay()}T00:00`)) / 86400000);

/** How close the end date is: { text, tone: 'late' | 'soon' | '' } or null without an end date. */
export function expiry(endDate) {
  if (!endDate) return null;
  const days = daysUntil(endDate);
  if (days < 0) return { text: `Expired ${-days} day${days === -1 ? '' : 's'} ago`, tone: 'late' };
  if (days === 0) return { text: 'Ends today', tone: 'soon' };
  if (days <= 30) return { text: `Ends in ${days} day${days === 1 ? '' : 's'}`, tone: 'soon' };
  return { text: `Ends ${day(endDate)}`, tone: '' };
}

/** "2026 – 2027" from the start and end dates (one year when both are the same; "No dates" without any). */
export function policyYear(p) {
  const from = p.startDate?.slice(0, 4);
  const to = p.endDate?.slice(0, 4);
  if (from && to) return from === to ? from : `${from} – ${to}`;
  return from || to || 'No dates';
}

/** Card colour: red = expired or cancelled, orange = due within 30 days, green = active, grey = no due date. */
export function cardTone(p) {
  const s = (p.status || '').toLowerCase();
  if (s === 'cancelled' || s === 'expired') return 'late';
  if (!p.endDate) return 'none';
  const days = daysUntil(p.endDate);
  if (days < 0) return 'late';
  if (days <= 30) return 'soon';
  return 'ok';
}

/** Status chip colour from the status text. */
export function statusTone(status) {
  const s = (status || '').toLowerCase();
  if (s === 'active' || s === 'renewed') return 'chip-done';
  if (s === 'expired' || s === 'cancelled' || s === 'lapsed') return 'chip-late';
  return 'chip-cancel';
}
