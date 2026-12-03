import { STATUS_LABEL, fmtDateTime } from '@/utils/format.js';

/**
 * A task's progress as a stepped line: To do → In progress → Done → Reviewed.
 * Without a reviewer the last step is left out. Passed steps get a tick and the time they happened;
 * the step the task is on now is highlighted.
 */
export default function StatusSteps({ status, reviewer = null, task = null }) {
  if (status === 'CANCELLED') return <span className="pill pill-cancel">Cancelled</span>;
  const review = !!reviewer;
  const reopened = status === 'REOPENED';
  const first = (name) => (name ? name.split(' ')[0] : '');

  const steps = [
    { label: 'To do', at: task?.createdAt },
    { label: reopened ? 'Sent back' : 'In progress', at: reopened ? null : task?.startedAt },
    { label: 'Done', at: review ? task?.submittedAt : task?.completedAt },
  ];
  if (review) steps.push({ label: 'Reviewed', at: task?.completedAt });

  // where the task is now
  const position = {
    TODO: 0, IN_PROGRESS: 1, REOPENED: 1,
    SUBMITTED: 3, COMPLETED: steps.length,
  }[status] ?? 0;

  const note = (i) => {
    if (i === position && status === 'SUBMITTED') return `Waiting for ${first(reviewer.fullName)}`;
    if (i === position && reopened) return 'Fix and mark done again';
    const by = i === 3 && review ? `by ${first(reviewer.fullName)}` : '';
    if (i < position) return [steps[i].at && fmtDateTime(steps[i].at), by].filter(Boolean).join(' · ');
    return '';
  };

  return (
    <ol className={`status-line ${status === 'COMPLETED' ? 'all-done' : ''}`} aria-label={`Status: ${STATUS_LABEL[status]}`}>
      {steps.map((s, i) => {
        const state = i < position ? 'passed' : i === position ? 'current' : 'later';
        return (
          <li key={s.label} className={`sl-step sl-${state} ${i === position && reopened ? 'sl-back' : ''}`}
            aria-current={state === 'current' ? 'step' : undefined}>
            <span className="sl-dot" aria-hidden="true">{state === 'passed' ? '✓' : i + 1}</span>
            <span className="sl-label">{s.label}</span>
            {note(i) && <small className="sl-note">{note(i)}</small>}
          </li>
        );
      })}
    </ol>
  );
}
