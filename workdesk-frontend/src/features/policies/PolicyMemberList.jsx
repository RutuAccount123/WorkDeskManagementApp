import { useEffect, useMemo, useState } from 'react';
import { policyService } from '@/services/index.js';
import { fmtDateTime } from '@/utils/format.js';
import { readSpreadsheet } from '@/utils/spreadsheet.js';
import Modal from '@/components/ui/Modal.jsx';

const MAX_IMPORT = 2000;
const MAX_COLUMNS = 30;   // same as the server
/** Same rule as the server: the column that holds the employee code. */
export const EMP_CODE_COLUMN = /^(emp(loyee)?\.?\s*(code|id|no\.?|number))$/i;
const NAME_HEADING = /^(full\s*name|name|member'?s?\s*name|employee'?s?\s*name|name\s*of\s*(the\s*)?(member|employee|insured|person))$/i;
const SR_NO_HEADING = /^(sr\.?\s*no\.?|s\.?\s*no\.?|serial(\s*no\.?)?|#|no\.?)$/i;

/**
 * Rows read from Excel (first row = headings) → what to import.
 * The Name column is found by its heading; Sr.No columns are skipped; other headings are matched to the
 * policy's columns (ignoring capitals); headings the policy does not have yet are `newColumns`.
 * → { members: [{ fullName, fields }], newColumns, matched: [{ heading, column }], errors, nameMissing }
 */
export function planImport(rows, columns) {
  const out = { members: [], newColumns: [], matched: [], errors: [], nameMissing: false };
  const [head = [], ...body] = rows;
  const headings = head.map((h) => String(h || '').trim().replace(/\s+/g, ' '));
  const nameAt = headings.findIndex((h) => NAME_HEADING.test(h));
  if (nameAt < 0) { out.nameMissing = true; return out; }
  const map = [];   // index -> column name
  headings.forEach((h, i) => {
    if (i === nameAt || !h || SR_NO_HEADING.test(h)) return;
    const existing = columns.find((c) => c.toLowerCase() === h.toLowerCase());
    const column = existing || out.newColumns.find((c) => c.toLowerCase() === h.toLowerCase()) || h.slice(0, 60);
    if (!existing && !out.newColumns.includes(column)) out.newColumns.push(column);
    map[i] = column;
    out.matched.push({ heading: h, column, isNew: !existing });
  });
  body.forEach((r, n) => {
    if (!r.some((c) => String(c || '').trim())) return;   // empty row
    const fullName = String(r[nameAt] || '').trim();
    if (!fullName) { out.errors.push(`Row ${n + 2}: no name`); return; }
    if (fullName.length > 160) { out.errors.push(`Row ${n + 2}: name is longer than 160 characters`); return; }
    const fields = {};
    map.forEach((column, i) => {
      const v = String(r[i] ?? '').trim();
      if (v) fields[column] = v.slice(0, 500);
    });
    out.members.push({ fullName, fields });
  });
  if (out.members.length > MAX_IMPORT) out.errors.push(`At most ${MAX_IMPORT} members at a time: split the sheet.`);
  return out;
}

/**
 * The policy's member columns after an import: taken from the file, in the file's order. A column the policy
 * had that is not in the file is kept only when some member has a value in it (so no data is lost); empty
 * ones (like the starting Phone / Note) are dropped.
 * → { columns: [{ name, was }], added: [...], removed: [...], changed }
 */
export function planColumns(plan, columns, members = []) {
  const fromFile = [...new Set(plan.matched.map((m) => m.column))];
  const used = (c) => members.some((m) => String(m.fields?.[c] ?? '').trim());
  const kept = columns.filter((c) => !fromFile.includes(c) && used(c));
  const removed = columns.filter((c) => !fromFile.includes(c) && !used(c));
  const final = [...fromFile, ...kept];
  return {
    columns: final.map((c) => ({ name: c, was: columns.includes(c) ? c : null })),
    added: fromFile.filter((c) => !columns.includes(c)),
    removed,
    changed: final.length !== columns.length || final.some((c, i) => c !== columns[i]),
  };
}

/** The people covered by a policy, with the policy's own columns: add, edit, import from Excel, remove. */
export function PolicyMemberList({ policy, onPolicyChanged, onChanged }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(null);   // {} = new member
  const [importing, setImporting] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const columns = policy.memberColumns || [];

  const load = () => policyService.members(policy.id).then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [policy.id]);
  const done = (text) => { setMessage(text); load(); onChanged?.(); };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list || []).filter((m) => !q || [m.fullName, ...Object.values(m.fields || {})].join(' ').toLowerCase().includes(q));
  }, [list, query]);

  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.fullName} from this policy?`)) return;
    setError(''); setMessage('');
    try { await policyService.removeMember(policy.id, m.id); done(`${m.fullName} removed.`); } catch (e) { setError(e.message); }
  };

  return (
    <section>
      <div className="row policy-tab-head">
        <input type="search" placeholder="Search members" aria-label="Search members" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="row">
          <button type="button" className="btn ghost" onClick={() => setColumnsOpen(true)}>Columns</button>
          <button type="button" className="btn ghost" onClick={() => setImporting(true)}>Import Excel</button>
          <button type="button" className="btn primary" onClick={() => setEditing({})}>Add a member</button>
        </span>
      </div>
      {!columns.some((c) => EMP_CODE_COLUMN.test(c.trim())) && (
        <p className="hint">Add an <b>Employee code</b> column (Columns) and fill it in: employees see this policy in <b>My policies</b> only when their name and employee code are on this list.</p>
      )}
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {list === null ? <p className="muted">Loading…</p> : list.length === 0 ? (
        <p className="empty">No members yet. Accept a request, add one, or import them from an Excel file.</p>
      ) : (
        <>
          <p className="muted small">{shown.length === list.length ? `${list.length} member${list.length === 1 ? '' : 's'}` : `${shown.length} of ${list.length} shown`}</p>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Sr.No</th><th>Name</th>
                  {columns.map((c) => <th key={c}>{c}</th>)}
                  <th>Added</th><th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m, i) => (
                  <tr key={m.id}>
                    <td>{i + 1}</td>
                    <td><strong>{m.fullName}</strong>{m.joinRequestId && <small className="block muted">from share link</small>}</td>
                    {columns.map((c) => <td key={c}>{m.fields?.[c] || '—'}</td>)}
                    <td><small>{fmtDateTime(m.addedAt)}{m.addedBy && ` by ${m.addedBy}`}</small></td>
                    <td className="row-actions">
                      <button type="button" className="link-btn" onClick={() => setEditing(m)}>Edit</button>
                      <button type="button" className="link-btn danger" onClick={() => remove(m)}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {editing && (
        <MemberForm policyId={policy.id} columns={columns} member={editing.id ? editing : null} onClose={() => setEditing(null)}
          onSaved={(m, isNew) => { setEditing(null); done(`${m.fullName} ${isNew ? 'added' : 'saved'}.`); }} />
      )}
      {columnsOpen && (
        <ColumnsDialog policy={policy} onClose={() => setColumnsOpen(false)}
          onSaved={(p) => { setColumnsOpen(false); onPolicyChanged(p); done('Columns saved.'); }} />
      )}
      {importing && (
        <ImportDialog policy={policy} members={list || []} onClose={() => setImporting(false)}
          onSaved={(p, added) => { setImporting(false); if (p) onPolicyChanged(p); done(`Imported ${added} member${added === 1 ? '' : 's'}.`); }} />
      )}
    </section>
  );
}

function MemberForm({ policyId, columns, member, onClose, onSaved }) {
  const [fullName, setFullName] = useState(member?.fullName || '');
  const [fields, setFields] = useState(() => Object.fromEntries(columns.map((c) => [c, member?.fields?.[c] || ''])));
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const body = { fullName, fields };
    try {
      onSaved(member ? await policyService.updateMember(policyId, member.id, body) : await policyService.addMember(policyId, body), !member);
    } catch (err) { setError(err.message); }
  };
  return (
    <Modal title={member ? `Edit ${member.fullName}` : 'Add a member'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>Name<input value={fullName} onChange={(e) => setFullName(e.target.value)} required autoFocus maxLength={160} /></label>
        <div className="grid-2">
          {columns.map((c) => (
            <label key={c}>{c}<input value={fields[c]} maxLength={500} onChange={(e) => setFields((f) => ({ ...f, [c]: e.target.value }))} /></label>
          ))}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary">{member ? 'Save' : 'Add member'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Add, rename, reorder and delete the member columns (Name always stays). */
function ColumnsDialog({ policy, onClose, onSaved }) {
  const [rows, setRows] = useState((policy.memberColumns || []).map((c) => ({ name: c, was: c })));
  const [error, setError] = useState('');
  const set = (i, name) => setRows((r) => r.map((x, n) => (n === i ? { ...x, name } : x)));
  const move = (i, by) => setRows((r) => {
    const j = i + by;
    if (j < 0 || j >= r.length) return r;
    const next = [...r];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const save = async () => {
    setError('');
    try { onSaved(await policyService.saveMemberColumns(policy.id, rows.filter((r) => r.name.trim() || r.was))); } catch (e) { setError(e.message); }
  };
  return (
    <Modal title="Member columns" onClose={onClose}>
      <div className="form">
        <p className="hint">Name is always the first column. Renaming a column keeps its values. Deleting one hides its values; they come back if you add a column with the same name again.</p>
        <ol className="criteria-list">
          <li><input value="Name" disabled aria-label="Column Name (always there)" /></li>
          {rows.map((r, i) => (
            <li key={i}>
              <input value={r.name} onChange={(e) => set(i, e.target.value)} maxLength={60} placeholder="Column name, e.g. Date of birth"
                aria-label={`Column ${i + 2}`} />
              <span className="criteria-actions">
                <button type="button" className="link-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                <button type="button" className="link-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down">↓</button>
                <button type="button" className="link-btn danger" onClick={() => setRows((x) => x.filter((_, n) => n !== i))}>Delete</button>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className="btn ghost small" onClick={() => setRows((r) => [...r, { name: '', was: null }])}>+ Add a column</button>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" onClick={save}>Save columns</button>
        </div>
      </div>
    </Modal>
  );
}

/** Import members from an Excel (.xlsx) or CSV file, or rows pasted from Excel. The first row must be the headings. */
function ImportDialog({ policy, members: current, onClose, onSaved }) {
  const [rows, setRows] = useState(null);
  const [source, setSource] = useState('');
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const columns = policy.memberColumns || [];
  const plan = useMemo(() => (rows ? planImport(rows, columns) : null), [rows, columns]);

  const pickFile = async (file) => {
    if (!file) return;
    setError(''); setRows(null); setBusy(true);
    try { setRows(await readSpreadsheet(file)); setSource(file.name); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const usePaste = () => {
    setError('');
    setRows(paste.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('\t').map((c) => c.trim())));
    setSource('pasted rows');
  };

  const members = plan ? plan.members : [];
  const cols = plan && !plan.nameMissing ? planColumns(plan, columns, current) : null;
  const tooManyColumns = cols && cols.columns.length > MAX_COLUMNS;
  const ready = plan && !plan.nameMissing && members.length > 0 && plan.errors.length === 0 && !tooManyColumns;

  const submit = async () => {
    setError(''); setBusy(true);
    try {
      // the columns follow the file: nothing to add or remove by hand
      const saved = cols.changed ? await policyService.saveMemberColumns(policy.id, cols.columns) : null;
      const added = await policyService.importMembers(policy.id, members);
      onSaved(saved, added.length);
    } catch (e) { setError(e.message); setBusy(false); }
  };

  const previewColumns = plan ? [...new Set(plan.matched.map((m) => m.column))] : [];
  return (
    <Modal title="Import members from Excel" onClose={onClose}>
      <div className="form">
        {!rows ? (
          <>
            <p className="hint">The first row of the sheet must be the headings, with a <b>Name</b> column (e.g. “Name”, “Full name”, “Employee name”).
              The other headings become the member columns automatically, in the same order. Sr.No is skipped.</p>
            <label className="import-drop">
              <span><b>Choose an Excel file</b> (.xlsx) or CSV</span>
              <input type="file" accept=".xlsx,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                disabled={busy} onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <details>
              <summary>Or paste rows copied from Excel</summary>
              <textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste here (Ctrl+V), headings first"
                style={{ fontFamily: 'monospace', whiteSpace: 'pre', width: '100%' }} />
              <button type="button" className="btn ghost small" disabled={!paste.trim()} onClick={usePaste}>Use these rows</button>
            </details>
            {busy && <p className="muted">Reading the file…</p>}
          </>
        ) : (
          <>
            <p className="muted small">From {source}: {rows.length - 1} row{rows.length === 2 ? '' : 's'} under the headings. <button type="button" className="link-btn" onClick={() => setRows(null)}>Choose another file</button></p>
            {plan.nameMissing ? (
              <p className="error">No Name column found. Make sure the first row has the headings and one of them is “Name”.</p>
            ) : (
              <>
                <div className="import-columns">
                  <p className="small"><b>Columns from the file:</b> Name{previewColumns.length ? `, ${previewColumns.join(', ')}` : ''}</p>
                  {cols.added.length > 0 && <p className="muted small">New columns added: {cols.added.join(', ')}</p>}
                  {cols.removed.length > 0 && <p className="muted small">Empty columns removed: {cols.removed.join(', ')}</p>}
                  {tooManyColumns && <p className="error small">At most {MAX_COLUMNS} columns: remove some columns from the sheet.</p>}
                  {cols.columns.length > previewColumns.length && (
                    <p className="muted small">Kept (they hold data): {cols.columns.slice(previewColumns.length).map((c) => c.name).join(', ')}</p>
                  )}
                </div>
                {members.length > 0 && (
                  <div className="table-wrap">
                    <table className="table">
                      <thead><tr><th>Name</th>{previewColumns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                      <tbody>
                        {members.slice(0, 5).map((m, i) => (
                          <tr key={i}><td>{m.fullName}</td>{previewColumns.map((c) => <td key={c}>{m.fields[c] || '—'}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className={plan.errors.length ? 'error' : 'muted'} role="status">
                  {members.length} member{members.length === 1 ? '' : 's'} ready{members.length > 5 ? ' (first 5 shown)' : ''}
                  {plan.errors.length ? `, ${plan.errors.length} problem${plan.errors.length === 1 ? '' : 's'} to fix in the sheet:` : '.'}
                </p>
                {plan.errors.length > 0 && <ul className="error small">{plan.errors.slice(0, 10).map((e) => <li key={e}>{e}</li>)}</ul>}
              </>
            )}
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={busy || !ready} onClick={submit}>
            {busy && rows ? 'Importing…' : `Import ${members.length || ''} member${members.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
