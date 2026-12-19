import { http } from './http.js';

/** Upcoming company events (exhibitions, health checks...). Everyone sees them; admins post, change and remove them. */
export const companyEventService = {
  /** { upcoming: [...] soonest first, past: [...] newest first }; each { id, title, kind, date, startTime, endTime, place, details, createdBy, daysAway, canEdit } */
  list: () => http('/api/company-events'),
  /** { title, kind, date, startTime, endTime, place, details, notify } */
  create: (data) => http('/api/company-events', { method: 'POST', body: data }),
  update: (id, data) => http(`/api/company-events/${id}`, { method: 'PUT', body: data }),
  remove: (id) => http(`/api/company-events/${id}`, { method: 'DELETE' }),
};
