// File -> blocks of { kind: 'h' | 'p' | 'li', text, page? }
import { blocksFromText } from './core.js';

const PDF = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/';
const MAMMOTH = 'https://cdn.jsdelivr.net/npm/mammoth@1.13.1/mammoth.browser.min.js';
export const MAX_BYTES = 25 * 1024 * 1024;

export async function parseFile(file) {
  if (file.size > MAX_BYTES) throw new Error('is larger than 25 MB');
  const ext = file.name.split('.').pop().toLowerCase();
  let blocks;
  if (ext === 'pdf') blocks = await pdf(await file.arrayBuffer());
  else if (ext === 'docx') blocks = await docx(await file.arrayBuffer());
  else if (['txt', 'md', 'markdown', 'text', 'csv', 'log'].includes(ext)) blocks = blocksFromText(await file.text());
  else throw new Error('is not a PDF, Word, Markdown or text file');
  if (!blocks.some((b) => b.kind !== 'h')) throw new Error(ext === 'pdf' ? 'has no readable text. It may be a scan' : 'has no readable text');
  return blocks;
}

async function pdf(data) {
  const lib = await import(PDF + 'pdf.min.mjs');
  // A worker script must be same-origin, so wrap the CDN file in a local blob.
  lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([`import "${PDF}pdf.worker.min.mjs";`], { type: 'text/javascript' }));
  const task = lib.getDocument({ data });
  const doc = await task.promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent();
    const lines = [];
    let line = null;
    for (const it of items) {
      if (!('str' in it)) continue;
      const y = it.transform[5], size = Math.hypot(it.transform[2], it.transform[3]) || it.height;
      if (!line || Math.abs(line.y - y) > Math.max(2, size * 0.45)) { if (it.str.trim()) lines.push(line = { y, size, text: it.str }); }
      else { line.text += it.str; line.size = Math.max(line.size, it.str.trim() ? size : 0); }
    }
    pages.push(lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() })).filter((l) => l.text));
  }
  await task.destroy();
  return blocksFromPages(pages);
}

export function blocksFromPages(pages) {
  const all = pages.flat();
  if (!all.length) return [];
  const mid = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1] || 0;
  const body = mid(all.map((l) => l.size));
  const gap = mid(pages.flatMap((p) => p.slice(1).map((l, i) => p[i].y - l.y)).filter((g) => g > 0)) || body * 1.2;
  // Running headers and footers repeat on most pages; page numbers are bare digits.
  const key = (t) => t.replace(/\d+/g, '#');
  const seen = new Map();
  for (const p of pages) for (const k of new Set([...p.slice(0, 2), ...p.slice(-2)].map((l) => key(l.text)))) seen.set(k, (seen.get(k) || 0) + 1);
  const noise = (l) => /^(page )?\d+( of \d+)?$/i.test(l.text) || (pages.length > 2 && seen.get(key(l.text)) > pages.length * 0.6);
  const blocks = [];
  pages.forEach((page, n) => {
    let cur = null, last = null;
    for (const l of page.filter((x) => !noise(x))) {
      const head = l.size > body * 1.12 && l.text.length < 120;
      const bullet = /^[•▪●◦‣–-]\s+/.test(l.text);
      const far = last && (last.y - l.y > gap * 1.45 || l.y > last.y);
      if (!cur || head !== (cur.kind === 'h') || bullet || far) blocks.push(cur = { kind: head ? 'h' : bullet ? 'li' : 'p', text: l.text.replace(/^[•▪●◦‣–-]\s+/, ''), page: n + 1 });
      else cur.text = /[a-z]-$/.test(cur.text) && /^[a-z]/.test(l.text) ? cur.text.slice(0, -1) + l.text : cur.text + ' ' + l.text;
      last = l;
    }
  });
  return blocks;
}

async function docx(arrayBuffer) {
  if (!globalThis.mammoth) await new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = MAMMOTH; s.onload = ok; s.onerror = () => no(new Error('could not be opened: the Word reader did not load'));
    document.head.append(s);
  });
  const { value } = await globalThis.mammoth.convertToHtml({ arrayBuffer });
  const dom = new DOMParser().parseFromString(value, 'text/html');
  const blocks = [];
  for (const el of dom.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,tr')) {
    if (el.tagName === 'P' && el.closest('li,tr')) continue;
    const text = (el.tagName === 'TR' ? [...el.cells].map((c) => c.textContent.trim()).filter(Boolean).join('; ') : el.textContent).replace(/\s+/g, ' ').trim();
    if (text) blocks.push({ kind: /^H/.test(el.tagName) ? 'h' : el.tagName === 'P' ? 'p' : 'li', text });
  }
  return blocks;
}
