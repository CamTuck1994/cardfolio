// Your own scans and photos of cards. They are stored in this browser (IndexedDB) and never uploaded.
const DB_NAME = 'cardfolio-photos';
const STORE = 'photos';
const MAX_SIDE = 1100;           // longest side in pixels after resizing
const urls = new Map();          // holding id -> object URL
let db = null;

function open() {
  return new Promise((resolve) => {
    try {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}
function run(mode, fn) {
  return new Promise((resolve) => {
    if (!db) return resolve();
    try {
      const tx = db.transaction(STORE, mode);
      fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (e) { resolve(); }
  });
}

export const photosReady = (async () => {
  db = await open();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const rq = db.transaction(STORE).objectStore(STORE).openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (c) { urls.set(c.key, URL.createObjectURL(c.value)); c.continue(); } else resolve();
      };
      rq.onerror = () => resolve();
    } catch (e) { resolve(); }
  });
})();

export const photoUrl = (id) => urls.get(id) || null;

async function shrink(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('That file is not an image. Choose a JPG, PNG or WebP photo.');
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('That image could not be read. Try a JPG or PNG.'); }
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process that image.'))), 'image/jpeg', 0.88));
}

export async function setPhoto(id, file) {
  const blob = await shrink(file);
  await photosReady;
  await run('readwrite', (s) => s.put(blob, id));
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  urls.set(id, URL.createObjectURL(blob));
}
export async function removePhoto(id) {
  await photosReady;
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  await run('readwrite', (s) => s.delete(id));
}
export function removePhotos(ids) { return Promise.all(ids.map(removePhoto)); }
