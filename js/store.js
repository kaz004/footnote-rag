// Documents and their vectors live in this browser's IndexedDB. If it is
// unavailable (private windows, for example) everything still works in memory.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('footnote', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  try {
    const db = await open();
    return await new Promise((ok, no) => {
      const tx = db.transaction('docs', mode);
      const req = fn(tx.objectStore('docs'));
      tx.oncomplete = () => { db.close(); ok(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); no(tx.error); };
    });
  } catch { return null; }
}
export const allDocs = () => run('readonly', (s) => s.getAll());
export const putDoc = (d) => run('readwrite', (s) => s.put(d));
export const dropDoc = (id) => run('readwrite', (s) => s.delete(id));
