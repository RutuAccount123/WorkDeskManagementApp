import { useMemo, useState } from 'react';
import { taskService } from '@/services/index.js';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import { fmtDateTime, statusGroup } from '@/utils/format.js';
import StatusChip from '@/components/ui/StatusChip.jsx';
import Pagination, { pageCount, pageSlice } from '@/components/ui/Pagination.jsx';
import { groupFmsTasks } from './taskGroups.js';
import { actionsFor } from './taskActions.js';
import { useOpenTask } from '@/features/tickets/ticketLink.js';

const PAGE_SIZE = 25;

/** Open work first (soonest due first, no date last), then finished and cancelled work (newest first). */
function ordered(tasks) {
  const due = (t) => (t.dueAt ? new Date(t.dueAt).getTime() : Infinity);
  const open = tasks.filter((t) => statusGroup(t) !== 'done' && t.status !== 'CANCELLED').sort((a, b) => due(a) - due(b) || a.id - b.id);
  const closed = tasks.filter((t) => !open.includes(t)).sort((a, b) => (due(b) === Infinity ? -1 : due(b)) - (due(a) === Infinity ? -1 : due(a)) || b.id - a.id);
  return [...open, ...closed];
}

/** The "Mark done" action I may take on a task (it goes to review first when the task has a reviewer), or null. */
function markDoneOf(task, user, isAdmin) {
  return actionsFor(task, user, isAdmin).find((a) => a.label.startsWith('Mark done')) || null;
}

/**
 * All tasks as one list, one row each: task name (one line, the rest hidden), status, due date and Mark done.
 * Clicking the name opens the task.
 */
export default function TaskTable({ tasks, onOpen, onChanged, emptyText, selectableTaskIds = [], selectedTaskIds = [], onToggleTask }) {
  const { user, isAdmin } = useAuth();
  const open = useOpenTask(onOpen);
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const rows = useMemo(() => ordered(groupFmsTasks(tasks)), [tasks]);
  const selectable = new Set(selectableTaskIds);
  const selected = new Set(selectedTaskIds);
  const selecting = selectableTaskIds.length > 0;

  if (!rows.length) return <p className="empty">{emptyText || 'No tasks match.'}</p>;
  const current = Math.min(page, pageCount(rows.length, PAGE_SIZE));

  const markDone = async (t, action) => {
    setBusyId(t.id); setError('');
    try {
      await taskService.changeStatus(t.id, action.to, null);
      onChanged?.();
    } catch (e) { setError(`“${t.title}”: ${e.message}`); }
    finally { setBusyId(null); }
  };

  return (
    <section className="task-table-wrap" aria-label="Tasks">
      {error && <p className="error" role="alert">{error}</p>}
      <div className={`task-table${selecting ? ' selecting' : ''}`} role="table" aria-label="All tasks">
        <div className="task-table-head" role="row">
          {selecting && <span role="columnheader" className="tt-select"><span className="sr-only">Select</span></span>}
          <span role="columnheader" className="tt-name">Task name</span>
          <span role="columnheader" className="tt-status">Status</span>
          <span role="columnheader" className="tt-due">Due date</span>
          <span role="columnheader" className="tt-action">Mark done</span>
        </div>
        {pageSlice(rows, current, PAGE_SIZE).map((t) => {
          const action = markDoneOf(t, user, isAdmin);
          const finished = statusGroup(t) === 'done' || t.status === 'CANCELLED';
          return (
            <div key={t.id} role="row" className={`task-table-row${t.overdue ? ' is-overdue' : ''}${finished ? ' is-finished' : ''}`}>
              {selecting && (
                <span role="cell" className="tt-select">
                  {selectable.has(t.id) && (
                    <input type="checkbox" aria-label={`Select task ${t.title}`} checked={selected.has(t.id)} onChange={() => onToggleTask(t.id)} />
                  )}
                </span>
              )}
              <span role="cell" className="tt-name">
                <button type="button" className="tt-name-btn" onClick={() => open(t)} title={t.title}>
                  <span className={`prio prio-${t.priority.toLowerCase()}`} aria-hidden="true" />
                  <span className="tt-name-text">{t.title}</span>
                </button>
              </span>
              <span role="cell" className="tt-status">
                <StatusChip status={t.status} overdue={t.overdue} pending={t.pending} onLeave={t.onLeave} />
              </span>
              <span role="cell" className={`tt-due${t.overdue ? ' text-overdue' : ''}`}>{t.dueAt ? fmtDateTime(t.dueAt) : 'No due date'}</span>
              <span role="cell" className="tt-action">
                {action ? (
                  <button type="button" className="btn primary small" disabled={busyId === t.id}
                    title={action.label} onClick={() => markDone(t, action)} aria-label={`${action.label}: ${t.title}`}>
                    {busyId === t.id ? 'Saving…' : action.to === 'SUBMITTED' ? 'Mark done (review)' : 'Mark done'}
                  </button>
                ) : finished ? <span className="tt-done">{t.status === 'CANCELLED' ? 'Cancelled' : '✓ Done'}</span>
                  : <span className="muted small">—</span>}
              </span>
            </div>
          );
        })}
      </div>
      <Pagination page={current} pageSize={PAGE_SIZE} total={rows.length} label="Task pages" onPage={setPage} />
    </section>
  );
}
