import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { employeeService, holidayService, leaveRequestService } from '@/services/index.js';
import { fmtDate, fmtDateTime, isoDay } from '@/utils/format.js';
import { matchesPerson } from '@/utils/personSearch.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import LeaveCalendar, { leaveDays } from './LeaveCalendar.jsx';

const STATUS = {
  PENDING: { label: 'Waiting', cls: 'lr-pending' },
  APPROVED: { label: 'Approved', cls: 'lr-approved' },
  REJECTED: { label: 'Rejected', cls: 'lr-rejected' },
  CANCELLED: { label: 'Cancelled', cls: 'lr-cancelled' },
};
/** The leave policy main admins set in Settings (defaults until the settings arrive). */
export const policyOf = (settings) => ({ after: settings?.paidAfterMonths ?? 6, per: settings?.paidPerMonth ?? 1 });
const perText = (per) => (per === 1 ? '1 a month' : `${per} a month`);
export const paidRuleText = (p) => `${p.after === 0 ? 'From joining' : `From ${p.after} month${p.after === 1 ? '' : 's'} after joining`}: ${perText(p.per)}; unused ones add up.`;

export const LEAVE_TYPES = [
  { key: 'PAID', label: 'Paid leave', hint: 'From 6 months after joining: 1 a month; unused ones add up.' },
  { key: 'UNPAID', label: 'Unpaid leave', hint: 'Any number of days, without pay.' },
  { key: 'WEEKLY_OFF', label: 'Weekly off', hint: 'One day instead of Sunday: that week’s Sunday becomes a working day.' },
];
const typeLabel = (t) => LEAVE_TYPES.find((x) => x.key === t)?.label || 'Leave';
const day = (d) => fmtDate(`${d}T00:00`);
const dept = (p) => (p?.department ? ` (${p.department})` : '');
const dayRange = (r) => (r.startDate === r.endDate ? day(r.startDate) : `${day(r.startDate)} – ${day(r.endDate)}`);
const plural = (n) => (n === 0.5 ? 'Half day' : `${n} day${n === 1 ? '' : 's'}`);
const HALVES = [
  { key: '', label: 'Full day' },
  { key: 'FIRST', label: 'First half', hint: 'till 2 pm' },
  { key: 'SECOND', label: 'Second half', hint: 'from 2 pm' },
];
/** "2 days", or "Half day (first half)". */
const amountText = (r) => (r.halfDay ? `Half day (${r.halfDay === 'FIRST' ? 'first' : 'second'} half)` : plural(r.days));

/** Office holidays for the next ~13 months, as a Map day -> name. */
function useHolidays() {
  const [map, setMap] = useState(new Map());
  useEffect(() => {
    const from = isoDay(new Date());
    const to = isoDay(new Date(Date.now() + 400 * 86400000));
    holidayService.list({ from, to }).then((list) => setMap(new Map(list.map((h) => [h.date, h.name])))).catch(() => {});
  }, []);
  return map;
}

/**
 * Leave: apply for leave (pick the days on a calendar, write the reason, choose the reporting person), see my requests
 * and whether they were approved. The reporting person approves first, then the one leave approver gives the final
 * approval; both answer in "To approve". Main admins choose the approver.
 */
export default function LeavePage() {
  const [params, setParams] = useSearchParams();
  const [settings, setSettings] = useState(null);
  const holidays = useHolidays();
  const loadSettings = useCallback(() => leaveRequestService.settings().then(setSettings).catch(() => {}), []);
  // new requests show up without reloading the browser: refresh every 30 seconds and when the window gets focus again
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const again = () => setRefresh((n) => n + 1);
    const timer = setInterval(again, 30000);
    window.addEventListener('focus', again);
    return () => { clearInterval(timer); window.removeEventListener('focus', again); };
  }, []);
  useEffect(() => { loadSettings(); }, [loadSettings, refresh]);

  const tabs = [
    { key: 'apply', label: 'Apply leave' },
    { key: 'requests', label: 'My requests' },
    { key: 'summary', label: 'My leave' },
    ...(settings?.canReview ? [{ key: 'approve', label: 'To approve', count: settings.waiting }] : []),
    ...(settings?.canChange || settings?.iAmApprover ? [{ key: 'dashboard', label: 'Leave dashboard' }] : []),
    ...(settings?.canChange ? [{ key: 'settings', label: 'Approver' }] : []),
  ];
  const wanted = params.get('tab') || 'apply';
  const tab = tabs.some((t) => t.key === wanted) ? wanted : 'apply';
  const open = (key) => setParams(key === 'apply' ? {} : { tab: key }, { replace: true });

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Leave</h1>
          <p className="muted">Apply for leave and follow your requests. Sundays and office holidays are not counted as leave days.</p>
        </div>
      </header>
      <div className="scope-tabs" role="tablist" aria-label="Leave sections">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => open(t.key)}>
            {t.label}{t.count > 0 && <span className="policy-unread" aria-label={`${t.count} waiting`}>{t.count}</span>}
          </button>
        ))}
      </div>
      {tab === 'apply' && <ApplyLeave settings={settings} holidays={holidays} onSent={() => open('requests')} />}
      {tab === 'requests' && <MyRequests refresh={refresh} />}
      {tab === 'summary' && <LeaveYear policy={policyOf(settings)} />}
      {tab === 'approve' && <ToApprove onChanged={loadSettings} refresh={refresh} />}
      {tab === 'dashboard' && <LeaveDashboard canEdit={!!(settings?.canChange || settings?.iAmApprover)} policy={policyOf(settings)} />}
      {tab === 'settings' && <ApproverSettings settings={settings} onSaved={setSettings} />}
    </div>
  );
}

/** Pick the days on the calendar, write the reason, choose the reporting person and send it. */
function ApplyLeave({ settings, holidays, onSent }) {
  const { user } = useAuth();
  const [range, setRange] = useState({ start: '', end: '' });
  const [reason, setReason] = useState('');
  const [type, setType] = useState('');
  const [balance, setBalance] = useState(null);
  const [people, setPeople] = useState([]);
  const [reportingId, setReportingId] = useState('');
  const [handoverId, setHandoverId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const days = useMemo(() => leaveDays(range.start, range.end, holidays), [range, holidays]);
  const approver = settings?.approver;
  useEffect(() => {
    leaveRequestService.balance().then(setBalance).catch(() => {});
    employeeService.directory().then((list) => setPeople(list.filter((p) => String(p.id) !== String(user?.id)))).catch(() => {});
    // start with the reporting person of my last request
    leaveRequestService.mine().then((list) => {
      const last = list.find((r) => r.reporting);
      if (last) setReportingId((id) => id || String(last.reporting.id));
      const lastHandover = list.find((r) => r.handover);
      if (lastHandover) setHandoverId((id) => id || String(lastHandover.handover.id));
    }).catch(() => {});
  }, [user?.id]);
  const reporting = people.find((p) => String(p.id) === reportingId);
  const handover = people.find((p) => String(p.id) === handoverId);
  const [half, setHalf] = useState('');
  const weeklyOff = type === 'WEEKLY_OFF';
  const oneDay = weeklyOff || !!half;
  const amount = half ? (days ? 0.5 : 0) : days;
  const chooseType = (t) => {
    setType(t);
    if (t === 'WEEKLY_OFF') setHalf('');   // a weekly off is a full day
    if ((t === 'WEEKLY_OFF' || half) && range.start) setRange({ start: range.start, end: range.start });   // one day only
  };
  const chooseHalf = (h) => {
    setHalf(h);
    if (h && range.start) setRange({ start: range.start, end: range.start });   // a half day is one day
  };

  const send = async (e) => {
    e.preventDefault();
    setError('');
    if (!type) { setError('Choose the type of leave: paid leave, unpaid leave or weekly off.'); return; }
    if (!range.start) { setError('Choose your leave days on the calendar.'); return; }
    if (weeklyOff && new Date(`${range.start}T00:00`).getDay() === 0) { setError('Sunday is already the weekly off. Choose a day from Monday to Saturday.'); return; }
    if (type === 'PAID' && balance && amount > balance.balance) {
      setError(`You have ${plural(Math.max(balance.balance, 0))} of paid leave now. Next month's paid leave cannot be taken early.`); return;
    }
    if (!reason.trim()) { setError('Write the reason for the leave.'); return; }
    if (!days) { setError('These days are all Sundays or holidays, so no leave is needed.'); return; }
    if (!reportingId) { setError('Choose your reporting person.'); return; }
    if (!handoverId) { setError('Choose who takes over your work while you are away.'); return; }
    setBusy(true);
    try {
      await leaveRequestService.apply({ startDate: range.start, endDate: range.end, reason: reason.trim(), reportingId: Number(reportingId), handoverId: Number(handoverId), leaveType: type, halfDay: half || null });
      onSent();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  if (settings && !approver) {
    return <p className="empty">Leave requests are not set up yet: no approver is chosen. {settings.canChange ? 'Choose one in the Approver tab.' : 'Ask an admin to choose who approves leave.'}</p>;
  }
  return (
    <form className="panel form leave-apply" onSubmit={send} noValidate>
      <fieldset className="lr-types" disabled={busy}>
        <legend>Type of leave</legend>
        <div className="lr-type-row">
          {LEAVE_TYPES.map((t) => (
            <label key={t.key} className={`lr-type ${type === t.key ? 'on' : ''}`}>
              <input type="radio" name="leaveType" value={t.key} checked={type === t.key} onChange={() => chooseType(t.key)} />
              <strong>{t.label}</strong>
              <span className="muted small">{t.key === 'PAID' ? paidRuleText(policyOf(settings)) : t.hint}</span>
            </label>
          ))}
        </div>
        {type === 'PAID' && <PaidInfo balance={balance} policy={policyOf(settings)} />}
        {(type === 'PAID' || type === 'UNPAID') && (
          <div className="lr-halves" role="radiogroup" aria-label="Full or half day">
            {HALVES.map((h) => (
              <label key={h.key || 'full'} className={`lr-half ${half === h.key ? 'on' : ''}`}>
                <input type="radio" name="halfDay" value={h.key} checked={half === h.key} onChange={() => chooseHalf(h.key)} />
                {h.label}{h.hint && <span className="small"> · {h.hint}</span>}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <div className="leave-apply-grid">
        <LeaveCalendar start={range.start} end={range.end} onChange={setRange} holidays={holidays} disabled={busy} single={oneDay} />
        <div className="leave-apply-side">
          <div className="leave-summary" role="status">
            {range.start ? (
              <>
                <strong>{range.start === range.end ? day(range.start) : `${day(range.start)} – ${day(range.end)}`}</strong>
                {weeklyOff ? (
                  <>
                    <span className="leave-days">Weekly off</span>
                    <span className="muted small">Sunday {day(sundayOf(range.start))} becomes a working day.</span>
                  </>
                ) : (
                  <span className="leave-days">
                    {half ? amountText({ halfDay: half }) : plural(days)} of {type === 'PAID' ? 'paid leave' : type === 'UNPAID' ? 'unpaid leave' : 'leave'}
                  </span>
                )}
                {days === 0 && <span className="muted small">All Sundays or holidays: no leave needed.</span>}
              </>
            ) : <span className="muted">No days chosen yet.</span>}
          </div>
          <label>Reason
            <textarea rows={4} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy}
              placeholder="e.g. Sister's wedding in Nashik" />
          </label>
          <PersonPicker id="lr-reporting" label="Reporting person" people={people} value={reporting}
            onChange={(p) => setReportingId(p ? String(p.id) : '')} disabled={busy} />
          <PersonPicker id="lr-handover" label="Work handover to" people={people} value={handover}
            onChange={(p) => setHandoverId(p ? String(p.id) : '')} disabled={busy}
            hint="Who takes care of your work while you are away. They are told when the leave is approved." />
          {approver && (
            <p className="muted small">
              {reporting && String(reporting.id) !== String(approver.id)
                ? <>First <strong>{reporting.fullName}</strong>{dept(reporting)} approves it, then <strong>{approver.fullName}</strong>{dept(approver)} gives the final approval.</>
                : <>Your request goes to <strong>{approver.fullName}</strong>{dept(approver)} for approval.</>}
            </p>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="form-actions">
            <button className="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
          </div>
        </div>
      </div>
    </form>
  );
}

/** One search box: type a name, pick from the drop-down list of matching employees. */
function PersonPicker({ id, label, hint, people, value, onChange, disabled }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const shown = value && !open ? value.fullName : text;
  const matches = people.filter((p) => matchesPerson(p, text)).slice(0, 50);
  const pick = (p) => { onChange(p); setText(''); setOpen(false); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, matches.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); if (matches[active]) pick(matches[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };
  return (
    <div className="lr-picker">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="search" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} autoComplete="off"
        placeholder="Search employee name" value={shown} disabled={disabled}
        onFocus={() => { setText(''); setOpen(true); setActive(0); }}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); if (value) onChange(null); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey} />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className="lr-picker-list">
          {matches.length ? matches.map((p, i) => (
            <li key={p.id} role="option" aria-selected={value?.id === p.id} className={i === active ? 'on' : ''}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }}>{p.fullName}</li>
          )) : <li className="muted small">No employee found</li>}
        </ul>
      )}
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}

/** The Sunday of this day's week (Monday to Sunday), "yyyy-mm-dd". */
function sundayOf(d) {
  const x = new Date(`${d}T00:00`);
  x.setDate(x.getDate() + ((7 - x.getDay()) % 7));
  return isoDay(x);
}

/** Paid leave available now, or why there is none yet. */
function PaidInfo({ balance, policy }) {
  if (!balance) return null;
  if (!balance.joiningDate) return <p className="error small">Your joining date is not saved yet, so paid leave cannot be counted. Ask an admin to add it in Leave → Leave dashboard.</p>;
  if (!balance.earned) return <p className="notice small">Paid leave starts {policy.after} month{policy.after === 1 ? '' : 's'} after joining: from <strong>{day(balance.paidFrom)}</strong>.</p>;
  return (
    <p className="notice small">
      Paid leave available now: <strong>{plural(Math.max(balance.balance, 0))}</strong>
      {balance.nextPaidOn && <> · next one on {day(balance.nextPaidOn)}</>}
      {balance.used > 0 && <> · {plural(balance.used)} already asked for or taken</>}
    </p>
  );
}

function TypeChip({ type }) {
  return <span className={`lr-type-chip t-${(type || 'UNPAID').toLowerCase()}`}>{typeLabel(type)}</span>;
}

function StatusChip({ status }) {
  const s = STATUS[status] || STATUS.PENDING;
  return <span className={`lr-chip ${s.cls}`}>{s.label}</span>;
}

const STEP = {
  PENDING: { label: 'Waiting', cls: 'lr-pending' },
  NEXT: { label: 'Next', cls: 'lr-cancelled' },
  APPROVED: { label: 'Approved', cls: 'lr-approved' },
  REJECTED: { label: 'Rejected', cls: 'lr-rejected' },
  SKIPPED: { label: 'Not needed', cls: 'lr-cancelled' },
  CANCELLED: { label: 'Cancelled', cls: 'lr-cancelled' },
};

/** The answers on a request: 1. the reporting person (when there is that step), 2. the leave approver (final). */
function Steps({ r }) {
  const twoSteps = !!r.reporting && !!r.reportingStatus;
  const stoppedEarly = r.reportingStatus === 'REJECTED';
  let finalState = r.status;
  if (stoppedEarly) finalState = 'SKIPPED';
  else if (r.status === 'PENDING') finalState = r.step === 'APPROVER' ? 'PENDING' : 'NEXT';
  const rows = [];
  if (twoSteps) {
    rows.push({ key: 'reporting', role: 'Reporting person', who: r.reporting, at: r.reportingDecidedAt, note: r.reportingNote,
      state: r.status === 'CANCELLED' && r.reportingStatus === 'PENDING' ? 'CANCELLED' : r.reportingStatus });
  }
  rows.push({ key: 'final', role: twoSteps ? 'Final approval' : 'Approver', who: r.approver, state: finalState,
    at: stoppedEarly ? null : r.decidedAt, note: stoppedEarly ? '' : r.decisionNote });
  return (
    <>
    <ol className="lr-steps" aria-label="Approval steps">
      {rows.map((st) => (
        <li key={st.key} className="lr-step">
          <span className="lr-step-role">{st.role}</span>
          <strong>{st.who?.fullName || '—'}</strong>
          {st.who?.department && <span className="lr-dept">{st.who.department}</span>}
          <span className={`lr-chip ${STEP[st.state]?.cls || ''}`}>{STEP[st.state]?.label}</span>
          {st.at && st.state !== 'CANCELLED' && <span className="muted small">{fmtDateTime(st.at)}</span>}
          {st.note && <span className="lr-note">“{st.note}”</span>}
        </li>
      ))}
    </ol>
    {r.handover && (
      <p className="lr-handover small">
        Work handover to <strong>{r.handover.fullName}</strong>
        {r.handover.department && <span className="lr-dept">{r.handover.department}</span>}
      </p>
    )}
    </>
  );
}

/** My leave requests, newest first, with whether each was approved. */
function MyRequests({ refresh }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const load = () => leaveRequestService.mine().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [refresh]);
  const cancel = async (r) => {
    if (!window.confirm(`Cancel your leave request for ${dayRange(r)}?`)) return;
    try { await leaveRequestService.cancel(r.id); load(); } catch (e) { setError(e.message); }
  };
  if (error) return <p className="error" role="alert">{error}</p>;
  if (list === null) return <p className="muted">Loading…</p>;
  if (!list.length) return <p className="empty">You have not asked for leave yet.</p>;
  return (
    <ul className="lr-list">
      {list.map((r) => (
        <li key={r.id} className={`panel lr-item ${STATUS[r.status]?.cls || ''}`}>
          <div className="lr-top">
            <strong>{dayRange(r)}</strong>
            <TypeChip type={r.leaveType} />
            <span className="muted small">{r.leaveType === 'WEEKLY_OFF' ? `Sunday ${day(r.workingSunday)} is a working day` : amountText(r)}</span>
            <StatusChip status={r.status} />
          </div>
          <p className="lr-reason">{r.reason}</p>
          <p className="muted small">Sent {fmtDateTime(r.createdAt)}</p>
          <Steps r={r} />
          {r.status === 'PENDING' && <button type="button" className="link-btn danger" onClick={() => cancel(r)}>Cancel request</button>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Requests I answer, waiting for me first: a reporting person sees the requests where they were chosen (they answer
 * first); the leave approver sees every request and gives the final answer once the reporting person approved.
 */
function ToApprove({ onChanged, refresh }) {
  const { user } = useAuth();
  const myTurn = (r) => r.status === 'PENDING' && (r.step === 'REPORTING'
    ? String(r.reporting?.id) === String(user?.id)
    : String(r.approver?.id) === String(user?.id));
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);
  const load = () => leaveRequestService.toApprove().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [refresh]);
  const decide = async (r, approve) => {
    setBusyId(r.id); setError('');
    try {
      await (approve ? leaveRequestService.approve : leaveRequestService.reject)(r.id, (notes[r.id] || '').trim());
      await load();
      onChanged();
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };
  if (list === null) return error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>;
  if (!list.length) return <p className="empty">No leave requests yet.</p>;
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="lr-list">
        {list.map((r) => (
          <li key={r.id} className={`panel lr-item ${STATUS[r.status]?.cls || ''}`} aria-label={`Leave request from ${r.employee.fullName}`}>
            <div className="lr-top">
              <strong>{r.employee.fullName}</strong>
              {r.employee.department && <span className="muted small">{r.employee.department}</span>}
              <StatusChip status={r.status} />
            </div>
            <p><strong>{dayRange(r)}</strong> <TypeChip type={r.leaveType} />{' '}
              <span className="muted">· {r.leaveType === 'WEEKLY_OFF' ? `Sunday ${day(r.workingSunday)} becomes a working day` : amountText(r)}</span></p>
            <p className="lr-reason">{r.reason}</p>
            <p className="muted small">Sent {fmtDateTime(r.createdAt)}</p>
            <Steps r={r} />
            {r.status === 'PENDING' && !myTurn(r) && r.step === 'REPORTING' && (
              <p className="muted small">Waiting for {r.reporting?.fullName} (reporting person) to approve it first.</p>
            )}
            {myTurn(r) && (
              <div className="lr-decide">
                <input value={notes[r.id] || ''} maxLength={1000} placeholder="Note for the employee (optional)" aria-label={`Note for ${r.employee.fullName}`}
                  disabled={busyId === r.id} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} />
                <button type="button" className="btn approve-btn" disabled={busyId === r.id} onClick={() => decide(r, true)}>Approve</button>
                <button type="button" className="btn danger-ghost" disabled={busyId === r.id} onClick={() => decide(r, false)}>Reject</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Main admins: who receives and decides every leave request. */
export function ApproverSettings({ settings, onSaved }) {
  const [people, setPeople] = useState([]);
  const [chosen, setChosen] = useState(settings?.approver ? String(settings.approver.id) : '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { employeeService.directory().then(setPeople).catch(() => {}); }, []);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const s = await leaveRequestService.changeApprover(chosen ? Number(chosen) : null);
      onSaved(s);
      setMessage(!s.approver ? 'No approver: nobody can apply for leave until one is chosen.'
        : `Leave requests now go to ${s.approver.fullName}. They got a Work Desk notification.`);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="leave-settings">
    <form className="panel form leave-approver" onSubmit={save}>
      <label>Leave requests go to
        <select value={chosen} onChange={(e) => setChosen(e.target.value)} disabled={busy}>
          <option value="">Nobody (leave requests are off)</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}{p.department ? ` · ${p.department}` : ''}</option>)}
        </select>
      </label>
      <p className="hint">Each employee chooses their reporting person when applying. The reporting person approves first; then this person gives the final approval, which adds the leave. Other admins do not see the requests. Everyone is told by a Work Desk notification; no emails are sent.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success" role="status">{message}</p>}
      <div className="form-actions"><button className="btn primary" disabled={busy}>Save</button></div>
    </form>
    </div>
  );
}

/**
 * Leave dashboard (main admins and the leave approver): every employee's joining date, paid leave earned, used and
 * available, unpaid days and weekly offs. Main admins and the leave approver save the joining date here; paid leave needs it.
 */
function LeaveDashboard({ canEdit, policy }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [edits, setEdits] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [saved, setSaved] = useState('');
  const [viewing, setViewing] = useState(null);
  useEffect(() => { leaveRequestService.dashboard().then(setRows).catch((e) => setError(e.message)); }, []);
  const save = async (row) => {
    setBusyId(row.employee.id); setError(''); setSaved('');
    try {
      const next = await leaveRequestService.setJoiningDate(row.employee.id, edits[row.employee.id] ?? row.joiningDate ?? '');
      setRows((list) => list.map((x) => (x.employee.id === next.employee.id ? next : x)));
      setEdits((m) => { const c = { ...m }; delete c[row.employee.id]; return c; });
      setSaved(`Joining date saved for ${row.employee.fullName}.`);
    } catch (e) { setError(e.message); } finally { setBusyId(null); }
  };
  if (rows === null) return error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>;
  if (viewing) {
    return (
      <div className="lr-dashboard">
        <button type="button" className="btn ghost" onClick={() => setViewing(null)}>← All employees</button>
        <LeaveYear employee={viewing} policy={policy} />
      </div>
    );
  }
  const shown = rows.filter((r) => matchesPerson(r.employee, search));
  const missing = rows.filter((r) => !r.joiningDate).length;
  return (
    <div className="lr-dashboard">
      <div className="row lr-dash-head">
        <input type="search" placeholder="Search employee" aria-label="Search employee" value={search} onChange={(e) => setSearch(e.target.value)} />
        {missing > 0 && <span className="muted small">{missing} without a joining date: they cannot take paid leave yet.</span>}
      </div>
      <p className="hint">Paid leave: {policy.per} on the date {policy.after} month{policy.after === 1 ? '' : 's'} after joining, then {policy.per} more every month on that date. Unused ones add up; next month’s cannot be taken early. “Used” counts paid days waiting or approved. Change this in Settings.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p className="success" role="status">{saved}</p>}
      <div className="table-wrap">
        <table className="table lr-dash-table">
          <thead>
            <tr>
              <th>Employee</th><th>Joining date</th><th>Paid leave from</th><th>Earned</th><th>Used</th><th>Available</th>
              <th>Next paid leave</th><th>Unpaid days</th><th>Weekly offs</th><th>Waiting</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const id = r.employee.id;
              const value = edits[id] ?? r.joiningDate ?? '';
              const changed = (edits[id] ?? null) !== null && edits[id] !== (r.joiningDate ?? '');
              return (
                <tr key={id}>
                  <td><button type="button" className="link-btn lr-name" onClick={() => setViewing(r.employee)}
                    title="See this year, month by month"><strong>{r.employee.fullName}</strong></button>{r.employee.department && <div className="muted small">{r.employee.department}</div>}</td>
                  <td>
                    {canEdit ? (
                      <div className="lr-join">
                        <input type="date" value={value} max={isoDay(new Date())} aria-label={`Joining date of ${r.employee.fullName}`}
                          disabled={busyId === id} onChange={(e) => setEdits((m) => ({ ...m, [id]: e.target.value }))} />
                        {changed && <button type="button" className="btn small primary" disabled={busyId === id} onClick={() => save(r)}>Save</button>}
                      </div>
                    ) : (r.joiningDate ? day(r.joiningDate) : <span className="muted">Not saved</span>)}
                  </td>
                  <td>{r.paidFrom ? day(r.paidFrom) : '—'}</td>
                  <td>{r.earned}</td>
                  <td>{r.used}</td>
                  <td><strong className={r.balance > 0 ? 'lr-good' : ''}>{r.balance}</strong></td>
                  <td>{r.nextPaidOn ? day(r.nextPaidOn) : '—'}</td>
                  <td>{r.unpaidDays}</td>
                  <td>{r.weeklyOffs}</td>
                  <td>{r.waiting}</td>
                </tr>
              );
            })}
            {!shown.length && <tr><td colSpan={10} className="muted">No employee found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A year's leave record: totals (holidays, paid leave earned and taken, unpaid days, weekly offs) and one row per month.
 * employee: someone else's (dashboard); without it, my own.
 */
function LeaveYear({ employee, policy = policyOf(null) }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setData(null); setError('');
    leaveRequestService.year({ year, ...(employee ? { employeeId: employee.id } : {}) }).then(setData).catch((e) => setError(e.message));
  }, [year, employee]);
  const n = (v) => (v ? v : <span className="muted">0</span>);
  return (
    <section className="lr-year" aria-label="Leave record for the year">
      <div className="row lr-year-head">
        <h2>{employee ? `${employee.fullName}: ` : ''}Leave in {year}</h2>
        <div className="lr-year-nav">
          <button type="button" className="btn ghost small" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>‹</button>
          <strong>{year}</strong>
          <button type="button" className="btn ghost small" aria-label="Next year" onClick={() => setYear((y) => y + 1)} disabled={year >= thisYear + 1}>›</button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && (
        <>
          <p className="muted small">
            {data.joiningDate
              ? <>Joined on <strong>{day(data.joiningDate)}</strong> · paid leave from <strong>{day(data.paidFrom)}</strong> ({perText(policy.per)} after that)</>
              : 'Joining date not saved yet, so paid leave is not counted. An admin adds it in Leave → Leave dashboard.'}
          </p>
          <div className="lr-stats">
            <div className="lr-stat"><span>Office holidays</span><strong>{data.holidays}</strong></div>
            <div className="lr-stat"><span>Paid leave earned</span><strong>{data.paidEarned}</strong></div>
            <div className="lr-stat"><span>Paid leave taken</span><strong>{data.paidTaken}</strong></div>
            <div className="lr-stat"><span>Unpaid days</span><strong>{data.unpaidDays}</strong></div>
            <div className="lr-stat"><span>Weekly offs</span><strong>{data.weeklyOffs}</strong></div>
            <div className="lr-stat"><span>All leave days</span><strong>{data.leaveDays}</strong></div>
            <div className="lr-stat good"><span>Paid leave available now</span><strong>{Math.max(data.balanceNow, 0)}</strong></div>
          </div>
          <div className="table-wrap">
            <table className="table lr-year-table">
              <thead>
                <tr><th>Month</th><th>Holidays</th><th>Paid leave earned</th><th>Paid taken</th><th>Unpaid days</th><th>Weekly offs</th><th>Paid left at month end</th></tr>
              </thead>
              <tbody>
                {data.months.map((m) => (
                  <tr key={m.month} className={m.future ? 'lr-future' : m.beforeJoining ? 'lr-before' : ''}>
                    <td><strong>{MONTHS[m.month - 1]}</strong>{m.beforeJoining && <div className="muted small">Before joining</div>}{m.future && <div className="muted small">Coming</div>}</td>
                    <td>{n(m.holidays)}</td>
                    <td>{m.paidEarned ? <span className="lr-plus">+{m.paidEarned}</span> : n(0)}</td>
                    <td>{n(m.paidTaken)}</td>
                    <td>{n(m.unpaidDays)}</td>
                    <td>{n(m.weeklyOffs)}</td>
                    <td>{data.joiningDate && !m.beforeJoining ? Math.max(m.balanceEnd, 0) : <span className="muted">—</span>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Total</th><th>{data.holidays}</th><th>{data.paidEarned}</th><th>{data.paidTaken}</th><th>{data.unpaidDays}</th><th>{data.weeklyOffs}</th><th />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
