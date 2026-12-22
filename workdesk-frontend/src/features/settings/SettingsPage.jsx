import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { holidayService, leaveRequestService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { ApproverSettings, paidRuleText, policyOf } from '@/features/leave/LeavePage.jsx';
import Icon from '@/components/ui/Icon.jsx';
import { fmtDate, isoDay } from '@/utils/format.js';

/**
 * Settings (admins): the leave policy for every employee, who approves leave, holidays, and shortcuts to joining dates,
 * employees and policies. Main admins change the leave policy and the approver; department admins can only look.
 */
export default function SettingsPage() {
  const { isFullAdmin } = useAuth();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { leaveRequestService.settings().then(setSettings).catch((e) => setError(e.message)); }, []);

  return (
    <div className="page settings-page">
      <header className="page-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">Rules that apply to every employee: leave policy, leave approver and holidays.</p>
        </div>
      </header>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="settings-grid">
        <section className="panel settings-card tone-green" aria-labelledby="set-policy">
          <h2 id="set-policy"><Icon name="leave" size={20} /> Leave policy for everyone</h2>
          {!settings ? <p className="muted">Loading…</p>
            : <LeavePolicyForm settings={settings} canEdit={isFullAdmin} onSaved={setSettings} />}
        </section>

        <section className="panel settings-card tone-blue" aria-labelledby="set-approver">
          <h2 id="set-approver"><Icon name="review" size={20} /> Leave approver</h2>
          {!settings ? <p className="muted">Loading…</p>
            : isFullAdmin ? <ApproverSettings settings={settings} onSaved={setSettings} />
              : <p>Leave requests go to <strong>{settings.approver?.fullName || 'nobody yet'}</strong>. A main admin can change this.</p>}
        </section>

        <HolidaysCard />

        <section className="panel settings-card tone-green" aria-labelledby="set-more">
          <h2 id="set-more"><Icon name="settings" size={20} /> More settings</h2>
          <ul className="settings-links">
            <li><Link to="/leave?tab=dashboard">Joining dates and leave balances <span aria-hidden="true">→</span></Link><span className="muted small">Paid leave counts from each person’s joining date</span></li>
            <li><Link to="/employees">Employees <span aria-hidden="true">→</span></Link><span className="muted small">People, departments, access, blood group</span></li>
            {isFullAdmin && <li><Link to="/policies">Policies <span aria-hidden="true">→</span></Link><span className="muted small">Insurance and other company policies</span></li>}
            <li><Link to="/recurring">Repeating tasks <span aria-hidden="true">→</span></Link><span className="muted small">Daily, weekly and monthly work</span></li>
          </ul>
        </section>
      </div>
    </div>
  );
}

/** Paid leave starts N months after joining, then M paid leaves a month (unused ones add up). */
function LeavePolicyForm({ settings, canEdit, onSaved }) {
  const now = policyOf(settings);
  const [after, setAfter] = useState(String(now.after));
  const [per, setPer] = useState(String(now.per));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const s = await leaveRequestService.setPolicy(Number(after), Number(per));
      onSaved(s);
      setMessage(`Saved. ${paidRuleText(policyOf(s))} Every employee’s balance follows the new policy now.`);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <form className="form settings-policy" onSubmit={save}>
      <p className="settings-now">Now: <strong>{paidRuleText(now)}</strong></p>
      <div className="settings-policy-row">
        <label>Paid leave starts after (months from joining)
          <input type="number" min="0" max="24" step="1" value={after} disabled={!canEdit || busy} onChange={(e) => setAfter(e.target.value)} />
        </label>
        <label>Paid leaves earned each month
          <input type="number" min="1" max="5" step="1" value={per} disabled={!canEdit || busy} onChange={(e) => setPer(e.target.value)} />
        </label>
      </div>
      <p className="hint">Unused paid leave adds up. Next month’s paid leave cannot be taken early. Unpaid leave and one weekly off a week are always allowed.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success" role="status">{message}</p>}
      {canEdit ? <div className="form-actions"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save leave policy'}</button></div>
        : <p className="muted small">Only a main admin can change the leave policy.</p>}
    </form>
  );
}

/** This year's holidays at a glance, with the way to manage them. */
function HolidaysCard() {
  const [list, setList] = useState(null);
  const year = new Date().getFullYear();
  useEffect(() => { holidayService.list({ year }).then(setList).catch(() => setList([])); }, [year]);
  const today = isoDay(new Date());
  const next = (list || []).filter((h) => h.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  return (
    <section className="panel settings-card tone-blue" aria-labelledby="set-holidays">
      <h2 id="set-holidays"><Icon name="holiday" size={20} /> Holidays {year}</h2>
      {list === null ? <p className="muted">Loading…</p> : (
        <>
          <p><strong>{list.length}</strong> holiday{list.length === 1 ? '' : 's'} this year.</p>
          {next.length > 0 && (
            <ul className="settings-holidays">
              {next.map((h) => <li key={h.id ?? h.date}><span>{h.name || h.title}</span><span className="muted small">{fmtDate(`${h.date}T00:00`)}</span></li>)}
            </ul>
          )}
        </>
      )}
      <div className="form-actions"><Link to="/holidays" className="btn primary">Manage holidays</Link></div>
    </section>
  );
}
