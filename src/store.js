// Where the data lives: IndexedDB on this device ('vfd-vault' database: the record in 'kv', photos in
// 'photos'). If IndexedDB can't be opened (some private-browsing modes), the record falls back to
// localStorage and photos to memory, and the app says so. Every access is wrapped: a storage failure
// shows a message, it never crashes the app or throws away what's on screen.

const DB = 'vfd-vault';
const LS_KEY = 'vfdvault.state';

export function createStore({ indexedDB: idb = globalThis.indexedDB, localStorage: ls = safeLocalStorage() } = {}) {
  let dbp = null;
  let mode = 'idb'; // 'idb' | 'local' | 'memory'
  const memPhotos = new Map();
  let memState = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      try {
        if (!idb) throw new Error('no indexedDB');
        const r = idb.open(DB, 1);
        r.onupgradeneeded = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos');
        };
        r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); resolve(db); };
        r.onerror = () => reject(r.error || new Error('open failed'));
        r.onblocked = () => reject(new Error('blocked'));
      } catch (e) { reject(e); }
    });
    dbp.catch(() => { mode = ls ? 'local' : 'memory'; });
    return dbp;
  }

  function tx(store, kind, fn) {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(store, kind);
      let out;
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error || new Error('transaction failed'));
      t.onabort = () => reject(t.error || new Error('transaction aborted'));
      const req = fn(t.objectStore(store));
      if (req) req.onsuccess = () => { out = req.result; };
    }));
  }

  // Saves run one after another, so a slow write can never land after a newer one.
  let queue = Promise.resolve();
  const serial = (fn) => (queue = queue.then(fn, fn));

  return {
    get mode() { return mode; },

    /** @returns {Promise<{ raw: any, ok: boolean }>} the saved record (null if none) */
    async loadRaw() {
      try {
        const raw = await tx('kv', 'readonly', (s) => s.get('state'));
        if (raw != null) return { raw, ok: true };
        // Nothing in IndexedDB yet: pick up a record saved while IndexedDB was unavailable.
        const local = readLocal(ls);
        return { raw: local, ok: true };
      } catch {
        try { return { raw: readLocal(ls) ?? memState, ok: true }; } catch { return { raw: memState, ok: false }; }
      }
    },

    /** @returns {Promise<boolean>} true when the record is safely stored on the device */
    save(state) {
      return serial(async () => {
        memState = state;
        try { await tx('kv', 'readwrite', (s) => s.put(state, 'state')); return true; }
        catch {
          try { ls.setItem(LS_KEY, JSON.stringify(state)); mode = 'local'; return true; }
          catch { mode = 'memory'; return false; }
        }
      });
    },

    async putPhoto(id, blob) {
      memPhotos.set(id, blob);
      try { await tx('photos', 'readwrite', (s) => s.put(blob, id)); memPhotos.delete(id); return true; } catch { return false; }
    },
    async getPhoto(id) {
      if (memPhotos.has(id)) return memPhotos.get(id);
      try { return (await tx('photos', 'readonly', (s) => s.get(id))) || null; } catch { return null; }
    },
    async deletePhoto(id) {
      memPhotos.delete(id);
      try { await tx('photos', 'readwrite', (s) => s.delete(id)); } catch { /* nothing to remove */ }
    },
    async photoIds() {
      try { const keys = await tx('photos', 'readonly', (s) => s.getAllKeys()); return [...new Set([...(keys || []), ...memPhotos.keys()])]; }
      catch { return [...memPhotos.keys()]; }
    },

    /** Deletes everything this app saved on the device. */
    async clearAll() {
      memPhotos.clear(); memState = null;
      try { ls.removeItem(LS_KEY); } catch { /* ignore */ }
      try { await tx('kv', 'readwrite', (s) => s.clear()); await tx('photos', 'readwrite', (s) => s.clear()); return true; } catch { return mode !== 'idb'; }
    },
  };
}

function readLocal(ls) {
  const s = ls?.getItem(LS_KEY);
  if (!s) return null;
  try { return JSON.parse(s); } catch { return null; }
}

function safeLocalStorage() {
  try { const ls = globalThis.localStorage; ls.getItem('x'); return ls; } catch { return null; }
}

/** Ask the browser not to clear this app's storage under pressure. Quiet if refused. */
export async function askToPersist() {
  try { if (navigator.storage?.persisted && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* not supported */ }
}

/** A stored photo as a data: URL for a backup file. Rejects if the stored value isn't readable image data. */
export async function blobToDataUrl(blob) {
  if (!blob || typeof blob.arrayBuffer !== 'function') throw new Error('not a photo');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(bin)}`;
}

export function dataUrlToBlob(url) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

/**
 * Re-draws a photo smaller as JPEG. Re-encoding also drops the camera's EXIF data (GPS location,
 * phone model, time), so nothing but the picture is kept.
 */
export function shrinkPhoto(file, max = 1280) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || '')) { reject(new Error('not an image')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * s));
      c.height = Math.max(1, Math.round(img.naturalHeight * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', 0.78);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable image')); };
    img.src = url;
  });
}
