// Images des documents de scène (lettres, photos, plans…) : sur l'appareil du MJ, dans IndexedDB.
// Les scénarios sont dans localStorage (5 Mo environ) : les images n'y tiendraient pas.
const DB = 'insmv-docs';
const ST = 'img';
let opening = null;
const open = () => (opening ||= new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => { opening = null; reject(r.error); };
}));
async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(ST, mode);
    const req = fn(t.objectStore(ST));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Stockage refusé'));
  });
}
const cache = new Map();

export const docImg = {
  peek: (id) => cache.get(id),
  async get(id) {
    if (cache.has(id)) return cache.get(id);
    const v = await run('readonly', (s) => s.get(id)).catch(() => undefined);
    if (v) cache.set(id, v);
    return v;
  },
  async put(id, data) { cache.set(id, data); await run('readwrite', (s) => s.put(data, id)); },
  async remove(id) { cache.delete(id); await run('readwrite', (s) => s.delete(id)).catch(() => {}); },
};
