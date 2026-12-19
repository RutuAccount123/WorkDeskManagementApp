import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/app/App.jsx';
import { tokenStore } from '@/services/http.js';
import { bulletinService, companyEventService, notificationService } from '@/services/index.js';
import { isoDay } from '@/utils/format.js';

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function start(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('bulletin', () => {
  it('opens as a full page from the colourful top-bar link with the sample post; admins post points and everyone is told', async () => {
    const user = userEvent.setup();
    tokenStore.set('mock-3');   // Rahul: a new post is waiting (the sample)
    const first = start('/');
    await user.click(await screen.findByRole('link', { name: 'Bulletin, new posts' }));
    expect(await screen.findByRole('heading', { level: 1, name: '📰 Bulletin' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/bulletin');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Monthly bulletin (sample)' })).toBeInTheDocument();
    expect(screen.getByText('Feedback from our vendors')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Monthly bulletin (sample)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Add to bulletin' })).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Bulletin' })).toBeInTheDocument();   // seen: no "new"
    first.unmount();

    await expect(bulletinService.create({ title: 'x', points: 'y' })).rejects.toMatchObject({ status: 403 });

    tokenStore.set('mock-1');
    const second = start('/bulletin');
    await user.click(await screen.findByRole('button', { name: '+ Add to bulletin' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'December news');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add some points or a picture');
    await user.type(screen.getByRole('textbox', { name: /Points/ }), '- Sales up 12%{enter}Health camp on Saturday');
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText(/“December news” is on the bulletin/)).toBeInTheDocument();
    expect(await screen.findByText('Sales up 12%')).toBeInTheDocument();
    second.unmount();

    tokenStore.set('mock-3');
    expect((await notificationService.list()).find((n) => n.type === 'BULLETIN').message).toBe('📰 New in the bulletin: December news');
    start('/');
    expect(await screen.findByRole('link', { name: 'Bulletin, new posts' })).toBeInTheDocument();
  });
});

describe('events: pictures, completed and the day-before pop-up', () => {
  it('an event for tomorrow pops up once for everyone, with its picture; completed events have their own tab', async () => {
    const user = userEvent.setup();
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    tokenStore.set('mock-1');
    await companyEventService.create({ title: 'Home decor exhibition', kind: 'EXHIBITION', date: isoDay(tomorrow), startTime: '11:00',
      place: 'City expo hall', details: 'Stall 14', image: PIXEL, notify: false });

    tokenStore.set('mock-3');
    const first = start('/');
    const pop = await screen.findByRole('dialog', { name: 'Home decor exhibition' });
    expect(within(pop).getByText(/Tomorrow · 🏛️ Exhibition/)).toBeInTheDocument();
    expect(within(pop).getByText(/City expo hall/)).toBeInTheDocument();
    expect(await within(pop).findByRole('img', { name: 'Home decor exhibition' })).toBeInTheDocument();
    await user.click(within(pop).getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Home decor exhibition' })).not.toBeInTheDocument());
    first.unmount();

    const second = start('/events');   // not again; the card shows the picture on the right
    const card = (await screen.findByRole('heading', { level: 3, name: 'Home decor exhibition' })).closest('li');
    expect(within(card).getByText('Tomorrow')).toBeInTheDocument();
    expect(await within(card).findByRole('button', { name: 'Open picture: Home decor exhibition' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Home decor exhibition' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: '✅ Completed events' }));
    expect(await screen.findByText('No completed events yet.')).toBeInTheDocument();
    second.unmount();
  });
});
