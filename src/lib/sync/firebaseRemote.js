import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut as fbSignOut, onAuthStateChanged } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, collection, doc, setDoc, getDoc, getDocs, onSnapshot, query, limit } from 'firebase/firestore';
import { LISTS, SETTINGS } from './engine.js';

const MAX_FILE_CHARS = 950000; // un documento de Firestore admite 1 MiB

const AUTH_MESSAGES = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'Correo o contraseña incorrectos.',
  'auth/invalid-email': 'El correo no es válido.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  'auth/network-request-failed': 'Sin conexión a internet.',
  'auth/user-disabled': 'Esta cuenta está deshabilitada.',
};

/** Conecta el motor de sincronización con Firebase. Cada usuario ve solo lo que cuelga de `users/{uid}`. */
export function createFirebaseBackend(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // La copia local de Firestore permite leer y guardar sin internet; los cambios suben al volver la conexión.
  const db = initializeFirestore(app, { localCache: persistentLocalCache() });
  const here = (...parts) => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('No hay sesión iniciada.');
    return ['users', uid, ...parts];
  };

  const remote = {
    put: (col, id, data) => setDoc(doc(db, ...here(col, id)), data),
    putFile: (id, dataUrl) => {
      if (dataUrl.length > MAX_FILE_CHARS) return Promise.reject(new Error('Una imagen es demasiado grande para sincronizarla. Usa una más pequeña.'));
      return setDoc(doc(db, ...here('files', id)), { dataUrl });
    },
    getFile: async (id) => {
      const snap = await getDoc(doc(db, ...here('files', id)));
      return snap.exists() ? snap.data().dataUrl : null;
    },
    getAll: async (col) => (await getDocs(collection(db, ...here(col)))).docs.map((d) => ({ id: d.id, ...d.data() })),
    subscribe: (col, cb) => onSnapshot(
      collection(db, ...here(col)),
      (snap) => {
        const changes = snap.docChanges().filter((c) => c.type !== 'removed').map((c) => ({ id: c.doc.id, doc: c.doc.data() }));
        if (changes.length) cb(changes);
      },
      () => { /* los errores de red los resuelve Firestore reintentando */ },
    ),
    isEmpty: async () => {
      for (const col of [...LISTS, SETTINGS]) {
        const snap = await getDocs(query(collection(db, ...here(col)), limit(1)));
        if (!snap.empty) return false;
      }
      return true;
    },
  };

  return {
    remote,
    auth: {
      onUser: (cb) => onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null)),
      signIn: async (email, password) => {
        try {
          await signInWithEmailAndPassword(auth, String(email).trim(), password);
        } catch (e) {
          throw new Error(AUTH_MESSAGES[e?.code] || 'No se pudo iniciar sesión. Inténtalo de nuevo.');
        }
      },
      signOut: () => fbSignOut(auth),
    },
  };
}
