import { useEffect, useState } from 'react';
import { bulletinService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import StoredImage, { ImageField, imagePayload } from '@/components/ui/StoredImage.jsx';
import { fmtDate } from '@/utils/format.js';

/** Sent when the bulletin was opened, so the top bar drops its "new" dot. */
export const BULLETIN_SEEN = 'wd:bulletin-seen';
const seenKey = (userId) => `wd.bulletinSeen.${userId}`;
/** The newest post I have opened the bulletin after (on this device). */
export const lastSeenBulletin = (userId) => Number(localStorage.getItem(seenKey(userId)) || 0);
export const markBulletinSeen = (userId, id) => localStorage.setItem(seenKey(userId), String(id || 0));

/**
 * The bulletin board page (top bar -> Bulletin): posts with points and / or a picture (monthly news, rewards, events,
 * a good thought, vendor feedback...). Everyone reads; admins add, change and remove posts.
 */
export default function BulletinPage() {
  const { user, isAdmin } = useAuth();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(null);   // {} new, or a post

  const load = () => bulletinService.list().then((l) => {
    setList(l);
    if (user?.id) {
      markBulletinSeen(user.id, l.reduce((m, b) => Math.max(m, b.id), 0));
      window.dispatchEvent(new Event(BULLETIN_SEEN));
    }
  }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const remove = async (b) => {
    if (!window.confirm(`Remove “${b.title}” from the bulletin?`)) return;
    try { await bulletinService.remove(b.id); setMessage('Post removed.'); load(); } catch (e) { setError(e.message); }
  };

  return (
    <div className="page bulletin-page">
      <header className="page-head bulletin-hero">
        <div>
          <h1>📰 Bulletin</h1>
          <p>News, rewards, events, good thoughts and feedback: everything worth sharing, in one place.</p>
        </div>
        {isAdmin && !editing && <button type="button" className="btn primary" onClick={() => { setEditing({}); setMessage(''); }}>+ Add to bulletin</button>}
      </header>
      {editing ? (
        <section className="panel bulletin-form-panel">
          <BulletinForm post={editing} onCancel={() => setEditing(null)}
            onSaved={(text) => { setEditing(null); setMessage(text); load(); }} />
        </section>
      ) : (
        <>
          {message && <p className="success" role="status">{message}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          {list === null && !error && <p className="muted">Loading…</p>}
          {list && list.length === 0 && <div className="empty"><p>Nothing on the bulletin yet.</p></div>}
          <ul className="bulletin-list">
            {(list || []).map((b) => (
              <li key={b.id} className="bulletin-post">
                <h2>{b.title}</h2>
                <p className="muted small">{fmtDate(b.createdAt)}{b.createdBy ? ` · ${b.createdBy.fullName}` : ''}</p>
                {b.points.length > 0 && <ul className="bulletin-points">{b.points.map((p, i) => <li key={i}>{p}</li>)}</ul>}
                {b.imageId != null && <StoredImage id={b.imageId} alt={b.title} className="bulletin-img" zoom />}
                {b.imageId != null && <p className="muted small bulletin-zoom-hint">Click the picture to see it full size</p>}
                {b.canEdit && (
                  <p className="row bulletin-actions">
                    <button type="button" className="link-btn" onClick={() => { setEditing(b); setMessage(''); window.scrollTo?.(0, 0); }}>Edit</button>
                    <button type="button" className="link-btn danger" onClick={() => remove(b)}>Remove</button>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function BulletinForm({ post, onCancel, onSaved }) {
  const isNew = !post.id;
  const [title, setTitle] = useState(post.title || '');
  const [points, setPoints] = useState((post.points || []).join('\n'));
  const [picture, setPicture] = useState(post.imageId != null ? { id: post.imageId } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!title.trim()) { setError('Give the post a title.'); return; }
    if (!points.trim() && !picture) { setError('Add some points or a picture.'); return; }
    setBusy(true); setError('');
    const data = { title: title.trim(), points, ...imagePayload(post.imageId, picture) };
    try {
      if (isNew) await bulletinService.create(data); else await bulletinService.update(post.id, data);
      onSaved(isNew ? `“${title.trim()}” is on the bulletin. Everyone got a notification.` : 'Post saved.');
    } catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <div className="form">
      <h2 className="bulletin-form-title">{isNew ? 'Add to bulletin' : 'Edit post'}</h2>
      <label>Title
        <input value={title} maxLength={150} disabled={busy} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. December bulletin" />
      </label>
      <label>Points (one per line)
        <textarea rows={6} maxLength={4000} value={points} disabled={busy} onChange={(e) => setPoints(e.target.value)}
          placeholder={'e.g.\nStar Performer: Accounts team\nHealth check camp on Saturday\nThought: Small steps every day lead to big results'} />
      </label>
      <ImageField label="Picture (optional)" value={picture} onChange={setPicture} disabled={busy} maxSide={2000} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className="btn primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : isNew ? 'Post' : 'Save'}</button>
      </div>
    </div>
  );
}
