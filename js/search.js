// Puts the pieces together: index documents, search them, answer, check.
import { Keywords, byMeaning, fuse, confidence, pickSentences, withContext, runs, LIMITS, embedText, dot } from './core.js';
import * as models from './models.js';

export class Library {
  docs = new Map();
  off = new Set();      // documents the reader has unticked
  runCache = new Map();
  index = null;

  add(doc) { this.docs.set(doc.id, doc); this.index = null; }
  remove(id) { this.docs.delete(id); this.off.delete(id); this.index = null; for (const k of this.runCache.keys()) if (k.startsWith(id + ':')) this.runCache.delete(k); }
  get active() { return [...this.docs.values()].filter((d) => !this.off.has(d.id)); }

  async embedDoc(doc, on) {
    if (doc.vectors) return;
    doc.vectors = await models.embed(doc.chunks.map((c) => embedText(doc, c)), on);
  }

  keywords(docs) {
    const key = docs.map((d) => d.id).join();
    if (this.index?.key !== key) this.index = { key, k: new Keywords(docs.flatMap((d) => d.chunks.map((c) => ({ id: c.id, text: embedText(d, c) })))) };
    return this.index.k;
  }

  async search(question, { docs = this.active, mode = 'both' } = {}) {
    const k = this.keywords(docs);
    const chunks = new Map(docs.flatMap((d) => d.chunks.map((c) => [c.id, c])));
    const words = k.search(question);
    let meaning = [], qv = null;
    if (mode !== 'words' && docs.length && docs.every((d) => d.vectors)) {
      [qv] = await models.embed([question]);
      meaning = byMeaning(qv, docs.flatMap((d) => d.chunks.map((c, i) => [c.id, d.vectors[i]])));
    }
    const ranked = mode === 'words' || !qv ? words : mode === 'meaning' ? meaning : fuse([words, meaning]);
    const rank = (list) => new Map(list.map((r, i) => [r.id, { rank: i + 1, score: r.score }]));
    const w = rank(words), m = rank(meaning);
    return {
      k, qv,
      results: ranked.slice(0, 6).map((r) => ({ chunk: chunks.get(r.id), words: w.get(r.id) || null, meaning: m.get(r.id) || null })),
    };
  }

  async runVectors(list) {
    const key = (r) => `${r.docId}:${r.i}:${r.n}`;
    const text = (r) => { const { heading } = this.docs.get(r.docId).sentences[r.i]; return (heading ? heading + ': ' : '') + r.text; };
    const todo = list.filter((r) => !this.runCache.has(key(r)));
    const vecs = await models.embed(todo.map(text));
    todo.forEach((r, n) => this.runCache.set(key(r), vecs[n]));
    return list.map((r) => this.runCache.get(key(r)));
  }

  async ask(question, opts) {
    const t0 = performance.now();
    const { k, qv, results } = await this.search(question, opts);
    const seen = new Map();
    results.forEach(({ chunk }, place) => {
      for (const r of runs(this.docs.get(chunk.docId), chunk, qv ? 3 : 1)) { const id = `${r.docId}:${r.i}:${r.n}`; if (!seen.has(id)) seen.set(id, { ...r, place }); }
    });
    const list = [...seen.values()];
    const vecs = qv ? await this.runVectors(list) : [];
    const all = list.map((r, n) => {
      const cover = k.coverage(question, `${this.docs.get(r.docId).sentences[r.i].heading} ${r.text}`);
      const near = qv ? Math.max(0, dot(qv, vecs[n])) : null;
      return { ...r, vec: vecs[n], near, cover, score: qv ? 0.7 * near + 0.3 * cover : cover };
    });
    const scored = all.filter((r) => r.n === 1).sort((a, b) => b.score - a.score);
    const level = !all.length ? 'none' : confidence({ meaning: qv ? Math.max(...all.map((r) => r.near)) : null, coverage: Math.max(...all.map((r) => r.cover)) });
    let cites = [];
    if (level !== 'none') {
      // The best run leads, then other sentences that would count as evidence by themselves.
      const lead = all.reduce((a, b) => (b.score + 0.1 / (1 + b.place) > a.score + 0.1 / (1 + a.place) ? b : a));
      const picks = [...Array.from({ length: lead.n }, (_, n) => ({ docId: lead.docId, i: lead.i + n })), ...pickSentences(scored).filter((r) => !qv || r.near >= LIMITS.meaning)];
      cites = withContext(picks, this.docs).slice(0, 4);
    }
    return { question, level, results, scored, cites, ms: performance.now() - t0, semantic: !!qv };
  }
}
