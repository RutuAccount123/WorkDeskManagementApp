import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { employeeService, noteService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import EmployeePicker from '@/components/ui/EmployeePicker.jsx';
import Modal from '@/components/ui/Modal.jsx';
import { fmtDateTime } from '@/utils/format.js';

const URL_RE = /(https?:\/\/[^\s<>"']+)/g;

/** Text with its http(s) links clickable (opened in a new tab). */
export function Linked({ text }) {
  const parts = String(text || '').split(URL_RE);
  return parts.map((p, i) => (i % 2 === 1
    ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a>
    : <span key={i}>{p}</span>));
}
const linksIn = (text) => [...new Set(String(text || '').match(URL_RE) || [])];
const preview = (n) => (n.body || '').replace(/\s+/g, ' ').slice(0, 90);

/**
 * Notes: each person's own notepad (links, details, anything). Only the owner sees their notes; admins cannot.
 * Any note can be sent as a copy to other Work Desk people; they find it under Received.
 */
export default function NotesPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'received' ? 'received' : 'mine';
  const [unread, setUnread] = useState(0);
  const loadUnread = useCallback(() => noteService.unread().then((r) => setUnread(r.unread)).catch(() => {}), []);
  useEffect(() => { loadUnread(); }, [loadUnread, tab]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Notes</h1>
          <p className="muted"><span aria-hidden="true">🔒</span> Only you can see your notes. Not other employees, not admins. Send a copy to someone when you want to share one.</p>
        </div>
      </header>
      <div className="scope-tabs" role="tablist" aria-label="Notes sections">
        <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>My notes</button>
        <button role="tab" aria-selected={tab === 'received'} className={tab === 'received' ? 'on' : ''} onClick={() => setParams({ tab: 'received' }, { replace: true })}>
          Received{unread > 0 && <span className="policy-unread" aria-label={`${unread} new`}>{unread}</span>}
        </button>
      </div>
      {tab === 'mine' ? <MyNotes /> : <Received onRead={loadUnread} />}
    </div>
  );
}

const BLANK = { id: null, title: '', body: '', pinned: false };

function MyNotes() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(null);   // the note open in the editor
  const [saved, setSaved] = useState(null);   // the same note as last saved
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const load = () => noteService.list().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const changed = draft && (!saved || draft.title !== saved.title || draft.body !== saved.body || draft.pinned !== saved.pinned);
  const open = (n) => {
    if (changed && !window.confirm('Leave this note without saving your changes?')) return;
    setDraft({ ...n }); setSaved(n.id ? { ...n } : null); setMessage(''); setError('');
  };
  const save = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const body = { title: draft.title, body: draft.body, pinned: draft.pinned };
      const n = draft.id ? await noteService.update(draft.id, body) : await noteService.create(body);
      setDraft({ ...n }); setSaved({ ...n }); setMessage('Saved.');
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(`Delete “${draft.title || 'this note'}”? This cannot be undone.`)) return;
    setBusy(true);
    try { await noteService.remove(draft.id); setDraft(null); setSaved(null); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (list || []).filter((n) => words.every((w) => `${n.title} ${n.body}`.toLowerCase().includes(w)));
  }, [list, query]);

  return (
    <div className="notes">
      <aside className="notes-side">
        <button type="button" className="btn primary" onClick={() => open(BLANK)}>+ New note</button>
        <input type="search" placeholder="Search notes" aria-label="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} />
        {list === null ? <p className="muted">Loading…</p> : !list.length ? (
          <p className="empty">No notes yet. Write down links, numbers or anything you want to keep.</p>
        ) : (
          <ul className="notes-list" aria-label="My notes">
            {shown.map((n) => (
              <li key={n.id}>
                <button type="button" className={`notes-item ${draft?.id === n.id ? 'on' : ''}`} onClick={() => open(n)}>
                  <strong>{n.pinned && <span aria-label="Pinned" title="Pinned">📌 </span>}{n.title || 'Untitled'}</strong>
                  {preview(n) && <span className="muted small notes-preview">{preview(n)}</span>}
                  <span className="muted small">{fmtDateTime(n.updatedAt)}</span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="muted small">No note matches.</li>}
          </ul>
        )}
      </aside>

      <section className="panel notes-editor" aria-label="Note">
        {!draft ? (
          <p className="muted">Choose a note on the left, or press <strong>New note</strong>.</p>
        ) : (
          <>
            <input className="notes-title" aria-label="Title" placeholder="Title" maxLength={200} value={draft.title} disabled={busy}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
            <textarea className="notes-body" aria-label="Note" placeholder="Write anything: links, numbers, details…" rows={14} maxLength={20000}
              value={draft.body} disabled={busy} onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))} />
            {linksIn(draft.body).length > 0 && (
              <div className="notes-links">
                <span className="muted small">Links in this note:</span>
                {linksIn(draft.body).map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer">{u}</a>)}
              </div>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            {message && !changed && <p className="success" role="status">{message}</p>}
            <div className="notes-actions">
              <label className="notes-pin"><input type="checkbox" checked={draft.pinned} disabled={busy}
                onChange={(e) => setDraft((d) => ({ ...d, pinned: e.target.checked }))} /> Keep at the top</label>
              <span className="row">
                {draft.id && <button type="button" className="btn danger-ghost" disabled={busy} onClick={remove}>Delete</button>}
                {draft.id && <button type="button" className="btn ghost" disabled={busy || changed} title={changed ? 'Save first' : ''} onClick={() => setSending(true)}>Send</button>}
                <button type="button" className="btn primary" disabled={busy || !changed} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
              </span>
            </div>
          </>
        )}
      </section>
      {sending && draft?.id && <SendDialog note={draft} onClose={() => setSending(false)} onSent={(m) => { setSending(false); setMessage(m); }} />}
    </div>
  );
}

/** Send a copy of the note to one or more Work Desk people, with an optional message. */
function SendDialog({ note, onClose, onSent }) {
  const { user } = useAuth();
  const [people, setPeople] = useState([]);
  const [ids, setIds] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    employeeService.directory().then((list) => setPeople(list.filter((p) => String(p.id) !== String(user?.id)))).catch((e) => setError(e.message));
  }, [user?.id]);
  const toggle = (id) => setIds((s) => (s.includes(String(id)) ? s.filter((x) => x !== String(id)) : [...s, String(id)]));
  const send = async () => {
    if (!ids.length) { setError('Choose who to send it to.'); return; }
    setBusy(true); setError('');
    try {
      const r = await noteService.send(note.id, ids.map(Number), text.trim());
      onSent(`Sent to ${r.sent === 1 ? people.find((p) => String(p.id) === ids[0])?.fullName || '1 person' : `${r.sent} people`}. They got a copy; your other notes stay private.`);
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Modal title={`Send “${note.title || 'Untitled'}”`} onClose={onClose}>
      <div className="form">
        <p className="muted small">They get a copy of this note as it is now, with your message. Later changes are not sent.</p>
        <EmployeePicker legend="Send to" people={people} selectedIds={ids} onToggle={toggle} disabled={busy} />
        <label>Message (optional)
          <textarea rows={2} maxLength={1000} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} placeholder="e.g. Here are the details you asked for" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn primary" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Notes others sent me: newest first; new ones are marked read once shown. */
function Received({ onRead }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [fresh, setFresh] = useState([]);   // shown as "New" during this visit
  const load = () => noteService.received().then((l) => { setList(l); return l; }).catch((e) => { setError(e.message); return []; });
  useEffect(() => {
    load().then((l) => {
      const ids = l.filter((r) => !r.read).map((r) => r.id);
      setFresh(ids);
      Promise.all(ids.map((id) => noteService.markRead(id))).then(onRead).catch(() => {});
    });
  }, []);
  const save = async (r) => {
    setError(''); setMessage('');
    try { await noteService.saveReceived(r.id); setMessage(`“${r.title || 'Note'}” is saved in My notes.`); } catch (e) { setError(e.message); }
  };
  const remove = async (r) => {
    if (!window.confirm('Delete this received note?')) return;
    try { await noteService.removeReceived(r.id); await load(); } catch (e) { setError(e.message); }
  };
  if (list === null) return error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>;
  if (!list.length) return <p className="empty">Nobody has sent you a note yet.</p>;
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success" role="status">{message}</p>}
      <ul className="notes-received">
        {list.map((r) => (
          <li key={r.id} className={`panel notes-got ${fresh.includes(r.id) ? 'new' : ''}`} aria-label={`Note from ${r.from?.fullName || 'someone'}`}>
            <div className="notes-got-head">
              <strong>{r.from?.fullName || 'Someone'}</strong>
              {r.from?.department && <span className="lr-dept">{r.from.department}</span>}
              {fresh.includes(r.id) && <span className="lr-chip lr-approved">New</span>}
              <span className="muted small notes-got-time">{fmtDateTime(r.sentAt)}</span>
            </div>
            {r.message && <p className="notes-got-msg">“{r.message}”</p>}
            {r.title && <h3 className="notes-got-title">{r.title}</h3>}
            {r.body && <p className="notes-got-body"><Linked text={r.body} /></p>}
            <div className="row notes-got-actions">
              <button type="button" className="btn ghost small" onClick={() => save(r)}>Save to my notes</button>
              <button type="button" className="link-btn danger" onClick={() => remove(r)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
