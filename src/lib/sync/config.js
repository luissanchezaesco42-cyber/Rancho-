/**
 * Configuración del proyecto de Firebase (consola de Firebase → Configuración del proyecto → Tus apps → app web).
 * No son claves secretas: la protección son el inicio de sesión y las reglas de `firestore.rules`.
 * Mientras `projectId` esté vacío, la app funciona solo en este teléfono y la sincronización aparece como "no configurada".
 */
export const FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export const isConfigured = (config = FIREBASE_CONFIG) => Boolean(config.projectId && config.apiKey && config.appId);
