import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { policyService } from '@/services/index.js';
import { PolicyForm, PolicyImportDialog } from './PolicyDialogs.jsx';
import { PolicyNotifications, PolicyReminderSettings } from './PolicyReminders.jsx';
import { cardTone, day, daysUntil, expiry, money, policyYear } from './policyFormat.js';

const TABS = [
  { key: 'policies', label: 'Policies' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'settings', label: 'Reminder settings' },
];

/**
 * Policies tab: every policy as a card (clicking one opens its details), the reminder notices,
 * and the reminder settings. Main admins only; not linked to anything else.
 */
export default function PoliciesPage() {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'policies';
  const [unread, setUnread] = useState(0);

  const load = () => policyService.list().then(setList).catch((e) => setError(e.message));
  const loadUnread = () => policyService.unreadReminders().then((r) => setUnread(r.count)).catch(() => {});
  useEffect(() => { load(); loadUnread(); }, []);
  const openTab = (key) => setParams(key === 'policies' ? {} : { tab: key }, { replace: true });

  const statuses = useMemo(() => [...new Set((list || []).map((p) => p.status).filter(Boolean))].sort(), [list]);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (list || []).filter((p) => {
      if (status && p.status !== status) return false;
      const text = [p.policyName, p.policyNumber, p.branch, p.holderCompany, p.holderName, p.status].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [list, query, status]);
  const totalAmount = shown.reduce((sum, p) => sum + (Number(p.annualAmount) || 0), 0);
  const endingSoon = shown.filter((p) => p.endDate && daysUntil(p.endDate) >= 0 && daysUntil(p.endDate) <= 30).length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Policies</h1>
          <p className="muted">The company’s insurance policies. Click a policy to see its details.</p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={() => setImporting(true)}>Paste from Excel</button>
          <button className="btn primary" onClick={() => setAdding(true)}>Add a policy</button>
        </div>
      </header>

      <div className="scope-tabs policy-tabs" role="tablist" aria-label="Policies sections">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => openTab(t.key)}>
            {t.label}
            {t.key === 'notifications' && unread > 0 && <span className="policy-unread" aria-label={`${unread} unread`}>{unread}</span>}
          </button>
        ))}
      </div>

      {tab === 'notifications' && <PolicyNotifications onRead={loadUnread} />}
      {tab === 'settings' && <PolicyReminderSettings onSaved={loadUnread} />}

      {tab === 'policies' && <>
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="error">{error}</p>}
      {list === null ? (!error && <p className="muted">Loading…</p>) : list.length === 0 ? (
        <p className="empty">No policies yet. Use “Add a policy”, or copy the rows from your Excel sheet and use “Paste from Excel”.</p>
      ) : (<>
        <div className="filters">
          <input type="search" placeholder="Search policies" aria-label="Search policies"
            value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">Any status</option>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <span className="muted">
            {shown.length} of {list.length} shown · 1 year amount {money(totalAmount)}
            {endingSoon > 0 && ` · ${endingSoon} ending within 30 days`}
          </span>
        </div>
        <p className="policy-legend" aria-label="Card colours">
          <span className="tone-ok">Active</span>
          <span className="tone-soon">Due within 30 days</span>
          <span className="tone-late">Expired / cancelled</span>
          <span className="tone-none">No due date</span>
        </p>
        {shown.length === 0 ? <p className="empty">No policies match these filters.</p> : (
          <ul className="policy-cards">
            {shown.map((p) => {
              const ends = expiry(p.endDate);
              return (
                <li key={p.id}>
                  <button className={`policy-card tone-${cardTone(p)}`} title={p.policyName} onClick={() => navigate(`/policies/${p.id}`)}>
                    <span className="policy-card-year">{policyYear(p)}</span>
                    <strong className="policy-card-title">{p.policyName}</strong>
                    <span className="policy-card-due">
                      <small>Due date</small>
                      <b>{day(p.endDate)}</b>
                    </span>
                    {ends?.tone && <span className="policy-card-end">{ends.text}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </>)}
      </>}

      {adding && (
        <PolicyForm policy={null} onClose={() => setAdding(false)}
          onSaved={(p) => { setAdding(false); navigate(`/policies/${p.id}`); }} />
      )}
      {importing && (
        <PolicyImportDialog onClose={() => setImporting(false)}
          onSaved={(added) => { setImporting(false); setMessage(`Added ${added.length} polic${added.length === 1 ? 'y' : 'ies'}.`); load(); loadUnread(); }} />
      )}
    </div>
  );
}
