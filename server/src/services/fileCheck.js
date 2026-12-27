/**
 * Checks the actual contents of uploaded files, not just their names, so a renamed program,
 * a booby-trapped PDF or a spreadsheet with hidden formulas is refused.
 */
import { HttpError } from '../middleware/errors.js';

const startsWith = (buf, bytes, at = 0) => bytes.every((b, i) => buf[at + i] === b);
const ascii = (buf, from, to) => buf.subarray(from, to).toString('latin1');

// Signatures of file types that must never be accepted as a report.
const BINARY_SIGNATURES = [
  [0x4d, 0x5a], // MZ: Windows program (.exe, .dll)
  [0x7f, 0x45, 0x4c, 0x46], // ELF: Linux program
  [0x50, 0x4b, 0x03, 0x04], // PK: zip, docx, xlsx, apk
  [0xd0, 0xcf, 0x11, 0xe0], // old Office files (.doc, .xls)
  [0x52, 0x61, 0x72, 0x21], // RAR
  [0x1f, 0x8b], // gzip
  [0xca, 0xfe, 0xba, 0xbe], // Java class / macOS program
  [0x23, 0x21] // #! script
];
const isProgramOrArchive = (buf) => BINARY_SIGNATURES.some((sig) => startsWith(buf, sig));

// PDF features that can run code or carry hidden files. Lab and scan reports never need them.
const PDF_DANGER = [
  [/\/JavaScript\b/, 'JavaScript'],
  [/\/JS[\s/<(\[]/, 'JavaScript'],
  [/\/Launch\b/, 'an action that starts programs'],
  [/\/EmbeddedFiles?\b/, 'hidden attached files'],
  [/\/RichMedia\b/, 'embedded media'],
  [/\/SubmitForm\b/, 'a form that sends data'],
  [/\/ImportData\b/, 'a data import action'],
  [/\/XFA\b/, 'an XFA form']
];

/** Throws unless the buffer is a real, complete PDF with no active content. */
export function checkPdf(buf) {
  if (!buf?.length) throw new HttpError(400, 'The file is empty.');
  if (!/^%PDF-[12]\.\d/.test(ascii(buf, 0, 8))) throw new HttpError(400, 'That file is not a real PDF. Please upload the original PDF report.');
  if (!ascii(buf, Math.max(0, buf.length - 2048), buf.length).includes('%%EOF')) {
    throw new HttpError(400, 'The PDF is incomplete or damaged. Please download or save it again and re-upload.');
  }
  // PDF names can hide letters as #xx (e.g. /J#61vaScript), so decode them before checking.
  const text = buf.toString('latin1').replace(/\/[^\s/<>[\]()%]*#[0-9A-Fa-f]{2}[^\s/<>[\]()%]*/g,
    (name) => name.replace(/#([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16))));
  const found = PDF_DANGER.find(([rx]) => rx.test(text));
  if (found) throw new HttpError(400, `This PDF contains ${found[1]}, which is not allowed for safety. Please print it to a new PDF ("Save as PDF") and upload that copy.`);
}

/** Splits CSV text into rows of cells (RFC 4180 quotes; "," or ";" separators). */
function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0] || '';
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/**
 * A cell that a spreadsheet would run as a formula (=HYPERLINK(...), @SUM, +cmd|...).
 * Plain numbers like -5 or +91 98765 43210 are fine.
 */
export const isFormulaCell = (v) => {
  const s = String(v ?? '').trimStart();
  if (/^[=@]/.test(s)) return true;
  return /^[+-]/.test(s) && !/^[+-]\s*[\d.(]/.test(s);
};

/** Throws unless the buffer is a plain-text CSV with no formulas. */
export function checkCsv(buf) {
  if (!buf?.length) throw new HttpError(400, 'The file is empty.');
  if (isProgramOrArchive(buf) || startsWith(buf, [0x25, 0x50, 0x44, 0x46])) {
    throw new HttpError(400, 'That file is not a CSV. In Excel choose File → Save As → "CSV UTF-8" and upload that file.');
  }
  for (let i = 0; i < buf.length; i += 1) {
    const b = buf[i];
    if ((b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) || b === 0x7f) {
      throw new HttpError(400, 'That file is not a plain-text CSV. In Excel choose File → Save As → "CSV UTF-8" and upload that file.');
    }
  }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = buf.toString('latin1'); } // older Excel saves in ANSI
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!rows.some((r) => r.some((c) => c.trim() !== ''))) throw new HttpError(400, 'The CSV file has no data.');
  for (const [i, r] of rows.entries()) {
    const bad = r.find(isFormulaCell);
    if (bad !== undefined) {
      throw new HttpError(400, `Row ${i + 1} contains a spreadsheet formula ("${bad.trim().slice(0, 30)}"). Formulas are not allowed for safety. Please remove them and save the CSV again.`);
    }
  }
}

const IMAGE_TYPES = {
  'image/jpeg': (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  'image/png': (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/gif': (b) => /^GIF8[79]a/.test(ascii(b, 0, 6)),
  'image/webp': (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  'image/avif': (b) => ascii(b, 4, 8) === 'ftyp' && /^avi[fs]/.test(ascii(b, 8, 12))
};

/** Throws unless the buffer really is an image of one of the allowed types. */
export function checkImage(buf) {
  if (!buf?.length) throw new HttpError(400, 'The file is empty.');
  if (!Object.values(IMAGE_TYPES).some((test) => test(buf))) {
    throw new HttpError(400, 'That file is not a real JPG, PNG, WebP, GIF or AVIF image.');
  }
}
