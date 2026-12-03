import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { policyService } from '@/services/index.js';
import { fmtDateTime } from '@/utils/format.js';
import { PolicyForm } from './PolicyDialogs.jsx';
import ClaimGuide from './ClaimGuide.jsx';
import { ReminderItem } from './PolicyReminders.jsx';
import { PolicyEligibility, PolicyRequests } from './PolicyMembers.jsx';
import { PolicyMemberList } from './PolicyMemberList.jsx';
import { PolicyInvites } from './PolicyInvites.jsx';
import { day, expiry, money, statusTone } from './policyFormat.js';

const TABS = [
  { key: 'details', label: 'Details' },
  { key: 'eligibility', label: 'Eligibility & share' },
  { key: 'requests', label: 'Requests' },
  { key: 'members', label: 'Members' },
];

/** One policy: its details, eligibility checklist + share link, join requests and members. */
export default function PolicyDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [policy, setPolicy] = useState(null);
  const [editing, setEditing] = useState(false);
  const [claim, setClaim] = useState(false);
  const [error, setError] = useState('');
  const [reminders, setReminders] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, members: 0 });
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'details';
  const openTab = (key) => setParams(key === 'details' ? {} : { tab: key }, { replace: true });

  const loadReminders = () => policyService.reminders(id).then(setReminders).catch(() => {});
  const loadCounts = () => Promise.all([policyService.requests(id), policyService.members(id)])
    .then(([r, m]) => setCounts({ pending: r.filter((x) => x.status === 'PENDING').length, members: m.length }))
    .catch(() => {});
  useEffect(() => {
    setPolicy(null); setError('');
    policyService.get(id).then(setPolicy).catch((e) => setError(e.message));
    loadReminders();
    loadCounts();
  }, [id]);

  const remove = async () => {
    if (!window.confirm(`Delete the policy “${policy.policyName}”${policy.policyNumber ? ` (${policy.policyNumber})` : ''}?`)) return;
    try { await policyService.remove(policy.id); navigate('/policies'); } catch (e) { setError(e.message); }
  };

  const back = <button className="link-btn back-link" onClick={() => navigate('/policies')}>‹ All policies</button>;
  if (!policy) return <div className="page">{back}{error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}</div>;

  const ends = expiry(policy.endDate);
  const rows = [
    ['Policy name', policy.policyName],
    ['Policy Id', policy.policyNumber],
    ['Policy branch', policy.branch],
    ['Status', policy.status],
    ['Start date', day(policy.startDate)],
    ['End date', day(policy.endDate)],
    ['1 year amount', money(policy.annualAmount)],
    ['People', policy.peopleCount],
    ['Sum insured', money(policy.sumInsured)],
    ['Policy holder company name', policy.holderCompany],
    ['Policy holder name', policy.holderName],
    ['Reminder emails', (policy.reminderEmails || []).join(', ')],
    ['Eligibility (employees see)', policy.eligibilityNote],
  ];
  const asList = (text) => (text || '').split('\n').map((l) => l.trim()).filter(Boolean);

  return (
    <div className="page">
      {back}
      <header className="page-head">
        <div style={{ minWidth: 0 }}>
          <h1 className="policy-detail-title">{policy.policyName}</h1>
          <p className="muted">
            {[policy.policyNumber, policy.branch].filter(Boolean).join(' · ')}
            {policy.status && <> <span className={`chip ${statusTone(policy.status)}`}>{policy.status}</span></>}
          </p>
        </div>
        <div className="row">
          <button className="btn primary" onClick={() => setClaim(true)}>How to claim</button>
          <button className="btn ghost" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn danger-ghost" onClick={remove}>Delete</button>
        </div>
      </header>
      {error && <p className="error">{error}</p>}
      {ends && ends.tone && <p className={`policy-card-end ${ends.tone}`}>{ends.text}</p>}

      <div className="scope-tabs policy-tabs" role="tablist" aria-label="Policy sections">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => openTab(t.key)}>
            {t.label}
            {t.key === 'requests' && counts.pending > 0 && <span className="policy-unread" aria-label={`${counts.pending} waiting`}>{counts.pending}</span>}
            {t.key === 'members' && counts.members > 0 && <span className="count">{counts.members}</span>}
          </button>
        ))}
      </div>

      {tab === 'eligibility' && <><PolicyEligibility key={policy.id} policy={policy} onChanged={setPolicy} /><PolicyInvites policy={policy} /></>}
      {tab === 'requests' && <PolicyRequests policyId={policy.id} onChanged={() => { loadCounts(); policyService.get(policy.id).then(setPolicy).catch(() => {}); }} />}
      {tab === 'members' && <PolicyMemberList policy={policy} onPolicyChanged={setPolicy} onChanged={loadCounts} />}

      {tab === 'details' && <>
      <section className="panel">
        <dl className="policy-details">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="muted small">{label}</dt>
              <dd>{value === '' || value == null ? '—' : value}</dd>
            </div>
          ))}
        </dl>
        <p className="muted small">Added {fmtDateTime(policy.createdAt)} · last changed {fmtDateTime(policy.updatedAt)}</p>
      </section>

      <div className="my-policy-sections">
        <section className="panel">
          <h2 className="section-title">Benefits <small className="muted">(employees see)</small></h2>
          {asList(policy.benefits).length ? <ul className="my-policy-list">{asList(policy.benefits).map((b, i) => <li key={i}>{b}</li>)}</ul>
            : <p className="muted">Not added yet. Use Edit.</p>}
        </section>
        <section className="panel">
          <h2 className="section-title">When to use <small className="muted">(employees see)</small></h2>
          {asList(policy.whenToUse).length ? <ul className="my-policy-list">{asList(policy.whenToUse).map((b, i) => <li key={i}>{b}</li>)}</ul>
            : <p className="muted">Not added yet. Use Edit.</p>}
        </section>
      </div>

      <section className="panel">
        <h2 className="section-title">Reminders</h2>
        {reminders.length === 0
          ? <p className="muted">No reminders for this policy yet.</p>
          : <ul className="policy-notices">{reminders.map((r) => <ReminderItem key={r.id} r={r} showPolicy={false} />)}</ul>}
      </section>
      </>}

      {claim && <ClaimGuide policy={policy} onClose={() => setClaim(false)} onChanged={setPolicy} />}
      {editing && (
        <PolicyForm policy={policy} onClose={() => setEditing(false)}
          onSaved={(saved) => { setEditing(false); setPolicy(saved); loadReminders(); }} />
      )}
    </div>
  );
}
