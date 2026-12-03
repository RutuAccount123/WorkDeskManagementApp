/**
 * A small text-only PDF maker (A4, Helvetica), enough for a printable guide; no library needed.
 * blocks: [{ text, size = 11, bold = false, gap = 4, indent = 0, hanging = '' }]
 *   hanging: a prefix ("1." or "-") printed before the first line; wrapped lines line up after it.
 * Only basic Latin letters print as is: ₹ → "Rs.", curly quotes → straight, other symbols → "?".
 */
const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 50;

const REPLACE = { '₹': 'Rs.', '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '•': '-', '…': '...', '\u00a0': ' ', '✓': 'v' };

export function pdfSafe(text) {
  return String(text ?? '').replace(/[^\x20-\x7e]/g, (c) => REPLACE[c] ?? (c === '\t' ? ' ' : '?'));
}

const escape = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** Splits text into lines of at most `max` characters, on spaces where possible. */
export function wrap(text, max) {
  const out = [];
  for (const para of pdfSafe(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      let w = word;
      while (w.length > max) {   // a very long word: cut it
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, max));
        w = w.slice(max);
      }
      if (!line) line = w;
      else if (line.length + 1 + w.length <= max) line += ` ${w}`;
      else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}

/** → Uint8Array with the PDF file. */
export function makePdf(blocks, { footer = '' } = {}) {
  const pages = [[]];
  let y = PAGE_H - MARGIN;
  const newPage = () => { pages.push([]); y = PAGE_H - MARGIN; };
  for (const b of blocks) {
    const size = b.size || 11;
    const lead = size * 1.35;
    const prefix = pdfSafe(b.hanging || '');
    const x = MARGIN + (b.indent || 0);
    const prefixW = prefix ? (prefix.length + 1) * size * 0.55 : 0;
    const maxChars = Math.max(10, Math.floor((PAGE_W - MARGIN - x - prefixW) / (size * 0.52)));
    y -= b.gap ?? 4;
    wrap(b.text, maxChars).forEach((line, i) => {
      if (y - lead < MARGIN + 20) newPage();
      y -= lead;
      const font = b.bold ? 'F2' : 'F1';
      if (i === 0 && prefix) pages[pages.length - 1].push(`BT /${font} ${size} Tf 1 0 0 1 ${x} ${y.toFixed(1)} Tm (${escape(prefix)}) Tj ET`);
      pages[pages.length - 1].push(`BT /${font} ${size} Tf 1 0 0 1 ${(x + prefixW).toFixed(1)} ${y.toFixed(1)} Tm (${escape(line)}) Tj ET`);
    });
  }

  // objects: 1 catalog, 2 pages, 3 Helvetica, 4 Helvetica-Bold, then per page: page + content
  const objects = [];
  const pageIds = pages.map((_, i) => 5 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((lines, i) => {
    const pageNo = footer ? `BT /F1 8 Tf 1 0 0 1 ${MARGIN} 30 Tm (${escape(pdfSafe(`${footer} - page ${i + 1} of ${pages.length}`))}) Tj ET` : '';
    const stream = [...lines, pageNo].filter(Boolean).join('\n');
    objects[pageIds[i]] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`;
    objects[pageIds[i] + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}
