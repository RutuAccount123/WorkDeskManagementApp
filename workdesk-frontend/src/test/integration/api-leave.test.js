import { describe, expect, it } from 'vitest';
import { holidayService, leaveRequestService, leaveService, notificationService, recurringService, taskService, ticketService } from '@/services/index.js';
import { tokenStore } from '@/services/http.js';
import { ADMIN, AMIT, PRIYA, RAHUL, SNEHA, signIn } from '../helpers.js';
import { addDays, isoDay, laneOf } from '@/utils/format.js';

const asUser = async (email) => { tokenStore.clear(); return signIn(email); };
const at = (day, hhmm) => `${isoDay(day)}T${hhmm}`;

describe('personal leave', () => {
  it('no repeating copies on leave days; tasks due then are not overdue and wait for allow / deny', async () => {
    const today = new Date();
    const yesterday = addDays(today, -1);
    await asUser(ADMIN);
    const tpl = await recurringService.create({ title: 'Daily leave check', assigneeId: 2, frequency: 'DAILY', dueTime: '18:00' });

    await asUser(RAHUL);
    const a = await taskService.create({ title: 'Due on leave A', assigneeId: 2, dueAt: at(yesterday, '11:00') });
    const b = await taskService.create({ title: 'Due on leave B', assigneeId: 2, dueAt: at(yesterday, '12:00') });
    expect(a.overdue).toBe(true);

    // employees do not add leave directly: they apply from the Leave tab
    await asUser(PRIYA);
    await expect(leaveService.create({ employeeId: 2, startDate: isoDay(today), endDate: isoDay(today) })).rejects.toThrow('Apply for leave');

    await asUser(ADMIN);
    await expect(leaveService.create({ employeeId: 2, startDate: isoDay(today), endDate: isoDay(yesterday) })).rejects.toThrow('last day');
    const leave = await leaveService.create({ employeeId: 2, startDate: isoDay(yesterday), endDate: isoDay(addDays(today, 2)), reason: 'Family function' });
    await expect(leaveService.create({ employeeId: 2, startDate: isoDay(today), endDate: isoDay(today) })).rejects.toThrow('already has leave');
    const leaveEnd = addDays(new Date(new Date().setHours(0, 0, 0, 0)), 3);
    const copies = (await taskService.list({ assigneeId: 2 })).filter((t) => t.recurringTemplateId === tpl.id);
    expect(copies.every((t) => new Date(t.dueAt) >= leaveEnd)).toBe(true);
    await expect(recurringService.generateNow(tpl.id)).rejects.toThrow('on leave today');

    await asUser(PRIYA);
    expect((await notificationService.list()).find((n) => n.type !== 'DAILY_DIGEST').type).toBe('LEAVE_ADDED');
    expect((await leaveService.list()).map((l) => l.id)).toEqual([leave.id]);
    const onLeave = await taskService.get(a.id);
    expect(onLeave.onLeave).toBe(true);
    expect(onLeave.overdue).toBe(false);
    expect(laneOf(onLeave)).toBe('leave');
    expect((await taskService.list({ overdue: 'true' })).map((t) => t.id)).not.toContain(a.id);

    await expect(taskService.leaveDecision(a.id, 'ALLOW', at(yesterday, '18:00'))).rejects.toThrow('today or a later day');
    await expect(taskService.leaveDecision(a.id, 'ALLOW', at(addDays(today, 1), '18:00'))).rejects.toThrow('also a leave day');
    const moved = await taskService.leaveDecision(a.id, 'ALLOW', at(addDays(today, 4), '18:00'), 'Back on Monday');
    expect(moved.onLeave).toBe(false);
    expect(moved.status).toBe('TODO');
    const skipped = await taskService.leaveDecision(b.id, 'DENY', null, 'No longer needed');
    expect(skipped.status).toBe('CANCELLED');

    await asUser(RAHUL);
    expect((await notificationService.list()).find((n) => n.type !== 'DAILY_DIGEST').message).toMatch(/was on leave and skipped "Due on leave B"/);
    await expect(taskService.leaveDecision(a.id, 'DENY')).rejects.toThrow();

    // removing the leave makes the repeating copies again
    await asUser(ADMIN);
    await leaveService.remove(leave.id);
    const after = (await taskService.list({ assigneeId: 2 })).filter((t) => t.recurringTemplateId === tpl.id);
    expect(after.length).toBeGreaterThan(copies.length);
  });

  it('only admins edit or remove a leave, so the employee asks with a ticket', async () => {
    const day = (n) => isoDay(addDays(new Date(), n));
    await asUser(ADMIN);
    const leave = await leaveService.create({ employeeId: 2, startDate: day(5), endDate: day(6), reason: 'Wedding' });
    await asUser(PRIYA);
    await expect(leaveService.update(leave.id, { employeeId: 2, startDate: day(5), endDate: day(8) })).rejects.toThrow('Only an admin');
    await expect(leaveService.remove(leave.id)).rejects.toThrow('Only an admin');
    await expect(leaveService.raiseTicket(leave.id, 3, 'Change it')).rejects.toThrow('Choose an admin');
    const k = await leaveService.raiseTicket(leave.id, 1, 'Please make it till the 8th');
    expect(k.task).toBeNull();
    expect(k.subject).toMatch(/^Leave /);

    await asUser(ADMIN);
    expect((await ticketService.list()).map((x) => x.id)).toContain(k.id);
    await expect(ticketService.markTaskDone(k.id, 'x')).rejects.toThrow('about a leave');
    const changed = await leaveService.update(leave.id, { employeeId: 2, startDate: day(5), endDate: day(8), reason: 'Wedding' });
    expect(changed.endDate).toBe(day(8));
    await ticketService.resolve(k.id, 'Changed to till the 8th');

    await asUser(PRIYA);
    expect((await notificationService.list()).find((n) => n.type !== 'DAILY_DIGEST').type).toBe('TICKET_RESOLVED');
    expect((await leaveService.list()).find((l) => l.id === leave.id).endDate).toBe(day(8));
  });
});

describe('leave requests', () => {
  const day = (n) => isoDay(addDays(new Date(), n));
  /** The next Monday at least a week ahead, so the week has exactly one Sunday. */
  // a Monday from next week on whose 8 days (to the next Monday) have no holiday yet, e.g. not Christmas week
  const monday = async () => {
    const taken = new Set((await holidayService.list()).map((h) => h.date));
    const d = addDays(new Date(), 7);
    while (d.getDay() !== 1 || [...Array(8).keys()].some((i) => taken.has(isoDay(addDays(d, i))))) d.setDate(d.getDate() + 1);
    return d;
  };

  it('go to the reporting person, then the approver; Sundays and holidays are not counted; approving adds the leave', async () => {
    const SNEHA_ID = 4;
    await asUser(ADMIN);
    await leaveRequestService.changeApprover(null);
    await asUser(PRIYA);
    await expect(leaveRequestService.apply({ startDate: day(10), endDate: day(10), reason: 'Trip', reportingId: SNEHA_ID, handoverId: 5, leaveType: 'UNPAID' })).rejects.toThrow('No leave approver');
    await expect(leaveRequestService.changeApprover(2)).rejects.toMatchObject({ status: 403 });

    await asUser(ADMIN);
    expect((await leaveRequestService.changeApprover(3)).approver.fullName).toBe('Rahul Patil');
    const mon = await monday();
    await holidayService.create({ date: isoDay(addDays(mon, 2)), name: 'Test holiday', note: '' });

    await asUser(PRIYA);
    expect((await leaveRequestService.settings()).iAmApprover).toBe(false);
    await expect(leaveRequestService.apply({ startDate: isoDay(mon), endDate: isoDay(mon), reason: ' ', reportingId: SNEHA_ID, handoverId: 5, leaveType: 'UNPAID' })).rejects.toThrow('reason');
    await expect(leaveRequestService.apply({ startDate: day(-1), endDate: day(0), reason: 'Late', reportingId: SNEHA_ID, handoverId: 5, leaveType: 'UNPAID' })).rejects.toThrow('today or later');
    await expect(leaveRequestService.apply({ startDate: isoDay(mon), endDate: isoDay(mon), reason: 'Trip', handoverId: 5, leaveType: 'UNPAID' })).rejects.toThrow('reporting person');
    await expect(leaveRequestService.apply({ startDate: isoDay(mon), endDate: isoDay(mon), reason: 'Trip', reportingId: 2, handoverId: 5, leaveType: 'UNPAID' })).rejects.toThrow('not yourself');
    // Monday to next Monday: 8 days - 1 Sunday - 1 holiday = 6
    const r = await leaveRequestService.apply({ startDate: isoDay(mon), endDate: isoDay(addDays(mon, 7)), reason: 'Sister wedding', reportingId: SNEHA_ID, handoverId: 5, leaveType: 'UNPAID' });
    expect(r).toMatchObject({ status: 'PENDING', days: 6, reportingStatus: 'PENDING', step: 'REPORTING' });
    expect(r.handover.fullName).toBe('Amit Deshmukh');
    await expect(leaveRequestService.apply({ startDate: day(30), endDate: day(30), reason: 'Trip', reportingId: SNEHA_ID, leaveType: 'UNPAID' }))
      .rejects.toThrow('takes over your work');
    await expect(leaveRequestService.apply({ startDate: day(30), endDate: day(30), reason: 'Trip', reportingId: SNEHA_ID, handoverId: 2, leaveType: 'UNPAID' }))
      .rejects.toThrow('not yourself');
    await expect(leaveRequestService.toApprove()).rejects.toMatchObject({ status: 403 });

    await asUser(ADMIN);   // other admins do not see the requests
    await expect(leaveRequestService.toApprove()).rejects.toMatchObject({ status: 403 });
    await asUser(AMIT);   // nor does the handover person
    await expect(leaveRequestService.toApprove()).rejects.toMatchObject({ status: 403 });
    expect((await leaveRequestService.settings()).canReview).toBe(false);

    // the approver sees it but waits for the reporting person
    await asUser(RAHUL);
    expect(await leaveRequestService.settings()).toMatchObject({ iAmApprover: true, canReview: true, waiting: 0 });
    expect((await notificationService.list()).find((n) => n.type === 'LEAVE_REQUEST').message).toMatch(/Waiting for Sneha Kulkarni \(reporting person\)/);
    expect((await leaveRequestService.toApprove()).map((x) => x.id)).toContain(r.id);   // the approver sees it from the start
    await expect(leaveRequestService.approve(r.id)).rejects.toThrow('Sneha');

    // step 1: Sneha, the reporting person
    await asUser(SNEHA);
    expect(await leaveRequestService.settings()).toMatchObject({ iAmApprover: false, canReview: true, waiting: 1 });
    expect((await notificationService.list()).find((n) => n.type === 'LEAVE_REQUEST').message).toMatch(/Priya Sharma asked for unpaid leave.*6 days/);
    expect((await leaveRequestService.toApprove()).map((x) => x.id)).toEqual([r.id]);
    expect(await leaveRequestService.approve(r.id, 'OK from me')).toMatchObject({ status: 'PENDING', reportingStatus: 'APPROVED', step: 'APPROVER' });
    await expect(leaveRequestService.reject(r.id)).rejects.toThrow('final answer');

    // step 2: Rahul, the approver
    await asUser(RAHUL);
    expect((await leaveRequestService.settings()).waiting).toBe(1);
    expect((await notificationService.list()).find((n) => n.type === 'LEAVE_REQUEST').message).toMatch(/waiting for your approval/);
    // changing the approver moves the waiting request to the new approver, and back
    await asUser(ADMIN);
    await leaveRequestService.changeApprover(5);
    await asUser(AMIT);
    expect((await leaveRequestService.toApprove()).find((x) => x.id === r.id).approver.fullName).toBe('Amit Deshmukh');
    await asUser(ADMIN);
    await leaveRequestService.changeApprover(3);
    await asUser(RAHUL);
    expect((await leaveRequestService.approve(r.id, 'Enjoy')).status).toBe('APPROVED');
    await expect(leaveRequestService.reject(r.id)).rejects.toThrow('already decided');

    await asUser(PRIYA);
    expect((await leaveService.list()).some((l) => l.startDate === isoDay(mon))).toBe(true);
    expect((await leaveRequestService.mine())[0]).toMatchObject({ status: 'APPROVED', decisionNote: 'Enjoy', reportingNote: 'OK from me' });
    expect((await notificationService.list()).find((n) => n.type === 'LEAVE_DECIDED').message).toMatch(/approved by Rahul Patil/);

    await asUser(AMIT);   // the handover person is told
    expect((await notificationService.list()).find((n) => n.type === 'LEAVE_HANDOVER').message).toMatch(/Priya Sharma is on unpaid leave.*handed their work over to you/);
    await asUser(PRIYA);

    // a rejection by the reporting person ends the request
    const later = isoDay(addDays(mon, 21));
    const r2 = await leaveRequestService.apply({ startDate: later, endDate: later, reason: 'Exam', reportingId: SNEHA_ID, handoverId: 5, leaveType: 'UNPAID' });
    await asUser(SNEHA);
    expect(await leaveRequestService.reject(r2.id, 'Busy')).toMatchObject({ status: 'REJECTED', reportingStatus: 'REJECTED' });
    await asUser(RAHUL);
    await expect(leaveRequestService.approve(r2.id)).rejects.toThrow('already decided');
  });

  it('paid leave needs the joining date and 6 months; only what is earned by today; a weekly off is one day a week', async () => {
    const SNEHA_ID = 4;
    await asUser(ADMIN);
    await leaveRequestService.changeApprover(3);
    const wed = addDays(await monday(), 2);
    const ask = (extra) => leaveRequestService.apply({ reason: 'Test', reportingId: SNEHA_ID, handoverId: 5, ...extra });
    const todayIso = isoDay(new Date());
    const monthsAgo = (n) => { const d = new Date(); d.setMonth(d.getMonth() - n); return isoDay(d); };

    await asUser(PRIYA);
    await expect(ask({ startDate: isoDay(wed), endDate: isoDay(wed) })).rejects.toThrow('type of leave');
    await expect(ask({ startDate: isoDay(wed), endDate: isoDay(wed), leaveType: 'PAID' })).rejects.toThrow('joining date');
    await expect(leaveRequestService.setJoiningDate(2, monthsAgo(8))).rejects.toMatchObject({ status: 403 });
    await asUser(RAHUL);   // the leave approver can save it
    expect((await leaveRequestService.setJoiningDate(2, monthsAgo(1))).joiningDate).toBe(monthsAgo(1));
    await asUser(PRIYA);

    await asUser(ADMIN);
    await expect(leaveRequestService.setJoiningDate(2, isoDay(addDays(new Date(), 1)))).rejects.toThrow('future');
    expect(await leaveRequestService.setJoiningDate(2, monthsAgo(2))).toMatchObject({ earned: 0, balance: 0 });
    await asUser(PRIYA);
    await expect(ask({ startDate: isoDay(wed), endDate: isoDay(wed), leaveType: 'PAID' })).rejects.toThrow('6 months');

    await asUser(ADMIN);
    await leaveRequestService.setJoiningDate(2, monthsAgo(8));
    await asUser(PRIYA);
    expect(await leaveRequestService.balance()).toMatchObject({ earned: 3, used: 0, balance: 3 });
    const later = addDays(wed, 28);
    const paid = await ask({ startDate: isoDay(later), endDate: isoDay(addDays(later, 1)), leaveType: 'PAID' });
    expect(paid.leaveType).toBe('PAID');
    expect((await leaveRequestService.balance()).balance).toBe(1);
    await expect(ask({ startDate: isoDay(addDays(later, 7)), endDate: isoDay(addDays(later, 8)), leaveType: 'PAID' })).rejects.toThrow('1 day of paid leave');
    // half day: one day, counts 0.5
    const halfDay = isoDay(addDays(later, 14));
    await expect(ask({ startDate: halfDay, endDate: isoDay(addDays(later, 15)), leaveType: 'PAID', halfDay: 'FIRST' })).rejects.toThrow('one day');
    await expect(ask({ startDate: halfDay, endDate: halfDay, leaveType: 'WEEKLY_OFF', halfDay: 'FIRST' })).rejects.toThrow('full day');
    expect(await ask({ startDate: halfDay, endDate: halfDay, leaveType: 'PAID', halfDay: 'FIRST' })).toMatchObject({ days: 0.5, halfDay: 'FIRST' });
    expect((await leaveRequestService.balance()).balance).toBe(0.5);

    await expect(ask({ startDate: isoDay(wed), endDate: isoDay(addDays(wed, 1)), leaveType: 'WEEKLY_OFF' })).rejects.toThrow('one day');
    const off = await ask({ startDate: isoDay(wed), endDate: isoDay(wed), leaveType: 'WEEKLY_OFF' });
    expect(off.workingSunday).toBe(isoDay(addDays(wed, 4)));
    await expect(ask({ startDate: isoDay(addDays(wed, 1)), endDate: isoDay(addDays(wed, 1)), leaveType: 'WEEKLY_OFF' })).rejects.toThrow('one a week');
    await expect(leaveRequestService.dashboard()).rejects.toMatchObject({ status: 403 });

    await asUser(RAHUL);   // the approver sees the dashboard
    const row = (await leaveRequestService.dashboard()).find((x) => x.employee.id === 2);
    expect(row).toMatchObject({ joiningDate: monthsAgo(8), earned: 3, used: 2.5, balance: 0.5, waiting: 3 });
    expect(todayIso >= row.paidFrom).toBe(true);
  });
});
