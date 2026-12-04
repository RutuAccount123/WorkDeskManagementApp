import { http } from './http.js';

/** Policies tab: company insurance policies. Admins only; it stands on its own. */
export const policyService = {
  list: () => http('/api/policies'),
  get: (id) => http(`/api/policies/${id}`),
  create: (data) => http('/api/policies', { method: 'POST', body: data }),
  /** Many at once (rows pasted from Excel). All or nothing. */
  importMany: (policies) => http('/api/policies/import', { method: 'POST', body: { policies } }),
  update: (id, data) => http(`/api/policies/${id}`, { method: 'PUT', body: data }),
  remove: (id) => http(`/api/policies/${id}`, { method: 'DELETE' }),
  /** Policy notices (due soon / expired), newest first. policyId: only that policy's. */
  reminders: (policyId) => http(`/api/policies/reminders${policyId ? `?policyId=${policyId}` : ''}`),
  unreadReminders: () => http('/api/policies/reminders/unread-count'),
  markRemindersRead: () => http('/api/policies/reminders/read', { method: 'POST' }),
  /** { daysBefore: [30, 15, 8], onExpiry, emails: 'a@x.com, b@y.com', emailReady } */
  reminderSettings: () => http('/api/policies/reminder-settings'),
  saveReminderSettings: (data) => http('/api/policies/reminder-settings', { method: 'PUT', body: data }),
  testEmail: (to) => http('/api/policies/reminder-settings/test-email', { method: 'POST', body: { to } }),
  /** Eligibility checklist: [{ text, needsDocument }]. Returns the policy. */
  saveCriteria: (id, criteria) => http(`/api/policies/${id}/criteria`, { method: 'PUT', body: { criteria } }),
  /** Turns the share link on, or gives it a new address (the old one stops working). Returns the policy. */
  newShareLink: (id) => http(`/api/policies/${id}/share-link`, { method: 'POST' }),
  stopSharing: (id) => http(`/api/policies/${id}/share-link`, { method: 'DELETE' }),
  /** Send the eligibility checklist to employees in Work Desk; dueDate 'yyyy-mm-dd' or ''. Returns the new ones. */
  sendInvites: (id, employeeIds, dueDate) => http(`/api/policies/${id}/invites`, { method: 'POST', body: { employeeIds, dueDate: dueDate || null } }),
  /** Who it was sent to: status PENDING / SUBMITTED / CANCELLED, overdue, dueDate. */
  invites: (id) => http(`/api/policies/${id}/invites`),
  cancelInvite: (id, inviteId) => http(`/api/policies/${id}/invites/${inviteId}`, { method: 'DELETE' }),
  /** Requests sent through the share link (status PENDING / ACCEPTED / REJECTED), newest first. */
  requests: (id) => http(`/api/policies/${id}/requests`),
  /** One PDF of a request, with its contents (Base64 in data). */
  document: (id, requestId, documentId) => http(`/api/policies/${id}/requests/${requestId}/documents/${documentId}`),
  acceptRequest: (id, requestId) => http(`/api/policies/${id}/requests/${requestId}/accept`, { method: 'POST' }),
  rejectRequest: (id, requestId, reason) => http(`/api/policies/${id}/requests/${requestId}/reject`, { method: 'POST', body: { reason } }),
  members: (id) => http(`/api/policies/${id}/members`),
  /** { fullName, fields: { 'Phone': '98…', 'Relation': 'Spouse' } } (fields = the policy's member columns) */
  addMember: (id, data) => http(`/api/policies/${id}/members`, { method: 'POST', body: data }),
  updateMember: (id, memberId, data) => http(`/api/policies/${id}/members/${memberId}`, { method: 'PUT', body: data }),
  /** Member columns in order: [{ name, was }] (was = old name when renamed, null when new). Returns the policy. */
  saveMemberColumns: (id, columns) => http(`/api/policies/${id}/member-columns`, { method: 'PUT', body: { columns } }),
  /** Rows from an Excel file. All or nothing. */
  importMembers: (id, members) => http(`/api/policies/${id}/members/import`, { method: 'POST', body: { members } }),
  removeMember: (id, memberId) => http(`/api/policies/${id}/members/${memberId}`, { method: 'DELETE' }),
  /** How to claim: { steps: [...], documents: [...] }. Returns the policy. */
  saveClaimGuide: (id, steps, documents) => http(`/api/policies/${id}/claim-guide`, { method: 'PUT', body: { steps, documents } }),
  /** Add a claim PDF (claim form, insurer's guide…): { fileName, data (Base64) }. Returns the policy (claimFiles). */
  uploadClaimFile: (id, fileName, data) => http(`/api/policies/${id}/claim-guide/files`, { method: 'POST', body: { fileName, data } }),
  /** One claim PDF (Base64 in data). */
  claimFile: (id, fileId) => http(`/api/policies/${id}/claim-guide/files/${fileId}`),
  removeClaimFile: (id, fileId) => http(`/api/policies/${id}/claim-guide/files/${fileId}`, { method: 'DELETE' }),
};

/** The policy share link (/p/:token). No sign-in needed: the token is the permission. */
export const publicPolicyService = {
  /** { policyName, criteria: [{ text, needsDocument }] } */
  get: (token) => http(`/api/public/policies/${encodeURIComponent(token)}`),
  /** { fullName, phone, confirmed: [true...], documents: [{ criterionIndex, fileName, contentType, data }] } */
  submit: (token, body) => http(`/api/public/policies/${encodeURIComponent(token)}`, { method: 'POST', body }),
};

/** The link to share: https://workdesk.example.com/p/k3X9pQ2mZa */
export const policyLinkUrl = (token) => `${window.location.origin}/p/${token}`;

/** My policies: the policies the signed-in person is a member of (their name + employee code are on its member list). */
export const myPolicyService = {
  list: () => http('/api/my-policies'),
  get: (id) => http(`/api/my-policies/${id}`),
  /** One of the policy's claim PDFs (Base64 in data). */
  claimFile: (id, fileId) => http(`/api/my-policies/${id}/claim-files/${fileId}`),
  /** Eligibility checklists sent to me to fill (waiting ones first), with the reply-by date and the points. */
  requests: () => http('/api/my-policies/requests'),
  /** { confirmed: [true…], documents: [{ criterionIndex, fileName, contentType, data }], phone? } */
  answerRequest: (inviteId, body) => http(`/api/my-policies/requests/${inviteId}`, { method: 'POST', body }),
};
