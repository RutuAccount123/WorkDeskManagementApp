import { describe, expect, it } from 'vitest';
import { excelDate, parseCsv, readSpreadsheet, readXlsx } from './spreadsheet.js';

const enc = (s) => new TextEncoder().encode(s);

async function deflate(bytes) {
  const stream = new Response(bytes).body.pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A minimal zip (what an .xlsx file is). compress: deflate the parts, as Excel does. */
async function zip(files, compress = true) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = enc(text);
    const data = compress ? await deflate(raw) : raw;
    const nameBytes = enc(name);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, compress ? 8 : 0, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    const head = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(head.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, compress ? 8 : 0, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    head.set(nameBytes, 46);
    parts.push(local, data);
    central.push(head);
    offset += local.length + data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true);
  ev.setUint16(10, central.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let p = 0;
  for (const part of all) { out.set(part, p); p += part.length; }
  return out;
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const FILES = {
  'xl/workbook.xml': `<?xml version="1.0"?><workbook ${NS} ${R}><sheets><sheet name="Members" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/members.xml" Type="x"/></Relationships>',
  'xl/sharedStrings.xml': `<?xml version="1.0"?><sst ${NS}><si><t>Name</t></si><si><t>Phone</t></si><si><t>Date of birth</t></si><si><r><t>Asha </t></r><r><t>Shah</t></r></si><si><t>Kiran</t></si></sst>`,
  'xl/styles.xml': `<?xml version="1.0"?><styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>`,
  'xl/worksheets/members.xml': `<?xml version="1.0"?><worksheet ${NS}><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>
    <row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>9876543210</v></c><c r="C2" s="1"><v>33005</v></c></row>
    <row r="4"><c r="A4" t="s"><v>4</v></c><c r="C4" t="inlineStr"><is><t>not known</t></is></c></row>
  </sheetData></worksheet>`,
};

describe('spreadsheet reader', () => {
  it('reads the first sheet of a compressed .xlsx: shared text, numbers, dates, gaps', async () => {
    const rows = await readXlsx(await zip(FILES));
    expect(rows).toEqual([
      ['Name', 'Phone', 'Date of birth'],
      ['Asha Shah', '9876543210', '12-05-1990'],
      [],
      ['Kiran', '', 'not known'],
    ]);
  });

  it('reads an uncompressed .xlsx too, and picks the reader from the file name', async () => {
    const file = new File([await zip(FILES, false)], 'members.xlsx');
    expect((await readSpreadsheet(file))[1][0]).toBe('Asha Shah');
    await expect(readSpreadsheet(new File(['x'], 'old.xls'))).rejects.toThrow('.xlsx');
    await expect(readSpreadsheet(new File(['x'], 'photo.png'))).rejects.toThrow('Excel file');
  });

  it('reads CSV with quotes and other separators', () => {
    expect(parseCsv('Name,Note\n"Shah, Asha","said ""hi"""\r\nKiran,\n')).toEqual([['Name', 'Note'], ['Shah, Asha', 'said "hi"'], ['Kiran']]);
    expect(parseCsv('Name;Phone\nAsha;98')).toEqual([['Name', 'Phone'], ['Asha', '98']]);
  });

  it('turns Excel day numbers into dates', () => {
    expect(excelDate(46112)).toBe('31-03-2026');
    expect(excelDate(1)).toBe('31-12-1899');   // Excel's own 1900 quirk is ignored; real dates are after 1900-03-01
  });
});
