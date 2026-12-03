import { useEffect, useState } from 'react';
import { employeeService, myPolicyService, policyService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { fmtDateTime, isoDay } from '@/utils/format.js';
import { readFileBase64 } from '@/utils/image.js';
import EmployeePicker from '@/components/ui/EmployeePicker.jsx';
import Modal from '@/components/ui/Modal.jsx';
import { day } from './policyFormat.js';

const MAX_FILE = 5 * 1024 * 1024;

/** How a sent request stands, in words and colour. */
export function inviteState(i) {
  if (i.status === 'SUBMITTED') return ['Sent back', 'chip-done'];
  if (i.status === 'CANCELLED') return ['Taken back', 'chip-cancel'];
  if (i.overdue) return ['Late', 'chip-late'];
  return ['Waiting', 'chip-todo'];
}

// ============================================================ admin: send to employees

/** On a policy's Eligibility & share tab: send the checklist to employees in Work Desk, and see who answered. */
export function PolicyInvites({ policy, onChanged }) {
  const [people, setPeople] = useState([]);
  const [picked, setPicked] = useState([]);
  const [due, setDue] = useState('');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => policyService.invites(policy.id).then(setList).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    employeeService.directory().then((all) => setPeople(all.filter((p) => p.active !== false))).catch(() => {});
  }, [policy.id]);

  const send = async () => {
    setError(''); setMessage(''); setBusy(true);
    try {
      const sent = await policyService.sendInvites(policy.id, picked.map(Number), due);
      const skipped = picked.length - sent.length;
      setMessage(`Sent to ${sent.length} employee${sent.length === 1 ? '' : 's'}.${skipped ? ` ${skipped} already had it waiting.` : ''} They fill it under My policies → Requests.`);
      setPicked([]);
      await load();
      onChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const takeBack = async (i) => {
    if (!window.confirm(`Take back the request sent to ${i.employeeName}?`)) return;
    setError('');
    try { await policyService.cancelInvite(policy.id, i.id); await load(); } catch (e) { setError(e.message); }
  };

  const waiting = (list || []).filter((i) => i.status === 'PENDING').length;
  return (
    <section className="panel">
      <h2 className="section-title">Send to employees in Work Desk</h2>
      {!policy.criteria?.length ? (
        <p className="hint">Save the checklist first.</p>
      ) : (
        <>
          <p className="muted small">They get a notification and fill it under <b>My policies → Requests</b>: tick the points and upload the PDFs. Their answer comes to the Requests tab.</p>
          <EmployeePicker legend="Send to" people={people} selectedIds={picked}
            onToggle={(id) => setPicked((p) => (p.includes(String(id)) ? p.filter((x) => x !== String(id)) : [...p, String(id)]))}
            onSelectMany={(ids, checked) => setPicked((p) => (checked ? [...new Set([...p, ...ids.map(String)])] : p.filter((x) => !ids.map(String).includes(x))))} />
          <div className="row invite-send">
            <label>Reply by (optional)<input type="date" value={due} min={isoDay()} onChange={(e) => setDue(e.target.value)} /></label>
            <button type="button" className="btn primary" disabled={busy || !picked.length} onClick={send}>
              {busy ? 'Sending…' : `Send${picked.length ? ` to ${picked.length}` : ''}`}
            </button>
          </div>
        </>
      )}
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {list?.length > 0 && (
        <>
          <h3 className="invite-list-title">Sent ({list.length}{waiting ? `, ${waiting} waiting` : ''})</h3>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Employee</th><th>Reply by</th><th>Status</th><th>Sent</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {list.map((i) => {
                  const [label, chip] = inviteState(i);
                  return (
                    <tr key={i.id}>
                      <td><strong>{i.employeeName}</strong>{i.employeeCode && <small className="block muted">{i.employeeCode}</small>}</td>
                      <td>{i.dueDate ? day(i.dueDate) : '—'}</td>
                      <td><span className={`chip ${chip}`}>{label}</span></td>
                      <td><small>{fmtDateTime(i.sentAt)} by {i.sentBy}</small></td>
                      <td className="row-actions">{i.status === 'PENDING' && <button type="button" className="link-btn danger" onClick={() => takeBack(i)}>Take back</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

// ============================================================ employee: My policies -> Requests

/** The eligibility checklists sent to me, with the reply-by date; fill and send each one. */
export function MyPolicyRequests({ onChanged }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filling, setFilling] = useState(null);

  const load = () => myPolicyService.requests().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (list === null) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  return (
    <section>
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {list.length === 0 ? (
        <p className="empty">Nothing to fill. When HR / the admin sends you a policy’s eligibility, it appears here.</p>
      ) : (
        <ul className="join-requests">
          {list.map((i) => {
            const [label, chip] = inviteState(i);
            return (
              <li key={i.id} className={`panel invite-card ${i.overdue ? 'late' : ''}`}>
                <div className="join-request-head">
                  <strong>{i.policyName}</strong>
                  <span className={`chip ${chip}`}>{i.status === 'SUBMITTED' ? 'Sent' : label}</span>
                </div>
                <small className="muted">
                  From {i.sentBy}, {fmtDateTime(i.sentAt)}
                  {i.dueDate && <> · <b className={i.overdue ? 'late-text' : ''}>Reply by {day(i.dueDate)}</b></>}
                </small>
                {i.status === 'PENDING' ? (
                  <div className="row">
                    <button type="button" className="btn primary small" onClick={() => setFilling(i)}>Fill and send</button>
                    <span className="muted small">{i.criteria.length} point{i.criteria.length === 1 ? '' : 's'} to confirm{i.criteria.some((c) => c.needsDocument) ? ', with PDF documents' : ''}</span>
                  </div>
                ) : <p className="muted small">You sent it. HR / the admin will add you to the policy after checking.</p>}
              </li>
            );
          })}
        </ul>
      )}
      {filling && (
        <AnswerForm invite={filling} onClose={() => setFilling(null)}
          onSent={() => { setFilling(null); setMessage(`Sent. You will be told when you are added to “${filling.policyName}”.`); load(); onChanged?.(); }} />
      )}
    </section>
  );
}

function AnswerForm({ invite, onClose, onSent }) {
  const { user } = useAuth();
  const [confirmed, setConfirmed] = useState(invite.criteria.map(() => false));
  const [files, setFiles] = useState({});
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const pick = (i, list) => {
    setError('');
    const chosen = [...list];
    const bad = chosen.find((f) => f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf'));
    if (bad) { setError(`“${bad.name}” is not a PDF. Only PDF files can be sent.`); return; }
    const big = chosen.find((f) => f.size > MAX_FILE);
    if (big) { setError(`“${big.name}” is bigger than 5 MB.`); return; }
    setFiles((all) => ({ ...all, [i]: chosen }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (confirmed.some((c) => !c)) { setError('Please confirm every point.'); return; }
    const missing = invite.criteria.findIndex((c, i) => c.needsDocument && !files[i]?.length);
    if (missing >= 0) { setError(`Attach the PDF for: ${invite.criteria[missing].text}`); return; }
    setBusy(true);
    try {
      const documents = [];
      for (const [i, list] of Object.entries(files)) {
        for (const f of list) documents.push({ criterionIndex: Number(i), fileName: f.name, contentType: 'application/pdf', data: await readFileBase64(f) });
      }
      await myPolicyService.answerRequest(invite.id, { confirmed, documents, phone });
      onSent();
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={invite.policyName} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p className="muted small">Confirm each point and upload the PDF documents asked for.{invite.dueDate && ` Reply by ${day(invite.dueDate)}.`}</p>
        {invite.criteria.map((c, i) => (
          <div key={i} className="answer-point">
            <label className="check public-criterion">
              <input type="checkbox" checked={confirmed[i]} disabled={busy}
                onChange={(e) => setConfirmed((all) => all.map((x, n) => (n === i ? e.target.checked : x)))} />
              <span>{c.text}</span>
            </label>
            {c.needsDocument && (
              <label className="public-pdf">
                <span className="muted small">Upload PDF (max 5 MB)</span>
                <input type="file" accept="application/pdf,.pdf" multiple disabled={busy} onChange={(e) => pick(i, e.target.files)}
                  aria-label={`PDF for: ${c.text}`} />
                {files[i]?.length > 0 && <span className="small">📄 {files[i].map((f) => f.name).join(', ')}</span>}
              </label>
            )}
          </div>
        ))}
        <label>Phone number<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30}
          placeholder="Leave empty to use the phone on your profile" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
        </div>
      </form>
    </Modal>
  );
}
