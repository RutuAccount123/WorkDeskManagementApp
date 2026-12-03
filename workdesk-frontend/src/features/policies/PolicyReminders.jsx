import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { policyService } from '@/services/index.js';
import { fmtDateTime } from '@/utils/format.js';

/** Reminder day choices on the settings tab. */
export const REMINDER_CHOICES = [
  { days: 30, label: '1 month before' },
  { days: 15, label: '15 days before' },
  { days: 8, label: '8 days before' },
];

const whenLabel = (d) => REMINDER_CHOICES.find((c) => c.days === d)?.label || `${d} days before`;

/** What happened to a notice's email, in words. */
export function emailText(r) {
  if (r.emailStatus === 'SENT') return { text: `Email sent to ${r.emailTo.join(', ')}`, tone: 'ok' };
  if (r.emailStatus === 'FAILED') return { text: `Email to ${r.emailTo.join(', ')} failed: ${r.emailError}`, tone: 'late' };
  if (r.emailStatus === 'NO_RECIPIENTS') return { text: 'No email sent: no one is added to receive reminders', tone: 'soon' };
  return { text: 'No email sent: email is not set up on the server', tone: 'soon' };
}

/** One notice row. showPolicy: link to its policy (on the Notifications tab). */
export function ReminderItem({ r, showPolicy = true }) {
  const email = emailText(r);
  const tone = r.kind === 'EXPIRED' ? 'late' : (r.daysBefore <= 8 ? 'late' : 'soon');
  return (
    <li className={`policy-notice tone-${tone} ${r.read ? '' : 'unread'}`}>
      <span className="policy-notice-kind">{r.kind === 'EXPIRED' ? 'Expired' : whenLabel(r.daysBefore)}</span>
      <span className="policy-notice-main">
        <span>{r.message}</span>
        <small className={`policy-notice-email tone-${email.tone}`}>{email.text}</small>
        <small className="muted">
          {fmtDateTime(r.createdAt)}
          {showPolicy && <> · <Link to={`/policies/${r.policyId}`}>Open policy</Link></>}
        </small>
      </span>
    </li>
  );
}

/** Notifications tab: every policy notice, newest first. */
export function PolicyNotifications({ onRead }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');

  const load = () => policyService.reminders().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const unread = (list || []).filter((r) => !r.read).length;
  const markRead = async () => {
    try { await policyService.markRemindersRead(); await load(); onRead?.(); } catch (e) { setError(e.message); }
  };

  return (
    <section>
      <div className="row policy-tab-head">
        <p className="muted">Reminders before a policy’s due date and when it expires. They are also emailed to the people in Reminder settings.</p>
        {unread > 0 && <button className="btn ghost small" onClick={markRead}>Mark all as read ({unread})</button>}
      </div>
      {error && <p className="error">{error}</p>}
      {list === null ? (!error && <p className="muted">Loading…</p>) : list.length === 0 ? (
        <p className="empty">No reminders yet. They appear here when a policy gets close to its due date (see Reminder settings).</p>
      ) : (
        <ul className="policy-notices">{list.map((r) => <ReminderItem key={r.id} r={r} />)}</ul>
      )}
    </section>
  );
}

/** Reminder settings tab: when to remind, and who gets the emails. */
export function PolicyReminderSettings({ onSaved }) {
  const [form, setForm] = useState(null);
  const [emailReady, setEmailReady] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [testTo, setTestTo] = useState('');

  useEffect(() => {
    policyService.reminderSettings().then((s) => {
      setForm({ daysBefore: s.daysBefore, onExpiry: s.onExpiry, emails: s.emails || '' });
      setEmailReady(!!s.emailReady);
    }).catch((e) => setError(e.message));
  }, []);

  if (!form) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  const toggleDay = (d) => setForm((f) => ({
    ...f, daysBefore: f.daysBefore.includes(d) ? f.daysBefore.filter((x) => x !== d) : [...f.daysBefore, d],
  }));

  const save = async (e) => {
    e.preventDefault();
    setError(''); setMessage(''); setBusy(true);
    try {
      const s = await policyService.saveReminderSettings({ ...form, emailReady: null });
      setForm({ daysBefore: s.daysBefore, onExpiry: s.onExpiry, emails: s.emails || '' });
      setMessage('Reminder settings saved. Policies that are already close to their due date get their reminder now.');
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setError(''); setMessage('');
    try { await policyService.testEmail(testTo); setMessage(`Test email sent to ${testTo}. Check the inbox (and spam folder).`); }
    catch (err) { setError(err.message); }
  };

  return (
    <form className="form panel policy-settings" onSubmit={save}>
      <fieldset>
        <legend>Remind before the policy due date</legend>
        {REMINDER_CHOICES.map((c) => (
          <label key={c.days} className="check">
            <input type="checkbox" checked={form.daysBefore.includes(c.days)} onChange={() => toggleDay(c.days)} />
            {c.label}
          </label>
        ))}
        <label className="check">
          <input type="checkbox" checked={form.onExpiry} onChange={(e) => setForm({ ...form, onExpiry: e.target.checked })} />
          When the policy has expired
        </label>
        <p className="hint">Each reminder is sent once. A policy added close to its due date gets only the nearest reminder. Cancelled policies and policies without an end date get none.</p>
      </fieldset>

      <label>Send reminder emails to
        <textarea rows={3} value={form.emails} onChange={(e) => setForm({ ...form, emails: e.target.value })}
          placeholder="e.g. owner@company.com, accounts@company.com" />
      </label>
      <p className="hint">These people get every policy’s reminder emails. To add someone for one policy only, edit that policy (“Reminder emails”).</p>

      <p className={emailReady ? 'notice' : 'error'}>
        {emailReady
          ? 'Email is set up on the server.'
          : 'Email is not set up on the server yet, so reminders only show in the Notifications tab. Ask whoever runs the server to set WD_MAIL_HOST, WD_MAIL_USERNAME and WD_MAIL_PASSWORD.'}
      </p>
      {emailReady && (
        <div className="row">
          <input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Send a test email to…" aria-label="Test email address" />
          <button type="button" className="btn ghost" disabled={!testTo.trim()} onClick={test}>Send test email</button>
        </div>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
      <div className="form-actions">
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
      </div>
    </form>
  );
}
