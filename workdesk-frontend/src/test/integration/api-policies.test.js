import { describe, expect, it } from 'vitest';
import { employeeService, policyService } from '@/services/index.js';
import { tokenStore } from '@/services/http.js';
import { ADMIN, PRIYA, signIn } from '../helpers.js';

const asUser = async (email) => { tokenStore.clear(); return signIn(email); };

describe('policies tab', () => {
  it('starts with the sample policy, which opens on its own', async () => {
    await asUser(ADMIN);
    const [sample] = await policyService.list();
    expect(sample).toMatchObject({ policyName: 'Group Health Insurance (sample)', sumInsured: 5000000 });
    expect(await policyService.get(sample.id)).toMatchObject({ policyNumber: 'GHI/2026/000123', peopleCount: 25 });
  });

  it('admins add, import, edit and delete policies', async () => {
    await asUser(ADMIN);
    await expect(policyService.create({ policyName: ' ' })).rejects.toThrow('policy name');
    await expect(policyService.create({ policyName: 'Fire', startDate: '2026-04-01', endDate: '2026-03-01' }))
      .rejects.toThrow('end date');

    const fire = await policyService.create({ policyName: ' Fire Insurance ', annualAmount: 25000, status: 'Active' });
    expect(fire).toMatchObject({ policyName: 'Fire Insurance', annualAmount: 25000 });

    await expect(policyService.importMany([{ policyName: 'A' }, { policyName: '' }])).rejects.toThrow('Row 2');
    const added = await policyService.importMany([{ policyName: 'Group Health', peopleCount: 25 }, { policyName: 'Vehicle' }]);
    expect(added).toHaveLength(2);

    await policyService.update(fire.id, { ...fire, status: 'Renewed' });
    await policyService.remove(added[1].id);
    await expect(policyService.get(added[1].id)).rejects.toMatchObject({ status: 404 });
    const names = (await policyService.list()).map((p) => `${p.policyName}:${p.status}`);
    expect(names).toEqual(expect.arrayContaining(['Fire Insurance:Renewed', 'Group Health:']));
    expect(names).not.toContain('Vehicle:');
  });

  it('sends reminders before the due date and when expired, once each, by the settings', async () => {
    await asUser(ADMIN);
    expect(await policyService.reminderSettings()).toMatchObject({ daysBefore: [30, 15, 8], onExpiry: true, emailReady: false });

    const byPolicy = (list) => Object.fromEntries(list.map((r) => [r.policyName, r]));
    let notices = byPolicy(await policyService.reminders());
    // due in 15 days: only the closest reminder (15), not the 30-day one as well
    expect(notices['Vehicle Insurance - Tata Ace (demo)']).toMatchObject({ kind: 'BEFORE', daysBefore: 15, emailStatus: 'NOT_SET_UP', read: false });
    expect(notices['Workmen Compensation (demo)']).toMatchObject({ kind: 'BEFORE', daysBefore: 30 });
    expect(notices['Contractor All Risk - Site A (demo)']).toMatchObject({ kind: 'EXPIRED' });
    expect(notices['Office Equipment Insurance (demo)']).toBeUndefined();   // cancelled
    expect(notices['Marine Transit Cover (demo)']).toBeUndefined();         // no due date
    expect(notices['Fire & Burglary Insurance (demo)']).toBeUndefined();    // far away
    const count = (await policyService.reminders()).length;
    expect((await policyService.reminders()).length).toBe(count);           // nothing sent twice
    expect((await policyService.unreadReminders()).count).toBe(count);

    // a new policy due in 5 days, with its own reminder email: the 8-day reminder at once
    const soon = new Date(); soon.setDate(soon.getDate() + 5);
    await expect(policyService.create({ policyName: 'Bad', reminderEmails: 'not-an-email' })).rejects.toThrow('not an email address');
    await expect(policyService.saveReminderSettings({ daysBefore: [8], onExpiry: false, emails: 'x@' })).rejects.toThrow('not an email address');
    await policyService.saveReminderSettings({ daysBefore: [8], onExpiry: false, emails: 'owner@company.com' });
    const p = await policyService.create({ policyName: 'Lift AMC', endDate: soon.toISOString().slice(0, 10), reminderEmails: 'Agent@Insurer.com' });
    expect(p.reminderEmails).toEqual(['agent@insurer.com']);
    const [lift] = await policyService.reminders(p.id);
    expect(lift).toMatchObject({ kind: 'BEFORE', daysBefore: 8, emailTo: ['owner@company.com', 'agent@insurer.com'] });

    await policyService.markRemindersRead();
    expect((await policyService.unreadReminders()).count).toBe(0);
    await expect(policyService.testEmail('me@company.com')).rejects.toThrow('not set up');
    await policyService.saveReminderSettings({ daysBefore: [30, 15, 8], onExpiry: true, emails: '' });
  });

  it('department admins cannot see policies (main admins only)', async () => {
    await asUser(ADMIN);
    await employeeService.create({
      fullName: 'Policy Dept Admin', email: 'policy.dept.admin@company.com', password: 'Start@1234',
      role: 'ADMIN', department: 'Purchase', departmentAdmin: true, accessibleDepartments: ['Accounts'],
    });
    tokenStore.clear();
    await signIn('policy.dept.admin@company.com', 'Start@1234');
    await expect(policyService.list()).rejects.toMatchObject({ status: 403 });
  });

  it('employees cannot see policies', async () => {
    await asUser(PRIYA);
    await expect(policyService.list()).rejects.toMatchObject({ status: 403 });
  });
});
