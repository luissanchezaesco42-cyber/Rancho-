import { createEngine, LISTS, COUNTERS } from '../src/lib/sync/engine.js';

export const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
export const IMG = (c) => `data:image/jpeg;base64,${c.repeat(5000)}`;

/** Una "nube" compartida y varios dispositivos conectados a ella (con modo sin conexión). */
export function makeCloud() {
  const docs = {};
  const files = new Map();
  const devices = [];
  const col = (c) => (docs[c] ||= new Map());
  const deliver = (c, changes) => devices.forEach((d) => d.online && d.subs.filter((s) => s.col === c).forEach((s) => Promise.resolve().then(() => s.cb(changes))));
  const apply = (c, id, doc) => { col(c).set(id, doc); deliver(c, [{ id, doc }]); };
  return {
    docs, files, puts: [],
    inject: (c, id, doc) => deliver(c, [{ id, doc }]),
    connect() {
      const dev = { online: true, outbox: [], subs: [] };
      devices.push(dev);
      const later = (fn) => (dev.online ? (fn(), Promise.resolve()) : new Promise((res) => dev.outbox.push(() => { fn(); res(); })));
      const remote = {
        put: (c, id, doc) => { this.puts.push([c, id]); return later(() => apply(c, id, doc)); },
        putFile: (id, url) => later(() => files.set(id, url)),
        getFile: async (id) => files.get(id) ?? null,
        getAll: async (c) => [...col(c)].map(([id, d]) => ({ id, ...d })),
        subscribe(c, cb) {
          const s = { col: c, cb }; dev.subs.push(s);
          Promise.resolve().then(() => { const all = [...col(c)].map(([id, doc]) => ({ id, doc })); if (all.length) cb(all); });
          return () => { dev.subs = dev.subs.filter((x) => x !== s); };
        },
        isEmpty: async () => Object.values(docs).every((m) => m.size === 0),
      };
      return { remote, offline: () => { dev.online = false; }, online() {
        dev.online = true;
        dev.outbox.splice(0).forEach((f) => f());
        for (const s of dev.subs) { const all = [...col(s.col)].map(([id, doc]) => ({ id, doc })); if (all.length) Promise.resolve().then(() => s.cb(all)); }
      } };
    },
  };
}

export function makeDevice(cloud, { clock = { t: 1000 }, store = {}, meta = null } = {}) {
  const conn = cloud.connect();
  const data = { ...store };
  const local = {
    data,
    get: (k) => data[k] ?? (LISTS.includes(k) ? [] : COUNTERS.includes(k) ? 0 : {}),
    set: (k, v) => { data[k] = structuredClone(v); },
    loadMeta: () => (meta ? structuredClone(meta) : null),
    saveMeta: (m) => { meta = structuredClone(m); },
  };
  const changes = [];
  const engine = createEngine({ local, remote: conn.remote, now: () => clock.t, onChange: (c) => changes.push(c) });
  /** Edita como lo haría la app: guarda y avisa al motor. */
  const edit = (key, fn) => { data[key] = fn(structuredClone(local.get(key))); return engine.notifyLocalWrite(key); };
  return { local, engine, conn, changes, edit, clock, meta: () => meta };
}

export const quote = (id, extra = {}) => ({ id, number: `COT-${id}`, status: 'draft', items: [], client: { name: 'ACME' }, ...extra });

