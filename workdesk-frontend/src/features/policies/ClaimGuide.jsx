import { useState } from 'react';
import { policyService } from '@/services/index.js';
import { readFileBase64 } from '@/utils/image.js';
import { makePdf } from '@/utils/simplePdf.js';
import { APP_NAME } from '@/config/env.js';
import Modal from '@/components/ui/Modal.jsx';
import { day } from './policyFormat.js';

/** A ready example (group health insurance), to fill in and change. */
export const CLAIM_EXAMPLE = {
  steps: [
    'Inform the insurer / TPA within 24 hours of an emergency admission, or 48 hours before a planned admission. Call the helpline on the health card.',
    'Cashless: go to a network hospital, show the health card and a photo ID at the TPA / insurance desk. The hospital sends the pre-authorisation form.',
    'Wait for the approval from the TPA. The hospital bills the insurer directly; pay only items that are not covered.',
    'Reimbursement (non-network hospital): pay the bills, collect every original document at discharge.',
    'Fill the claim form, sign it and attach all the documents below. Send it to the TPA within 30 days of discharge.',
    'Track the claim with the claim number. The money is paid to the bank account given in the claim form.',
  ],
  documents: [
    'Claim form, filled and signed',
    'Health card / policy copy',
    'Photo ID of the patient (Aadhaar / PAN)',
    'Discharge summary',
    'Final hospital bill with itemised breakup and payment receipts',
    'All investigation reports (lab, X-ray, scans) and pharmacy bills with prescriptions',
    "Doctor's first consultation note",
    'Cancelled cheque or bank details (for reimbursement)',
    'FIR / MLC copy (only for accident cases)',
  ],
};

const MAX_FILE = 20 * 1024 * 1024;   // claim documents: insurer scans can be large (same as the server)
const fileSafe = (name) => String(name || 'policy').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'policy';

/** The claim guide of a policy as a PDF file. */
export function claimGuidePdf(policy) {
  const blocks = [
    { text: policy.policyName, size: 18, bold: true, gap: 0 },
    { text: [policy.policyNumber && `Policy Id: ${policy.policyNumber}`, policy.branch && `Branch: ${policy.branch}`].filter(Boolean).join('   ') || ' ', size: 10, gap: 2 },
    { text: [policy.holderCompany, policy.endDate && `Valid till ${day(policy.endDate)}`].filter(Boolean).join('   ') || ' ', size: 10, gap: 0 },
    { text: 'How to claim', size: 14, bold: true, gap: 16 },
    ...policy.claimSteps.map((s, i) => ({ text: s, hanging: `${i + 1}.`, gap: 6 })),
    { text: 'Documents needed', size: 14, bold: true, gap: 18 },
    ...policy.claimDocuments.map((d) => ({ text: d, hanging: '[ ]', gap: 4 })),
  ];
  return new File([makePdf(blocks, { footer: `${APP_NAME} - claim guide - ${new Date().toLocaleDateString('en-IN')}` })],
    `How-to-claim-${fileSafe(policy.policyName)}.pdf`, { type: 'application/pdf' });
}

/** Opens the phone's share sheet (WhatsApp, email…) with the file; where that is not possible, downloads it. */
export async function shareOrDownload(file, title) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
    }
  }
  download(file);
  return 'downloaded';
}

function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const MAX_CLAIM_FILES = 10;

/** A "How to claim" PDF as a File, fetched with load(policyId, fileId). */
async function claimFile(policyId, f, load) {
  const full = await load(policyId, f.id);
  const bytes = Uint8Array.from(atob(full.data), (c) => c.charCodeAt(0));
  return new File([bytes], full.fileName || f.fileName || 'claim.pdf', { type: 'application/pdf' });
}

const sizeText = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * The policy's claim PDFs (claim form, insurer's guide...): open, share, and for admins upload / remove.
 * load(policyId, fileId) fetches one file: the admin or the employee address.
 */
export function ClaimFiles({ policy, load = policyService.claimFile, readOnly = false, onChanged }) {
  const files = policy.claimFiles || [];
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn, ok) => {
    setError(''); setMessage(''); setBusy(true);
    try { const r = await fn(); if (ok) setMessage(ok(r)); return r; } catch (e) { setError(e.message); return null; } finally { setBusy(false); }
  };
  const open = (f) => run(async () => {
    const url = URL.createObjectURL(await claimFile(policy.id, f, load));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
  const share = (f) => run(async () => shareOrDownload(await claimFile(policy.id, f, load), `${f.fileName}: ${policy.policyName}`),
    (how) => (how === 'shared' ? 'Shared.' : how === 'cancelled' ? '' : 'PDF downloaded. Send it on WhatsApp or by email.'));
  const upload = async (list) => {
    const chosen = [...(list || [])];
    if (!chosen.length) return;
    const bad = chosen.find((f) => f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf'));
    if (bad) { setError(`“${bad.name}” is not a PDF. Only PDF files.`); return; }
    const big = chosen.find((f) => f.size > MAX_FILE);
    if (big) { setError(`“${big.name}” is bigger than 20 MB.`); return; }
    if (files.length + chosen.length > MAX_CLAIM_FILES) { setError(`Up to ${MAX_CLAIM_FILES} documents per policy.`); return; }
    await run(async () => {
      let saved = null;
      for (const f of chosen) {
        saved = await policyService.uploadClaimFile(policy.id, f.name, await readFileBase64(f));
        onChanged?.(saved);
      }
      return saved;
    }, () => (chosen.length === 1 ? `“${chosen[0].name}” uploaded.` : `${chosen.length} documents uploaded.`));
  };
  const remove = async (f) => {
    if (!window.confirm(`Remove “${f.fileName}”?`)) return;
    const saved = await run(() => policyService.removeClaimFile(policy.id, f.id), () => 'Removed.');
    if (saved) onChanged?.(saved);
  };

  if (readOnly && !files.length) return null;
  return (
    <div className="claim-files">
      <div className="claim-files-head">
        <strong>Claim documents (PDF)</strong>
        {!readOnly && files.length < MAX_CLAIM_FILES && (
          <label className={`btn ghost small claim-upload ${busy ? 'disabled' : ''}`}>
            {busy ? 'Uploading…' : '+ Upload PDF'}
            <input type="file" accept="application/pdf,.pdf" multiple hidden disabled={busy}
              onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
          </label>
        )}
      </div>
      {files.length ? (
        <ul className="claim-file-list">
          {files.map((f) => (
            <li key={f.id}>
              <button type="button" className="link-btn claim-file-name" disabled={busy} onClick={() => open(f)} title={`Open ${f.fileName}`}>
                📄 {f.fileName}
              </button>
              <small className="muted">{sizeText(f.sizeBytes)}</small>
              <span className="row claim-file-actions">
                <button type="button" className="btn ghost small" disabled={busy} onClick={() => open(f)}>View</button>
                <button type="button" className="btn ghost small" disabled={busy} onClick={() => share(f)}>Share</button>
                {!readOnly && <button type="button" className="link-btn danger" disabled={busy} onClick={() => remove(f)}>Remove</button>}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="muted small">None yet. Upload the claim form, the insurer’s claim guide or any other document (PDF, up to 20 MB each). Employees on this policy can open them.</p>}
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * "How to claim" window: the steps and documents, shared as a PDF; admins can edit them and upload claim PDFs.
 * readOnly (employees, My policies): only view and share; loadFile(policyId, fileId): how to fetch a claim PDF.
 */
export default function ClaimGuide({ policy, onClose, onChanged, readOnly = false, loadFile }) {
  const empty = !policy.claimSteps.length && !policy.claimDocuments.length;
  const [editing, setEditing] = useState(empty && !readOnly);
  const [steps, setSteps] = useState(policy.claimSteps.join('\n'));
  const [documents, setDocuments] = useState(policy.claimDocuments.join('\n'));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const lines = (t) => t.split('\n').map((l) => l.replace(/^\s*(\d+[.)]|[-•*]|\[\s?\])\s*/, '').trim()).filter(Boolean);
  const run = async (fn, ok) => {
    setError(''); setMessage(''); setBusy(true);
    try { const r = await fn(); if (ok) setMessage(ok(r)); return r; } catch (e) { setError(e.message); return null; } finally { setBusy(false); }
  };

  const save = async () => {
    const saved = await run(() => policyService.saveClaimGuide(policy.id, lines(steps), lines(documents)), () => 'Saved.');
    if (saved) { onChanged(saved); setEditing(false); }
  };
  const result = (how) => (how === 'shared' ? 'Shared.' : how === 'cancelled' ? '' : 'PDF downloaded. Send it on WhatsApp or by email.');
  const shareGuide = () => run(() => shareOrDownload(claimGuidePdf(policy), `How to claim: ${policy.policyName}`), result);
  return (
    <Modal title={`How to claim: ${policy.policyName}`} onClose={onClose}>
      {editing ? (
        <div className="form">
          <p className="hint">One step or document per line. Start from the example and change it to match this policy.</p>
          <label>Claim steps (in order)
            <textarea rows={8} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder="1. Inform the insurer…" />
          </label>
          <label>Documents needed
            <textarea rows={7} value={documents} onChange={(e) => setDocuments(e.target.value)} placeholder="Claim form, filled and signed" />
          </label>
          <button type="button" className="link-btn" onClick={() => { setSteps(CLAIM_EXAMPLE.steps.join('\n')); setDocuments(CLAIM_EXAMPLE.documents.join('\n')); }}>
            Fill with the example (health insurance)
          </button>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="btn ghost" onClick={() => (empty ? onClose() : setEditing(false))}>Cancel</button>
            <button type="button" className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      ) : (
        <div className="claim-guide">
          <h3>Steps</h3>
          {policy.claimSteps.length ? <ol>{policy.claimSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            : <p className="muted">{readOnly ? 'The claim steps have not been added yet. Ask HR / the admin.' : 'No steps yet.'}</p>}
          <h3>Documents needed</h3>
          {policy.claimDocuments.length
            ? <ul className="claim-docs">{policy.claimDocuments.map((d, i) => <li key={i}>{d}</li>)}</ul>
            : <p className="muted">No documents yet.</p>}

          <div className="claim-share">
            <button type="button" className="btn primary" disabled={busy} onClick={shareGuide}>Share as PDF</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => download(claimGuidePdf(policy))}>Download PDF</button>
            {!readOnly && <button type="button" className="btn ghost" onClick={() => setEditing(true)}>Edit</button>}
          </div>
          <p className="hint">“Share as PDF” opens your phone’s share list (WhatsApp, email…). On a computer the PDF is downloaded, ready to attach.</p>

          {message && <p className="notice" role="status">{message}</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      )}
      {/* the PDFs show while editing the steps too: a new policy opens in the edit form */}
      <ClaimFiles policy={policy} readOnly={readOnly} onChanged={onChanged} {...(loadFile ? { load: loadFile } : {})} />
    </Modal>
  );
}
