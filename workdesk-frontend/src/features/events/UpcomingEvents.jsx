import { useEffect, useState } from 'react';
import { companyEventService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import Modal from '@/components/ui/Modal.jsx';
import StoredImage, { ImageField, imagePayload } from '@/components/ui/StoredImage.jsx';
import { Linked } from '@/features/notes/NotesPage.jsx';
import { isoDay } from '@/utils/format.js';

export const KINDS = [
  { code: 'EXHIBITION', emoji: '🏛️', label: 'Exhibition' },
  { code: 'HEALTH', emoji: '🩺', label: 'Health check' },
  { code: 'TRAINING', emoji: '📚', label: 'Training' },
  { code: 'MEETING', emoji: '👥', label: 'Meeting' },
  { code: 'CELEBRATION', emoji: '🎉', label: 'Celebration' },
  { code: 'SPORTS', emoji: '🏏', label: 'Sports' },
  { code: 'OTHER', emoji: '📌', label: 'Other' },
];
const kindOf = (code) => KINDS.find((k) => k.code === code) || KINDS[KINDS.length - 1];
const day = (iso) => new Date(`${iso}T00:00`);
const time = (t) => (t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');
const timeText = (e) => (e.startTime ? `${time(e.startTime)}${e.endTime ? ` – ${time(e.endTime)}` : ''}` : 'All day');
const away = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 0 ? 'Done' : `In ${n} days`);

/**
 * Company events: mode "upcoming" (today on, soonest first; admins add, change and remove) or "completed" (past ones,
 * newest first).
 */
export default function UpcomingEvents({ mode = 'upcoming' }) {
  const { isAdmin } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(null);   // {} = new, or the event to change

  const load = () => companyEventService.list().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const remove = async (e) => {
    if (!window.confirm(`Remove the event “${e.title}”?`)) return;
    try { await companyEventService.remove(e.id); setMessage('Event removed.'); load(); } catch (x) { setError(x.message); }
  };

  return (
    <section aria-label={mode === 'upcoming' ? 'Upcoming events' : 'Completed events'}>
      {isAdmin && mode === 'upcoming' && (
        <div className="row events-actions">
          <button type="button" className="btn primary" onClick={() => { setEditing({}); setMessage(''); }}>📅 Add event</button>
        </div>
      )}
      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {data === null && !error && <p className="muted">Loading…</p>}
      {data && mode === 'upcoming' && data.upcoming.length === 0 && (
        <div className="empty">
          <p className="events-empty-icon" aria-hidden="true">📅</p>
          <p>No upcoming events.</p>
          {isAdmin && <p className="muted small">Use “Add event” to share an exhibition, health check or any event with everyone.</p>}
        </div>
      )}
      {data && mode === 'upcoming' && data.upcoming.length > 0 && (
        <ul className="cevents-list" aria-label="Upcoming">
          {data.upcoming.map((e) => <EventCard key={e.id} e={e} onEdit={() => setEditing(e)} onRemove={() => remove(e)} />)}
        </ul>
      )}
      {data && mode === 'completed' && (data.past.length === 0
        ? <div className="empty"><p className="events-empty-icon" aria-hidden="true">✅</p><p>No completed events yet.</p></div>
        : (
          <ul className="cevents-list" aria-label="Completed">
            {data.past.map((e) => <EventCard key={e.id} e={e} past onRemove={() => remove(e)} />)}
          </ul>
        ))}
      {editing && (
        <EventDialog event={editing} onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); setMessage(text); load(); }} />
      )}
    </section>
  );
}

function EventCard({ e, past, onEdit, onRemove }) {
  const k = kindOf(e.kind);
  const d = day(e.date);
  return (
    <li className={`cevent${past ? ' is-past' : ''}${e.daysAway <= 1 && !past ? ' is-soon' : ''}`}>
      <div className="cevent-date" aria-hidden="true">
        <span>{d.toLocaleDateString('en-GB', { month: 'short' })}</span>
        <strong>{d.getDate()}</strong>
        <span>{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
      </div>
      <div className="cevent-body">
        <p className="cevent-tags">
          <span className="events-chip">{k.emoji} {k.label}</span>
          {past ? <span className="events-chip cevent-done">✅ Completed</span> : <span className="events-chip cevent-away">{away(e.daysAway)}</span>}
        </p>
        <h3>{e.title}</h3>
        <p className="cevent-when">
          🗓️ {d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · 🕙 {timeText(e)}
          {e.place && <> · 📍 {e.place}</>}
        </p>
        {e.details && <p className="cevent-details"><Linked text={e.details} /></p>}
        <p className="muted small events-foot">
          {e.createdBy ? `Shared by ${e.createdBy.fullName}` : ''}
          {e.canEdit && (
            <span className="row">
              {!past && <button type="button" className="link-btn" onClick={onEdit}>Edit</button>}
              <button type="button" className="link-btn danger" onClick={onRemove}>Remove</button>
            </span>
          )}
        </p>
      </div>
      {e.imageId != null && <div className="cevent-pic"><StoredImage id={e.imageId} alt={e.title} zoom /></div>}
    </li>
  );
}

function EventDialog({ event, onClose, onSaved }) {
  const isNew = !event.id;
  const [f, setF] = useState({
    title: event.title || '', kind: event.kind || 'EXHIBITION', date: event.date || '',
    startTime: event.startTime?.slice(0, 5) || '', endTime: event.endTime?.slice(0, 5) || '',
    place: event.place || '', details: event.details || '', notify: isNew,
  });
  const [picture, setPicture] = useState(event.imageId != null ? { id: event.imageId } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (x) => setF((s) => ({ ...s, [k]: x.target.type === 'checkbox' ? x.target.checked : x.target.value }));

  const save = async () => {
    if (!f.title.trim()) { setError('Give the event a title.'); return; }
    if (!f.date) { setError('Choose the date.'); return; }
    setBusy(true); setError('');
    const data = { ...f, title: f.title.trim(), startTime: f.startTime || null, endTime: f.endTime || null, ...imagePayload(event.imageId, picture) };
    try {
      const saved = isNew ? await companyEventService.create(data) : await companyEventService.update(event.id, data);
      onSaved(`${isNew ? 'Event shared' : 'Event saved'}: “${saved.title}”.${f.notify ? ' Everyone got a notification.' : ''} Everyone is reminded the day before.`);
    } catch (x) { setError(x.message); setBusy(false); }
  };

  return (
    <Modal title={isNew ? 'Add an event' : 'Edit event'} onClose={onClose}>
      <div className="form">
        <fieldset className="events-badges" disabled={busy}>
          <legend>Kind of event</legend>
          <div className="events-badge-row">
            {KINDS.map((k) => (
              <label key={k.code} className={`events-badge-pick${f.kind === k.code ? ' on' : ''}`}>
                <input type="radio" name="event-kind" value={k.code} checked={f.kind === k.code} onChange={set('kind')} />
                <span className="events-badge-emoji" aria-hidden="true">{k.emoji}</span>
                <span>{k.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label>Title
          <input value={f.title} maxLength={150} disabled={busy} onChange={set('title')} placeholder="e.g. Free health check camp" />
        </label>
        <div className="cevent-form-row">
          <label>Date
            <input type="date" value={f.date} min={isNew ? isoDay() : undefined} disabled={busy} onChange={set('date')} />
          </label>
          <label>Start time (optional)
            <input type="time" value={f.startTime} disabled={busy} onChange={set('startTime')} />
          </label>
          <label>End time (optional)
            <input type="time" value={f.endTime} disabled={busy} onChange={set('endTime')} />
          </label>
        </div>
        <label>Place (optional)
          <input value={f.place} maxLength={200} disabled={busy} onChange={set('place')} placeholder="e.g. Conference room, 2nd floor" />
        </label>
        <label>Details (optional)
          <textarea rows={4} maxLength={4000} value={f.details} disabled={busy} onChange={set('details')}
            placeholder="e.g. Free BP, sugar and eye check. Please come fasting. Links can be added too." />
        </label>
        <ImageField label="Event picture (optional)" value={picture} onChange={setPicture} disabled={busy} maxSide={1600} />
        <label className="check">
          <input type="checkbox" checked={f.notify} disabled={busy} onChange={set('notify')} />
          {isNew ? 'Notify everyone now' : 'Tell everyone about this change'}
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : isNew ? '📅 Share event' : 'Save'}</button>
        </div>
      </div>
    </Modal>
  );
}
