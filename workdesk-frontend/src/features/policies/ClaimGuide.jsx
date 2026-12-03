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

const MAX_FILE = 5 * 1024 * 1024;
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

async function insurerPdfFile(policy, load = policyService.claimPdf) {
  const full = await load(policy.id);
  const bytes = Uint8Array.from(atob(full.data), (c) => c.charCodeAt(0));
  return new File([bytes], full.fileName || 'claim.pdf', { type: 'application/pdf' });
}

/**
 * "How to claim" window: the steps and documents, shared as a PDF; admins can edit them and upload the insurer's PDF.
 * readOnly (employees, My policies): only view and share; loadInsurerPdf: how to fetch the insurer's PDF;
 * hasInsurerPdf: whether there is one (when the policy has no claimPdfName).
 */
export default function ClaimGuide({ policy, onClose, onChanged, readOnly = false, loadInsurerPdf, hasInsurerPdf }) {
  const empty = !policy.claimSteps.length && !policy.claimDocuments.length;
  const [editing, setEditing] = useState(empty && !readOnly);
  const insurerName = policy.claimPdfName || (hasInsurerPdf ? 'Insurer’s claim PDF' : null);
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
  const uploadPdf = async (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) { setError('Only PDF files.'); return; }
    if (file.size > MAX_FILE) { setError('The PDF must be 5 MB or smaller.'); return; }
    const saved = await run(async () => policyService.uploadClaimPdf(policy.id, file.name, await readFileBase64(file)), () => `“${file.name}” uploaded.`);
    if (saved) onChanged(saved);
  };
  const removePdf = async () => {
    if (!window.confirm(`Remove “${policy.claimPdfName}”?`)) return;
    const saved = await run(() => policyService.removeClaimPdf(policy.id), () => 'PDF removed.');
    if (saved) onChanged(saved);
  };
  const result = (how) => (how === 'shared' ? 'Shared.' : how === 'cancelled' ? '' : 'PDF downloaded. Send it on WhatsApp or by email.');
  const shareGuide = () => run(() => shareOrDownload(claimGuidePdf(policy), `How to claim: ${policy.policyName}`), result);
  const shareInsurer = () => run(async () => shareOrDownload(await insurerPdfFile(policy, loadInsurerPdf), `Claim PDF: ${policy.policyName}`), result);
  const openInsurer = () => run(async () => {
    const url = URL.createObjectURL(await insurerPdfFile(policy, loadInsurerPdf));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });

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

          {(!readOnly || insurerName) && (
          <div className="claim-insurer">
            <strong>Insurer’s claim PDF</strong>
            {insurerName ? (
              <span className="row">
                <button type="button" className="link-btn" onClick={openInsurer}>📄 {insurerName}</button>
                <button type="button" className="btn ghost small" disabled={busy} onClick={shareInsurer}>Share</button>
                {!readOnly && <button type="button" className="link-btn danger" onClick={removePdf}>Remove</button>}
              </span>
            ) : <span className="muted small">None. Upload the insurer’s claim form or guide (PDF, up to 5 MB).</span>}
            {!readOnly && <label className="btn ghost small claim-upload">
              {policy.claimPdfName ? 'Replace PDF' : 'Upload PDF'}
              <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { uploadPdf(e.target.files?.[0]); e.target.value = ''; }} />
            </label>}
          </div>
          )}
          {message && <p className="notice" role="status">{message}</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      )}
    </Modal>
  );
}
