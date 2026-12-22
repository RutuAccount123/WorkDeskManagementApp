import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/app/App.jsx';
import { tokenStore } from '@/services/http.js';
import { leaveRequestService } from '@/services/index.js';

function start(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('settings (admins)', () => {
  it('a main admin sets the leave policy for everyone; employees see the new rule; employees have no Settings', async () => {
    const user = userEvent.setup();
    tokenStore.set('mock-1');
    const first = start('/');
    await user.click(await screen.findByRole('link', { name: 'Manage' }));
    await user.click(within(await screen.findByRole('navigation', { name: 'Manage topics' })).getByRole('link', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    const policy = screen.getByRole('region', { name: 'Leave policy for everyone' });
    expect(await within(policy).findByText(/From 6 months after joining: 1 a month/)).toBeInTheDocument();
    const after = within(policy).getByLabelText(/Paid leave starts after/);
    const per = within(policy).getByLabelText(/Paid leaves earned each month/);
    await user.clear(after); await user.type(after, '3');
    await user.clear(per); await user.type(per, '2');
    await user.click(within(policy).getByRole('button', { name: 'Save leave policy' }));
    expect(await within(policy).findByRole('status')).toHaveTextContent('From 3 months after joining: 2 a month');
    expect(screen.getByRole('region', { name: 'Leave approver' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage holidays' })).toHaveAttribute('href', '/holidays');
    first.unmount();

    tokenStore.set('mock-3');   // Rahul: the leave page shows the new rule; no Settings card or page
    expect((await leaveRequestService.settings()).paidAfterMonths).toBe(3);
    await expect(leaveRequestService.setPolicy(1, 1)).rejects.toMatchObject({ status: 403 });
    const second = start('/');
    await screen.findByRole('heading', { level: 1, name: /Good/ });
    expect(screen.queryByRole('link', { name: 'Manage' })).not.toBeInTheDocument();   // no Manage group, so no Settings
    second.unmount();
    start('/settings');
    await screen.findByRole('heading', { level: 1, name: /Good/ });
    expect(window.location.pathname).toBe('/');
  });
});
