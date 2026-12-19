import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { achievementService, employeeService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import EmployeePicker from '@/components/ui/EmployeePicker.jsx';
import Modal from '@/components/ui/Modal.jsx';
import { fmtDate } from '@/utils/format.js';
import { BADGES, badgeOf } from './badges.js';
import UpcomingEvents from './UpcomingEvents.jsx';

const names = (list) => list.map((p) => p.fullName).join(', ');

/**
 * Events: upcoming company events (exhibitions, health checks...) and the rewards and appraisals wall.
 * Everyone sees every event and award; "My awards" shows the ones I (or my team) got.
 * Admins share events and give awards to people or to a whole team (department).
 */
export default function EventsPage() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = ['mine', 'awards', 'completed'].includes(params.get('tab')) ? params.get('tab') : 'upcoming';
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [giving, setGiving] = useState(false);

  const load = () => achievementService.list().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => (list || []).filter((a) => tab === 'awards' || a.mine), [list, tab]);
  const mineCount = (list || []).filter((a) => a.mine).length;

  const remove = async (a) => {
    if (!window.confirm(`Remove the award “${a.title}”?`)) return;
    try { await achievementService.remove(a.id); setMessage('Award removed.'); load(); } catch (e) { setError(e.message); }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Events</h1>
          <p className="muted">Upcoming company events, and rewards and appraisals for the people and teams who made a difference.</p>
        </div>
        {isAdmin && (tab === 'awards' || tab === 'mine') && <button type="button" className="btn primary" onClick={() => { setGiving(true); setMessage(''); }}>🏆 Give award</button>}
      </header>
      <div className="scope-tabs" role="tablist" aria-label="Events sections">
        <button role="tab" aria-selected={tab === 'upcoming'} className={tab === 'upcoming' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>📅 Upcoming events</button>
        <button role="tab" aria-selected={tab === 'completed'} className={tab === 'completed' ? 'on' : ''} onClick={() => setParams({ tab: 'completed' }, { replace: true })}>✅ Completed events</button>
        <button role="tab" aria-selected={tab === 'awards'} className={tab === 'awards' ? 'on' : ''} onClick={() => setParams({ tab: 'awards' }, { replace: true })}>🏆 All awards</button>
        <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setParams({ tab: 'mine' }, { replace: true })}>
          My awards{mineCount > 0 && <span className="count">{mineCount}</span>}
        </button>
      </div>
      {tab === 'upcoming' || tab === 'completed' ? <UpcomingEvents key={tab} mode={tab} /> : (<>
      {message && <p className="success" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {list === null && !error && <p className="muted">Loading…</p>}
      {list && shown.length === 0 && (
        <div className="empty">
          <p className="events-empty-icon" aria-hidden="true">🏆</p>
          <p>{tab === 'mine' ? 'No awards for you yet. Keep up the good work!' : 'No awards yet.'}</p>
          {isAdmin && tab === 'awards' && <p className="muted small">Use “Give award” to celebrate someone.</p>}
        </div>
      )}
      <ul className="events-wall">
        {shown.map((a) => <AwardCard key={a.id} a={a} onRemove={() => remove(a)} />)}
      </ul>
      </>)}
      {giving && (
        <GiveDialog onClose={() => setGiving(false)}
          onGiven={(text) => { setGiving(false); setMessage(text); setParams({ tab: 'awards' }, { replace: true }); load(); }} />
      )}
    </div>
  );
}

function AwardCard({ a, onRemove }) {
  const badge = badgeOf(a.badge);
  return (
    <li className={`events-card badge-${a.badge.toLowerCase()}${a.mine ? ' is-mine' : ''}`}>
      <div className="events-card-top">
        <span className="events-emoji" aria-hidden="true">{badge.emoji}</span>
        <div>
          <span className="events-chip">{badge.label}</span>
          {a.mine && <span className="events-chip events-you">🎉 You</span>}
          <h3>{a.title}</h3>
        </div>
      </div>
      <p className="events-to">
        {a.team
          ? <><strong>Team {a.team}</strong> <span className="muted small">({a.recipients.length} {a.recipients.length === 1 ? 'person' : 'people'})</span></>
          : <strong>{names(a.recipients)}</strong>}
      </p>
      {a.team && <p className="muted small events-members">{names(a.recipients)}</p>}
      {a.message && <p className="events-message">“{a.message}”</p>}
      <p className="muted small events-foot">
        {a.givenBy ? `Given by ${a.givenBy.fullName} · ` : ''}{fmtDate(a.createdAt)}
        {a.canDelete && <button type="button" className="link-btn danger" onClick={onRemove}>Remove</button>}
      </p>
    </li>
  );
}

/** Give an award to people or a whole team, with a badge, a title and a message. */
function GiveDialog({ onClose, onGiven }) {
  const { user, isDepartmentAdmin } = useAuth();
  const [people, setPeople] = useState([]);
  const [badge, setBadge] = useState('TROPHY');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [to, setTo] = useState('people');
  const [ids, setIds] = useState([]);
  const [department, setDepartment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    employeeService.directory().then((list) => {
      const mineOnly = isDepartmentAdmin && user?.accessibleDepartments?.length;
      setPeople(mineOnly ? list.filter((p) => String(p.id) === String(user.id) || user.accessibleDepartments.includes(p.department)) : list);
    }).catch((e) => setError(e.message));
  }, [user, isDepartmentAdmin]);
  const departments = useMemo(() => {
    const counts = {};
    people.forEach((p) => { if (p.department?.trim()) counts[p.department] = (counts[p.department] || 0) + 1; });
    return Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
  }, [people]);
  const toggle = (id) => setIds((s) => (s.includes(String(id)) ? s.filter((x) => x !== String(id)) : [...s, String(id)]));
  const chosen = badgeOf(badge);

  const give = async () => {
    if (!title.trim()) { setError('Give the award a title.'); return; }
    if (to === 'people' && !ids.length) { setError('Choose who gets the award.'); return; }
    if (to === 'team' && !department) { setError('Choose the team.'); return; }
    setBusy(true); setError('');
    try {
      const a = await achievementService.give({
        title: title.trim(), badge, message: text.trim(),
        ...(to === 'team' ? { department } : { personIds: ids.map(Number) }),
      });
      onGiven(`🎉 “${a.title}” given to ${a.team ? `team ${a.team}` : names(a.recipients)}. They will see a congratulations the next time they open Work Desk.`);
    } catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <Modal title="Give an award" onClose={onClose}>
      <div className="form">
        <fieldset className="events-badges" disabled={busy}>
          <legend>Badge</legend>
          <div className="events-badge-row">
            {BADGES.map((b) => (
              <label key={b.code} className={`events-badge-pick${badge === b.code ? ' on' : ''}`}>
                <input type="radio" name="award-badge" value={b.code} checked={badge === b.code} onChange={() => setBadge(b.code)} />
                <span className="events-badge-emoji" aria-hidden="true">{b.emoji}</span>
                <span>{b.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label>Title
          <input value={title} maxLength={150} disabled={busy} onChange={(e) => setTitle(e.target.value)} placeholder={`e.g. ${chosen.ideas[0]}`} />
        </label>
        <div className="events-ideas">
          {chosen.ideas.map((idea) => (
            <button key={idea} type="button" className="btn ghost small" disabled={busy} onClick={() => setTitle(idea)}>{idea}</button>
          ))}
        </div>
        <label>Message (optional)
          <textarea rows={3} maxLength={2000} value={text} disabled={busy} onChange={(e) => setText(e.target.value)}
            placeholder="e.g. Thank you for finishing the project ahead of time!" />
        </label>
        <div className="scope-tabs" role="tablist" aria-label="Give to">
          <button type="button" role="tab" aria-selected={to === 'people'} className={to === 'people' ? 'on' : ''} onClick={() => setTo('people')}>To people</button>
          <button type="button" role="tab" aria-selected={to === 'team'} className={to === 'team' ? 'on' : ''} onClick={() => setTo('team')}>To a whole team</button>
        </div>
        {to === 'people' ? (
          <EmployeePicker legend="Who gets it" people={people} selectedIds={ids} onToggle={toggle} currentUserId={user?.id} disabled={busy} />
        ) : (
          <label>Team (department)
            <select value={department} disabled={busy} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Choose a team…</option>
              {departments.map(([d, n]) => <option key={d} value={d}>{d} ({n} {n === 1 ? 'person' : 'people'})</option>)}
            </select>
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn primary" onClick={give} disabled={busy}>{busy ? 'Giving…' : `${chosen.emoji} Give award`}</button>
        </div>
      </div>
    </Modal>
  );
}
