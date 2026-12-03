/**
 * Rows copied from the Excel policy sheet and pasted as text (cells split by tabs).
 * Column order, as in the sheet: Sr.No, Policy Name, Policy Id, Policy Branch, Start Date, End Date,
 * 1 year Amount, People, Sum Insured, Policy Holder Company Name, Policy Holder Name, Status.
 * The Sr.No column may be left out; a header row is skipped.
 */
export const POLICY_FIELDS = [
  'policyName', 'policyNumber', 'branch', 'startDate', 'endDate',
  'annualAmount', 'peopleCount', 'sumInsured', 'holderCompany', 'holderName', 'status',
];

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');

function validDay(y, m, d) {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** "01-04-2025", "1/4/25", "01.04.2025", "1-Apr-2025", "01 April 2025", "2025-04-01" → "2025-04-01". Day comes first. */
export function parseSheetDate(text) {
  const s = String(text || '').trim();
  if (!s) return { value: '' };
  let y; let m; let d;
  let match = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) [, y, m, d] = match.map(Number);
  else if ((match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/))) [, d, m, y] = match.map(Number);
  else if ((match = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3,9})[-/., ]+(\d{2}|\d{4})$/))) {
    d = Number(match[1]); m = MONTHS[match[2].toLowerCase().slice(0, 3)]; y = Number(match[3]);
  }
  if (!y || !m || !d) return { error: `“${s}” is not a date` };
  if (y < 100) y += 2000;
  if (!validDay(y, m, d)) return { error: `“${s}” is not a date` };
  return { value: `${y}-${pad(m)}-${pad(d)}` };
}

/** "₹ 1,25,000.50" / "Rs. 25000" / "25000/-" → 125000.5; empty → null. */
export function parseSheetNumber(text) {
  const s = String(text || '').replace(/₹|rs\.?|inr|\/-|,|\s/gi, '');
  if (!s || s === '-') return { value: null };
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return { error: `“${String(text).trim()}” is not an amount` };
  return { value: n };
}

const isHeader = (cells) => cells.some((c) => /policy\s*name/i.test(c));

/** → { rows: [policy...], errors: ["Line 2: ...", ...] } */
export function parsePolicyRows(text) {
  const rows = [];
  const errors = [];
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  lines.forEach((line, index) => {
    let cells = line.split('\t').map((c) => c.trim());
    if (isHeader(cells)) return;
    while (cells.length && cells[cells.length - 1] === '') cells.pop();
    if (!cells.length) return;
    // the Sr.No column (a plain number first) is not stored
    if (cells.length > POLICY_FIELDS.length || /^\d+\.?$/.test(cells[0])) cells = cells.slice(1);
    const raw = Object.fromEntries(POLICY_FIELDS.map((f, i) => [f, cells[i] || '']));
    const problems = [];
    if (!raw.policyName) problems.push('no policy name');
    const start = parseSheetDate(raw.startDate);
    const end = parseSheetDate(raw.endDate);
    const amount = parseSheetNumber(raw.annualAmount);
    const people = parseSheetNumber(raw.peopleCount);
    const sum = parseSheetNumber(raw.sumInsured);
    [start, end, amount, people, sum].forEach((r) => r.error && problems.push(r.error));
    if (people.value != null && !Number.isInteger(people.value)) problems.push(`people “${raw.peopleCount}” is not a whole number`);
    if (start.value && end.value && end.value < start.value) problems.push('end date is before start date');
    if (problems.length) { errors.push(`Line ${index + 1}: ${problems.join(', ')}`); return; }
    rows.push({
      ...raw,
      startDate: start.value, endDate: end.value,
      annualAmount: amount.value, peopleCount: people.value, sumInsured: sum.value,
    });
  });
  return { rows, errors };
}
