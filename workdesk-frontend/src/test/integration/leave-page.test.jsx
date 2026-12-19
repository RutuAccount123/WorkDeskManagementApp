import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/app/App.jsx';
import { tokenStore } from '@/services/http.js';
import { leaveRequestService, leaveService } from '@/services/index.js';
import { resetMockData } from '@/mock/mockServer.js';
import { addDays, fmtDate, isoDay } from '@/utils/format.js';

function start(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}
const label = (d) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const monthTitle = (d) => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** Clicks a day on the leave calendar, moving to its month first. */
async function clickDay(user, d) {
  // go forward or back to the month of d (an earlier step may have moved the calendar past it)
  const shown = () => screen.getByText(/^\w+ \d{4}$/, { selector: '.leave-cal-head strong' }).textContent;
  const target = d.getFullYear() * 12 + d.getMonth();
  for (let i = 0; i < 24 && shown() !== monthTitle(d); i += 1) {
    const at = new Date(`1 ${shown()}`);
    const back = at.getFullYear() * 12 + at.getMonth() > target;
    await user.click(screen.getByRole('button', { name: back ? 'Previous month' : 'Next month' }));
  }
  await user.click(screen.getByRole('button', { name: new RegExp(`^${label(d)}`) }));
}

describe('Leave tab', () => {
  it('apply on the calendar with a reason and the reporting person; they approve, then the approver, and it shows green', async () => {
    resetMockData();
    tokenStore.set('mock-1');   // admin chooses Rahul as the leave approver
    await leaveRequestService.changeApprover(3);

    const user = userEvent.setup();
    tokenStore.set('mock-2');   // Priya
    const first = start('/leave');
    await screen.findByRole('heading', { level: 1, name: 'Leave' });
    expect(screen.queryByRole('tab', { name: /To approve/ })).not.toBeInTheDocument();
    expect(await screen.findByText(/goes to/)).toHaveTextContent('Rahul Patil');

    // a Monday to Wednesday at least a week ahead: 3 leave days
    const mon = addDays(new Date(), 7);
    while (mon.getDay() !== 1) mon.setDate(mon.getDate() + 1);
    await clickDay(user, mon);
    await clickDay(user, addDays(mon, 2));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('type of leave');
    await user.click(screen.getByRole('radio', { name: /Unpaid leave/ }));
    expect(screen.getByText('3 days of unpaid leave')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Write the reason');
    await user.type(screen.getByRole('textbox', { name: 'Reason' }), 'Family function');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('reporting person');
    // search and choose the reporting person
    await user.type(screen.getByRole('combobox', { name: 'Reporting person' }), 'sneha');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Sneha Kulkarni']);
    await user.click(screen.getByRole('option', { name: 'Sneha Kulkarni' }));
    expect(screen.getByRole('combobox', { name: 'Reporting person' })).toHaveValue('Sneha Kulkarni');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('takes over your work');
    await user.type(screen.getByRole('combobox', { name: 'Work handover to' }), 'amit');
    await user.click(screen.getByRole('option', { name: 'Amit Deshmukh' }));
    expect(screen.getByText(/approves it, then/)).toHaveTextContent('First Sneha Kulkarni (Projects) approves it, then Rahul Patil (Purchase) gives the final approval.');
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    // it opens My requests, waiting
    expect(await screen.findByText('Family function')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'My requests' })).toHaveAttribute('aria-selected', 'true');
    const steps = screen.getByRole('list', { name: 'Approval steps' });
    expect(within(steps).getByText('Sneha Kulkarni')).toBeInTheDocument();
    expect(within(steps).getByText('Projects')).toBeInTheDocument();   // the reporting person's department
    expect(within(steps).getByText('Purchase')).toBeInTheDocument();   // the approver's department
    expect(screen.getByText(/Work handover to/, { selector: '.lr-handover' })).toHaveTextContent('Amit Deshmukh');
    expect(within(steps).getByText('Next')).toBeInTheDocument();
    first.unmount();

    // Rahul, the approver, sees it but must wait for Sneha
    tokenStore.set('mock-3');
    const waitView = start('/leave?tab=approve');
    const early = await screen.findByRole('listitem', { name: 'Leave request from Priya Sharma' });
    expect(within(early).getByText(/Waiting for Sneha Kulkarni/)).toBeInTheDocument();
    expect(within(early).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    waitView.unmount();

    // Sneha, the reporting person, approves first
    tokenStore.set('mock-4');
    const third = start('/leave?tab=approve');
    const forSneha = await screen.findByRole('listitem', { name: 'Leave request from Priya Sharma' });
    await user.click(within(forSneha).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(within(screen.getByRole('listitem', { name: 'Leave request from Priya Sharma' })).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument());
    third.unmount();

    // Rahul gives the final approval
    tokenStore.set('mock-3');
    const second = start('/leave?tab=approve');
    const item = await screen.findByRole('listitem', { name: 'Leave request from Priya Sharma' });
    expect(within(item).getByText('Family function')).toBeInTheDocument();
    await user.type(within(item).getByRole('textbox'), 'Approved, enjoy');
    await user.click(within(item).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(within(screen.getByRole('listitem', { name: 'Leave request from Priya Sharma' })).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument());
    second.unmount();

    // Priya: approved (green) and the leave is added
    tokenStore.set('mock-2');
    start('/leave?tab=requests');
    const mine = (await screen.findByText('Family function')).closest('li');
    expect(mine).toHaveClass('lr-approved');
    expect(within(mine).getAllByText('Approved')).toHaveLength(3);   // the request, the reporting person, the final approval
    expect(within(mine).getByText(/Approved, enjoy/)).toBeInTheDocument();
    expect((await leaveService.list()).some((l) => l.startDate === isoDay(mon) && l.endDate === isoDay(addDays(mon, 2)))).toBe(true);
  });

  it('the Approver tab only chooses the approver and explains the two steps; no email settings', async () => {
    resetMockData();
    tokenStore.set('mock-1');
    await leaveRequestService.changeApprover(3);
    start('/leave?tab=settings');
    expect(await screen.findByLabelText('Leave requests go to')).toHaveValue('3');
    expect(screen.queryByRole('heading', { name: 'Email settings' })).not.toBeInTheDocument();
    expect(screen.getByText(/no emails are sent/)).toBeInTheDocument();
  });

  it('paid leave shows what is available; a weekly off is one day and frees that Sunday; admins save joining dates on the dashboard', async () => {
    resetMockData();
    const user = userEvent.setup();
    tokenStore.set('mock-1');
    await leaveRequestService.changeApprover(3);
    // the admin saves Priya's joining date on the Leave dashboard
    const dash = start('/leave?tab=dashboard');
    const joined = new Date(); joined.setMonth(joined.getMonth() - 7);
    const input = await screen.findByLabelText('Joining date of Priya Sharma');
    fireEvent.change(input, { target: { value: isoDay(joined) } });
    await user.click(within(input.closest('tr')).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Joining date saved for Priya Sharma');
    expect(within(input.closest('tr')).getAllByRole('cell')[5]).toHaveTextContent('2');   // 2 paid leaves available
    dash.unmount();

    // the leave approver (Rahul) can save joining dates too
    tokenStore.set('mock-3');
    const approverDash = start('/leave?tab=dashboard');
    expect(await screen.findByLabelText('Joining date of Sneha Kulkarni')).toBeEnabled();
    approverDash.unmount();

    tokenStore.set('mock-2');
    start('/leave');
    await user.click(await screen.findByRole('radio', { name: /Paid leave/ }));
    expect(await screen.findByText(/Paid leave available now/)).toHaveTextContent('2 days');

    // half day: picks one day and counts half
    await user.click(screen.getByRole('radio', { name: /First half/ }));
    const thu = addDays(new Date(), 7);
    while (thu.getDay() !== 4) thu.setDate(thu.getDate() + 1);
    await clickDay(user, thu);
    await clickDay(user, addDays(thu, 1));   // still one day
    expect(document.querySelector('.leave-summary')).toHaveTextContent('Half day (first half) of paid leave');

    // weekly off: clicking a day picks only that day; that week's Sunday becomes a working day
    await user.click(screen.getByRole('radio', { name: /Weekly off/ }));
    const wed = addDays(new Date(), 7);
    while (wed.getDay() !== 3) wed.setDate(wed.getDate() + 1);
    await clickDay(user, wed);
    await clickDay(user, addDays(wed, 1));
    const sunday = addDays(wed, 4);
    expect(document.querySelector(".leave-summary")).toHaveTextContent(`Sunday ${fmtDate(`${isoDay(sunday)}T00:00`)} becomes a working day`);
  });

  it('My leave shows the year month by month; admins open anyone from the dashboard', async () => {
    resetMockData();
    const user = userEvent.setup();
    tokenStore.set('mock-1');
    await leaveRequestService.changeApprover(3);
    const year = new Date().getFullYear();
    await leaveRequestService.setJoiningDate(2, `${year - 2}-01-15`);   // long ago: 1 paid leave earned every month this year

    tokenStore.set('mock-2');
    const mine = start('/leave?tab=summary');
    const table = (await screen.findByRole('heading', { name: `Leave in ${year}` })).closest('section').querySelector('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(14);   // header, 12 months, total
    expect(within(rows[1]).getByText('January')).toBeInTheDocument();
    expect(within(rows[1]).getByText('+1')).toBeInTheDocument();
    expect(screen.getByText('Paid leave earned', { selector: '.lr-stat span' }).nextSibling).toHaveTextContent('12');
    expect(screen.getByText(/Joined on/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous year' }));
    expect(await screen.findByRole('heading', { name: `Leave in ${year - 1}` })).toBeInTheDocument();
    mine.unmount();

    // the admin opens Priya from the Leave dashboard
    tokenStore.set('mock-1');
    start('/leave?tab=dashboard');
    await user.click(await screen.findByRole('button', { name: 'Priya Sharma' }));
    expect(await screen.findByRole('heading', { name: `Priya Sharma: Leave in ${year}` })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '← All employees' }));
    expect(await screen.findByLabelText('Joining date of Priya Sharma')).toBeInTheDocument();
  });
});
