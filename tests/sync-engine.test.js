import { describe, it, expect } from 'vitest';
import { hashOf, externalize } from '../src/lib/sync/engine.js';
import { settle, IMG, makeCloud, makeDevice, quote } from './sync-helpers.js';

describe('motor de sincronización', () => {
  it('lo que se crea en un teléfono aparece en el otro', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud); const b = makeDevice(cloud);
    await a.engine.start(); await b.engine.start();
    await a.edit('quotes', (l) => [...l, quote('1')]);
    await settle();
    expect(b.local.get('quotes')).toEqual([quote('1')]);
    expect(b.changes).toEqual([{ col: 'quotes', id: '1' }]);
  });

  it('el eco de los propios cambios no se vuelve a aplicar', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud);
    await a.engine.start();
    await a.edit('quotes', (l) => [...l, quote('1')]);
    await settle();
    expect(a.changes).toEqual([]);
  });

  it('no sube otra vez lo que no cambió', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud);
    await a.engine.start();
    await a.edit('quotes', (l) => [...l, quote('1')]);
    await a.edit('quotes', (l) => l);
    await settle();
    expect(cloud.puts.filter(([c]) => c === 'quotes')).toHaveLength(1);
  });

  it('borrar en un teléfono lo borra en el otro, y una copia vieja no lo resucita', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud); const b = makeDevice(cloud);
    await a.engine.start(); await b.engine.start();
    await a.edit('quotes', (l) => [...l, quote('1')]); await settle();
    a.clock.t = 5000;
    await a.edit('quotes', () => []); await settle();
    expect(b.local.get('quotes')).toEqual([]);
    cloud.inject('quotes', '1', { data: quote('1'), updatedAt: 1001, deleted: false });
    await settle();
    expect(b.local.get('quotes')).toEqual([]);
  });

  it('si se edita lo mismo en los dos, gana el cambio más reciente', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud, { clock: { t: 1000 } }); const b = makeDevice(cloud, { clock: { t: 1000 } });
    await a.engine.start(); await b.engine.start();
    await a.edit('quotes', (l) => [...l, quote('1')]); await settle();
    a.clock.t = 2000; b.clock.t = 3000;
    await a.edit('quotes', (l) => l.map((q) => ({ ...q, notes: 'de A' })));
    await b.edit('quotes', (l) => l.map((q) => ({ ...q, notes: 'de B' })));
    await settle();
    expect(a.local.get('quotes')[0].notes).toBe('de B');
    expect(b.local.get('quotes')[0].notes).toBe('de B');
  });

  it('un teléfono sin conexión se pone al día al volver, y sus cambios suben', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud); const b = makeDevice(cloud);
    await a.engine.start(); await b.engine.start();
    b.conn.offline();
    await a.edit('quotes', (l) => [...l, quote('1')]); await settle();
    expect(b.local.get('quotes')).toEqual([]);
    b.clock.t = 2000;
    await b.edit('quotes', (l) => [...l, quote('2')]); await settle();
    expect(a.local.get('quotes').map((q) => q.id)).toEqual(['1']);
    b.conn.online(); await settle();
    expect(b.local.get('quotes').map((q) => q.id).sort()).toEqual(['1', '2']);
    expect(a.local.get('quotes').map((q) => q.id).sort()).toEqual(['1', '2']);
  });

  it('las fotos y el logo viajan aparte y llegan completos', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud); const b = makeDevice(cloud);
    await a.engine.start(); await b.engine.start();
    const photo = IMG('A'); const logo = IMG('B');
    await a.edit('company', () => ({ name: 'MEJIA', logoDataUrl: logo }));
    await a.edit('quotes', (l) => [...l, quote('1', { attachments: [{ name: 'obra.jpg', dataUrl: photo }] })]);
    await settle();
    expect(JSON.stringify([...cloud.docs.quotes.values()])).not.toContain('base64');
    expect(JSON.stringify([...cloud.docs.settings.values()])).not.toContain('base64');
    expect(cloud.files.size).toBe(2);
    expect(b.local.get('quotes')[0].attachments[0].dataUrl).toBe(photo);
    expect(b.local.get('company').logoDataUrl).toBe(logo);
  });

  it('la misma imagen no se sube dos veces', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud);
    await a.engine.start();
    const photo = IMG('C');
    await a.edit('quotes', (l) => [...l, quote('1', { attachments: [{ name: 'x', dataUrl: photo }] })]);
    await a.edit('quotes', (l) => l.map((q) => ({ ...q, notes: 'otra nota' })));
    await settle();
    expect(cloud.files.size).toBe(1);
  });

  it('un registro cuya imagen aún no llegó se reintenta y luego se aplica', async () => {
    const cloud = makeCloud();
    const b = makeDevice(cloud);
    const { data } = externalize(quote('1', { attachments: [{ name: 'x', dataUrl: IMG('D') }] }));
    cloud.docs.quotes = new Map([['1', { data, updatedAt: 500, deleted: false }]]);
    await b.engine.start();
    expect(b.local.get('quotes')).toEqual([]);
    expect(b.engine.state().unresolved).toBe(1);
    const fileId = data.attachments[0].dataUrl.__file;
    cloud.files.set(fileId, IMG('D'));
    await b.engine.retryUnresolved(); await settle();
    expect(b.local.get('quotes')).toHaveLength(1);
    expect(b.engine.state().unresolved).toBe(0);
  });

  it('los contadores de numeración nunca bajan y se comparten', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud, { store: { counter: 5 } }); const b = makeDevice(cloud, { store: { counter: 3 } });
    await a.engine.start(); await settle(); await b.engine.start(); await settle();
    expect(b.local.get('counter')).toBe(5);
    await b.edit('counter', () => 6); await settle();
    expect(a.local.get('counter')).toBe(6);
    cloud.inject('settings', 'counters', { data: { counter: 2, remCounter: 0 }, updatedAt: 99999, deleted: false });
    await settle();
    expect(a.local.get('counter')).toBe(6);
  });

  it('modo unir: lo de este teléfono sube y lo de la nube baja', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud); await a.engine.start();
    await a.edit('quotes', (l) => [...l, quote('A1')]); await settle();
    const b = makeDevice(cloud, { store: { quotes: [quote('B1')] } });
    await b.engine.start({ mode: 'merge' }); await settle();
    expect(b.local.get('quotes').map((q) => q.id).sort()).toEqual(['A1', 'B1']);
    expect(a.local.get('quotes').map((q) => q.id).sort()).toEqual(['A1', 'B1']);
  });

  it('modo reemplazar: lo local se descarta y queda lo de la nube', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud); await a.engine.start();
    await a.edit('quotes', (l) => [...l, quote('A1')]); await settle();
    const b = makeDevice(cloud, { store: { quotes: [quote('B1')], counter: 9 } });
    await b.engine.start({ mode: 'replace' }); await settle();
    expect(b.local.get('quotes').map((q) => q.id)).toEqual(['A1']);
    expect(a.local.get('quotes').map((q) => q.id)).toEqual(['A1']);
    expect(b.local.get('counter')).toBe(0);
  });

  it('al reiniciar la app no vuelve a subir lo ya sincronizado', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud);
    await a.engine.start();
    await a.edit('quotes', (l) => [...l, quote('1')]); await settle();
    const before = cloud.puts.length;
    a.engine.stop();
    const a2 = makeDevice(cloud, { store: a.local.data, meta: a.meta() });
    await a2.engine.start(); await settle();
    expect(cloud.puts.length).toBe(before);
  });

  it('cerrar sesión (unlink) olvida el vínculo pero deja los datos del teléfono', async () => {
    const cloud = makeCloud();
    const a = makeDevice(cloud);
    await a.engine.start();
    await a.edit('quotes', (l) => [...l, quote('1')]); await settle();
    a.engine.unlink();
    expect(a.local.get('quotes')).toHaveLength(1);
    expect(a.meta().lists.quotes).toEqual({});
  });

  it('la huella cambia cuando cambia el contenido', () => {
    expect(hashOf({ a: 1 })).toBe(hashOf({ a: 1 }));
    expect(hashOf({ a: 1 })).not.toBe(hashOf({ a: 2 }));
  });
});
