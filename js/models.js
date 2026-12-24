// Promise wrapper around the model worker.
let worker, next = 1;
const waiting = new Map();

function start() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id);
    if (!w) return;
    if (data.type === 'done') { waiting.delete(data.id); w.resolve(data.value); }
    else if (data.type === 'error') { waiting.delete(data.id); w.reject(new Error(data.message)); }
    else w.on?.(data);
  };
  worker.onerror = (e) => {
    for (const w of waiting.values()) w.reject(new Error(e.message || 'The model could not start'));
    waiting.clear();
    worker = null;
  };
}

function call(job, args, on) {
  if (!worker) start();
  const id = next++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, on });
    worker.postMessage({ id, job, ...args });
  });
}

export const loadModel = (on) => call('load', {}, on);
export const embed = (texts, on) => (texts.length ? call('embed', { texts }, on) : Promise.resolve([]));
