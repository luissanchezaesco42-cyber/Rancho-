import { todayISO } from './format.js';
import { RUT } from './brand.js';
import { transitionError, NEW_QUOTE_STATUSES, activeRemisiones, conversionState, quoteDelivery, findClientDuplicate, findProductDuplicate } from './workflow.js';

const P = 'cotizador.';

export const STATUSES = [['draft', 'Borrador'], ['sent', 'Enviada'], ['approved', 'Aprobada'], ['rejected', 'Rechazada']];
export const statusLabel = (s) => (STATUSES.find(([k]) => k === s) || STATUSES[0])[1];

export const REMISION_STATUSES = [['pending', 'Pendiente'], ['delivered', 'Entregada'], ['cancelled', 'Anulada']];
export const remisionStatusLabel = (s) => (REMISION_STATUSES.find(([k]) => k === s) || REMISION_STATUSES[0])[1];

export const MAX_ATTACHMENTS = 5;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(P + key);
    if (raw == null) return fallback;
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
const writeListeners = new Set();
/** Avisa cada vez que la app guarda datos (lo usa la sincronización). Devuelve la función para dejar de escuchar. */
export const onStoreWrite = (fn) => { writeListeners.add(fn); return () => writeListeners.delete(fn); };

function write(key, value, silent = false) {
  try {
    localStorage.setItem(P + key, JSON.stringify(value));
  } catch (e) {
    if (e?.name === 'QuotaExceededError' || /quota/i.test(String(e?.message))) {
      throw new Error('No hay espacio para guardar. Elimina anexos o cotizaciones antiguas y vuelve a intentarlo.');
    }
    throw e;
  }
  if (!silent) for (const fn of writeListeners) { try { fn(key); } catch { /* la sincronización nunca debe impedir guardar */ } }
}
const newId = () => crypto.randomUUID();

/** Acceso para el motor de sincronización: escribe sin volver a avisar y guarda su propio estado aparte. */
export const syncStorage = {
  get: (key) => read(key, key === 'company' ? {} : key === 'counter' || key === 'remCounter' ? 0 : []),
  set: (key, value) => write(key, value, true),
  loadMeta: () => read('sync', null),
  saveMeta: (meta) => write('sync', meta, true),
};

export const defaultCompany = () => ({
  name: '', nit: '', address: '', city: '', phone: '', email: '',
  logoDataUrl: null, signatureDataUrl: null, defaultIva: 19, quotePrefix: 'COT', remisionPrefix: 'REM', operator: '',
});

/** Empresa guardada sobre los valores por defecto; lo vacío se completa con los datos del RUT. */
export function loadCompany() {
  const c = read('company', {});
  const merged = { ...defaultCompany(), ...(typeof c === 'object' && !Array.isArray(c) ? c : {}) };
  for (const key of Object.keys(RUT)) if (!String(merged[key] ?? '').trim()) merged[key] = RUT[key];
  return merged;
}
export function saveCompany(c) {
  write('company', c);
}

/** Prefijo válido: letras y números en mayúscula, máx. 6; vacío usa el valor por defecto. */
export const sanitizePrefix = (p, fallback = 'COT') => String(p ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || fallback;

function readList(key) {
  const v = read(key, []);
  return Array.isArray(v) ? v : [];
}
function upsert(key, obj) {
  const list = readList(key);
  const saved = { ...obj, id: obj.id || newId() };
  const i = list.findIndex((x) => x.id === saved.id);
  if (i >= 0) list[i] = saved;
  else list.push(saved);
  write(key, list);
  return saved;
}
function remove(key, id) {
  write(key, readList(key).filter((x) => x.id !== id));
}

export const listClients = () => readList('clients');
export function saveClient(c) {
  const dup = findClientDuplicate(c, listClients());
  if (dup) throw new Error(`Ya existe un cliente con ese NIT o cédula: ${dup.name}.`);
  return upsert('clients', c);
}
export const deleteClient = (id) => remove('clients', id);

/** Guarda varios registros en una sola escritura (importación de tablas). Cada uno lleva `id` si es una actualización. */
function bulk(key, records) {
  const list = readList(key);
  const byId = new Map(list.map((x, i) => [x.id, i]));
  let added = 0; let updated = 0;
  for (const r of records) {
    if (r.id && byId.has(r.id)) { list[byId.get(r.id)] = r; updated += 1; } else { list.push({ ...r, id: newId() }); added += 1; }
  }
  write(key, list);
  return { added, updated };
}
export const importClients = (records) => bulk('clients', records);
export const importProducts = (records) => bulk('products', records);

export const listProducts = () => readList('products');
export function saveProduct(p) {
  const dup = findProductDuplicate(p, listProducts());
  if (dup) throw new Error(`Ya existe un producto con esa referencia: ${dup.description || dup.ref}.`);
  return upsert('products', p);
}
export const deleteProduct = (id) => remove('products', id);

const seqOf = (d) => d.seq ?? (parseInt(String(d.number).match(/(\d+)$/)?.[1], 10) || 0);

/** Colección de documentos numerados (cotizaciones, remisiones): contador propio, prefijo de la empresa, orden de creación. */
function docStore({ key, counterKey, prefixField, defaultPrefix, defaults }) {
  const normalize = (d) => {
    const out = { ...defaults(), ...d };
    // Cada ítem lleva un identificador estable: las remisiones lo usan para saber qué parte de la cotización entregan.
    if (Array.isArray(out.items)) out.items = out.items.map((it, i) => (it.lid ? it : { ...it, lid: `l${i + 1}` }));
    return out;
  };
  const list = () => readList(key).map(normalize).sort((a, b) => seqOf(b) - seqOf(a));
  const peek = () => (Number(read(counterKey, 0)) || 0) + 1;
  const take = () => {
    const n = peek();
    write(counterKey, n);
    return { number: `${sanitizePrefix(loadCompany()[prefixField], defaultPrefix)}-${String(n).padStart(4, '0')}`, seq: n };
  };
  return {
    list,
    get: (id) => list().find((d) => d.id === id),
    peek,
    setNext: (n) => write(counterKey, Math.max(0, Math.floor(Number(n) || 1) - 1)),
    save: (d) => {
      const s = normalize(d);
      if (!s.id) s.id = newId();
      if (!s.number) Object.assign(s, take());
      return upsert(key, s);
    },
    remove: (id) => remove(key, id),
    raw: () => readList(key),
    counter: () => Number(read(counterKey, 0)) || 0,
    restore: (items, counter) => { write(key, items); write(counterKey, Number(counter) || 0); },
  };
}

// Las cotizaciones guardadas antes de existir estado/retenciones/anexos/historial se completan con valores por defecto.
const quotesDb = docStore({
  key: 'quotes', counterKey: 'counter', prefixField: 'quotePrefix', defaultPrefix: 'COT',
  defaults: () => ({ status: 'draft', retefuentePct: 0, reteivaPct: 0, reteicaPct: 0, attachments: [], history: [], createdBy: '' }),
});
export const listQuotes = quotesDb.list;
export const getQuote = quotesDb.get;
export const getNextNumber = quotesDb.peek;
export const setNextNumber = quotesDb.setNext;

/** Quién hace los cambios (se configura en Mi empresa). Queda en el historial de cada cotización. */
export const currentActor = () => String(loadCompany().operator || '').trim() || 'Sin nombre';

const STATUS_EVENT = {
  draft: ['draft', 'Devuelta a borrador'], sent: ['sent', 'Marcada como enviada'],
  approved: ['approved', 'Aprobada'], rejected: ['rejected', 'Rechazada'],
};
const event = (action, text) => ({ at: new Date().toISOString(), by: currentActor(), action, text });
const CONTENT_KEYS = ['client', 'items', 'date', 'validDays', 'paymentTerms', 'seller', 'notes', 'retefuentePct', 'reteivaPct', 'reteicaPct'];
const contentOf = (q) => JSON.stringify(CONTENT_KEYS.map((k) => (k === 'items' ? (q.items || []).map(({ lid: _l, ...it }) => it) : q[k])));

export function saveQuote(d) {
  const prev = d.id ? quotesDb.raw().find((x) => x.id === d.id) : null;
  const draft = { ...d };
  const history = [...(draft.history || prev?.history || [])];
  if (!prev) {
    if (!NEW_QUOTE_STATUSES.includes(draft.status || 'draft')) throw new Error('Una cotización nueva solo puede guardarse como borrador o enviada.');
    draft.createdBy = draft.createdBy || currentActor();
    if (!history.length) history.push(event('created', 'Creada'));
    if (draft.status === 'sent') history.push(event('sent', 'Marcada como enviada'));
  } else {
    const before = quotesDb.list().find((x) => x.id === prev.id);
    if (before.status !== draft.status) {
      const err = transitionError(before, draft.status, remisionsDb.raw());
      if (err) throw new Error(err);
      const [action, text] = STATUS_EVENT[draft.status];
      history.push(event(action, text));
    }
    if (contentOf(before) !== contentOf(draft)) history.push(event('edited', 'Modificada'));
  }
  draft.history = history;
  return quotesDb.save(draft);
}

export function deleteQuote(id) {
  const q = getQuote(id);
  if (q && activeRemisiones(id, remisionsDb.raw()).length) throw new Error(`${q.number} tiene remisiones; anúlalas o elimínalas antes de borrar la cotización.`);
  quotesDb.remove(id);
}

export function setQuoteStatus(id, status) {
  const q = getQuote(id);
  if (!q) throw new Error('Cotización no encontrada');
  return saveQuote({ ...q, status });
}

export function duplicateQuote(id) {
  const q = getQuote(id);
  if (!q) throw new Error('Cotización no encontrada');
  const copy = structuredClone(q);
  delete copy.id;
  delete copy.number;
  delete copy.seq;
  copy.date = todayISO();
  copy.status = 'draft';
  copy.createdBy = '';
  copy.history = [event('created', `Creada como copia de ${q.number}`)];
  return saveQuote(copy);
}

const remisionsDb = docStore({
  key: 'remisiones', counterKey: 'remCounter', prefixField: 'remisionPrefix', defaultPrefix: 'REM',
  defaults: () => ({ status: 'pending', showPrices: false, purchaseOrder: '', deliveryAddress: '', dispatchedBy: '', vehicle: '', notes: '', quoteNumber: '', quoteId: '', items: [] }),
});
export const listRemisiones = remisionsDb.list;
export const getRemision = remisionsDb.get;
export const getNextRemisionNumber = remisionsDb.peek;
export const setNextRemisionNumber = remisionsDb.setNext;
export function saveRemision(d) {
  const isNew = !d.id || !remisionsDb.raw().some((x) => x.id === d.id);
  const saved = remisionsDb.save(d);
  if (isNew && saved.quoteId) {
    const q = quotesDb.raw().find((x) => x.id === saved.quoteId);
    if (q) quotesDb.save({ ...q, history: [...(q.history || []), event('remision', `Remisión ${saved.number} creada`)] });
  }
  return saved;
}
export const deleteRemision = remisionsDb.remove;

export function setRemisionStatus(id, status) {
  const r = getRemision(id);
  if (!r) throw new Error('Remisión no encontrada');
  return saveRemision({ ...r, status });
}

export function duplicateRemision(id) {
  const r = getRemision(id);
  if (!r) throw new Error('Remisión no encontrada');
  const copy = structuredClone(r);
  delete copy.id;
  delete copy.number;
  delete copy.seq;
  copy.date = todayISO();
  copy.status = 'pending';
  return saveRemision(copy);
}

/**
 * Borrador (sin guardar) de una remisión a partir de una cotización aprobada: copia el cliente y solo lo que
 * aún falta entregar (entregas parciales). Devuelve { draft } o { error } con el motivo.
 */
export function remisionFromQuote(quoteId) {
  const q = getQuote(quoteId);
  if (!q) return { error: 'La cotización no existe.' };
  const all = remisionsDb.raw();
  const state = conversionState(q, all);
  if (!state.ok) return { error: state.reason };
  const delivery = quoteDelivery(q, all);
  const pendingOf = new Map(delivery.lines.map((l) => [l.lid, l.pending]));
  const items = q.items.filter((it) => pendingOf.get(it.lid) > 0).map((it) => ({ ...structuredClone(it), qty: pendingOf.get(it.lid) }));
  return {
    draft: {
      date: todayISO(), status: 'pending', showPrices: false, quoteId: q.id, quoteNumber: q.number,
      client: structuredClone(q.client), deliveryAddress: q.client?.address || '',
      purchaseOrder: '', dispatchedBy: q.seller || '', vehicle: '', notes: '', items,
    },
  };
}

/** Copia de seguridad de todos los datos en un solo texto JSON. */
export function exportAll() {
  return JSON.stringify({
    app: 'cotizador', version: 2, exportedAt: new Date().toISOString(),
    data: {
      company: loadCompany(), clients: listClients(), products: listProducts(),
      quotes: quotesDb.raw(), counter: quotesDb.counter(), remisiones: remisionsDb.raw(), remCounter: remisionsDb.counter(),
    },
  });
}

/** Restaura una copia de seguridad (reemplaza los datos actuales). Acepta copias de la versión 1 (sin remisiones). */
export function importAll(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es una copia de seguridad válida.');
  }
  const d = parsed?.data;
  if (parsed?.app !== 'cotizador' || !d || typeof d !== 'object' || !Array.isArray(d.clients) || !Array.isArray(d.products) || !Array.isArray(d.quotes)) {
    throw new Error('El archivo no es una copia de seguridad de Cotizador.');
  }
  const remisiones = Array.isArray(d.remisiones) ? d.remisiones : [];
  write('company', d.company && typeof d.company === 'object' ? d.company : {});
  write('clients', d.clients);
  write('products', d.products);
  quotesDb.restore(d.quotes, d.counter);
  remisionsDb.restore(remisiones, d.remCounter);
  return { quotes: d.quotes.length, clients: d.clients.length, products: d.products.length, remisiones: remisiones.length };
}
