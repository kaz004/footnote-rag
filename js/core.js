// Retrieval engine. Pure functions only: no DOM, no network, no model.
// The same file runs in the page and in `node --test`.

const STOP = new Set(('a an and any are as at be been but by can could did do does for from had has have how i if in into is it its may me my of on or our shall should so such than that the their them then there these they this those to up us was we were what when where which while who whom why will with would you your much many get gets need').split(' '));

/* ---------- text ---------- */

export function stem(w) {
  if (w.length <= 3 || /\d/.test(w)) return w;
  if (w.endsWith('ies') && w.length > 4) w = w.slice(0, -3) + 'y';
  else if (/(ss|sh|ch|x|z)es$/.test(w)) w = w.slice(0, -2);
  else if (/[^s]s$/.test(w)) w = w.slice(0, -1);
  const m = w.match(/^(.*[aeiouy].*)(ing|ed)$/);
  if (m && m[1].length >= 3) {
    w = m[1];
    if (/([^aeiouls])\1$/.test(w)) w = w.slice(0, -1);
  }
  if (w.endsWith('e') && w.length > 4) w = w.slice(0, -1);
  return w;
}

export function tokens(text) {
  return (text.toLowerCase().replace(/(\d),(?=\d)/g, '$1').normalize('NFKC').match(/[\p{L}\p{N}]+/gu) || [])
    .filter((w) => !STOP.has(w)).map(stem);
}

const ABBR = /(?:\b(?:mr|mrs|ms|dr|prof|st|vs|etc|e\.g|i\.e|no|fig|approx|dept|rs|inc|ltd|co|jr|sr)|\b[A-Z])\.$/i;

export function splitSentences(text) {
  const out = [];
  let buf = '';
  for (const part of text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[\p{Lu}\p{N}₹$€£])/u)) {
    buf = buf ? buf + ' ' + part : part;
    if (!ABBR.test(buf)) { out.push(buf); buf = ''; }
  }
  if (buf) out.push(buf);
  return out.filter(Boolean);
}

/* ---------- documents ---------- */

// Plain text or Markdown -> blocks. Markdown tables become one block per row,
// led by its first cell and with the column names repeated, so a row still makes sense when it is quoted.
export function blocksFromText(text) {
  const blocks = [];
  let para = [], header = null;
  const flush = () => { if (para.length) blocks.push({ kind: 'p', text: clean(para.join(' ')) }); para = []; };
  const clean = (s) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|`)/g, '').replace(/\s+/g, ' ').trim();
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (/^\|.*\|$/.test(line)) {
      flush();
      const cells = line.slice(1, -1).split('|').map((c) => clean(c));
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
      if (!header) header = cells;
      else blocks.push({ kind: 'li', text: `${cells[0]}: ${cells.slice(1).map((c, i) => `${header[i + 1] || ''} ${c}`.trim()).join('; ')}.` });
      continue;
    }
    header = null;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    const li = line.match(/^(?:[-*+•]|\d+[.)])\s+(.*)$/);
    if (!line) flush();
    else if (h) { flush(); blocks.push({ kind: 'h', text: clean(h[1]) }); }
    else if (li) { flush(); blocks.push({ kind: 'li', text: clean(li[1]) }); }
    else para.push(line);
  }
  flush();
  return blocks.filter((b) => b.text);
}

// Turn blocks into numbered sentences and overlapping passages.
// A passage never crosses a heading, so its heading is always true of all of it.
export function buildDocument({ id, name, blocks, sample = false }, { maxWords = 90 } = {}) {
  const sentences = [];
  let heading = '';
  blocks.forEach((b, block) => {
    if (b.kind === 'h') { heading = b.text; return; }
    for (const text of splitSentences(b.text)) sentences.push({ i: sentences.length, block, text, heading, page: b.page || null });
  });
  const chunks = [];
  const words = (s) => s.text.split(' ').length;
  let start = 0;
  while (start < sentences.length) {
    let end = start, n = words(sentences[start]);
    while (end + 1 < sentences.length && sentences[end + 1].heading === sentences[start].heading && n + words(sentences[end + 1]) <= maxWords) n += words(sentences[++end]);
    const slice = sentences.slice(start, end + 1);
    chunks.push({ id: `${id}:${chunks.length}`, docId: id, start, end, heading: slice[0].heading, page: slice[0].page, text: slice.map((s) => s.text).join(' ') });
    const more = end + 1 < sentences.length && sentences[end + 1].heading === sentences[start].heading;
    start = more && end > start ? end : end + 1; // one sentence of overlap inside a section
  }
  return { id, name, blocks, sentences, chunks, sample, words: sentences.reduce((a, s) => a + words(s), 0) };
}

export const embedText = (doc, chunk) => `${doc.name.replace(/\.[a-z0-9]+$/i, '')}. ${chunk.heading ? chunk.heading + '. ' : ''}${chunk.text}`;

/* ---------- search ---------- */

export class Keywords {
  constructor(entries, { k1 = 1.4, b = 0.7 } = {}) {
    Object.assign(this, { k1, b, docs: [], df: new Map() });
    let total = 0;
    for (const { id, text } of entries) {
      const tf = new Map();
      const t = tokens(text);
      for (const w of t) tf.set(w, (tf.get(w) || 0) + 1);
      for (const w of tf.keys()) this.df.set(w, (this.df.get(w) || 0) + 1);
      this.docs.push({ id, tf, len: t.length });
      total += t.length;
    }
    this.avg = total / (this.docs.length || 1) || 1;
  }
  idf(w) {
    const df = this.df.get(w) || 0;
    return Math.log(1 + (this.docs.length - df + 0.5) / (df + 0.5));
  }
  search(query) {
    const q = [...new Set(tokens(query))];
    return this.docs.map(({ id, tf, len }) => {
      let score = 0;
      for (const w of q) {
        const f = tf.get(w);
        if (f) score += (this.idf(w) * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * len) / this.avg));
      }
      return { id, score };
    }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
  }
  // Share of the question's information that a text contains, 0 to 1.
  coverage(query, text) {
    const have = new Set(tokens(text));
    let hit = 0, all = 0;
    for (const w of new Set(tokens(query))) { const v = this.idf(w); all += v; if (have.has(w)) hit += v; }
    return all ? hit / all : 0;
  }
}

export function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

export function byMeaning(queryVector, vectors) {
  return [...vectors].map(([id, v]) => ({ id, score: dot(queryVector, v) })).sort((a, b) => b.score - a.score);
}

// Reciprocal rank fusion: merges ranked lists without comparing their raw scores.
export function fuse(lists, k = 60, depth = 40) {
  const out = new Map();
  for (const list of lists) list.slice(0, depth).forEach((r, i) => out.set(r.id, (out.get(r.id) || 0) + 1 / (k + i + 1)));
  return [...out].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

/* ---------- answers ---------- */

// Measured on the 44 questions in samples.js: the best run of sentences scores 0.46 or
// more when the documents hold the answer, and 0.38 or less when they do not.
export const LIMITS = { meaning: 0.42, strong: 0.5, coverage: 0.5 };

// Is there enough evidence to answer at all? Without vectors, only word overlap is left.
export function confidence({ meaning, coverage }) {
  if (meaning == null) return coverage >= 0.6 ? 'good' : coverage >= LIMITS.coverage ? 'weak' : 'none';
  return meaning >= LIMITS.strong ? 'good' : meaning >= LIMITS.meaning ? 'weak' : 'none';
}

// Every run of one to three neighbouring sentences inside one paragraph of a passage.
// An answer is often split over two sentences, and neither one matches well alone.
export function runs(doc, chunk, longest = 3) {
  const out = [];
  for (let i = chunk.start; i <= chunk.end; i++)
    for (let n = 1; n <= longest && i + n - 1 <= chunk.end; n++) {
      const part = doc.sentences.slice(i, i + n);
      if (part.at(-1).block !== part[0].block) break;
      out.push({ docId: doc.id, i, n, text: part.map((s) => s.text).join(' ') });
    }
  return out;
}

const LEANS = /^(everything else|anything else|the rest|others|it|this|that|these|those|they|he|she|if so|otherwise|however|in that case|after that)\b/i;

// Choose the few sentences that answer the question, avoiding near-repeats.
// candidates: [{ key, docId, i, score, vec?, text }]
export function pickSentences(candidates, { max = 3, keep = 0.72 } = {}) {
  const pool = [...candidates].sort((a, b) => b.score - a.score);
  if (!pool.length) return [];
  const best = pool[0].score, picked = [];
  const alike = (a, b) => {
    if (a.vec && b.vec) return dot(a.vec, b.vec);
    const x = new Set(tokens(a.text)), y = new Set(tokens(b.text));
    let n = 0; for (const w of x) if (y.has(w)) n++;
    return n / (Math.min(x.size, y.size) || 1);
  };
  for (const c of pool) {
    if (picked.length >= max || c.score < best * keep) break;
    if (picked.every((p) => alike(p, c) < 0.88)) picked.push(c);
  }
  return picked;
}

// A sentence that starts with "It" or "This" needs the one before it.
export function withContext(picked, docs) {
  const out = new Map();
  for (const p of picked) {
    if (out.has(`${p.docId}:${p.i}`)) continue;
    const s = docs.get(p.docId).sentences;
    const prev = s[p.i - 1];
    if (LEANS.test(s[p.i].text) && prev && prev.block === s[p.i].block) out.set(`${p.docId}:${p.i - 1}`, { docId: p.docId, i: p.i - 1 });
    out.set(`${p.docId}:${p.i}`, { docId: p.docId, i: p.i });
  }
  return [...out.values()];
}
