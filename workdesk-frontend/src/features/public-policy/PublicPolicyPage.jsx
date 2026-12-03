import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { publicPolicyService } from '@/services/index.js';
import { readFileBase64 } from '@/utils/image.js';
import { APP_NAME } from '@/config/env.js';

const MAX_FILE = 5 * 1024 * 1024;

/**
 * The policy share link (/p/:token), opened from WhatsApp or anywhere, without signing in:
 * confirm each eligibility point, upload the PDFs asked for, and send. An admin then adds you to the policy.
 */
export default function PublicPolicyPage() {
  const { token } = useParams();
  const [policy, setPolicy] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [confirmed, setConfirmed] = useState([]);
  const [files, setFiles] = useState({});   // point index -> [File]
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    publicPolicyService.get(token).then((p) => { setPolicy(p); setConfirmed(p.criteria.map(() => false)); })
      .catch((e) => setLoadError(e.status === 404 ? 'This link is not active. Ask the person who sent it for a new link.' : e.message));
  }, [token]);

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
    if (confirmed.some((c) => !c)) { setError('Please confirm every point to apply.'); return; }
    const missing = policy.criteria.findIndex((c, i) => c.needsDocument && !files[i]?.length);
    if (missing >= 0) { setError(`Attach the PDF for: ${policy.criteria[missing].text}`); return; }
    setBusy(true);
    try {
      const documents = [];
      for (const [i, list] of Object.entries(files)) {
        for (const f of list) {
          documents.push({ criterionIndex: Number(i), fileName: f.name, contentType: 'application/pdf', data: await readFileBase64(f) });
        }
      }
      await publicPolicyService.submit(token, { fullName, phone, confirmed, documents });
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gform">
      <main className="gform-wrap">
        {loadError ? (
          <section className="gform-card gform-head">
            <h1>Link not available</h1>
            <p className="gform-desc">{loadError}</p>
          </section>
        ) : !policy ? (
          <section className="gform-card gform-head"><p className="gform-desc">Loading…</p></section>
        ) : sent ? (
          <section className="gform-card gform-head" role="status">
            <h1>{policy.policyName}</h1>
            <p className="gform-desc">Thank you, {fullName.split(' ')[0]}. Your request has been sent. You will be added to the policy once it is checked.</p>
          </section>
        ) : (
          <form onSubmit={submit}>
            <section className="gform-card gform-head">
              <h1 className="policy-detail-title">{policy.policyName}</h1>
              <p className="gform-desc">To join this policy, confirm each point below and upload the PDF documents asked for.</p>
              <p className="gform-req-note"><span className="gform-req">*</span> Required</p>
            </section>

            <section className="gform-card gform-q">
              <label htmlFor="pp-name" className="gform-q-title">Your full name<span className="gform-req" aria-hidden="true"> *</span></label>
              <input id="pp-name" className="gform-input" value={fullName} maxLength={160} required autoComplete="name"
                placeholder="Your answer" disabled={busy} onChange={(e) => setFullName(e.target.value)} />
            </section>
            <section className="gform-card gform-q">
              <label htmlFor="pp-phone" className="gform-q-title">Phone number<span className="gform-req" aria-hidden="true"> *</span></label>
              <input id="pp-phone" className="gform-input" type="tel" value={phone} maxLength={30} required autoComplete="tel"
                placeholder="e.g. +91 98765 43210" disabled={busy} onChange={(e) => setPhone(e.target.value)} />
            </section>

            {policy.criteria.map((c, i) => (
              <section key={i} className="gform-card gform-q">
                <label className="check public-criterion">
                  <input type="checkbox" checked={confirmed[i] || false} disabled={busy}
                    onChange={(e) => setConfirmed((all) => all.map((x, n) => (n === i ? e.target.checked : x)))} />
                  <span>{c.text}<span className="gform-req" aria-hidden="true"> *</span></span>
                </label>
                {c.needsDocument && (
                  <label className="public-pdf">
                    <span className="muted small">Upload PDF (max 5 MB)</span>
                    <input type="file" accept="application/pdf,.pdf" multiple disabled={busy}
                      onChange={(e) => pick(i, e.target.files)} aria-label={`PDF for: ${c.text}`} />
                    {files[i]?.length > 0 && <span className="small">📄 {files[i].map((f) => f.name).join(', ')}</span>}
                  </label>
                )}
              </section>
            ))}

            {error && <p className="gform-error" role="alert">{error}</p>}
            <div className="gform-actions">
              <button className="btn primary gform-submit" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
            </div>
          </form>
        )}
        <p className="gform-footer">Only send documents to people you trust. · {APP_NAME}</p>
      </main>
    </div>
  );
}
