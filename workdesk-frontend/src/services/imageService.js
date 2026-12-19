import { http } from './http.js';

const cache = new Map();   // id -> Promise<object URL>; an image never changes, so one load per id is enough

/** Pictures of events and bulletin posts (they need the sign-in, so they are loaded as blobs). */
export const imageService = {
  url(id) {
    if (id == null) return Promise.resolve(null);
    if (!cache.has(id)) {
      const p = http(`/api/images/${id}`, { raw: true }).then(async (r) => URL.createObjectURL(await r.blob()));
      p.catch(() => cache.delete(id));
      cache.set(id, p);
    }
    return cache.get(id);
  },
};
