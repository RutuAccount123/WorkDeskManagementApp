/**
 * Reads the first sheet of an Excel file (.xlsx) or a .csv file into rows of text cells, in the browser,
 * without a library. An .xlsx file is a zip of XML files: the zip is read here and its parts are unpacked
 * with the browser's DecompressionStream.
 *
 * Dates (cells with a date format) come out as "31-03-2026"; numbers as plain text ("9876543210").
 * Old .xls files are not supported: save them as .xlsx (or CSV) first.
 */

/** → [['Name', 'Phone'], ['Asha', '98200 11111'], ...] (trailing empty rows dropped). */
export async function readSpreadsheet(file) {
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type === 'text/csv') return parseCsv(await readText(file));
  if (name.endsWith('.xls')) throw new Error('Old .xls files cannot be read. In Excel use File → Save As → Excel Workbook (.xlsx), then import that.');
  if (!name.endsWith('.xlsx') && !name.endsWith('.xlsm')) throw new Error('Choose an Excel file (.xlsx) or a CSV file.');
  return readXlsx(await readBytes(file));
}

function readBytes(file) {
  if (file.arrayBuffer) return file.arrayBuffer().then((b) => new Uint8Array(b));
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result));
    r.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    r.readAsArrayBuffer(file);
  });
}

function readText(file) {
  if (file.text) return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    r.readAsText(file);
  });
}

// ------------------------------------------------------------------ CSV

/** CSV text → rows. Handles quotes ("a, b"), doubled quotes, and , ; or tab as the separator. */
export function parseCsv(text) {
  const src = String(text || '').replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const sep = [',', ';', '\t'].map((s) => [s, firstLine.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return trimRows(rows.map((r) => r.map((x) => x.trim())));
}

// ------------------------------------------------------------------ zip

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

/** The files in a zip: name → { method, offset, size } (read lazily). */
function zipEntries(bytes) {
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (u32(bytes, i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('This file is not a valid Excel (.xlsx) file.');
  const count = u16(bytes, end + 10);
  let p = u32(bytes, end + 16);
  const entries = {};
  for (let n = 0; n < count; n++) {
    if (u32(bytes, p) !== 0x02014b50) throw new Error('This Excel file is damaged.');
    const method = u16(bytes, p + 10);
    const size = u32(bytes, p + 20);
    const nameLen = u16(bytes, p + 28);
    const extraLen = u16(bytes, p + 30);
    const commentLen = u16(bytes, p + 32);
    const local = u32(bytes, p + 42);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    entries[name] = { method, size, local };
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function unzip(bytes, entry) {
  const start = entry.local + 30 + u16(bytes, entry.local + 26) + u16(bytes, entry.local + 28);
  const data = bytes.subarray(start, start + entry.size);
  if (entry.method === 0) return data;
  if (entry.method !== 8) throw new Error('This Excel file uses a compression that cannot be read here.');
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open Excel files. Save the sheet as CSV and import that.');
  const stream = new Response(data).body.pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ------------------------------------------------------------------ xlsx

const xml = (text) => new DOMParser().parseFromString(text, 'application/xml');
const all = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag));
const textOf = (el) => all(el, 't').filter((t) => !t.closest || !t.closest('rPh')).map((t) => t.textContent).join('');

/** Built-in Excel number formats that are dates. */
const DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
const isDateCode = (code) => /[dmy]/i.test(String(code).replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));

/** Excel day number (1 = 1 Jan 1900) → "31-03-2026". */
export function excelDate(serial) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(serial * 86400000));
  return `${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${d.getUTCFullYear()}`;
}

/** "AB12" → 27 (0-based column). */
const colIndex = (ref) => {
  const letters = /^[A-Z]+/i.exec(ref || '')?.[0]?.toUpperCase() || 'A';
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
};

export async function readXlsx(bytes) {
  const entries = zipEntries(bytes);
  const read = async (path) => (entries[path] ? new TextDecoder().decode(await unzip(bytes, entries[path])) : null);

  // the first sheet of the workbook
  let sheetPath = 'xl/worksheets/sheet1.xml';
  const workbook = await read('xl/workbook.xml');
  const rels = await read('xl/_rels/workbook.xml.rels');
  if (workbook && rels) {
    const first = all(xml(workbook), 'sheet')[0];
    const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    const rel = all(xml(rels), 'Relationship').find((r) => r.getAttribute('Id') === rid);
    if (rel) {
      const target = rel.getAttribute('Target');
      sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    }
  }
  const sheet = await read(sheetPath);
  if (!sheet) throw new Error('The Excel file has no sheet to read.');

  const shared = await read('xl/sharedStrings.xml');
  const strings = shared ? all(xml(shared), 'si').map(textOf) : [];

  // which cell styles are dates
  const dateStyles = new Set();
  const styles = await read('xl/styles.xml');
  if (styles) {
    const doc = xml(styles);
    const custom = new Map(all(doc, 'numFmt').map((f) => [Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode')]));
    const xfs = all(doc, 'cellXfs')[0];
    if (xfs) {
      Array.from(xfs.children).forEach((xf, i) => {
        const id = Number(xf.getAttribute('numFmtId') || 0);
        if (DATE_FORMATS.has(id) || (custom.has(id) && isDateCode(custom.get(id)))) dateStyles.add(i);
      });
    }
  }

  const rows = [];
  for (const row of all(xml(sheet), 'row')) {
    const r = Number(row.getAttribute('r')) - 1;
    const index = Number.isInteger(r) && r >= 0 ? r : rows.length;
    const cells = [];
    for (const c of all(row, 'c')) {
      const type = c.getAttribute('t');
      const v = all(c, 'v')[0]?.textContent ?? '';
      let value;
      if (type === 's') value = strings[Number(v)] ?? '';
      else if (type === 'inlineStr') value = textOf(c);
      else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE';
      else if (type === 'str' || type === 'e') value = v;
      else if (v !== '' && dateStyles.has(Number(c.getAttribute('s') || 0))) value = excelDate(Number(v));
      else if (v !== '' && !Number.isNaN(Number(v))) value = String(Number(v));
      else value = v;
      cells[colIndex(c.getAttribute('r'))] = value.trim();
    }
    rows[index] = Array.from(cells, (x) => x ?? '');
  }
  return trimRows(Array.from(rows, (r) => r ?? []));
}

function trimRows(rows) {
  const out = rows.map((r) => {
    const x = [...r];
    while (x.length && x[x.length - 1] === '') x.pop();
    return x;
  });
  while (out.length && !out[out.length - 1].length) out.pop();
  return out;
}
