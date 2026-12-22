import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/app/App.jsx';
import { tokenStore } from '@/services/http.js';
import { taskService } from '@/services/index.js';
import { isoDay } from '@/utils/format.js';

function start(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}
const at = (days, hour = 17) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d; };
const names = () => within(screen.getByRole('table', { name: 'All tasks' })).queryAllByRole('row').slice(1)
  .map((r) => r.querySelector('.tt-name-text').textContent);

describe('Tasks: date-wise search', () => {
  it('shows only tasks due on the chosen days: today, yesterday, last week or picked dates; Any date shows all again', async () => {
    const user = userEvent.setup();
    tokenStore.set('mock-1');
    await taskService.create({ title: 'DATE due today', assigneeId: 1, dueAt: at(0).toISOString() });
    await taskService.create({ title: 'DATE due in two days', assigneeId: 1, dueAt: at(2).toISOString() });
    await taskService.create({ title: 'DATE due in forty days', assigneeId: 1, dueAt: at(40).toISOString() });
    await taskService.create({ title: 'DATE due yesterday', assigneeId: 1, dueAt: at(-1).toISOString() });
    await taskService.create({ title: 'DATE due last week', assigneeId: 1, dueAt: at(-7).toISOString() });
    start('/tasks?q=DATE');
    await waitFor(() => expect(names()).toHaveLength(5));

    const bar = screen.getByRole('tablist', { name: 'Due date range' });
    await user.click(within(bar).getByRole('tab', { name: 'Today' }));
    await waitFor(() => expect(names()).toEqual(['DATE due today']));
    await user.click(within(bar).getByRole('tab', { name: 'Yesterday' }));
    await waitFor(() => expect(names()).toEqual(['DATE due yesterday']));
    await user.click(within(bar).getByRole('tab', { name: 'Last week' }));
    await waitFor(() => expect(names()).toEqual(['DATE due last week']));   // 7 days ago is always in last week (Mon–Sun)

    // picked dates: from today to 3 days ahead
    await user.click(within(bar).getByRole('tab', { name: 'Pick dates' }));
    fireEvent.change(screen.getByLabelText('To'), { target: { value: isoDay(at(3)) } });
    await waitFor(() => expect(names().sort()).toEqual(['DATE due in two days', 'DATE due today']));
    expect(window.location.search).toContain(`from=${isoDay(new Date())}`);

    await user.click(within(bar).getByRole('tab', { name: 'Any date' }));
    await waitFor(() => expect(names()).toHaveLength(5));
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
  });
});
