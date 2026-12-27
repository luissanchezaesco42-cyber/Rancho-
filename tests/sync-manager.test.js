import { describe, it, expect, beforeEach, vi } from 'vitest';
import { settle, makeCloud, makeDevice, quote } from './sync-helpers.js';
import * as sync from '../src/lib/sync/index.js';
import { saveQuote, listQuotes, saveClient, listClients, getNextNumber } from '../src/lib/store.js';
import * as account from '../src/ui/screens/account.js';

const draft = (name) => ({ client: { name }, items: [{ description: 'x', qty: 1, unitPrice: 1000, discountPct: 0, ivaPct: 19 }], date: '2026-12-01', validDays: 15, status: 'draft' });

/** Una "cuenta" falsa: el usuario entra con contraseña "ok". */
function fakeBackend(cloud) {
  const conn = cloud.connect();
  let cb = () => {}; let user = null;
  return {
    remote: conn.remote, conn,
    auth: {
      onUser: (f) => { cb = f; Promise.resolve().then(() => cb(user)); },
      signIn: async (email, pw) => { if (pw !== 'ok') throw new Error('Correo o contraseña incorrectos.'); user = { uid: 'u1', email }; cb(user); },
      signOut: async () => { user = null; cb(null); },
    },
  };
}

beforeEach(() => { localStorage.clear(); sync._resetForTests(); document.body.replaceChildren(); });

describe('cuenta y sincronización', () => {
  it('sin configuración queda apagada y la pantalla lo explica', async () => {
    await sync.initSync();
    expect(sync.getStatus().phase).toBe('off');
    document.body.append(account.render());
    expect(document.body.textContent).toContain('no está configurada');
    expect(account.statusLine()).toBe('No configurada');
  });

  it('iniciar sesión sin datos en ningún lado conecta de una vez, y lo que se guarda sube a la nube', async () => {
    const cloud = makeCloud();
    await sync.initSync(fakeBackend(cloud)); await settle();
    expect(sync.getStatus().phase).toBe('signed-out');
    await sync.signIn('a@b.co', 'ok'); await settle();
    expect(sync.getStatus().phase).toBe('on');
    saveQuote(draft('ACME')); await settle();
    expect(cloud.docs.quotes.size).toBe(1);
    expect(cloud.docs.settings.get('counters').data.counter).toBe(1);
  });

  it('una contraseña incorrecta muestra el mensaje y no entra', async () => {
    await sync.initSync(fakeBackend(makeCloud())); await settle();
    const screen = account.render(); document.body.append(screen);
    screen.querySelector('[name="email"]').value = 'a@b.co';
    screen.querySelector('[name="password"]').value = 'mala';
    screen.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await settle();
    expect(screen.querySelector('[data-testid="login-status"]').textContent).toBe('Correo o contraseña incorrectos.');
    expect(sync.getStatus().phase).toBe('signed-out');
  });

  it('con datos en el teléfono y en la nube pide elegir; "unir" deja todo en los dos lados', async () => {
    const cloud = makeCloud();
    const peer = makeDevice(cloud); await peer.engine.start();
    await peer.edit('quotes', (l) => [...l, quote('P1', { number: 'COT-0001', seq: 1 })]); await settle();
    saveClient({ name: 'Cliente local', nit: '123' });
    await sync.initSync(fakeBackend(cloud)); await settle();
    await sync.signIn('a@b.co', 'ok'); await settle();
    expect(sync.getStatus().phase).toBe('choose');
    document.body.append(account.render());
    expect(document.querySelector('[data-testid="choose"]')).not.toBeNull();
    await sync.chooseMode('merge'); await settle();
    expect(sync.getStatus().phase).toBe('on');
    expect(listQuotes().map((q) => q.id)).toEqual(['P1']);
    expect(listClients()).toHaveLength(1);
    expect(cloud.docs.clients.size).toBe(1);
  });

  it('"usar solo los de la cuenta" borra lo del teléfono', async () => {
    const cloud = makeCloud();
    const peer = makeDevice(cloud); await peer.engine.start();
    await peer.edit('quotes', (l) => [...l, quote('P1', { number: 'COT-0001', seq: 1 })]); await settle();
    saveClient({ name: 'Cliente local', nit: '123' });
    await sync.initSync(fakeBackend(cloud)); await settle();
    await sync.signIn('a@b.co', 'ok'); await settle();
    await sync.chooseMode('replace'); await settle();
    expect(listClients()).toHaveLength(0);
    expect(listQuotes()).toHaveLength(1);
  });

  it('la numeración continúa después de lo que hizo el otro dispositivo', async () => {
    const cloud = makeCloud();
    const peer = makeDevice(cloud, { store: { counter: 7 } }); await peer.engine.start(); await settle();
    await sync.initSync(fakeBackend(cloud)); await settle();
    await sync.signIn('a@b.co', 'ok'); await settle();
    expect(getNextNumber()).toBe(8);
  });

  it('un cambio que llega de otro dispositivo avisa a la app para redibujar', async () => {
    const cloud = makeCloud();
    await sync.initSync(fakeBackend(cloud)); await settle();
    await sync.signIn('a@b.co', 'ok'); await settle();
    const seen = vi.fn(); window.addEventListener('cotizador:data', seen);
    const peer = makeDevice(cloud); await peer.engine.start(); await settle();
    await peer.edit('quotes', (l) => [...l, quote('P1', { number: 'COT-0001', seq: 1 })]);
    await new Promise((r) => setTimeout(r, 300));
    expect(seen).toHaveBeenCalled();
    expect(listQuotes().map((q) => q.id)).toEqual(['P1']);
  });

  it('cerrar sesión deja los datos y deja de subir cambios', async () => {
    const cloud = makeCloud();
    await sync.initSync(fakeBackend(cloud)); await settle();
    await sync.signIn('a@b.co', 'ok'); await settle();
    saveQuote(draft('ACME')); await settle();
    await sync.signOut(); await settle();
    expect(sync.getStatus().phase).toBe('signed-out');
    expect(listQuotes()).toHaveLength(1);
    saveQuote(draft('OTRO')); await settle();
    expect(cloud.docs.quotes.size).toBe(1);
  });

  it('la pantalla muestra cuenta y estado cuando está conectada', async () => {
    const cloud = makeCloud();
    await sync.initSync(fakeBackend(cloud)); await settle();
    await sync.signIn('a@b.co', 'ok'); await settle();
    document.body.append(account.render());
    expect(document.querySelector('[data-testid="account-email"]').textContent).toBe('a@b.co');
    expect(document.querySelector('[data-testid="sync-status"]').textContent).toMatch(/^Sincronizado/);
  });

  it('el texto de "hace cuánto"', () => {
    const now = 1_000_000_000;
    expect(account.ago(now - 5_000, now)).toBe('hace un momento');
    expect(account.ago(now - 5 * 60_000, now)).toBe('hace 5 min');
    expect(account.ago(now - 3 * 3_600_000, now)).toBe('hace 3 h');
  });
});
