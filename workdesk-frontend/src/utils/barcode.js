// Code 128 (set B) barcodes, drawn as SVG: used for the employee ID on the ID card.
// Each pattern is the widths of bar, space, bar, space, bar, space (in modules); the stop pattern has 7 parts.
const PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const START_B = 104;
const STOP = 106;

/** The bar / space widths (in modules) for text, starting with a bar. Characters outside ASCII 32-126 become "?". */
export function code128(text) {
  const values = [...String(text ?? '')].map((ch) => {
    const c = ch.charCodeAt(0);
    return c >= 32 && c <= 126 ? c - 32 : 31;   // 31 = "?"
  });
  let sum = START_B;
  values.forEach((v, i) => { sum += v * (i + 1); });
  const codes = [START_B, ...values, sum % 103, STOP];
  return codes.flatMap((c) => [...PATTERNS[c]].map(Number));
}

/** SVG markup of the barcode (bars only), height h, with a quiet zone of 10 modules on each side. */
export function barcodeSvg(text, { height = 50, module = 2, color = '#111' } = {}) {
  const widths = code128(text);
  const quiet = 10;
  let x = quiet;
  const bars = [];
  widths.forEach((w, i) => {
    if (i % 2 === 0) bars.push(`<rect x="${x}" y="0" width="${w}" height="${height}"/>`);
    x += w;
  });
  const total = x + quiet;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${height}" width="${total * module}" height="${height}" preserveAspectRatio="none" role="img" aria-label="Barcode ${String(text).replace(/[<>&"]/g, '')}" fill="${color}">${bars.join('')}</svg>`;
}
