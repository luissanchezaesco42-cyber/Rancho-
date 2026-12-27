import { createEngine, LISTS } from './engine.js';
import { syncStorage, onStoreWrite } from '../store.js';
import { FIREBASE_CONFIG, isConfigured } from './config.js';

const ACCOUNT_KEY = 'cotizador.syncAccount';
const readAccount = () => { try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY)); } catch { return null; } };
const writeAccount = (a) => (a ? localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a)) : localStorage.removeItem(ACCOUNT_KEY));

// phase: off (sin configurar) · signed-out · choose (elegir cómo unir) · starting · on · error
let status = { phase: 'off', email: '', pending: 0, unresolved: 0, error: null, lastSync: null, online: typeof navigator === 'undefined' ? true : navigator.onLine !== false };
let backend = null;
let engine = null;
let linked = false;
let user = null;
const listeners = new Set();

const set = (patch) => { status = { ...status, ...patch }; listeners.forEach((fn) => fn({ ...status })); };
export const getStatus = () => ({ ...status });
export const onSync = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

let dataTimer = null;
const announceData = () => {
  clearTimeout(dataTimer);
  dataTimer = setTimeout(() => window.dispatchEvent(new CustomEvent('cotizador:data')), 120);
};

const localHasData = () => LISTS.some((l) => (syncStorage.get(l) || []).length > 0);

async function begin(mode) {
  set({ phase: 'starting', error: null });
  try {
    engine = engine || createEngine({
      local: syncStorage,
      remote: backend.remote,
      onChange: announceData,
      onState: (s) => set({ pending: s.pending, unresolved: s.unresolved, error: s.error, ...(s.pending === 0 && !s.error ? { lastSync: Date.now() } : {}) }),
    });
    await engine.start({ mode });
    linked = true;
    writeAccount({ uid: user.uid, email: user.email });
    set({ phase: 'on', lastSync: Date.now() });
    announceData();
  } catch (e) {
    set({ phase: 'error', error: e?.message || String(e) });
  }
}

async function handleUser(u) {
  user = u;
  if (!u) {
    linked = false;
    engine?.stop();
    set({ phase: 'signed-out', email: '' });
    return;
  }
  set({ email: u.email });
  const acc = readAccount();
  if (acc?.uid === u.uid) return begin('merge');
  try {
    // Este teléfono nunca se unió a esta cuenta: si ambos lados tienen datos hay que elegir; si no, se unen solos.
    const cloudHas = !(await backend.remote.isEmpty());
    if (localHasData() && cloudHas) set({ phase: 'choose' });
    else await begin('merge');
  } catch (e) {
    set({ phase: 'error', error: e?.message || String(e) });
  }
}

let hooked = false;
/** Arranca la sincronización. `injected` permite probarla sin Firebase real. */
export async function initSync(injected = null) {
  if (!hooked) {
    hooked = true;
    onStoreWrite((key) => { if (linked) engine?.notifyLocalWrite(key); });
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { set({ online: true }); if (linked) { engine?.retryUnresolved(); engine?.pushAll(); } });
      window.addEventListener('offline', () => set({ online: false }));
    }
  }
  if (injected) backend = injected;
  else if (isConfigured()) {
    try {
      const { createFirebaseBackend } = await import('./firebaseRemote.js');
      backend = createFirebaseBackend(FIREBASE_CONFIG);
    } catch (e) {
      set({ phase: 'error', error: e?.message || String(e) });
      return;
    }
  } else {
    set({ phase: 'off' });
    return;
  }
  set({ phase: 'signed-out' });
  backend.auth.onUser((u) => { handleUser(u); });
}

export const signIn = (email, password) => backend.auth.signIn(email, password);
export const chooseMode = (mode) => begin(mode);
export const syncNow = async () => { if (!linked) return; await engine.retryUnresolved(); await engine.pushAll(); set({ lastSync: Date.now() }); };

export async function signOut() {
  linked = false;
  engine?.unlink();
  writeAccount(null);
  await backend.auth.signOut();
  set({ phase: 'signed-out', email: '', pending: 0, error: null });
}

/** Solo para pruebas. */
export function _resetForTests() {
  status = { ...status, phase: 'off', email: '', pending: 0, unresolved: 0, error: null, lastSync: null };
  backend = null; engine = null; linked = false; user = null; listeners.clear();
}
