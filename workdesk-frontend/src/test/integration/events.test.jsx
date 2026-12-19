import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/app/App.jsx';
import { tokenStore } from '@/services/http.js';
import { achievementService, companyEventService, notificationService } from '@/services/index.js';
import { isoDay } from '@/utils/format.js';
import { resetMockData } from '@/mock/mockServer.js';

function start(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('events (rewards and appraisals)', () => {
  it('admins give awards to people or a whole team; each winner is congratulated once', async () => {
    resetMockData();
    tokenStore.set('mock-2');   // employees cannot give awards
    await expect(achievementService.give({ title: 'Me', badge: 'STAR', personIds: [2] })).rejects.toMatchObject({ status: 403 });

    tokenStore.set('mock-1');
    await expect(achievementService.give({ title: 'x', badge: 'NOPE', personIds: [2] })).rejects.toThrow('badge');
    await expect(achievementService.give({ title: 'x', badge: 'STAR', personIds: [] })).rejects.toThrow('who gets');
    const team = await achievementService.give({ title: 'Best team', badge: 'TEAMWORK', department: 'Projects' });
    expect(team.recipients.map((p) => p.fullName)).toEqual(['Sneha Kulkarni', 'Amit Deshmukh']);

    tokenStore.set('mock-4');
    expect((await achievementService.unseen()).map((a) => a.title)).toEqual(['Best team']);
    expect((await notificationService.list()).find((n) => n.type === 'ACHIEVEMENT').message).toMatch(/Your team Projects got an award: “Best team”/);
    expect(await achievementService.markSeen()).toEqual({ seen: 1 });
    expect(await achievementService.unseen()).toEqual([]);

    tokenStore.set('mock-3');   // not a winner: sees it on the wall, cannot remove it
    expect(await achievementService.unseen()).toEqual([]);
    const [onWall] = await achievementService.list();
    expect(onWall).toMatchObject({ title: 'Best team', mine: false, canDelete: false });
    await expect(achievementService.remove(team.id)).rejects.toMatchObject({ status: 403 });
  });

  it('admin gives an award from Events; the winner sees the congratulations first, then Work Desk', async () => {
    resetMockData();
    const user = userEvent.setup();
    tokenStore.set('mock-1');
    const first = start('/events?tab=awards');
    await screen.findByRole('heading', { level: 1, name: 'Events' });
    expect(await screen.findByText('No awards yet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '🏆 Give award' }));
    const dialog = await screen.findByRole('dialog', { name: 'Give an award' });
    await user.click(within(dialog).getByRole('radio', { name: /Star performer/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Star Performer of the Month' }));
    await user.type(within(dialog).getByRole('textbox', { name: /Message/ }), 'Closed the books early');
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Priya Sharma' }));
    await user.click(within(dialog).getByRole('button', { name: '⭐ Give award' }));
    expect(await screen.findByText(/given to Priya Sharma/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Star Performer of the Month' })).toBeInTheDocument();
    first.unmount();

    tokenStore.set('mock-2');   // Priya opens Work Desk: congratulations first
    const second = start('/');
    const congrats = await screen.findByRole('dialog', { name: 'Star Performer of the Month' });
    expect(within(congrats).getByText(/Congratulations, Priya!/)).toBeInTheDocument();
    expect(within(congrats).getByText('“Closed the books early”')).toBeInTheDocument();
    expect(within(congrats).getByText(/From System Admin/)).toBeInTheDocument();
    await user.click(within(congrats).getByRole('button', { name: 'Continue to WorkDesk' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Star Performer of the Month' })).not.toBeInTheDocument());
    second.unmount();

    // shown only once
    const third = start('/events?tab=mine');
    await screen.findByRole('heading', { level: 3, name: 'Star Performer of the Month' });
    expect(screen.getByText('🎉 You')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    third.unmount();
  });

  it('admin shares an upcoming event (health check next Saturday); everyone sees it and is notified', async () => {
    resetMockData();
    const user = userEvent.setup();
    const sat = new Date(); sat.setDate(sat.getDate() + 1);
    while (sat.getDay() !== 6) sat.setDate(sat.getDate() + 1);

    tokenStore.set('mock-2');   // employees cannot post
    await expect(companyEventService.create({ title: 'x', kind: 'OTHER', date: isoDay(sat) })).rejects.toMatchObject({ status: 403 });

    tokenStore.set('mock-1');
    const first = start('/events');
    expect(await screen.findByText('No upcoming events.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '📅 Add event' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add an event' });
    await user.click(within(dialog).getByRole('radio', { name: /Health check/ }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Free health check camp');
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: isoDay(sat) } });
    fireEvent.change(within(dialog).getByLabelText(/Start time/), { target: { value: '10:00' } });
    fireEvent.change(within(dialog).getByLabelText(/End time/), { target: { value: '13:00' } });
    await user.type(within(dialog).getByRole('textbox', { name: /Place/ }), 'Conference room');
    await user.type(within(dialog).getByRole('textbox', { name: /Details/ }), 'Come fasting');
    await user.click(within(dialog).getByRole('button', { name: '📅 Share event' }));
    expect(await screen.findByText(/Event shared: “Free health check camp”/)).toBeInTheDocument();
    first.unmount();

    tokenStore.set('mock-3');   // Rahul sees it and got a notification
    expect((await notificationService.list()).find((n) => n.type === 'COMPANY_EVENT').message)
      .toMatch(/New event: Free health check camp on Sat .* 10:00 AM to 1:00 PM at Conference room/);
    start('/events');
    const card = (await screen.findByRole('heading', { level: 3, name: 'Free health check camp' })).closest('li');
    expect(within(card).getByText(/10:00 AM – 1:00 PM/)).toBeInTheDocument();
    expect(within(card).getByText(/Conference room/)).toBeInTheDocument();
    expect(within(card).getByText('Come fasting')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });
});
