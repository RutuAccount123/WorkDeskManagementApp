import { describe, expect, it } from 'vitest';
import { parsePolicyRows, parseSheetDate, parseSheetNumber } from './policyImport.js';

describe('policy rows pasted from Excel', () => {
  it('reads the sheet columns, skipping the header and Sr.No', () => {
    const text = [
      'Sr.No\tPolicy Name\tPolicy Id\tPolicy Branch\tStart Date\tEnd Date\t1 year Amount\tPepole\tSum Insured\tPolicy Holder  Company Name\tPolicy Holder Name\tStatus',
      '1\tGroup Health\tGH-2201\tPune\t01-04-2025\t31-03-2026\t₹1,25,000\t25\t50,00,000\tDecent Decor Pvt Ltd\tRahul Shah\tActive',
    ].join('\n');
    const { rows, errors } = parsePolicyRows(text);
    expect(errors).toEqual([]);
    expect(rows).toEqual([{
      policyName: 'Group Health', policyNumber: 'GH-2201', branch: 'Pune', startDate: '2025-04-01', endDate: '2026-03-31',
      annualAmount: 125000, peopleCount: 25, sumInsured: 5000000, holderCompany: 'Decent Decor Pvt Ltd',
      holderName: 'Rahul Shah', status: 'Active',
    }]);
  });

  it('works without the Sr.No column and with empty cells', () => {
    const { rows, errors } = parsePolicyRows('Fire Insurance\tFI-9\t\t\t\t\t\t\t\t\t');
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ policyName: 'Fire Insurance', policyNumber: 'FI-9', startDate: '', annualAmount: null });
  });

  it('reports bad rows by line', () => {
    const { rows, errors } = parsePolicyRows('1\tVehicle\tV1\tMumbai\t31-02-2025\t01-01-2025\tabc');
    expect(rows).toEqual([]);
    expect(errors[0]).toMatch(/^Line 1: .*not a date.*not an amount/);
  });

  it('understands common date and amount formats', () => {
    expect(parseSheetDate('1-Apr-2025').value).toBe('2025-04-01');
    expect(parseSheetDate('05/09/25').value).toBe('2025-09-05');
    expect(parseSheetDate('2025-04-01').value).toBe('2025-04-01');
    expect(parseSheetDate('15 Sept 2025').value).toBe('2025-09-15');
    expect(parseSheetNumber('Rs. 25000/-').value).toBe(25000);
    expect(parseSheetNumber('').value).toBe(null);
  });
});
