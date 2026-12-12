import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/app/App.jsx';
import { tokenStore } from '@/services/http.js';
import { noteService, notificationService } from '@/services/index.js';
import { resetMockData } from '@/mock/mockServer.js';

function start(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('notes', () => {
  it('are private to the owner, even from admins; a copy can be sent to someone', async () => {
    resetMockData();
    tokenStore.set('mock-2');   // Priya
    const mine = await noteService.create({ title: 'Bank', body: 'IFSC HDFC0001 https://bank.example/login' });
    await expect(noteService.create({ title: ' ', body: ' ' })).rejects.toThrow('title or some text');

    tokenStore.set('mock-1');   // the admin sees only their own notes, and cannot change Priya's
    expect(await noteService.list()).toEqual([]);
    await expect(noteService.update(mine.id, { title: 'x', body: 'y' })).rejects.toMatchObject({ status: 404 });
    await expect(noteService.remove(mine.id)).rejects.toMatchObject({ status: 404 });

    tokenStore.set('mock-2');
    await expect(noteService.send(mine.id, [2])).rejects.toThrow('not yourself');
    expect(await noteService.send(mine.id, [3], 'For the transfer')).toEqual({ sent: 1 });
    await noteService.update(mine.id, { title: 'Bank', body: 'changed later' });   // the copy does not change

    tokenStore.set('mock-3');   // Rahul got a copy and a notification, nothing else of Priya's
    expect(await noteService.list()).toEqual([]);
    expect((await noteService.unread()).unread).toBe(1);
    const [got] = await noteService.received();
    expect(got).toMatchObject({ title: 'Bank', body: 'IFSC HDFC0001 https://bank.example/login', message: 'For the transfer', read: false });
    expect(got.from.fullName).toBe('Priya Sharma');
    expect((await notificationService.list()).find((n) => n.type === 'NOTE_RECEIVED').message).toMatch(/Priya Sharma sent you a note: “Bank”/);
    await noteService.saveReceived(got.id);
    expect((await noteService.list()).map((n) => n.body)).toEqual(['IFSC HDFC0001 https://bank.example/login']);

    tokenStore.set('mock-4');   // others see nothing
    expect(await noteService.received()).toEqual([]);
    await expect(noteService.saveReceived(got.id)).rejects.toMatchObject({ status: 404 });
  });

  it('write, save and send a note from the Notes page; the receiver sees it with clickable links', async () => {
    resetMockData();
    const user = userEvent.setup();
    tokenStore.set('mock-2');
    const first = start('/notes');
    await screen.findByRole('heading', { level: 1, name: 'Notes' });
    expect(screen.getByText(/Only you can see your notes/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ New note' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Supplier links');
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Price list https://supplier.example/rates');
    expect(screen.getByRole('link', { name: 'https://supplier.example/rates' })).toHaveAttribute('target', '_blank');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');
    expect(within(screen.getByRole('list', { name: 'My notes' })).getByText('Supplier links')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Rahul Patil' }));
    await user.type(within(dialog).getByRole('textbox', { name: /Message/ }), 'Please check');
    await user.click(within(dialog).getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/Sent to Rahul Patil/)).toBeInTheDocument();
    first.unmount();

    tokenStore.set('mock-3');
    start('/notes?tab=received');
    const item = await screen.findByRole('listitem', { name: 'Note from Priya Sharma' });
    expect(within(item).getByText('New')).toBeInTheDocument();
    expect(within(item).getByText('“Please check”')).toBeInTheDocument();
    expect(within(item).getByRole('link', { name: 'https://supplier.example/rates' })).toHaveAttribute('rel', 'noopener noreferrer');
    await user.click(within(item).getByRole('button', { name: 'Save to my notes' }));
    expect(await screen.findByRole('status')).toHaveTextContent('saved in My notes');
    await waitFor(async () => expect((await noteService.unread()).unread).toBe(0));
  });
});
