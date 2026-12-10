import { describe, expect, it } from 'vitest';
import { myPolicyService, policyService } from '@/services/index.js';
import { tokenStore } from '@/services/http.js';
import { ADMIN, PRIYA, RAHUL, signIn } from '../helpers.js';

const asUser = async (email) => { tokenStore.clear(); return signIn(email); };

describe('my policies (employees)', () => {
  it('shows a policy only to members whose name matches (the employee code is not checked), with the employee view only', async () => {
    await asUser(PRIYA);   // Priya Sharma, EMP-101, is on the sample group health policy
    const [mine] = await myPolicyService.list();
    expect(mine).toMatchObject({ policyName: 'Group Health Insurance (sample)', eligibilityNote: expect.stringContaining('3 months') });
    expect(mine.benefits.length).toBeGreaterThan(2);
    expect(mine.whenToUse.length).toBeGreaterThan(2);
    expect(mine.claimSteps.length).toBeGreaterThan(2);
    expect(mine).not.toHaveProperty('sumInsured');
    expect((await myPolicyService.get(mine.id)).policyName).toBe('Group Health Insurance (sample)');
    await expect(policyService.get(mine.id)).rejects.toMatchObject({ status: 403 });   // not the admin page

    await asUser(RAHUL);   // not a member
    expect(await myPolicyService.list()).toEqual([]);
    await expect(myPolicyService.get(mine.id)).rejects.toMatchObject({ status: 404 });

    // a different name does not count; the name (capitals / spaces ignored) does, whatever the code says
    await asUser(ADMIN);
    const fire = (await policyService.list()).find((p) => p.policyName.startsWith('Fire & Burglary'));
    await policyService.saveMemberColumns(fire.id, [{ name: 'Emp Code', was: null }]);
    await policyService.addMember(fire.id, { fullName: 'Rahul Pat', fields: { 'Emp Code': 'EMP-102' } });
    await asUser(RAHUL);
    expect(await myPolicyService.list()).toEqual([]);
    await asUser(ADMIN);
    await policyService.addMember(fire.id, { fullName: ' rahul  PATIL', fields: { 'Emp Code': 'EMP-999' } });
    await asUser(RAHUL);
    expect((await myPolicyService.list()).map((p) => p.policyName)).toEqual(['Fire & Burglary Insurance (demo)']);

    // admins fill in what employees see
    await asUser(ADMIN);
    await policyService.update(fire.id, { ...fire, eligibilityNote: 'All staff from day one', benefits: 'Stock covered\nBuilding covered', whenToUse: 'Fire or theft at the office' });
    await asUser(RAHUL);
    expect(await myPolicyService.get(fire.id)).toMatchObject({ eligibilityNote: 'All staff from day one', benefits: ['Stock covered', 'Building covered'] });
  });
});
