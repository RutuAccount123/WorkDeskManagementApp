import { describe, expect, it } from 'vitest';
import { makePdf, pdfSafe, wrap } from './simplePdf.js';

const text = (bytes) => String.fromCharCode(...bytes);

describe('simple PDF maker', () => {
  it('makes a valid PDF with the text and a correct cross-reference table', () => {
    const pdf = text(makePdf([{ text: 'How to claim', size: 16, bold: true }, { text: 'Call (the) helpline', hanging: '1.' }], { footer: 'Work Desk' }));
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('(How to claim) Tj');
    expect(pdf).toContain(String.raw`(Call \(the\) helpline) Tj`);
    expect(pdf.trim().endsWith('%%EOF')).toBe(true);
    // every xref offset points at its "N 0 obj"
    const xrefAt = Number(pdf.match(/startxref\n(\d+)/)[1]);
    const rows = pdf.slice(xrefAt).split('\n').slice(3).filter((r) => / n $/.test(r));
    rows.forEach((r, i) => expect(pdf.slice(Number(r.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it('wraps long text onto more pages', () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ text: `Line ${i}` }));
    expect(text(makePdf(many))).toMatch(/\/Count [2-9]/);
    expect(wrap('aaa bbb ccc', 7)).toEqual(['aaa bbb', 'ccc']);
    expect(wrap('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
  });

  it('replaces characters the built-in font cannot print', () => {
    expect(pdfSafe('₹5,000 – “Cashless”')).toBe('Rs.5,000 - "Cashless"');
  });
});
