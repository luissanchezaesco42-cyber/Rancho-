/**
 * Motor de sincronización entre dispositivos.
 *
 * Los datos siguen viviendo en el teléfono (localStorage) y la app funciona igual sin internet. El motor solo:
 *   · detecta qué registros cambiaron en este teléfono y los sube (o sube una marca de borrado), y
 *   · aplica en este teléfono los cambios que llegan de la nube.
 * Gana el cambio más reciente de cada registro (hora del dispositivo). Los contadores de numeración nunca bajan.
 * No conoce Firebase: habla con una "nube" (remote) que cumple la interfaz de más abajo, así se prueba sin red.
 *
 * remote: put(col, id, doc) · putFile(id, dataUrl) · getFile(id) · getAll(col) · subscribe(col, cb) · isEmpty()
 * local:  get(key) · set(key, value) · loadMeta() · saveMeta(meta)
 */

export const LISTS = ['clients', 'products', 'quotes', 'remisiones'];
export const COUNTERS = ['counter', 'remCounter'];
export const SETTINGS = 'settings';
const FILE_MIN_CHARS = 1500; // las imágenes se guardan aparte: un documento de la nube admite ~1 MB

/** Huella de 53 bits para detectar cambios (no es criptográfica). */
export function hashOf(value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Saca las imágenes grandes (data:) del registro y deja una referencia { __file }. */
export function externalize(value) {
  const files = {};
  const walk = (v) => {
    if (typeof v === 'string') {
      if (v.startsWith('data:') && v.length > FILE_MIN_CHARS) {
        const id = `${hashOf(v)}-${v.length}`;
        files[id] = v;
        return { __file: id };
      }
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return { data: walk(value), files };
}

/** Vuelve a poner las imágenes. Si falta alguna lanza un error para reintentar más tarde. */
export async function internalize(value, getFile) {
  const walk = async (v) => {
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    if (v && typeof v === 'object') {
      if (typeof v.__file === 'string' && Object.keys(v).length === 1) {
        const url = await getFile(v.__file);
        if (!url) throw new Error(`Falta la imagen ${v.__file}`);
        return url;
      }
      return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await walk(x)])));
    }
    return v;
  };
  return walk(value);
}

export function createEngine({ local, remote, now = () => Date.now(), onChange = () => {}, onState = () => {} }) {
  const meta = local.loadMeta() || {};
  meta.lists ||= {};
  for (const l of LISTS) meta.lists[l] ||= {};
  meta.company ||= null;
  meta.counters ||= { counter: 0, remCounter: 0 };
  meta.files ||= {};
  const save = () => local.saveMeta(meta);

  let pending = 0;
  let error = null;
  let queue = Promise.resolve();
  let unsubs = [];
  const unresolved = new Map();

  const state = () => ({ pending, error: error ? String(error.message || error) : null, unresolved: unresolved.size });
  const emit = () => onState(state());
  const run = (fn) => {
    const next = queue.then(fn, fn);
    queue = next.catch((e) => { error = e; emit(); });
    return next;
  };
  /** Emite una escritura a la nube sin esperar la confirmación (sin internet se confirma más tarde). */
  const track = (p) => {
    pending += 1;
    emit();
    Promise.resolve(p).then(() => { error = null; }, (e) => { error = e; }).finally(() => { pending -= 1; emit(); });
  };
  const stamp = (prev) => Math.max(now(), (prev || 0) + 1);

  // ---------- este teléfono → nube ----------
  function pushRecord(col, id, rec, prevT) {
    const t = stamp(prevT);
    const { data, files } = externalize(rec);
    for (const [fid, url] of Object.entries(files)) {
      if (!meta.files[fid]) { meta.files[fid] = 1; track(remote.putFile(fid, url)); }
    }
    track(remote.put(col, id, { data, updatedAt: t, deleted: false }));
    return t;
  }

  function pushList(col) {
    const m = meta.lists[col];
    const list = local.get(col) || [];
    const seen = new Set();
    for (const rec of list) {
      seen.add(rec.id);
      const h = hashOf(rec);
      if (m[rec.id]?.h === h) continue;
      m[rec.id] = { h, t: pushRecord(col, rec.id, rec, m[rec.id]?.t) };
    }
    for (const id of Object.keys(m)) {
      if (seen.has(id) || m[id].deleted) continue;
      const t = stamp(m[id].t);
      track(remote.put(col, id, { deleted: true, updatedAt: t }));
      m[id] = { deleted: true, t };
    }
    save();
  }

  function pushCompany() {
    const company = local.get('company');
    if (!company || !Object.keys(company).length) return;
    const h = hashOf(company);
    if (meta.company?.h === h) return;
    meta.company = { h, t: pushRecord(SETTINGS, 'company', company, meta.company?.t) };
    save();
  }

  function pushCounters() {
    const mine = Object.fromEntries(COUNTERS.map((k) => [k, Number(local.get(k)) || 0]));
    if (COUNTERS.every((k) => mine[k] <= (meta.counters[k] || 0))) return;
    const merged = Object.fromEntries(COUNTERS.map((k) => [k, Math.max(mine[k], meta.counters[k] || 0)]));
    track(remote.put(SETTINGS, 'counters', { data: merged, updatedAt: stamp(meta.countersT), deleted: false }));
    meta.countersT = stamp(meta.countersT);
    meta.counters = merged;
    save();
  }

  const pushAll = () => { LISTS.forEach(pushList); pushCompany(); pushCounters(); };

  /** El almacenamiento avisa que escribió `key` (no se llama cuando el motor escribe). */
  const notifyLocalWrite = (key) => run(() => {
    if (LISTS.includes(key)) pushList(key);
    else if (key === 'company') pushCompany();
    else if (COUNTERS.includes(key)) pushCounters();
  });

  // ---------- nube → este teléfono ----------
  async function applyDoc(col, id, doc) {
    if (col === SETTINGS) return applySetting(id, doc);
    const m = meta.lists[col];
    if (!m) return false;
    const cur = m[id];
    if (cur && cur.t >= doc.updatedAt) return false;
    // Un cambio hecho aquí que todavía no se subió es más nuevo que lo que llegó: se conserva y se sube.
    const mine = (local.get(col) || []).find((r) => r.id === id);
    if (cur && mine && cur.h !== hashOf(mine) && doc.updatedAt <= now()) { pushList(col); return false; }
    if (doc.deleted) {
      local.set(col, (local.get(col) || []).filter((r) => r.id !== id));
      m[id] = { deleted: true, t: doc.updatedAt };
    } else {
      const rec = await internalize(doc.data, remote.getFile);
      const list = (local.get(col) || []).slice();
      const i = list.findIndex((r) => r.id === id);
      if (i >= 0) list[i] = rec; else list.push(rec);
      local.set(col, list);
      m[id] = { h: hashOf(rec), t: doc.updatedAt };
    }
    save();
    onChange({ col, id });
    return true;
  }

  async function applySetting(id, doc) {
    if (id === 'company') {
      if (meta.company && meta.company.t >= doc.updatedAt) return false;
      const mine = local.get('company');
      if (meta.company && mine && Object.keys(mine).length && meta.company.h !== hashOf(mine) && doc.updatedAt <= now()) { pushCompany(); return false; }
      const rec = await internalize(doc.data, remote.getFile);
      local.set('company', rec);
      meta.company = { h: hashOf(rec), t: doc.updatedAt };
      save();
      onChange({ col: SETTINGS, id });
      return true;
    }
    if (id === 'counters') {
      let raised = false;
      for (const k of COUNTERS) {
        const remoteN = Number(doc.data?.[k]) || 0;
        meta.counters[k] = Math.max(meta.counters[k] || 0, remoteN);
        if (remoteN > (Number(local.get(k)) || 0)) { local.set(k, remoteN); raised = true; }
      }
      meta.countersT = Math.max(meta.countersT || 0, doc.updatedAt);
      save();
      if (raised) onChange({ col: SETTINGS, id });
      return raised;
    }
    return false;
  }

  async function receive(col, changes) {
    for (const { id, doc } of changes) {
      const key = `${col}/${id}`;
      try {
        await applyDoc(col, id, doc);
        unresolved.delete(key);
      } catch {
        unresolved.set(key, { col, id, doc });
      }
    }
    emit();
  }

  const retryUnresolved = () => run(async () => {
    const items = [...unresolved.values()];
    for (const { col, id, doc } of items) await receive(col, [{ id, doc }]);
  });

  // ---------- arranque ----------
  /** mode 'merge': une lo de este teléfono con lo de la nube. 'replace': descarta lo local y toma la nube. */
  async function start({ mode = 'merge' } = {}) {
    await queue;
    if (mode === 'replace') {
      for (const l of LISTS) { local.set(l, []); meta.lists[l] = {}; }
      local.set('company', {});
      for (const k of COUNTERS) local.set(k, 0);
      meta.company = null;
      meta.counters = { counter: 0, remCounter: 0 };
      meta.countersT = 0;
      save();
    }
    await run(async () => {
      for (const col of [...LISTS, SETTINGS]) {
        const docs = await remote.getAll(col);
        await receive(col, docs.map(({ id, ...doc }) => ({ id, doc })));
      }
      pushAll();
    });
    for (const col of [...LISTS, SETTINGS]) {
      unsubs.push(remote.subscribe(col, (changes) => run(() => receive(col, changes))));
    }
    emit();
  }

  const stop = () => { unsubs.forEach((u) => u()); unsubs = []; };
  const flush = () => queue;
  /** Olvida el vínculo con la nube (al cerrar sesión): los datos del teléfono se quedan. */
  const unlink = () => {
    stop();
    for (const l of LISTS) meta.lists[l] = {};
    meta.company = null; meta.counters = { counter: 0, remCounter: 0 }; meta.countersT = 0; meta.files = {};
    save();
  };

  return { start, stop, unlink, flush, notifyLocalWrite, retryUnresolved, state, pushAll: () => run(pushAll) };
}
