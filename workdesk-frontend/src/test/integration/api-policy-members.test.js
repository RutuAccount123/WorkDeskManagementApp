import { describe, expect, it } from 'vitest';
import { policyService, publicPolicyService } from '@/services/index.js';
import { tokenStore } from '@/services/http.js';
import { planColumns, planImport } from '@/features/policies/PolicyMemberList.jsx';
import { claimGuidePdf } from '@/features/policies/ClaimGuide.jsx';
import { ADMIN, PRIYA, signIn } from '../helpers.js';

const asUser = async (email) => { tokenStore.clear(); return signIn(email); };
const pdf = btoa('%PDF-1.4 test');

describe('policy eligibility, share link, requests and members', () => {
  it('a person sends the checklist and PDFs by link; the admin adds them as a member', async () => {
    await asUser(ADMIN);
    const policy = await policyService.create({ policyName: 'Group Health 2027' });
    const saved = await policyService.saveCriteria(policy.id, [
      { text: 'Permanent employee', needsDocument: false },
      { text: 'Age proof', needsDocument: true },
      { text: '  ', needsDocument: false },
    ]);
    expect(saved.criteria).toHaveLength(2);
    const { joinToken } = await policyService.newShareLink(policy.id);
    expect(joinToken).toBeTruthy();

    tokenStore.clear();   // the person is not signed in
    const open = await publicPolicyService.get(joinToken);
    expect(open).toEqual({ policyName: 'Group Health 2027', criteria: saved.criteria });
    const base = { fullName: 'Ravi Patil', phone: '+91 98765 43210', confirmed: [true, true] };
    await expect(publicPolicyService.submit(joinToken, { ...base, confirmed: [true, false], documents: [] })).rejects.toThrow('confirm every point');
    await expect(publicPolicyService.submit(joinToken, { ...base, documents: [] })).rejects.toThrow('Attach the PDF for: Age proof');
    await expect(publicPolicyService.submit(joinToken, { ...base, documents: [{ criterionIndex: 1, fileName: 'a.txt', data: btoa('hello') }] }))
      .rejects.toThrow('not a PDF');
    await publicPolicyService.submit(joinToken, { ...base, documents: [{ criterionIndex: 1, fileName: 'age.pdf', data: pdf }] });

    await asUser(ADMIN);
    const [req] = await policyService.requests(policy.id);
    expect(req).toMatchObject({ fullName: 'Ravi Patil', status: 'PENDING', documents: [{ criterionIndex: 1, fileName: 'age.pdf' }] });
    expect((await policyService.document(policy.id, req.id, req.documents[0].id)).data).toBe(pdf);
    const member = await policyService.acceptRequest(policy.id, req.id);
    expect(member).toMatchObject({ fullName: 'Ravi Patil', joinRequestId: req.id });
    await expect(policyService.acceptRequest(policy.id, req.id)).rejects.toThrow('already accepted');

    expect(member.fields).toEqual({ Phone: '+91 98765 43210' });   // the phone they gave is kept
    await policyService.importMembers(policy.id, [{ fullName: 'Asha', fields: { note: 'Spouse' } }, { fullName: 'Kiran' }]);
    await expect(policyService.importMembers(policy.id, [{ fullName: 'X', fields: { 'Blood group': 'O+' } }])).rejects.toThrow('no column "Blood group"');
    expect((await policyService.members(policy.id)).map((m) => m.fullName)).toEqual(['Asha', 'Kiran', 'Ravi Patil']);

    // columns: rename Note -> Relation (values move), add Date of birth; edit a member
    const cols = await policyService.saveMemberColumns(policy.id, [
      { name: 'Phone', was: 'Phone' }, { name: 'Relation', was: 'Note' }, { name: 'Date of birth', was: null }]);
    expect(cols.memberColumns).toEqual(['Phone', 'Relation', 'Date of birth']);
    await expect(policyService.saveMemberColumns(policy.id, [{ name: 'Name', was: null }])).rejects.toThrow('Name is always a column');
    const [asha] = await policyService.members(policy.id);
    expect(asha.fields).toEqual({ Relation: 'Spouse' });
    expect((await policyService.updateMember(policy.id, asha.id, { fullName: 'Asha Rao', fields: { 'Date of birth': '12-05-1990' } })).fields)
      .toEqual({ 'Date of birth': '12-05-1990' });

    await policyService.stopSharing(policy.id);
    tokenStore.clear();
    await expect(publicPolicyService.get(joinToken)).rejects.toMatchObject({ status: 404 });

    await asUser(PRIYA);
    await expect(policyService.requests(policy.id)).rejects.toMatchObject({ status: 403 });
  });

  it('keeps a claim guide (steps, documents) and the insurer PDF, and makes the guide PDF', async () => {
    await asUser(ADMIN);
    const [sample] = await policyService.list();
    expect(sample.claimSteps.length).toBeGreaterThan(3);              // the example on the sample policy
    expect(sample.claimDocuments).toContain('Discharge summary');
    const file = claimGuidePdf(sample);
    expect(file.name).toBe('How-to-claim-Group-Health-Insurance-sample.pdf');
    expect(file.type).toBe('application/pdf');
    expect(file.size).toBeGreaterThan(1500);   // the PDF content itself is checked in simplePdf.test.js

    const p = await policyService.create({ policyName: 'Fire Insurance' });
    const saved = await policyService.saveClaimGuide(p.id, ['Inform the insurer', ' '], ['Claim form', 'FIR copy']);
    expect(saved).toMatchObject({ claimSteps: ['Inform the insurer'], claimDocuments: ['Claim form', 'FIR copy'], claimFiles: [] });
    await expect(policyService.uploadClaimFile(p.id, 'claim.docx', btoa('PK'))).rejects.toThrow('not a PDF');
    await policyService.uploadClaimFile(p.id, 'claim-form.pdf', pdf);
    const two = (await policyService.uploadClaimFile(p.id, 'guide.pdf', pdf)).claimFiles;
    expect(two.map((f) => f.fileName)).toEqual(['claim-form.pdf', 'guide.pdf']);
    expect((await policyService.claimFile(p.id, two[0].id)).data).toBe(pdf);
    expect((await policyService.removeClaimFile(p.id, two[0].id)).claimFiles).toHaveLength(1);
    await expect(policyService.claimFile(p.id, two[0].id)).rejects.toMatchObject({ status: 404 });
  });

  it('matches Excel headings to the policy columns when importing', () => {
    const rows = [
      ['Sr.No', 'Employee Name', 'phone', 'Date of Birth', 'Blood group'],
      ['1', 'Asha Shah', '98200 11111', '12-05-1990', 'O+'],
      ['2', '', '9999'],
      [],
      ['3', 'Kiran'],
    ];
    const plan = planImport(rows, ['Phone', 'Note']);
    expect(plan.nameMissing).toBe(false);
    expect(plan.newColumns).toEqual(['Date of Birth', 'Blood group']);
    expect(plan.matched.map((m) => `${m.heading}->${m.column}${m.isNew ? '*' : ''}`)).toEqual(['phone->Phone', 'Date of Birth->Date of Birth*', 'Blood group->Blood group*']);
    expect(plan.members).toEqual([
      { fullName: 'Asha Shah', fields: { Phone: '98200 11111', 'Date of Birth': '12-05-1990', 'Blood group': 'O+' } },
      { fullName: 'Kiran', fields: {} },
    ]);
    expect(plan.errors).toEqual(['Row 3: no name']);
    expect(planImport([['Phone', 'City'], ['1', 'Pune']], []).nameMissing).toBe(true);
  });

  it('takes the member columns from the file: new ones added, empty old ones removed, ones with data kept', () => {
    const plan = planImport([['Sr.No', 'Name', 'Emp Code', 'phone', 'Relation'], ['1', 'Asha Shah', 'E1', '98200', 'Self']], ['Phone', 'Note', 'City']);
    const members = [{ fullName: 'Old One', fields: { City: 'Pune' } }];   // City has data, Note is empty
    const cols = planColumns(plan, ['Phone', 'Note', 'City'], members);
    expect(cols.columns).toEqual([
      { name: 'Emp Code', was: null }, { name: 'Phone', was: 'Phone' }, { name: 'Relation', was: null }, { name: 'City', was: 'City' },
    ]);
    expect(cols.added).toEqual(['Emp Code', 'Relation']);
    expect(cols.removed).toEqual(['Note']);
    expect(cols.changed).toBe(true);
    // the same columns again: nothing to change
    expect(planColumns(planImport([['Name', 'Phone'], ['A', '1']], ['Phone']), ['Phone']).changed).toBe(false);
  });
});
