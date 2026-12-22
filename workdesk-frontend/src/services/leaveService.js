import { http, qs } from './http.js';

/** Personal leave. Admins add / remove; everyone sees their own. Dates are "yyyy-mm-dd", both included. */
export const leaveService = {
  /** filters: { employeeId (admins), from, to } */
  list: (filters = {}) => http('/api/leaves' + qs(filters)),
  create: (data) => http('/api/leaves', { method: 'POST', body: data }),
  /** Admins only. */
  update: (id, data) => http(`/api/leaves/${id}`, { method: 'PUT', body: data }),
  /** Admins only. */
  remove: (id) => http(`/api/leaves/${id}`, { method: 'DELETE' }),
  /** The person on leave asks an admin to change or remove it. */
  raiseTicket: (id, assignedToId, note) => http(`/api/leaves/${id}/tickets`, { method: 'POST', body: { assignedToId, note } }),
};

/** Leave requests: apply, my requests, and (the leave approver only) approve or reject. */
export const leaveRequestService = {
  /** { approver, iAmApprover, canReview (sees "To approve"), canChange, waiting } */
  settings: () => http('/api/leave-requests/settings'),
  /** Main admins: the person who receives and decides every leave request (null = nobody). */
  changeApprover: (approverId) => http('/api/leave-requests/settings', { method: 'PUT', body: { approverId } }),
  /** Main admins: the leave policy for everyone. Paid leave starts paidAfterMonths after joining, then paidPerMonth a month. */
  setPolicy: (paidAfterMonths, paidPerMonth) => http('/api/leave-requests/policy', { method: 'PUT', body: { paidAfterMonths, paidPerMonth } }),
  mine: () => http('/api/leave-requests/mine'),
  /** { startDate, endDate, reason, reportingId, leaveType: PAID | UNPAID | WEEKLY_OFF } */
  apply: (data) => http('/api/leave-requests', { method: 'POST', body: data }),
  cancel: (id) => http(`/api/leave-requests/${id}/cancel`, { method: 'POST' }),
  /** My leave summary: { joiningDate, paidFrom, earned, used, balance, nextPaidOn, paidTaken, unpaidDays, weeklyOffs, waiting } */
  balance: () => http('/api/leave-requests/balance'),
  /** Main admins and the leave approver: everyone's summary. */
  dashboard: () => http('/api/leave-requests/dashboard'),
  /** Main admins: "yyyy-mm-dd", or '' to remove. */
  setJoiningDate: (employeeId, joiningDate) => http(`/api/leave-requests/joining-date/${employeeId}`, { method: 'PUT', body: { joiningDate } }),
  /** A year's leave record, month by month. { year, employeeId (main admins and the approver) } */
  year: (params = {}) => http('/api/leave-requests/year' + qs(params)),
  toApprove: () => http('/api/leave-requests/to-approve'),
  approve: (id, note) => http(`/api/leave-requests/${id}/approve`, { method: 'POST', body: { note } }),
  reject: (id, note) => http(`/api/leave-requests/${id}/reject`, { method: 'POST', body: { note } }),
};
