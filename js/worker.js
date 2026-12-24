// Runs the search model off the main thread. Its files come from the Hugging Face hub the
// first time and from the browser cache after that. Document text never leaves here.
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

const EMBED = 'Xenova/all-MiniLM-L6-v2';
let embedder;

const progress = (id) => (e) => {
  if (e.status === 'progress_total') postMessage({ id, type: 'progress', loaded: e.loaded, total: e.total });
};
const once = (make) => { let p; return (id) => (p ??= make(id).catch((e) => { p = null; throw e; })); };
const loadEmbedder = once(async (id) => (embedder = await pipeline('feature-extraction', EMBED, { dtype: 'q8', device: 'wasm', progress_callback: progress(id) })));

const jobs = {
  async load(id) { await loadEmbedder(id); },
  async embed(id, { texts }) {
    await loadEmbedder(id);
    const out = Array(texts.length);
    // Short with short, long with long: less padding, so less wasted work.
    const order = texts.map((_, i) => i).sort((a, b) => texts[a].length - texts[b].length);
    for (let i = 0; i < order.length; i += 8) {
      const part = order.slice(i, i + 8);
      const t = await embedder(part.map((n) => texts[n]), { pooling: 'mean', normalize: true });
      const d = t.dims[1];
      part.forEach((n, j) => { out[n] = new Float32Array(t.data.slice(j * d, (j + 1) * d)); });
      postMessage({ id, type: 'step', done: Math.min(i + 8, texts.length), of: texts.length });
    }
    return out;
  },
};

addEventListener('message', async ({ data: { id, job, ...args } }) => {
  try { postMessage({ id, type: 'done', value: await jobs[job](id, args) }); }
  catch (e) { postMessage({ id, type: 'error', message: String(e?.message || e) }); }
});
