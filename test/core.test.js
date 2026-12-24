import test from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences, blocksFromText, buildDocument, Keywords, fuse, byMeaning, confidence, pickSentences, withContext, tokens, embedText, runs } from '../js/core.js';
import { SAMPLES, CHECKS } from '../js/samples.js';

const docs = SAMPLES.map((s) => buildDocument({ ...s, blocks: blocksFromText(s.text) }));

test('sentences: abbreviations and decimals do not split', () => {
  assert.deepEqual(splitSentences('Dr. Rao charges 1.5 percent. See Fig. 2 for why. Done!'), ['Dr. Rao charges 1.5 percent.', 'See Fig. 2 for why.', 'Done!']);
});
test('tokens: stop words go, plurals and tenses meet, thousands separators vanish', () => {
  assert.deepEqual(tokens('The guests stopped'), tokens('a guest stopping'));
  assert.deepEqual(tokens('14,500'), ['14500']);
});
test('markdown: tables keep their column names in every row', () => {
  const b = blocksFromText('# T\n| Room | Rent |\n| --- | --- |\n| Studio | 21,000 |');
  assert.equal(b[1].text, 'Studio: Rent 21,000.');
});
test('passages: cover every sentence, never cross a heading', () => {
  for (const d of docs) {
    const seen = new Set();
    for (const c of d.chunks) for (let i = c.start; i <= c.end; i++) { seen.add(i); assert.equal(d.sentences[i].heading, c.heading); }
    assert.equal(seen.size, d.sentences.length);
  }
});
test('passages: a single huge sentence still terminates', () => {
  const d = buildDocument({ id: 'x', name: 'x', blocks: [{ kind: 'p', text: 'word '.repeat(500) + 'end. Next one. Last one.' }] });
  assert.ok(d.chunks.length >= 2 && d.chunks.length < 6);
});
test('empty input makes an empty document', () => {
  assert.equal(buildDocument({ id: 'x', name: 'x', blocks: blocksFromText('  \n ') }).chunks.length, 0);
});
test('fusion rewards agreement between lists', () => {
  const r = fuse([[{ id: 'a' }, { id: 'b' }], [{ id: 'c' }, { id: 'b' }]]);
  assert.equal(r[0].id, 'b');
});
test('meaning search sorts by cosine', () => {
  assert.equal(byMeaning([1, 0], new Map([['x', [0, 1]], ['y', [1, 0]]]))[0].id, 'y');
});
test('confidence refuses when evidence is thin', () => {
  assert.equal(confidence({ meaning: 0.2, coverage: 0.9 }), 'none');
  assert.equal(confidence({ meaning: 0.45, coverage: 0 }), 'weak');
  assert.equal(confidence({ meaning: 0.7, coverage: 0.6 }), 'good');
  assert.equal(confidence({ meaning: null, coverage: 0.1 }), 'none');
});
test('picking drops near-repeats', () => {
  const p = pickSentences([{ score: 1, text: 'Rent is due on the 5th' }, { score: 0.99, text: 'Rent is due on the 5th.' }, { score: 0.9, text: 'Pay by card' }]);
  assert.equal(p.length, 2);
});
test('a sentence that starts with "It" brings the one before it', () => {
  const d = docs[1], i = d.sentences.findIndex((s) => s.text.startsWith('It is paid to'));
  const out = withContext([{ docId: d.id, i }], new Map([[d.id, d]]));
  assert.deepEqual(out.map((x) => x.i), [i - 1, i]);
});
test('every expected answer really is in its sample document', () => {
  for (const c of CHECKS) if (c.expect) assert.ok(docs.find((d) => d.id === c.doc).sentences.some((s) => s.text.includes(c.expect)), c.q);
});
test('keyword search alone finds most answers in the first three passages', () => {
  const chunks = docs.flatMap((d) => d.chunks.map((c) => ({ ...c, d })));
  const index = new Keywords(chunks.map((c) => ({ id: c.id, text: embedText(c.d, c) })));
  const asked = CHECKS.filter((c) => c.expect);
  const hits = asked.filter((c) => index.search(c.q).slice(0, 3).some((r) => chunks.find((x) => x.id === r.id).text.includes(c.expect)));
  assert.ok(hits.length >= asked.length * 0.6, `${hits.length}/${asked.length}`);
});
test('runs stay inside one paragraph and one passage', () => {
  for (const d of docs) for (const c of d.chunks) for (const r of runs(d, c)) {
    assert.ok(r.i >= c.start && r.i + r.n - 1 <= c.end);
    assert.equal(d.sentences[r.i].block, d.sentences[r.i + r.n - 1].block);
  }
});
