import { useEffect, useState } from 'react';
import { policyLinkUrl, policyService } from '@/services/index.js';
import { fmtDateTime } from '@/utils/format.js';
import Modal from '@/components/ui/Modal.jsx';

/** Opens a request's PDF in a new tab. */
async function openDocument(policyId, requestId, doc) {
  const full = await policyService.document(policyId, requestId, doc.id);
  const bytes = Uint8Array.from(atob(full.data), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: full.contentType || 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ============================================================ eligibility checklist + share link

/** The checklist editor (with "copy from another policy") and the share link. */
export function PolicyEligibility({ policy, onChanged }) {
  const [rows, setRows] = useState(policy.criteria?.length ? policy.criteria : [{ text: '', needsDocument: false }]);
  const [others, setOthers] = useState([]);
  const [copyFrom, setCopyFrom] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    policyService.list().then((list) => setOthers(list.filter((p) => p.id !== policy.id && p.criteria?.length))).catch(() => {});
  }, [policy.id]);

  const setRow = (i, patch) => setRows((r) => r.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const move = (i, by) => setRows((r) => {
    const j = i + by;
    if (j < 0 || j >= r.length) return r;
    const next = [...r];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const save = async () => {
    setError(''); setMessage(''); setBusy(true);
    try {
      const saved = await policyService.saveCriteria(policy.id, rows.filter((r) => r.text.trim()));
      setRows(saved.criteria.length ? saved.criteria : [{ text: '', needsDocument: false }]);
      setMessage('Checklist saved.');
      onChanged(saved);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const copy = () => {
    const from = others.find((p) => String(p.id) === copyFrom);
    if (!from) return;
    setRows(from.criteria.map((c) => ({ ...c })));
    setMessage(`Copied ${from.criteria.length} point${from.criteria.length === 1 ? '' : 's'} from “${from.policyName}”. Save to keep them.`);
  };

  const link = policy.joinToken ? policyLinkUrl(policy.joinToken) : '';
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Please apply for “${policy.policyName}”: confirm the points and upload the PDF documents here: ${link}`)}`;
  const linkAction = async (fn) => {
    setError(''); setCopied(false);
    try { onChanged(await fn()); } catch (e) { setError(e.message); }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setError('Could not copy. Select the link and copy it.'); }
  };

  return (
    <>
      <section className="panel">
        <h2 className="section-title">Eligibility checklist</h2>
        <p className="muted small">What a person must meet to join this policy. Tick “PDF needed” where they must upload a document (only PDF files).</p>
        <ol className="criteria-list">
          {rows.map((r, i) => (
            <li key={i}>
              <input value={r.text} onChange={(e) => setRow(i, { text: e.target.value })} maxLength={300}
                placeholder={i === 0 ? 'e.g. Permanent employee with 6 months of service' : 'Another point'} aria-label={`Point ${i + 1}`} />
              <label className="check">
                <input type="checkbox" checked={r.needsDocument} onChange={(e) => setRow(i, { needsDocument: e.target.checked })} />
                PDF needed
              </label>
              <span className="criteria-actions">
                <button type="button" className="link-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                <button type="button" className="link-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down">↓</button>
                <button type="button" className="link-btn danger" onClick={() => setRows((x) => (x.length === 1 ? [{ text: '', needsDocument: false }] : x.filter((_, n) => n !== i)))}>Remove</button>
              </span>
            </li>
          ))}
        </ol>
        <div className="row criteria-foot">
          <button type="button" className="btn ghost small" onClick={() => setRows((r) => [...r, { text: '', needsDocument: false }])}>+ Add a point</button>
          {others.length > 0 && (
            <span className="row">
              <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} aria-label="Copy the checklist from another policy">
                <option value="">Copy from another policy…</option>
                {others.map((p) => <option key={p.id} value={p.id}>{p.policyName} ({p.criteria.length})</option>)}
              </select>
              <button type="button" className="btn ghost small" disabled={!copyFrom} onClick={copy}>Copy</button>
            </span>
          )}
          <button type="button" className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save checklist'}</button>
        </div>
        {message && <p className="notice" role="status">{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      <section className="panel">
        <h2 className="section-title">Share link</h2>
        {link ? (
          <>
            <p className="muted small">Anyone with this link can see the policy name and checklist (not its amounts), confirm the points and upload the PDFs. Their request comes to the Requests tab for you to accept or reject.</p>
            <div className="share-link-row">
              <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Share link" />
              <button type="button" className="btn ghost" onClick={copyLink}>{copied ? 'Copied ✓' : 'Copy link'}</button>
              <a className="btn primary" href={whatsapp} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
            </div>
            <p className="row small">
              <button type="button" className="link-btn" onClick={() => window.confirm('Make a new link? The old link stops working.') && linkAction(() => policyService.newShareLink(policy.id))}>Make a new link</button>
              <button type="button" className="link-btn danger" onClick={() => window.confirm('Turn the link off? Nobody can send new requests until you turn it on again.') && linkAction(() => policyService.stopSharing(policy.id))}>Turn the link off</button>
            </p>
          </>
        ) : (
          <>
            <p className="muted small">Make a link to send on WhatsApp or anywhere. People open it without signing in.</p>
            <button type="button" className="btn primary" disabled={!policy.criteria?.length}
              onClick={() => linkAction(() => policyService.newShareLink(policy.id))}>Make a share link</button>
            {!policy.criteria?.length && <p className="hint">Save the checklist first.</p>}
          </>
        )}
      </section>
    </>
  );
}

// ============================================================ requests

const STATUS = { PENDING: ['Waiting', 'chip-todo'], ACCEPTED: ['Added as member', 'chip-done'], REJECTED: ['Rejected', 'chip-late'] };

/** Requests sent through the share link: open the PDFs, then add as member or reject. */
export function PolicyRequests({ policyId, onChanged }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const load = () => policyService.requests(policyId).then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [policyId]);

  const act = async (fn) => {
    setError('');
    try { await fn(); await load(); onChanged?.(); } catch (e) { setError(e.message); }
  };
  const open = (r, d) => openDocument(policyId, r.id, d).catch((e) => setError(e.message));

  if (list === null) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  return (
    <section>
      {error && <p className="error" role="alert">{error}</p>}
      {list.length === 0 ? (
        <p className="empty">No requests yet. Send the checklist to employees or share the link (Eligibility &amp; share); their answers appear here.</p>
      ) : (
        <ul className="join-requests">
          {list.map((r) => {
            const [label, chip] = STATUS[r.status] || [r.status, 'chip-cancel'];
            return (
              <li key={r.id} className="panel">
                <div className="join-request-head">
                  <span>
                    <strong>{r.fullName}</strong>
                    <small className={`request-source ${r.fromEmployee ? 'in-app' : ''}`}>{r.fromEmployee ? `Work Desk · ${r.fromEmployee}` : 'Share link'}</small>
                    {r.phone && <> · <a href={`tel:${r.phone.replace(/[^+0-9]/g, '')}`}>{r.phone}</a></>}
                  </span>
                  <span className={`chip ${chip}`}>{label}</span>
                </div>
                <small className="muted">Sent {fmtDateTime(r.submittedAt)}
                  {r.decidedAt && ` · ${r.status === 'ACCEPTED' ? 'accepted' : 'rejected'} by ${r.decidedBy || 'admin'} ${fmtDateTime(r.decidedAt)}`}
                </small>
                {r.rejectReason && <p className="small">Reason: {r.rejectReason}</p>}
                <ul className="join-criteria">
                  {r.criteria.map((c, i) => (
                    <li key={i}>
                      <span className={c.confirmed ? 'ok' : 'late'}>{c.confirmed ? '✓' : '✗'}</span> {c.text}
                      {r.documents.filter((d) => d.criterionIndex === i).map((d) => (
                        <button key={d.id} type="button" className="link-btn pdf-link" onClick={() => open(r, d)}>📄 {d.fileName}</button>
                      ))}
                    </li>
                  ))}
                </ul>
                {r.status === 'PENDING' && (
                  <div className="row">
                    <button type="button" className="btn primary small" onClick={() => act(() => policyService.acceptRequest(policyId, r.id))}>Add as member</button>
                    <button type="button" className="btn danger-ghost small" onClick={() => { setRejecting(r); setReason(''); }}>Reject</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {rejecting && (
        <Modal title={`Reject ${rejecting.fullName}’s request`} onClose={() => setRejecting(null)}>
          <form className="form" onSubmit={(e) => { e.preventDefault(); const r = rejecting; setRejecting(null); act(() => policyService.rejectRequest(policyId, r.id, reason)); }}>
            <label>Reason (optional)<textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus /></label>
            <div className="form-actions">
              <button type="button" className="btn ghost" onClick={() => setRejecting(null)}>Cancel</button>
              <button className="btn danger-ghost">Reject</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
