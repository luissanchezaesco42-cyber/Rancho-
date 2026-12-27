import { describe, it, expect, vi, beforeEach } from 'vitest';

// Se reemplaza el SDK de Firebase por dobles para comprobar rutas y llamadas (la nube real se prueba con el teléfono).
const calls = [];
const state = { uid: 'U1', docs: {}, authCb: null };
vi.mock('firebase/app', () => ({ initializeApp: (c) => ({ cfg: c }) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({ get currentUser() { return state.uid ? { uid: state.uid } : null; } }),
  signInWithEmailAndPassword: vi.fn(async (_a, email, pw) => { if (pw === 'mala') { const e = new Error('x'); e.code = 'auth/invalid-credential'; throw e; } calls.push(['signIn', email]); }),
  signOut: vi.fn(async () => { calls.push(['signOut']); }),
  onAuthStateChanged: (_a, cb) => { state.authCb = cb; return () => {}; },
}));
vi.mock('firebase/firestore', () => ({
  initializeFirestore: (_app, opts) => { calls.push(['init', Object.keys(opts)]); return { db: 1 }; },
  persistentLocalCache: () => ({ persistent: true }),
  collection: (_db, ...p) => ({ path: p.join('/') }),
  doc: (_db, ...p) => ({ path: p.join('/') }),
  query: (c) => c,
  limit: () => null,
  setDoc: vi.fn(async (ref, data) => { state.docs[ref.path] = data; }),
  getDoc: vi.fn(async (ref) => ({ exists: () => ref.path in state.docs, data: () => state.docs[ref.path] })),
  getDocs: vi.fn(async (ref) => {
    const docs = Object.entries(state.docs).filter(([p]) => p.startsWith(`${ref.path}/`)).map(([p, d]) => ({ id: p.split('/').pop(), data: () => d }));
    return { docs, empty: docs.length === 0 };
  }),
  onSnapshot: (ref, ok) => { calls.push(['listen', ref.path]); ok({ docChanges: () => [{ type: 'added', doc: { id: 'a', data: () => ({ updatedAt: 1 }) } }, { type: 'removed', doc: { id: 'b', data: () => ({}) } }] }); return () => {}; },
}));

const { createFirebaseBackend } = await import('../src/lib/sync/firebaseRemote.js');
const CONFIG = { apiKey: 'k', authDomain: 'd', projectId: 'p', appId: 'a' };

beforeEach(() => { calls.length = 0; state.docs = {}; state.uid = 'U1'; });

describe('adaptador de Firebase', () => {
  it('usa copia local persistente (funciona sin internet)', () => {
    createFirebaseBackend(CONFIG);
    expect(calls[0]).toEqual(['init', ['localCache']]);
  });
  it('guarda cada registro bajo users/{uid}/{colección}/{id}', async () => {
    const { remote } = createFirebaseBackend(CONFIG);
    await remote.put('quotes', 'q1', { data: { a: 1 }, updatedAt: 5, deleted: false });
    expect(state.docs['users/U1/quotes/q1']).toEqual({ data: { a: 1 }, updatedAt: 5, deleted: false });
  });
  it('las imágenes van en users/{uid}/files y se leen de vuelta', async () => {
    const { remote } = createFirebaseBackend(CONFIG);
    await remote.putFile('f1', 'data:image/png;base64,AAAA');
    expect(await remote.getFile('f1')).toBe('data:image/png;base64,AAAA');
    expect(await remote.getFile('no-existe')).toBeNull();
  });
  it('rechaza imágenes que no caben en un documento', async () => {
    const { remote } = createFirebaseBackend(CONFIG);
    await expect(remote.putFile('f2', 'x'.repeat(960000))).rejects.toThrow(/demasiado grande/);
  });
  it('lee todo lo de una colección y no mezcla colecciones', async () => {
    const { remote } = createFirebaseBackend(CONFIG);
    await remote.put('quotes', 'q1', { updatedAt: 1 }); await remote.put('clients', 'c1', { updatedAt: 2 });
    expect((await remote.getAll('quotes')).map((d) => d.id)).toEqual(['q1']);
  });
  it('escuchar cambios ignora los borrados físicos (los borrados son marcas)', () => {
    const { remote } = createFirebaseBackend(CONFIG);
    const cb = vi.fn();
    remote.subscribe('quotes', cb);
    expect(calls).toContainEqual(['listen', 'users/U1/quotes']);
    expect(cb).toHaveBeenCalledWith([{ id: 'a', doc: { updatedAt: 1 } }]);
  });
  it('sin sesión no se puede leer ni escribir', async () => {
    const { remote } = createFirebaseBackend(CONFIG);
    state.uid = null;
    expect(() => remote.put('quotes', 'q1', {})).toThrow(/sesión/);
  });
  it('sabe si la cuenta está vacía', async () => {
    const { remote } = createFirebaseBackend(CONFIG);
    expect(await remote.isEmpty()).toBe(true);
    await remote.put('clients', 'c1', { updatedAt: 1 });
    expect(await remote.isEmpty()).toBe(false);
  });
  it('traduce los errores de inicio de sesión al español', async () => {
    const { auth } = createFirebaseBackend(CONFIG);
    await expect(auth.signIn('a@b.co', 'mala')).rejects.toThrow('Correo o contraseña incorrectos.');
    await auth.signIn(' a@b.co ', 'ok');
    expect(calls).toContainEqual(['signIn', 'a@b.co']);
  });
  it('avisa quién inició sesión', () => {
    const { auth } = createFirebaseBackend(CONFIG);
    const cb = vi.fn(); auth.onUser(cb);
    state.authCb({ uid: 'U1', email: 'a@b.co' });
    state.authCb(null);
    expect(cb.mock.calls).toEqual([[{ uid: 'U1', email: 'a@b.co' }], [null]]);
  });
});
