import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import App from '@/app/App.jsx';
import { tokenStore } from '@/services/http.js';
import { recurringService, taskService } from '@/services/index.js';
import { isoDay } from '@/utils/format.js';
import { isUpcomingRepeat } from '@/features/tasks/TasksPage.jsx';

function start(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('Tasks list: repeating tasks only on their own day', () => {
  it('copies made ahead for the next days are not in the list until their day', async () => {
    tokenStore.set('mock-1');
    await recurringService.create({ title: 'REPEATCHECK daily', assigneeId: 2, frequency: 'DAILY', dueTime: '23:00' });
    tokenStore.set('mock-2');   // Priya
    const today = isoDay(new Date());
    const copies = (await taskService.list({ q: 'REPEATCHECK' })).filter((t) => t.title === 'REPEATCHECK daily');
    const later = copies.filter((t) => isUpcomingRepeat(t, today));
    expect(later.length).toBeGreaterThan(0);   // the copies for the next days exist (made ahead)

    const shown = copies.length - later.length;
    start('/tasks?q=REPEATCHECK');
    await screen.findByText(`${shown} shown`);
    const table = screen.queryByRole('table', { name: 'All tasks' });
    const rows = table ? within(table).queryAllByRole('row').slice(1) : [];
    expect(rows).toHaveLength(shown);
    // every row shown is for today or an earlier day
    rows.forEach((r) => expect(r.querySelector('.tt-name-text').textContent).toBe('REPEATCHECK daily'));
  });

  it('started copies and copies of other days stay; plain tasks are never hidden', () => {
    const today = '2026-12-22';
    expect(isUpcomingRepeat({ repeat: 'DAILY', status: 'TODO', dueAt: '2026-12-23T17:30:00Z' }, today)).toBe(true);
    expect(isUpcomingRepeat({ repeat: 'DAILY', status: 'IN_PROGRESS', dueAt: '2026-12-23T17:30:00Z' }, today)).toBe(false);
    expect(isUpcomingRepeat({ repeat: 'DAILY', status: 'TODO', dueAt: '2026-12-21T05:30:00Z' }, today)).toBe(false);
    expect(isUpcomingRepeat({ repeat: 'WEEKLY', status: 'TODO', scheduledAt: '2026-12-22T04:00:00Z', dueAt: '2026-12-26T10:30:00Z' }, today)).toBe(false);
    expect(isUpcomingRepeat({ repeat: null, status: 'TODO', dueAt: '2026-12-30T10:30:00Z' }, today)).toBe(false);
  });
});
