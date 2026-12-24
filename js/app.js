import { blocksFromText, buildDocument } from './core.js';
import { parseFile } from './parse.js';
import { SAMPLES, CHECKS } from './samples.js';
import { Library } from './search.js';
import * as models from './models.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };
const lib = new Library();
const mb = (n) => (n / 1e6).toFixed(0);
const IDEAS = ['What happens to my deposit if I leave early?', 'Can I cook rice in my room?', 'How long do repairs take?', 'Is there a swimming pool?'];
let ready = false, failed = false, openId = null;

/* ---------- small things ---------- */
let toastTimer;
function toast(text, action) {
  $('toast').replaceChildren(text, ...(action ? [el('button', { type: 'button', textContent: action.label, onclick: () => { action.run(); $('toast').classList.remove('show'); } })] : []));
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), action ? 8000 : 4500);
}
const plural = (n, w) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
function setState(text, value) {
  const p = value == null ? null : el('progress', { max: 1, value });
  p?.setAttribute('aria-label', text);
  $('model-state').replaceChildren(text, ...(p ? [p] : []));
}

/* ---------- documents ---------- */
function drawDocs() {
  const docs = [...lib.docs.values()];
  $('doc-count').textContent = docs.length ? `${docs.length - lib.off.size} of ${docs.length} in use` : '';
  $('doc-count-2').textContent = docs.length;
  $('docs').replaceChildren(...docs.map((d) => {
    const box = el('input', { type: 'checkbox', checked: !lib.off.has(d.id), id: 'use-' + d.id });
    box.setAttribute('aria-label', `Search in ${d.name}`);
    box.onchange = () => { box.checked ? lib.off.delete(d.id) : lib.off.add(d.id); drawDocs(); $('use-' + d.id)?.focus(); };
    const meta = d.pending ? d.pending : `${d.sample ? 'Sample, ' : ''}${plural(d.words, 'word')}`;
    const name = el('button', { className: 'name', type: 'button', title: d.name, onclick: () => { openDoc(d.id); closeShelf(); openSource(); } }, el('b', { textContent: d.name }), el('span', { textContent: meta }));
    const x = el('button', { className: 'x', type: 'button', textContent: '×', onclick: () => removeDoc(d) });
    x.setAttribute('aria-label', `Remove ${d.name}`);
    return el('li', { className: [lib.off.has(d.id) && 'off', openId === d.id && 'open'].filter(Boolean).join(' ') }, box, name, x);
  }));
  if (!docs.length) $('docs').append(el('li', {}, el('button', { className: 'link', type: 'button', textContent: 'Bring back the sample documents', onclick: addSamples })));
  $('ideas').hidden = !docs.some((d) => d.sample);
}

function removeDoc(d) {
  lib.remove(d.id); store.dropDoc(d.id);
  if (d.sample) remember('hidden', [...recall('hidden', []), d.id]);
  if (openId === d.id) openDoc([...lib.docs.keys()][0] || null);
  drawDocs();
  toast(`Removed ${d.name}.`, { label: 'Undo', run: () => { lib.add(d); save(d); if (d.sample) remember('hidden', recall('hidden', []).filter((x) => x !== d.id)); openDoc(d.id); drawDocs(); } });
}
const recall = (k, v) => { try { return JSON.parse(localStorage.getItem('footnote.' + k)) ?? v; } catch { return v; } };
const remember = (k, v) => { try { localStorage.setItem('footnote.' + k, JSON.stringify(v)); } catch { /* private window */ } };
const save = ({ pending, ...d }) => store.putDoc(d);

async function vectors(doc) {
  if (doc.vectors || failed) return;
  try {
    await lib.embedDoc(doc, (e) => {
      if (e.type !== 'step') return;
      doc.pending = `Reading ${Math.round((e.done / e.of) * 100)}%`;
      drawDocs();
    });
  } finally { delete doc.pending; drawDocs(); }
  if (lib.docs.has(doc.id)) save(doc);
}

async function addBlocks(name, blocks) {
  const doc = buildDocument({ id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, blocks });
  lib.add(doc); openDoc(doc.id); drawDocs();
  await save(doc);
  if (ready) await vectors(doc);
  return doc;
}
async function addFiles(files) {
  for (const f of files) {
    toast(`Opening ${f.name}`);
    try { const d = await addBlocks(f.name, await parseFile(f)); toast(`Added ${f.name}: ${plural(d.words, 'word')}.`); }
    catch (e) { toast(`${f.name} ${/^(is|has|could)/.test(e.message) ? e.message : 'could not be opened. It may be damaged or locked'}.`); }
  }
}
async function addSamples() {
  remember('hidden', []);
  for (const s of SAMPLES) if (!lib.docs.has(s.id)) lib.add(buildDocument({ ...s, blocks: blocksFromText(s.text), sample: true }));
  drawDocs(); openDoc(SAMPLES[1].id);
  if (ready) for (const d of lib.docs.values()) await vectors(d);
}

/* ---------- source pane ---------- */
function openDoc(id) {
  openId = id;
  const d = lib.docs.get(id);
  $('source-name').textContent = d ? d.name : 'No document open';
  $('source-meta').textContent = d ? `${plural(d.words, 'word')}${d.sample ? '. Sample, written for this demo' : ''}` : '';
  if (!d) { $('page').replaceChildren(el('p', { className: 'blank', textContent: 'Add a file to read it here. When you click a footnote, its source opens here with the line marked.' })); drawDocs(); return; }
  const byBlock = Map.groupBy ? Map.groupBy(d.sentences, (s) => s.block) : d.sentences.reduce((m, s) => m.set(s.block, [...(m.get(s.block) || []), s]), new Map());
  let page = null;
  const out = [];
  d.blocks.forEach((b, n) => {
    if (b.page && b.page !== page) out.push(el('p', { className: 'pg', textContent: `Page ${page = b.page}` }));
    if (b.kind === 'h') out.push(el('h3', { textContent: b.text }));
    else out.push(el('p', { className: b.kind }, ...(byBlock.get(n) || []).flatMap((s) => [Object.assign(el('span', { textContent: s.text }), { id: `s-${s.i}` }), ' '])));
  });
  $('page').replaceChildren(...out);
  $('page').scrollTop = 0;
  drawDocs();
}
function mark(cites, focus) {
  if (openId !== focus.docId) openDoc(focus.docId);
  for (const m of $('page').querySelectorAll('mark')) m.replaceWith(Object.assign(el('span', { textContent: m.textContent }), { id: m.id }));
  for (const c of cites.filter((c) => c.docId === focus.docId)) {
    const s = $(`s-${c.i}`);
    s?.replaceWith(Object.assign(el('mark', { textContent: s.textContent, className: c.i === focus.i ? 'now' : '' }), { id: s.id }));
  }
  const t = $(`s-${focus.i}`);
  // Off-screen blocks have estimated heights, so settle the position over two frames.
  const go = () => t && ($('page').scrollTop += t.getBoundingClientRect().top - $('page').getBoundingClientRect().top - $('page').clientHeight * 0.3);
  go(); requestAnimationFrame(() => { go(); requestAnimationFrame(go); });
}
const openSource = () => { document.body.classList.add('source-open'); if (innerWidth < 720) $('source-close').focus(); };
const closeSource = () => document.body.classList.remove('source-open');
const openShelf = () => { document.body.classList.add('shelf-open'); $('shelf-close').focus(); };
const closeShelf = () => document.body.classList.remove('shelf-open');

/* ---------- answers ---------- */
let current = null;
function footnote(n, cite, all) {
  const b = el('button', { className: 'note', type: 'button', textContent: n });
  const d = lib.docs.get(cite.docId), s = d?.sentences[cite.i];
  b.setAttribute('aria-label', `Footnote ${n}: ${d?.name}${s?.heading ? ', ' + s.heading : ''}`);
  b.onclick = () => {
    if (!lib.docs.has(cite.docId)) return toast('That document has been removed.');
    current?.removeAttribute('aria-current');
    (current = b).setAttribute('aria-current', 'true');
    mark(all, cite); openSource();
  };
  return b;
}
const place = (c) => { const d = lib.docs.get(c.docId), s = d.sentences[c.i]; const name = d.name.replace(/\.[a-z0-9]+$/i, ''); return [name, s.heading !== name && s.heading, s.page && `page ${s.page}`].filter(Boolean).join(', '); };

async function ask(question, { quiet = false } = {}) {
  question = question.trim();
  if (!question) { $('question').focus(); return; }
  if (!lib.active.length) { toast(lib.docs.size ? 'Tick at least one document to search in.' : 'Add a document first.'); return; }
  const box = el('article', { className: 'qa' }, el('h3', { textContent: question }), el('div', { className: 'wait' }, el('i'), el('i'), el('i')));
  box.setAttribute('aria-busy', 'true');
  $('thread').prepend(box);
  if (!quiet) document.querySelector('main').scrollTop = 0;
  try {
    const a = await lib.ask(question, ready ? {} : { mode: 'words' });
    draw(box, a);
    const first = box.querySelector('.note');
    if (first && innerWidth >= 720) first.click();
  } catch (e) {
    box.replaceChildren(el('h3', { textContent: question }), el('p', { className: 'hint', textContent: 'The search stopped unexpectedly. Ask again, or reload the page if it keeps happening.' }));
    console.error(e);
  } finally { box.removeAttribute('aria-busy'); }
}

function draw(box, a) {
  const said = el('div', { className: 'said' });
  if (a.level === 'none') {
    const near = a.scored[0];
    said.append(el('p', { textContent: 'Your documents don’t answer this.' }));
    if (near) said.append(el('p', { className: 'from' }, 'The closest line is in ' + place(near) + '.', footnote(1, near, [near])));
  } else {
    // Neighbouring sentences read as one paragraph.
    const groups = [];
    a.cites.forEach((c, n) => { const g = groups.at(-1), p = g?.at(-1); (p && p.docId === c.docId && c.i === p.i + 1 ? g : (groups.push([]), groups.at(-1))).push({ ...c, n: n + 1 }); });
    for (const g of groups) {
      said.append(el('p', {}, ...g.flatMap((c) => [lib.docs.get(c.docId).sentences[c.i].text, footnote(c.n, c, a.cites), ' '])), el('p', { className: 'from', textContent: place(g[0]) }));
    }
    if (a.level === 'weak') said.append(el('p', { className: 'hint', textContent: 'These lines are the closest match, but they may not fully answer the question.' }));
  }
  const how = el('div', { className: 'how', hidden: true });
  const howBtn = el('button', { className: 'link', type: 'button', textContent: 'How it was found', onclick: () => { how.hidden = !how.hidden; howBtn.setAttribute('aria-expanded', !how.hidden); if (!how.childNodes.length) how.append(table(a)); } });
  howBtn.setAttribute('aria-expanded', 'false');
  const acts = el('div', { className: 'acts' });
  if (a.level !== 'none') {
    acts.append(el('button', { className: 'link', type: 'button', textContent: 'Copy with sources', onclick: () => copy(a) }));
  }
  if (a.results.length) acts.append(howBtn);
  acts.append(el('span', { textContent: `${plural(lib.active.length, 'document')} searched in ${(a.ms / 1000).toFixed(2)} s${a.semantic ? '' : ', by keywords only'}` }));
  box.replaceChildren(el('h3', { textContent: a.question }), said, acts, how);
}

function table(a) {
  const rank = (r) => (r ? `${r.rank}` : 'not found');
  return el('table', {}, el('thead', {}, el('tr', {}, ...['Passage', 'By words', 'By meaning'].map((t) => el('th', { textContent: t, scope: 'col' })))),
    el('tbody', {}, ...a.results.map((r) => el('tr', {},
      el('td', {}, el('button', { type: 'button', textContent: lib.docs.get(r.chunk.docId)?.name, onclick: () => { const all = []; for (let i = r.chunk.start; i <= r.chunk.end; i++) all.push({ docId: r.chunk.docId, i }); mark(all, all[0]); openSource(); } }), el('small', { textContent: r.chunk.heading || r.chunk.text.slice(0, 60) })),
      el('td', { textContent: rank(r.words) }),
      el('td', { textContent: a.semantic ? `${rank(r.meaning)}${r.meaning ? ` (${r.meaning.score.toFixed(2)})` : ''}` : 'off' })))));
}

async function copy(a) {
  const text = `${a.question}\n\n${a.cites.map((c, n) => `${lib.docs.get(c.docId).sentences[c.i].text} [${n + 1}]`).join(' ')}\n\n${a.cites.map((c, n) => `[${n + 1}] ${place(c)}`).join('\n')}`;
  try { await navigator.clipboard.writeText(text); toast('Copied with sources.'); } catch { toast('Your browser blocked copying. Select the text instead.'); }
}

/* ---------- search test ---------- */
async function runTest() {
  const run = $('test-run'), out = $('test-out');
  if (!ready) { out.replaceChildren(el('p', { textContent: 'The search model is still loading. Try again in a moment.' })); return; }
  run.disabled = true;
  const t = new Library();
  for (const s of SAMPLES) { const have = lib.docs.get(s.id); const d = have?.vectors ? have : buildDocument({ ...s, blocks: blocksFromText(s.text) }); await t.embedDoc(d); t.add(d); }
  const modes = [['both', 'Words and meaning together'], ['meaning', 'Meaning only'], ['words', 'Words only']];
  const asked = CHECKS.filter((c) => c.expect), score = {}, missed = [];
  let n = 0;
  for (const [mode] of modes) {
    score[mode] = 0;
    for (const c of asked) {
      out.replaceChildren(el('p', { textContent: `Question ${++n} of ${asked.length * 3 + CHECKS.length}` }));
      const { results } = await t.search(c.q, { mode });
      if (results[0] && results.slice(0, 1).some((r) => r.chunk.text.includes(c.expect))) score[mode]++;
    }
  }
  let answered = 0, refused = 0;
  for (const c of CHECKS) {
    out.replaceChildren(el('p', { textContent: `Question ${++n} of ${asked.length * 3 + CHECKS.length}` }));
    const a = await t.ask(c.q);
    const text = a.cites.map((x) => t.docs.get(x.docId).sentences[x.i].text).join(' ');
    const ok = c.expect ? text.includes(c.expect) : a.level === 'none';
    if (ok) c.expect ? answered++ : refused++;
    else missed.push(c.expect ? `“${c.q}” did not quote the expected line.` : `“${c.q}” should have been refused.`);
  }
  const bar = (label, v, of, top) => { const i = el('i'); i.style.setProperty('--w', (v / of) * 100 + '%'); return el('div', { className: top ? 'top' : '' }, label, el('b', { textContent: `${v} of ${of}` }), i); };
  const none = CHECKS.length - asked.length;
  out.replaceChildren(
    el('div', { className: 'bars' },
      bar('Final answer quotes the right line', answered, asked.length, true),
      bar('Refuses when there is no answer', refused, none, true),
      ...modes.map(([m, label]) => bar(`Right passage ranked first: ${label.toLowerCase()}`, score[m], asked.length))),
    ...(missed.length ? [el('ul', { className: 'miss' }, ...missed.map((m) => el('li', { textContent: m })))] : []));
  run.disabled = false; run.textContent = 'Run it again';
  return { answered, refused, score, missed };
}

/* ---------- wiring ---------- */
const grow = () => { const q = $('question'); q.style.height = 'auto'; q.style.height = q.scrollHeight + 'px'; };
$('question').addEventListener('input', grow);
new ResizeObserver(grow).observe($('form'));
document.fonts?.ready.then(grow);
$('question').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit(); } });
$('form').addEventListener('submit', (e) => { e.preventDefault(); const q = $('question').value; if (q.trim()) { $('question').value = ''; grow(); } ask(q); });
$('ideas').append(...IDEAS.map((t) => el('button', { type: 'button', textContent: t, onclick: () => ask(t) })));
$('file').addEventListener('change', async (e) => { const f = [...e.target.files]; e.target.value = ''; await addFiles(f); });
$('shelf-open').onclick = openShelf; $('shelf-close').onclick = closeShelf; $('scrim').onclick = closeShelf; $('source-close').onclick = closeSource;
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeShelf(); closeSource(); } });
let depth = 0;
const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; document.body.classList.add('dropping'); } });
addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dropping'); } });
addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('dropping'); addFiles([...e.dataTransfer.files]); });
$('paste').onclick = () => { $('paste-error').textContent = ''; $('paste-dialog').showModal(); };
$('paste-form').addEventListener('submit', (e) => {
  const text = $('paste-text').value.trim();
  if (text.split(/\s+/).length < 5) { e.preventDefault(); $('paste-error').textContent = 'Paste at least one full sentence.'; $('paste-text').focus(); return; }
  const blocks = blocksFromText(text);
  addBlocks($('paste-name').value.trim() || text.split(/\s+/).slice(0, 5).join(' '), blocks.some((b) => b.kind !== 'h') ? blocks : [{ kind: 'p', text }]);
  e.target.reset(); closeShelf();
});
$('open-test').onclick = () => { closeShelf(); $('test-dialog').showModal(); };
$('test-run').onclick = runTest;
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

/* ---------- start ---------- */
const hidden = recall('hidden', []);
const saved = (await store.allDocs()) || [];
for (const s of SAMPLES) if (!hidden.includes(s.id)) {
  const doc = buildDocument({ ...s, blocks: blocksFromText(s.text), sample: true });
  const old = saved.find((d) => d.id === s.id);
  if (old?.vectors?.length === doc.chunks.length && old.chunks.every((c, i) => c.text === doc.chunks[i].text)) doc.vectors = old.vectors;
  lib.add(doc);
}
for (const d of saved) if (!d.sample) lib.add(d);
openDoc(lib.docs.has('s-fees') ? 's-fees' : [...lib.docs.keys()][0] || null);
drawDocs();
setState('Loading the search model', 0);
if (lib.docs.has('s-fees')) $('thread').append(el('article', { className: 'qa', id: 'hello' }, el('h3', { textContent: IDEAS[0] }), el('div', { className: 'wait' }, el('i'), el('i'), el('i')), el('p', { className: 'hint', textContent: 'The search model is loading. It is a 24 MB download the first time. You can already ask: until it is ready, the search matches words only.' })));
try {
  await models.loadModel((e) => { if (e.type === 'progress' && e.total > 1e6) setState(`Loading the search model: ${mb(e.loaded)} of ${mb(e.total)} MB`, e.loaded / e.total); });
  setState('Reading the documents');
  for (const d of [...lib.docs.values()]) await vectors(d);
  ready = true;
  for (const d of [...lib.docs.values()]) await vectors(d); // files added while the model loaded
  setState('Ready. Searches by words and by meaning.');
} catch (e) {
  console.error(e); failed = true;
  setState('The search model did not load, so searches match words only. Reload to try again.');
}
const hello = $('hello');
if (hello) { hello.remove(); if (!$('thread').children.length) ask(IDEAS[0], { quiet: true }); }
if (new URLSearchParams(location.search).has('test')) globalThis.footnote = { runTest, lib, ask };
