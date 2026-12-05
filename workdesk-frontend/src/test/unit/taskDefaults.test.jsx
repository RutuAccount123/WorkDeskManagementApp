import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AuthProvider, useAuth } from '@/features/auth/AuthContext.jsx';
import RaiseTicketDialog from '@/features/tickets/RaiseTicketDialog.jsx';
import TaskForm from '@/features/tasks/TaskForm.jsx';
import { employeeService } from '@/services/index.js';
import { tokenStore } from '@/services/http.js';
import { isoDay } from '@/utils/format.js';
import { ADMIN, signIn } from '../helpers.js';

/** Renders the screen once the signed-in person is loaded. */
function SignedIn({ children }) { return useAuth().user ? children : null; }
const wrap = (ui) => <AuthProvider><SignedIn>{ui}</SignedIn></AuthProvider>;

const person = (id, fullName, department, employeeCode) => ({ id, fullName, department, employeeCode, role: 'EMPLOYEE' });

afterEach(() => vi.restoreAllMocks());

describe('Raise a ticket: search people', () => {
  it('searches people by name, department or code and picks one', async () => {
    tokenStore.clear();
    await signIn(ADMIN);
    vi.spyOn(employeeService, 'directory').mockResolvedValue([
      person(11, 'Anita Desai', 'Accounts', 'EMP-201'), person(12, 'Bharat Joshi', 'Purchase', 'EMP-202'),
      person(13, 'Chetan Rao', 'Projects', 'EMP-203'), person(14, 'Deepa Nair', 'Accounts', 'EMP-204'),
    ]);
    render(wrap(<RaiseTicketDialog task={{ id: 1, title: 'Pay bill' }} onClose={() => {}} onRaised={() => {}} />));

    const picker = await screen.findByRole('group', { name: 'Assign ticket to' });
    await within(picker).findByRole('radio', { name: 'Chetan Rao' });
    const search = within(picker).getByRole('searchbox', { name: 'Search employee' });

    fireEvent.change(search, { target: { value: 'accounts' } });
    expect(within(picker).getAllByRole('radio').map((r) => r.closest('label').textContent)).toEqual(['Anita Desai', 'Deepa Nair']);

    fireEvent.change(search, { target: { value: 'EMP-203' } });
    fireEvent.click(within(picker).getByRole('radio', { name: 'Chetan Rao' }));
    expect(within(picker).getByRole('radio', { name: 'Chetan Rao' })).toBeChecked();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'Need the bill copy' } });
    expect(screen.getByRole('button', { name: 'Raise ticket' })).toBeEnabled();
  });
});

describe('Assign a task: default due date', () => {
  it('a new task is due today at 18:30', async () => {
    tokenStore.clear();
    await signIn(ADMIN);
    render(wrap(<TaskForm onClose={() => {}} onSaved={() => {}} />));
    await waitFor(() => expect(document.querySelector('input[type="date"]')).toHaveValue(isoDay()));
    expect(document.querySelector('input[type="time"]')).toHaveValue('18:30');
  });
});
