import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { employeeService, taskService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, fmtDate, isoDay } from '@/utils/format.js';
import TaskTable from '@/features/tasks/TaskTable.jsx';
import TaskForm from '@/features/tasks/TaskForm.jsx';
import AddWorkForm from '@/features/my-work/AddWorkForm.jsx';
import TaskPanel from '@/features/tasks/TaskPanel.jsx';
import { groupFmsTasks } from './taskGroups.js';

const STATUS_VIEWS = [
  { key: 'open', label: 'Open', statuses: ['TODO', 'IN_PROGRESS', 'SUBMITTED', 'REOPENED'] },
  // pending = open work with an open ticket; it shows only here and in the Pending lane
  { key: 'pending', label: 'Pending', statuses: ['TODO', 'IN_PROGRESS', 'SUBMITTED', 'REOPENED'], pending: true },
  { key: 'SUBMITTED', label: 'Needs review', statuses: ['SUBMITTED'], pending: false },
  { key: 'COMPLETED', label: 'Done', statuses: ['COMPLETED'] },
  { key: 'all', label: 'All', statuses: [] },
];

/** Whose tasks to show. Admins also get "Everyone". */
const SCOPES = [
  { key: 'all', label: 'Everyone', adminOnly: true },
  { key: 'assigned', label: 'Assigned to me' },
  { key: 'created', label: 'I assigned' },
  { key: 'review', label: 'To review' },
];

/** A copy of a repeating task for a later day, made ahead and not started yet (hidden in the Tasks list until its day). */
export function isUpcomingRepeat(task, todayIso) {
  if (!task.repeat || task.status !== 'TODO') return false;
  const day = task.scheduledAt || task.dueAt;
  return !!day && isoDay(new Date(day)) > todayIso;
}

/** Due-date choices on the Tasks page. */
const DATE_VIEWS = [
  { key: '', label: 'Any date' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This week' },
  { key: 'last-week', label: 'Last week' },
  { key: 'month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'custom', label: 'Pick dates' },
];

/** The chosen due-date range as { from, to } (yyyy-mm-dd, both days included), or null for any date. */
function dueRange(date, from, to) {
  const today = new Date();
  const day = (offset) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  const monday = (weeksBack) => day(-((today.getDay() + 6) % 7) - 7 * weeksBack);
  const week = (weeksBack) => { const m = monday(weeksBack); return { from: isoDay(m), to: isoDay(new Date(m.getFullYear(), m.getMonth(), m.getDate() + 6)) }; };
  const month = (back) => ({ from: isoDay(new Date(today.getFullYear(), today.getMonth() - back, 1)), to: isoDay(new Date(today.getFullYear(), today.getMonth() - back + 1, 0)) });
  if (date === 'today') return { from: isoDay(today), to: isoDay(today) };
  if (date === 'yesterday') return { from: isoDay(day(-1)), to: isoDay(day(-1)) };
  if (date === 'week') return week(0);          // Monday to Sunday
  if (date === 'last-week') return week(1);
  if (date === 'month') return month(0);
  if (date === 'last-month') return month(1);
  if (date === 'custom' && from) return { from, to: to && to >= from ? to : from };
  return null;
}

export default function Tasks() {
  const { isAdmin, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [tasks, setTasks] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [approving, setApproving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectMode, setSelectMode] = useState(false);   // admins: pick several tasks to delete

  const scope = params.get('scope') || 'assigned';   // Tasks opens on "Assigned to me"
  const view = params.get('status') || 'all';         // … showing All statuses
  const assigneeId = params.get('assigneeId') || '';
  const priority = params.get('priority') || '';
  const overdue = params.get('overdue') === '1';
  const dueToday = params.get('dueToday') === '1';
  const completedThisWeek = params.get('completedThisWeek') === '1';
  const q = params.get('q') || '';
  const date = params.get('date') || '';            // due date: today | week | month | custom (from / to)
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const range = dueRange(date, from, to);
  const openId = params.get('open');

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const setDate = (key) => {
    const next = new URLSearchParams(params);
    if (key) next.set('date', key); else next.delete('date');
    if (key !== 'custom') { next.delete('from'); next.delete('to'); }
    else if (!next.get('from')) { const t = isoDay(new Date()); next.set('from', t); next.set('to', t); }
    setParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    try {
      const statusView = STATUS_VIEWS.find((v) => v.key === view) || STATUS_VIEWS[0];
      const { statuses } = statusView;
      const results = await taskService.list({
        scope, status: statuses, assigneeId: scope === 'all' ? assigneeId : '', priority, overdue: overdue || '', q,
        ...(range ? { workFrom: range.from, workTo: range.to, withPlanned: true } : {}),
      });
      const today = new Date();
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const tomorrowStart = new Date(todayStart);
      tomorrowStart.setDate(tomorrowStart.getDate() + 1);
      const weekStart = new Date(todayStart);
      weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
      const todayIso = isoDay(today);
      setTasks(results.filter((task) => {
        if (statusView.pending !== undefined && !!task.pending !== statusView.pending) return false;
        // repeating tasks: only on their own day. Copies for the next days (made ahead, not started) stay hidden until
        // their start day (or due day); earlier copies still open keep showing until they are done.
        if (isUpcomingRepeat(task, todayIso)) return false;
        // date-wise: the task's due date is in the chosen days
        if (range && (!task.dueAt || isoDay(new Date(task.dueAt)) < range.from || isoDay(new Date(task.dueAt)) > range.to)) return false;
        if (dueToday && task.pending) return false;
        if (dueToday && (!task.dueAt || new Date(task.dueAt) < todayStart || new Date(task.dueAt) >= tomorrowStart)) return false;
        if (completedThisWeek && (!task.completedAt || new Date(task.completedAt) < weekStart || new Date(task.completedAt) >= tomorrowStart)) return false;
        return true;
      }));
    } catch (e) {
      setError(e.message);
    }
  }, [scope, view, assigneeId, priority, overdue, dueToday, completedThisWeek, q, range?.from, range?.to]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setSelectedTaskIds([]); }, [scope, view, assigneeId, priority, overdue, dueToday, completedThisWeek, q]);
  useEffect(() => { if (isAdmin) employeeService.list().then(setEmployees).catch(() => {}); }, [isAdmin]);


  const reviewableTasks = tasks
    ? groupFmsTasks(tasks).filter((task) => task.status === 'SUBMITTED'
      && (isAdmin || task.reviewer?.id === user.id))
    : [];
  const reviewableIds = reviewableTasks.map((task) => task.id);
  // Normally only submitted tasks can be ticked (to approve). In "Select tasks" mode an admin can tick any shown task.
  const selectableIds = selectMode && tasks ? groupFmsTasks(tasks).map((task) => task.id) : reviewableIds;
  const exitSelectMode = () => { setSelectMode(false); setSelectedTaskIds([]); };
  const allSelected = selectableIds.length > 0
    && selectableIds.every((id) => selectedTaskIds.includes(id));
  const toggleAllSelection = () => {
    setSelectedTaskIds((selected) => allSelected
      ? selected.filter((id) => !selectableIds.includes(id))
      : [...new Set([...selected, ...selectableIds])]);
  };
  const toggleTaskSelection = (id) => {
    setSelectedTaskIds((selected) => selected.includes(id)
      ? selected.filter((selectedId) => selectedId !== id)
      : [...selected, id]);
  };
  const selectedReviewableIds = selectedTaskIds.filter((id) => reviewableIds.includes(id));
  const busy = approving || deleting;
  const approveSelected = async () => {
    if (!selectedReviewableIds.length) return;
    setApproving(true);
    setError('');
    try {
      await taskService.approveMany(selectedReviewableIds);
      setSelectedTaskIds([]);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setApproving(false);
    }
  };
  const deleteSelected = async () => {
    const count = selectedTaskIds.length;
    if (!count) return;
    if (!window.confirm(`Delete ${count} selected task${count === 1 ? '' : 's'} and ${count === 1 ? 'its' : 'their'} history permanently?`)) return;
    setDeleting(true);
    setError('');
    try {
      await taskService.removeMany(selectedTaskIds);
      exitSelectMode();
      await load();
    } catch (e) {
      setError(e.message);
      await load();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{isAdmin ? 'Tasks' : 'My tasks'}</h1>
          <p className="muted">{tasks ? `${groupFmsTasks(tasks).length} shown` : ' '}</p>
        </div>
        <div className="row tasks-head-actions">
          {/* phones: Tickets and Repeating tasks are here; on a laptop they are in the left menu under Tasks */}
          <Link to="/tickets" className="btn ghost phone-only">🎫 Tickets</Link>
          <Link to="/recurring" className="btn ghost phone-only">🔁 Repeating tasks</Link>
          <button className="btn add-work-btn" onClick={() => setEditing({ own: true })}><span aria-hidden="true">＋</span> Add my work</button>
          {isAdmin && tasks?.length > 0 && (selectMode
            ? <button className="btn ghost" onClick={exitSelectMode}>Cancel selection</button>
            : <button className="btn ghost" onClick={() => setSelectMode(true)}>Select tasks</button>)}
          <button className="btn primary" onClick={() => setEditing({})}>Assign a task</button>
        </div>
      </header>

      <div className="scope-tabs" role="tablist" aria-label="Whose tasks">
        {SCOPES.filter((sc) => isAdmin || !sc.adminOnly).map((sc) => (
          <button key={sc.key} role="tab" aria-selected={scope === sc.key} className={scope === sc.key ? 'on' : ''}
            onClick={() => setParam('scope', sc.key === 'assigned' ? '' : sc.key)}>
            {sc.label}
          </button>
        ))}
      </div>

      <div className="filters">
        <div className="segmented" role="tablist" aria-label="Status">
          {STATUS_VIEWS.map((v) => (
            <button key={v.key} role="tab" aria-selected={view === v.key}
              className={view === v.key ? 'on' : ''} onClick={() => setParam('status', v.key === 'all' ? '' : v.key)}>
              {v.label}
            </button>
          ))}
        </div>
        <input type="search" placeholder="Search tasks" defaultValue={q} aria-label="Search tasks"
          onKeyDown={(e) => e.key === 'Enter' && setParam('q', e.target.value.trim())}
          onBlur={(e) => e.target.value.trim() !== q && setParam('q', e.target.value.trim())} />
        {isAdmin && scope === 'all' && (
          <select value={assigneeId} onChange={(e) => setParam('assigneeId', e.target.value)} aria-label="Person">
            <option value="">Everyone</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
          </select>
        )}
        <select value={priority} onChange={(e) => setParam('priority', e.target.value)} aria-label="Priority">
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
        </select>
        <label className="check">
          <input type="checkbox" checked={overdue} onChange={(e) => setParam('overdue', e.target.checked ? '1' : '')} />
          Overdue only
        </label>
      </div>
      <div className="filters date-filter" role="group" aria-label="Due date">
        <span className="date-filter-label">Due date</span>
        <div className="segmented" role="tablist" aria-label="Due date range">
          {DATE_VIEWS.map((d) => (
            <button key={d.key} role="tab" aria-selected={date === d.key} className={date === d.key ? 'on' : ''}
              onClick={() => setDate(d.key)}>{d.label}</button>
          ))}
        </div>
        {date === 'custom' && (
          <>
            <label className="date-filter-day">From
              <input type="date" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
            </label>
            <label className="date-filter-day">To
              <input type="date" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
            </label>
          </>
        )}
        {range && <span className="muted small date-filter-shown">{range.from === range.to ? fmtDate(`${range.from}T00:00`) : `${fmtDate(`${range.from}T00:00`)} – ${fmtDate(`${range.to}T00:00`)}`}</span>}
      </div>

      {error && <p className="error">{error}</p>}
      {selectableIds.length > 0 && (
        <div className="row task-bulk-actions">
          <label className="check">
            <input type="checkbox" checked={allSelected} onChange={toggleAllSelection} />
            {selectMode ? `Select all tasks (${selectableIds.length})` : `Select all submitted tasks (${selectableIds.length})`}
          </label>
          {reviewableIds.length > 0 && (
            <button className="btn primary" disabled={!selectedReviewableIds.length || busy} onClick={approveSelected}>
              {approving ? 'Approving…' : `Approve selected${selectedReviewableIds.length ? ` (${selectedReviewableIds.length})` : ''}`}
            </button>
          )}
          {selectMode && (
            <button className="btn danger-ghost" disabled={!selectedTaskIds.length || busy} onClick={deleteSelected}>
              {deleting ? 'Deleting…' : `Delete selected${selectedTaskIds.length ? ` (${selectedTaskIds.length})` : ''}`}
            </button>
          )}
          {selectMode && <button className="btn ghost" onClick={exitSelectMode} disabled={busy}>Cancel</button>}
        </div>
      )}
      {tasks === null ? <p className="muted">Loading…</p> : (
        <TaskTable key={[scope, view, assigneeId, priority, overdue, dueToday, completedThisWeek, q, range?.from, range?.to].join('|')}
          tasks={tasks} onOpen={(id) => setParam('open', String(id))} onChanged={load}
          selectableTaskIds={selectableIds} selectedTaskIds={selectedTaskIds} onToggleTask={toggleTaskSelection}
          emptyText={scope === 'review' ? 'Nothing waiting for your review.'
            : scope === 'created' ? 'You haven’t assigned any matching tasks to others.'
              : view === 'open' ? 'No open tasks match these filters.' : `No ${STATUS_LABEL[view]?.toLowerCase() || ''} tasks match these filters.`} />
      )}

      <TaskPanel openId={openId} onClose={() => { const next = new URLSearchParams(params); next.delete('open'); setParams(next, { replace: true }); }} />
      {editing && (editing.own
        ? <AddWorkForm onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
        : !editing.own && <TaskForm task={null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />)}
    </div>
  );
}
