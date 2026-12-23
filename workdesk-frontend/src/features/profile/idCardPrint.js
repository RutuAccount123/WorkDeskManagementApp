// The employee ID card: what it shows, and the printable version (opened in a print window: "Save as PDF").
import { barcodeSvg } from '@/utils/barcode.js';

export const LOGO = '/decent-decor-login.png';
export const TAGLINE = 'Together We Grow…';

/** 2025-01-01 / ISO instant -> 01-01-2025 */
export const idDate = (value) => {
  if (!value) return '—';
  const d = new Date(String(value).length === 10 ? `${value}T00:00` : value);
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};

/** What the card shows, from an employee record. */
export function idCardData(person) {
  return {
    name: person.fullName,
    designation: person.designation || (person.role === 'ADMIN' ? 'Administrator' : 'Employee'),
    rows: [
      ['Employee ID', person.employeeCode || '—'],
      ['Department', person.department || '—'],
      ['Blood Group', person.bloodGroup || '—'],
      ['Joining Date', idDate(person.joiningDate)],
    ],
    code: person.employeeCode || String(person.id ?? ''),
  };
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function asDataUrl(url) {
  if (!url) return null;
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch { return null; }
}

/** The full HTML page of the upright card, sized like a real ID card (70 × 110 mm). */
export function idCardPrintHtml(person, photoDataUrl) {
  const data = idCardData(person);
  const logo = new URL(LOGO, window.location.origin).href;
  return `<!doctype html><html><head><meta charset="utf-8"><title>ID card - ${esc(data.name)}</title>
<style>
  @page { size: 70mm 110mm; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; background: #fff; font-family: "Segoe UI", Arial, sans-serif; color: #3D4247; }
  .card { width: 70mm; height: 110mm; display: flex; flex-direction: column; overflow: hidden; background: #fff; }
  .head { padding: 4mm 4mm 1mm; text-align: center; }
  .head img { height: 13mm; max-width: 100%; object-fit: contain; }
  .wave { display: block; width: 100%; height: 5mm; }
  .photo { width: 27mm; height: 32mm; margin: 2mm auto 0; border: 0.6mm solid #3AA84A; border-radius: 3mm; overflow: hidden;
    display: flex; align-items: center; justify-content: center; background: #EEF8EA; color: #3D4247; font-size: 15mm; font-weight: 800; }
  .photo img { width: 100%; height: 100%; object-fit: cover; }
  h1 { margin: 2mm 3mm 1mm; text-align: center; font-size: 5mm; color: #3D4247; }
  .center { display: flex; justify-content: center; }
  .role { margin: 0 0 2mm; padding: 0.8mm 4mm; border-radius: 1.5mm; background: #0A74A3; color: #fff; font-weight: 700; font-size: 3.2mm; }
  table { margin: 0 5mm; border-collapse: collapse; font-size: 3mm; }
  td { padding: 0.35mm 0; vertical-align: top; }
  td.k { color: #334155; white-space: nowrap; } td.c { padding: 0.35mm 1.5mm; } td.v { font-weight: 700; }
  .bar { margin: 1.5mm 5mm 0; height: 8mm; } .bar svg { width: 100%; height: 100%; }
  .foot { margin-top: auto; padding: 2mm; text-align: center; color: #fff; font-style: italic; font-weight: 600; font-size: 3.2mm;
    background: #0A74A3; }
</style></head><body>
<div class="card">
  <div class="head"><img src="${esc(logo)}" alt="Decent Decor"></div>
  <svg class="wave" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 26 C120 2 250 44 400 8 L400 40 L0 40Z" fill="#3AA84A"/><path d="M0 34 C140 14 260 46 400 20 L400 40 L0 40Z" fill="#0A74A3"/></svg>
  <div class="photo">${photoDataUrl ? `<img src="${photoDataUrl}" alt="">` : esc(data.name.charAt(0).toUpperCase())}</div>
  <h1>${esc(data.name)}</h1>
  <div class="center"><span class="role">${esc(data.designation)}</span></div>
  <table>${data.rows.map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td class="c">:</td><td class="v">${esc(v)}</td></tr>`).join('')}</table>
  <div class="bar">${barcodeSvg(data.code, { height: 40, color: '#000' })}</div>
  <div class="foot">${esc(TAGLINE)}</div>
</div>
<script>window.onload = function () { setTimeout(function () { window.print(); }, 300); };</script>
</body></html>`;
}

/** Opens the upright ID card in a print window, so it can be saved as a PDF ("Save as PDF") or printed. */
export async function downloadIdCardPdf(person, photoUrl) {
  const win = window.open('', '_blank');
  if (!win) { window.alert('Allow pop-ups for this site to download the ID card.'); return; }
  win.document.write(idCardPrintHtml(person, await asDataUrl(photoUrl)));
  win.document.close();
}
