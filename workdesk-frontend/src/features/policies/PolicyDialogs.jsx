import { useMemo, useState } from 'react';
import { policyService } from '@/services/index.js';
import Modal from '@/components/ui/Modal.jsx';
import { parsePolicyRows } from './policyImport.js';

const STATUSES = ['Active', 'Expired', 'Renewed', 'Cancelled'];

const EMPTY = {
  policyName: '', policyNumber: '', branch: '', startDate: '', endDate: '',
  annualAmount: '', peopleCount: '', sumInsured: '', holderCompany: '', holderName: '', status: 'Active',
  reminderEmails: '',
  eligibilityNote: '', benefits: '', whenToUse: '',
};

/** Add a policy, or edit one (policy given). */
export function PolicyForm({ policy, onClose, onSaved }) {
  const [form, setForm] = useState(policy
    ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, k === 'reminderEmails' ? (policy.reminderEmails || []).join(', ') : (policy[k] ?? '')]))
    : EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const num = (v) => (v === '' || v == null ? null : Number(v));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.startDate && form.endDate && form.endDate < form.startDate) { setError('The end date must be on or after the start date'); return; }
    setBusy(true);
    const body = { ...form, annualAmount: num(form.annualAmount), peopleCount: num(form.peopleCount), sumInsured: num(form.sumInsured) };
    try {
      onSaved(policy ? await policyService.update(policy.id, body) : await policyService.create(body));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={policy ? 'Edit policy' : 'Add a policy'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="grid-2">
          <label>Policy name<input value={form.policyName} onChange={set('policyName')} required autoFocus placeholder="e.g. Group Health Insurance" /></label>
          <label>Policy Id<input value={form.policyNumber} onChange={set('policyNumber')} /></label>
        </div>
        <div className="grid-2">
          <label>Policy branch<input value={form.branch} onChange={set('branch')} /></label>
          <label>Status
            <input value={form.status} onChange={set('status')} list="policy-statuses" />
            <datalist id="policy-statuses">{STATUSES.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
        </div>
        <div className="grid-2">
          <label>Start date<input type="date" value={form.startDate} onChange={set('startDate')} /></label>
          <label>End date<input type="date" value={form.endDate} onChange={set('endDate')} min={form.startDate || undefined} /></label>
        </div>
        <div className="grid-3">
          <label>1 year amount (₹)<input type="number" min="0" step="0.01" value={form.annualAmount} onChange={set('annualAmount')} /></label>
          <label>People<input type="number" min="0" step="1" value={form.peopleCount} onChange={set('peopleCount')} /></label>
          <label>Sum insured (₹)<input type="number" min="0" step="0.01" value={form.sumInsured} onChange={set('sumInsured')} /></label>
        </div>
        <div className="grid-2">
          <label>Policy holder company name<input value={form.holderCompany} onChange={set('holderCompany')} /></label>
          <label>Policy holder name<input value={form.holderName} onChange={set('holderName')} /></label>
        </div>
        <label>Reminder emails for this policy
          <input value={form.reminderEmails} onChange={set('reminderEmails')} placeholder="Optional, e.g. agent@insurer.com, owner@company.com" />
        </label>
        <p className="hint">They get this policy’s reminder emails, along with the people in Reminder settings.</p>
        <fieldset className="employee-view-fields">
          <legend>What employees see (My policies)</legend>
          <label>Eligibility (one line)
            <input value={form.eligibilityNote} onChange={set('eligibilityNote')} maxLength={300}
              placeholder="e.g. Applicable after 3 months of joining" />
          </label>
          <label>Benefits (one per line)
            <textarea rows={4} value={form.benefits} onChange={set('benefits')} maxLength={4000}
              placeholder={'Cashless treatment at network hospitals\nHospital bills up to Rs. 5,00,000 a year'} />
          </label>
          <label>When to use this policy (one per line)
            <textarea rows={3} value={form.whenToUse} onChange={set('whenToUse')} maxLength={4000}
              placeholder="Planned surgery or hospital admission of 24 hours or more" />
          </label>
          <p className="hint">Employees see this policy only if they are on its member list with their name (as in Work Desk; capitals and spaces do not matter).</p>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : policy ? 'Save changes' : 'Add policy'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Paste rows copied from the Excel policy sheet. */
export function PolicyImportDialog({ onClose, onSaved }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { rows, errors } = useMemo(() => parsePolicyRows(text), [text]);
  const plural = (n) => `polic${n === 1 ? 'y' : 'ies'}`;

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      onSaved(await policyService.importMany(rows));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Add policies from Excel" onClose={onClose}>
      <div className="form">
        <p className="hint">
          In Excel, select the policy rows (with or without the heading row and Sr.No) and copy them, then paste here.
          Columns in order: Sr.No, Policy Name, Policy Id, Policy Branch, Start Date, End Date, 1 year Amount, People,
          Sum Insured, Policy Holder Company Name, Policy Holder Name, Status. Dates are read day first (31-03-2026).
        </p>
        <label>Rows from Excel
          <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} autoFocus
            placeholder="Paste here (Ctrl+V)" style={{ fontFamily: 'monospace', whiteSpace: 'pre' }} />
        </label>
        {text.trim() && (
          <p className={errors.length ? 'error' : 'muted'} role="status">
            {rows.length} {plural(rows.length)} ready{errors.length ? `, ${errors.length} line${errors.length === 1 ? '' : 's'} to fix:` : '.'}
          </p>
        )}
        {errors.length > 0 && <ul className="error small">{errors.slice(0, 10).map((e) => <li key={e}>{e}</li>)}</ul>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={busy || !rows.length || errors.length > 0} onClick={submit}>
            {busy ? 'Adding…' : `Add ${rows.length || ''} ${plural(rows.length)}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
