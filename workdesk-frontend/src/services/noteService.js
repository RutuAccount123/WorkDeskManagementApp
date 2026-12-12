import { http } from './http.js';

/** My private notes (only I can see them; admins too cannot), and notes others sent me. */
export const noteService = {
  /** [{ id, title, body, pinned, createdAt, updatedAt }], pinned first, newest first */
  list: () => http('/api/notes'),
  /** { title, body, pinned } */
  create: (data) => http('/api/notes', { method: 'POST', body: data }),
  update: (id, data) => http(`/api/notes/${id}`, { method: 'PUT', body: data }),
  remove: (id) => http(`/api/notes/${id}`, { method: 'DELETE' }),
  /** Sends a copy to these people: { sent } */
  send: (id, toIds, message) => http(`/api/notes/${id}/send`, { method: 'POST', body: { toIds, message } }),
  /** [{ id, from, title, body, message, sentAt, read }], newest first */
  received: () => http('/api/notes/received'),
  /** { unread } */
  unread: () => http('/api/notes/received/unread'),
  markRead: (id) => http(`/api/notes/received/${id}/read`, { method: 'POST' }),
  /** Copies a received note into my notes. */
  saveReceived: (id) => http(`/api/notes/received/${id}/save`, { method: 'POST' }),
  removeReceived: (id) => http(`/api/notes/received/${id}`, { method: 'DELETE' }),
};
