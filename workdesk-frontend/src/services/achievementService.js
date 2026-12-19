import { http } from './http.js';

/** Events: awards (rewards / appraisals). Everyone sees the wall; admins give awards. */
export const achievementService = {
  /** [{ id, title, badge, message, team, givenBy, createdAt, recipients, mine, canDelete }], newest first */
  list: () => http('/api/achievements'),
  /** My awards whose congratulations I have not seen yet. */
  unseen: () => http('/api/achievements/unseen'),
  /** I closed the congratulations: { seen } */
  markSeen: () => http('/api/achievements/seen', { method: 'POST' }),
  /** { title, badge, message, personIds } or { title, badge, message, department } (a whole team) */
  give: (data) => http('/api/achievements', { method: 'POST', body: data }),
  remove: (id) => http(`/api/achievements/${id}`, { method: 'DELETE' }),
};
