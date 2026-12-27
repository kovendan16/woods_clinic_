/** Minimal CSV helpers (RFC 4180 quoting, works with files saved by Excel). */

export function toCSV(rows) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    // Stop spreadsheet apps from running cell text as a formula.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function downloadCSV(filename, rows) {
  // BOM so Excel opens UTF-8 names correctly.
  const blob = new Blob(['\uFEFF', toCSV(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Parses CSV text into an array of string arrays. Skips fully blank lines. */
export function parseCSV(text) {
  const src = text.replace(/^\uFEFF/, '');
  const sep = detectSeparator(src);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

// Excel in some regions saves with ";" instead of ",".
function detectSeparator(src) {
  const first = src.split(/\r?\n/, 1)[0] || '';
  return (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
}

const MAX_IMPORT_MB = 5;
/**
 * Quick check of a file chosen for import, before reading it: size, and that the contents match the
 * name (a real .xlsx is a zip starting "PK"; a CSV is plain text). The server checks again.
 * Returns an error message, or '' when the file looks fine.
 */
export async function checkTableFile(file) {
  if (!file.size) return 'The file is empty.';
  if (file.size > MAX_IMPORT_MB * 1024 * 1024) return `The file is larger than ${MAX_IMPORT_MB} MB. Split it into smaller files.`;
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  if (/\.xlsx$/i.test(file.name)) return isZip ? '' : 'This is not a real Excel (.xlsx) file. Open it in Excel and save it again as "Excel Workbook (.xlsx)".';
  if (isZip || head.some((b) => b === 0 || (b < 0x20 && b !== 9 && b !== 10 && b !== 13))) {
    return 'This is not a plain-text CSV. In Excel choose File → Save As → "CSV UTF-8", then import that file.';
  }
  return '';
}
