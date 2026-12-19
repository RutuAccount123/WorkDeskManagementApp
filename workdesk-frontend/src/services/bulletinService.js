import { http } from './http.js';

/** The bulletin board: everyone reads; admins post, change and remove. */
export const bulletinService = {
  /** [{ id, title, points: [..], imageId, createdBy, createdAt, canEdit }], newest first */
  list: () => http('/api/bulletins'),
  /** { title, points (one per line), image (Base64, optional) } */
  create: (data) => http('/api/bulletins', { method: 'POST', body: data }),
  /** { title, points, image (new picture) | removeImage } */
  update: (id, data) => http(`/api/bulletins/${id}`, { method: 'PUT', body: data }),
  remove: (id) => http(`/api/bulletins/${id}`, { method: 'DELETE' }),
};
