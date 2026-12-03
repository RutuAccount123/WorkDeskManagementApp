import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { myPolicyService } from '@/services/index.js';
import ClaimGuide from './ClaimGuide.jsx';
import { MyPolicyRequests } from './PolicyInvites.jsx';
import { cardTone, day, expiry, policyYear } from './policyFormat.js';

/** My policies: the insurance policies the signed-in person is covered by, as cards. */
export default function MyPoliciesPage() {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [waiting, setWaiting] = useState(0);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'requests' ? 'requests' : 'policies';

  const loadWaiting = () => myPolicyService.requests().then((r) => setWaiting(r.filter((i) => i.status === 'PENDING').length)).catch(() => {});
  useEffect(() => {
    myPolicyService.list().then(setList).catch((e) => setError(e.message));
    loadWaiting();
  }, []);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>My policies</h1>
          <p className="muted">Insurance policies you are covered by. Open one to see its benefits and how to claim.</p>
        </div>
      </header>
      <div className="scope-tabs policy-tabs" role="tablist" aria-label="My policies sections">
        <button role="tab" aria-selected={tab === 'policies'} className={tab === 'policies' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>My policies</button>
        <button role="tab" aria-selected={tab === 'requests'} className={tab === 'requests' ? 'on' : ''} onClick={() => setParams({ tab: 'requests' }, { replace: true })}>
          Requests{waiting > 0 && <span className="policy-unread" aria-label={`${waiting} to fill`}>{waiting}</span>}
        </button>
      </div>
      {tab === 'requests' && <MyPolicyRequests onChanged={loadWaiting} />}
      {tab === 'policies' && <>
      {error && <p className="error">{error}</p>}
      {list === null ? (!error && <p className="muted">Loading…</p>) : list.length === 0 ? (
        <p className="empty">You are not on any policy yet. If you should be, ask HR / the admin to add you to the policy’s member list with your name and employee code.</p>
      ) : (
        <ul className="policy-cards">
          {list.map((p) => {
            const ends = expiry(p.endDate);
            return (
              <li key={p.id}>
                <button className={`policy-card tone-${cardTone(p)}`} title={p.policyName} onClick={() => navigate(`/my-policies/${p.id}`)}>
                  <span className="policy-card-year">{policyYear(p)}</span>
                  <strong className="policy-card-title">{p.policyName}</strong>
                  {p.eligibilityNote && <span className="muted small policy-card-note">{p.eligibilityNote}</span>}
                  <span className="policy-card-due">
                    <small>Valid till</small>
                    <b>{day(p.endDate)}</b>
                  </span>
                  {ends?.tone && <span className="policy-card-end">{ends.text}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      </>}
    </div>
  );
}

/** One of my policies: eligibility (one line), benefits, when to use it, and how to claim. */
export function MyPolicyDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [policy, setPolicy] = useState(null);
  const [error, setError] = useState('');
  const [claim, setClaim] = useState(false);

  useEffect(() => {
    setPolicy(null); setError('');
    myPolicyService.get(id).then(setPolicy)
      .catch((e) => setError(e.status === 404 ? 'This policy is not on your list.' : e.message));
  }, [id]);

  const back = <button className="link-btn back-link" onClick={() => navigate('/my-policies')}>‹ My policies</button>;
  if (!policy) return <div className="page">{back}{error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}</div>;

  return (
    <div className="page">
      {back}
      <header className="page-head">
        <div style={{ minWidth: 0 }}>
          <h1 className="policy-detail-title">{policy.policyName}</h1>
          <p className="muted">
            {[policy.policyNumber && `Policy Id ${policy.policyNumber}`,
              policy.startDate || policy.endDate ? `Valid ${day(policy.startDate)} to ${day(policy.endDate)}` : ''].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="row">
          <button className="btn primary" onClick={() => setClaim(true)}>How to claim</button>
        </div>
      </header>

      {policy.eligibilityNote && <p className="my-policy-eligibility"><b>Eligibility:</b> {policy.eligibilityNote}</p>}

      <div className="my-policy-sections">
        <section className="panel">
          <h2 className="section-title">Benefits</h2>
          {policy.benefits.length
            ? <ul className="my-policy-list">{policy.benefits.map((b, i) => <li key={i}>{b}</li>)}</ul>
            : <p className="muted">Not added yet.</p>}
        </section>
        <section className="panel">
          <h2 className="section-title">When to use this policy</h2>
          {policy.whenToUse.length
            ? <ul className="my-policy-list">{policy.whenToUse.map((b, i) => <li key={i}>{b}</li>)}</ul>
            : <p className="muted">Not added yet.</p>}
        </section>
      </div>

      {claim && (
        <ClaimGuide policy={policy} readOnly onClose={() => setClaim(false)} onChanged={() => {}}
          loadInsurerPdf={myPolicyService.claimPdf} hasInsurerPdf={policy.hasClaimPdf} />
      )}
    </div>
  );
}
