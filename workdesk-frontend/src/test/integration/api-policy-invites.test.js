import { describe, expect, it } from 'vitest';
import { myPolicyService, notificationService, policyService } from '@/services/index.js';
import { tokenStore } from '@/services/http.js';
import { ADMIN, AMIT, signIn } from '../helpers.js';

const asUser = async (email) => { tokenStore.clear(); return signIn(email); };
const pdf = btoa('%PDF-1.4 id');
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

describe('policy eligibility sent inside Work Desk', () => {
  it('admin sends → employee fills under My policies → Requests → admin accepts → it shows in their My policies', async () => {
    await asUser(ADMIN);
    const policy = await policyService.create({ policyName: 'GPA 2027', endDate: inDays(300) });
    await policyService.saveCriteria(policy.id, [{ text: 'Permanent employee', needsDocument: false }, { text: 'ID proof', needsDocument: true }]);
    await expect(policyService.sendInvites(policy.id, [5], inDays(-1))).rejects.toThrow('past');
    expect(await policyService.sendInvites(policy.id, [5, 5], inDays(7))).toHaveLength(1);     // Amit, once
    expect(await policyService.sendInvites(policy.id, [5], inDays(7))).toHaveLength(0);        // already waiting

    await asUser(AMIT);
    expect((await notificationService.list()).some((n) => n.type === 'POLICY_REQUEST' && n.message.includes('GPA 2027'))).toBe(true);
    const [inv] = await myPolicyService.requests();
    expect(inv).toMatchObject({ policyName: 'GPA 2027', status: 'PENDING', dueDate: inDays(7), overdue: false });
    expect(inv.criteria).toHaveLength(2);
    await expect(myPolicyService.answerRequest(inv.id, { confirmed: [true, true], documents: [] })).rejects.toThrow('Attach the PDF');
    await myPolicyService.answerRequest(inv.id, { confirmed: [true, true], documents: [{ criterionIndex: 1, fileName: 'id.pdf', data: pdf }] });
    await expect(myPolicyService.answerRequest(inv.id, { confirmed: [true, true] })).rejects.toThrow('already sent');
    expect(await myPolicyService.list()).toEqual([]);   // not a member yet

    await asUser(ADMIN);
    const [req] = await policyService.requests(policy.id);
    expect(req.fromEmployee).toBe('Amit Deshmukh (EMP-104)');
    expect(req.phone).toBe('9800000005');   // from the profile
    expect((await policyService.invites(policy.id))[0].status).toBe('SUBMITTED');
    const member = await policyService.acceptRequest(policy.id, req.id);
    expect(member.fields['Employee code']).toBe('EMP-104');

    await asUser(AMIT);
    expect((await myPolicyService.list()).map((p) => p.policyName)).toContain('GPA 2027');
    expect((await notificationService.list())[0].message).toContain('You were added');

    // take back one nobody answered
    await asUser(ADMIN);
    const [other] = await policyService.sendInvites(policy.id, [3]);
    expect((await policyService.cancelInvite(policy.id, other.id)).status).toBe('CANCELLED');
  });
});
