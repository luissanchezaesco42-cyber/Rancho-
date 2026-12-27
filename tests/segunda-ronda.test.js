import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  saveQuote, getQuote, listQuotes, setQuoteStatus, deleteQuote, duplicateQuote, saveRemision, setRemisionStatus, listRemisiones,
  saveClient, saveProduct, saveCompany, loadCompany, remisionFromQuote, exportAll, importAll,
} from '../src/lib/store.js';
import {
  STATUS_TRANSITIONS, allowedNextStatuses, transitionError, conversionState, quoteDelivery, expiryOf, normalizeNit, findClientDuplicate,
} from '../src/lib/workflow.js';
import { todayISO, addDays, formatDateTime } from '../src/lib/format.js';
import { buildQuotePdf } from '../src/lib/pdf.js';
import { defaultCompany } from '../src/lib/store.js';
import { withBusy } from '../src/ui/busy.js';
import { closeSheet } from '../src/ui/sheet.js';
import { setGuard, takeFlash } from '../src/ui/nav.js';
import * as quotesScreen from '../src/ui/screens/quotes.js';
import * as quoteEditor from '../src/ui/screens/quoteEditor.js';
import * as remEditor from '../src/ui/screens/remisionEditor.js';
import * as home from '../src/ui/screens/home.js';
import * as clientScreen from '../src/ui/screens/client.js';
import * as clientsList from '../src/ui/screens/clients.js';
import * as reports from '../src/ui/screens/reports.js';
import * as more from '../src/ui/screens/more.js';
import { matchRoute, parentHash } from '../src/ui/router.js';
import { seedQuote } from './helpers.js';

const mount = (el) => { document.body.replaceChildren(el); return el; };
const submit = (form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const type = (root, name, value) => { const el = root.querySelector(`[name="${name}"]`); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
const act = (a) => document.querySelector(`.sheet [data-action="${a}"]`);
const raw = (doc) => doc.output();

const item = (o = {}) => ({ ref: 'A', description: 'Cable', unit: 'UND', qty: 10, unitPrice: 1000, discountPct: 0, ivaPct: 0, ...o });
const base = (o = {}) => ({ date: todayISO(), validDays: 15, paymentTerms: 'Contado', seller: 'Osvaldo', notes: '',
  client: { name: 'ACME', nit: '901.747.177-1', city: '', address: 'Calle 1', phone: '', email: '' }, items: [item({ ref: 'A', qty: 10 }), item({ ref: 'B', description: 'Tubo', qty: 20 })], ...o });
const remOf = (q, qtyByRef, extra = {}) => saveRemision({
  date: todayISO(), status: 'pending', client: q.client, quoteId: q.id, quoteNumber: q.number,
  items: q.items.filter((it) => qtyByRef[it.ref]).map((it) => ({ ...it, qty: qtyByRef[it.ref] })), ...extra,
});

beforeEach(() => {
  localStorage.clear(); closeSheet({ instant: true }); setGuard(null); takeFlash();
  document.querySelector('.toast')?.remove(); document.querySelector('.busy')?.remove(); vi.unstubAllGlobals();
});

describe('1. Convertir en remisión solo cotizaciones aprobadas', () => {
  it.each(['draft', 'sent', 'rejected'])('una cotización %s no se puede convertir', (status) => {
    const q = seedQuote(base({ status }));
    expect(conversionState(q).ok).toBe(false);
    expect(conversionState(q).reason).toContain('aprobada');
    expect(remisionFromQuote(q.id).error).toContain('aprobada');
  });
  it('la hoja de acciones desactiva "Convertir en remisión" y dice por qué', () => {
    seedQuote(base({ status: 'sent' }));
    mount(quotesScreen.render()).querySelector('li.qitem button').click();
    expect(act('to-remision').disabled).toBe(true);
    expect(act('to-remision').textContent).toContain('aprobada');
  });
  it('aprobada: el botón se activa', () => {
    seedQuote(base({ status: 'approved' }));
    mount(quotesScreen.render()).querySelector('li.qitem button').click();
    expect(act('to-remision').disabled).toBe(false);
  });
  it('abrir la ruta de conversión con una cotización no aprobada muestra el motivo, no un formulario', () => {
    const q = seedQuote(base({ status: 'draft' }));
    const root = mount(remEditor.render({ id: 'new', from: q.id }));
    expect(root.querySelector('[data-testid="convert-blocked"]').textContent).toContain('aprobada');
    expect(root.querySelector('form')).toBeNull();
  });
  it('el editor de la cotización también explica por qué no se puede convertir', () => {
    const q = seedQuote(base({ status: 'sent' }));
    const root = mount(quoteEditor.render({ id: q.id }));
    expect(root.querySelector('[data-action="to-remision"]').disabled).toBe(true);
    expect(root.querySelector('[data-testid="convert-note"]').textContent).toContain('aprobada');
  });
  it('no se puede borrar una cotización que tiene remisiones activas', () => {
    const q = seedQuote(base({ status: 'approved' }));
    const r = remOf(q, { A: 5 });
    expect(() => deleteQuote(q.id)).toThrow('tiene remisiones');
    setRemisionStatus(r.id, 'cancelled');
    deleteQuote(q.id);
    expect(listQuotes()).toHaveLength(0);
  });
});

describe('2. Transiciones de estado controladas', () => {
  it('están definidas', () => {
    expect(STATUS_TRANSITIONS).toEqual({ draft: ['sent'], sent: ['approved', 'rejected', 'draft'], approved: ['sent'], rejected: ['draft'] });
  });
  it.each([['draft', 'approved'], ['draft', 'rejected'], ['rejected', 'approved'], ['rejected', 'sent'], ['approved', 'rejected'], ['approved', 'draft']])('%s → %s está prohibido', (from, to) => {
    const q = seedQuote(base({ status: from }));
    expect(() => setQuoteStatus(q.id, to)).toThrow('no está permitido');
    expect(getQuote(q.id).status).toBe(from);
  });
  it.each([['draft', 'sent'], ['sent', 'approved'], ['sent', 'rejected'], ['sent', 'draft'], ['rejected', 'draft'], ['approved', 'sent']])('%s → %s está permitido', (from, to) => {
    const q = seedQuote(base({ status: from }));
    expect(setQuoteStatus(q.id, to).status).toBe(to);
  });
  it('una cotización nueva solo puede ser borrador o enviada', () => {
    expect(() => saveQuote({ ...base(), status: 'approved' })).toThrow('nueva');
    expect(saveQuote({ ...base(), status: 'sent' }).status).toBe('sent');
  });
  it('una aprobada con remisiones activas no puede cambiar de estado; al anularlas, sí', () => {
    const q = seedQuote(base({ status: 'approved' }));
    const r = remOf(q, { A: 3 });
    expect(allowedNextStatuses(getQuote(q.id), listRemisiones())).toEqual([]);
    expect(() => setQuoteStatus(q.id, 'sent')).toThrow('remisiones');
    setRemisionStatus(r.id, 'cancelled');
    expect(setQuoteStatus(q.id, 'sent').status).toBe('sent');
  });
  it('la hoja de estado solo ofrece lo permitido', () => {
    seedQuote(base({ status: 'draft' }));
    mount(quotesScreen.render()).querySelector('li.qitem button').click();
    act('status').click();
    expect(act('status-sent')).not.toBeNull();
    for (const k of ['approved', 'rejected']) expect(act(`status-${k}`)).toBeNull();
    expect(act('status-draft').disabled).toBe(true); // el actual, marcado
  });
  it('el editor solo ofrece el estado actual y los permitidos', () => {
    const q = seedQuote(base({ status: 'sent' }));
    const values = [...mount(quoteEditor.render({ id: q.id })).querySelectorAll('select[name="status"] option')].map((o) => o.value);
    expect(values.sort()).toEqual(['approved', 'draft', 'rejected', 'sent']);
    const draft = seedQuote(base({ status: 'draft' }));
    expect([...mount(quoteEditor.render({ id: draft.id })).querySelectorAll('select[name="status"] option')].map((o) => o.value).sort()).toEqual(['draft', 'sent']);
    expect([...mount(quoteEditor.render({ id: 'new' })).querySelectorAll('select[name="status"] option')].map((o) => o.value)).toEqual(['draft', 'sent']);
  });
  it('transitionError describe el motivo', () => {
    expect(transitionError({ status: 'draft', number: 'COT-1' }, 'approved')).toContain('no está permitido');
    expect(transitionError({ status: 'draft' }, 'draft')).toBeNull();
  });
});

describe('3. Aceptación del cliente en el PDF', () => {
  it('trae nombre, identificación, firma y fecha de quien acepta', () => {
    const out = raw(buildQuotePdf({ ...base(), id: 'x', number: 'COT-0001' }, defaultCompany(), { compress: false }));
    for (const t of ['ACEPTACI', 'Nombre:', 'Identificaci', 'Firma:', 'Fecha:']) expect(out).toContain(t);
  });
  it('pasa a otra página si no cabe, sin cortarse', () => {
    const items = Array.from({ length: 38 }, (_, i) => item({ ref: `R${i}`, description: `Producto ${i}` }));
    const doc = buildQuotePdf({ ...base({ items }), id: 'x', number: 'COT-0001' }, defaultCompany(), { compress: false });
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    expect(raw(doc)).toContain('ACEPTACI');
  });
});

describe('4. Sin textos temporales', () => {
  it('Más no dice "pruebas" ni "desarrollo"', () => {
    const t = more.render().querySelector('[data-testid="build"]').textContent;
    expect(t).not.toMatch(/prueba|desarrollo/i);
    expect(t).toMatch(/^Cotizador · versión \d+\.\d+/);
  });
});

describe('5. Historial y responsable', () => {
  const texts = (q) => getQuote(q.id).history.map((e) => e.text);
  it('registra quién la creó, modificó, envió, aprobó y cuándo', () => {
    saveCompany({ ...loadCompany(), operator: 'Osvaldo Mejía' });
    const q = saveQuote(base());
    expect(q.createdBy).toBe('Osvaldo Mejía');
    saveQuote({ ...getQuote(q.id), notes: 'cambio' });
    setQuoteStatus(q.id, 'sent');
    saveCompany({ ...loadCompany(), operator: 'Ana' });
    setQuoteStatus(q.id, 'approved');
    const h = getQuote(q.id).history;
    expect(h.map((e) => [e.action, e.by])).toEqual([['created', 'Osvaldo Mejía'], ['edited', 'Osvaldo Mejía'], ['sent', 'Osvaldo Mejía'], ['approved', 'Ana']]);
    expect(h.every((e) => !Number.isNaN(new Date(e.at).getTime()))).toBe(true);
  });
  it('guardar sin cambios no agrega "Modificada"', () => {
    const q = saveQuote(base());
    saveQuote(getQuote(q.id));
    expect(texts(q)).toEqual(['Creada']);
  });
  it('sin nombre configurado, queda "Sin nombre"', () => {
    expect(saveQuote(base()).createdBy).toBe('Sin nombre');
  });
  it('crear una remisión y duplicar también quedan en el historial', () => {
    const q = seedQuote(base({ status: 'approved' }));
    const r = remOf(q, { A: 2 });
    expect(texts(q)).toContain(`Remisión ${r.number} creada`);
    const copy = duplicateQuote(q.id);
    expect(texts(copy)).toEqual([`Creada como copia de ${q.number}`]);
  });
  it('el editor muestra el historial, lo más reciente primero, y quién la creó', () => {
    saveCompany({ ...loadCompany(), operator: 'Osvaldo' });
    const q = seedQuote(base({ status: 'approved' }));
    const root = mount(quoteEditor.render({ id: q.id }));
    const lines = [...root.querySelectorAll('[data-testid="history"] li')].map((li) => li.querySelector('b').textContent);
    expect(lines).toEqual(['Aprobada', 'Marcada como enviada', 'Creada']);
    expect(root.querySelector('[data-testid="history"]').textContent).toContain('Osvaldo');
    expect(root.textContent).toContain('creada por Osvaldo');
  });
  it('una cotización antigua sin historial lo explica', () => {
    localStorage.setItem('cotizador.quotes', JSON.stringify([{ id: 'a', number: 'COT-0007', date: '2026-01-01', items: [], client: {} }]));
    expect(mount(quoteEditor.render({ id: 'a' })).querySelector('[data-testid="history"]').textContent).toContain('anterior al historial');
  });
  it('formatea fecha y hora legibles', () => {
    expect(formatDateTime('2026-12-27T15:05:00')).toMatch(/^27\/12\/2026 3:05 p\. m\.$/);
    expect(formatDateTime('basura')).toBe('');
  });
  it('Mi empresa guarda el nombre del responsable', () => {
    expect(loadCompany().operator).toBe('');
    saveCompany({ ...loadCompany(), operator: 'Ana' });
    expect(loadCompany().operator).toBe('Ana');
  });
});

describe('6. Entregas parciales', () => {
  it('muestra pedido, entregado y pendiente por ítem y se descuenta en cada remisión', () => {
    const q = seedQuote(base({ status: 'approved' }));
    remOf(q, { A: 4, B: 20 });
    const d = quoteDelivery(getQuote(q.id), listRemisiones());
    expect(d.lines.map((l) => [l.ref, l.ordered, l.delivered, l.pending])).toEqual([['A', 10, 4, 6], ['B', 20, 20, 0]]);
    expect(d).toMatchObject({ ordered: 30, delivered: 24, pending: 6, complete: false });
  });
  it('la siguiente remisión trae solo lo pendiente', () => {
    const q = seedQuote(base({ status: 'approved' }));
    remOf(q, { A: 4, B: 20 });
    const { draft } = remisionFromQuote(q.id);
    expect(draft.items.map((i) => [i.ref, i.qty])).toEqual([['A', 6]]);
  });
  it('una remisión anulada devuelve sus cantidades a lo pendiente', () => {
    const q = seedQuote(base({ status: 'approved' }));
    const r = remOf(q, { A: 10, B: 20 });
    expect(conversionState(getQuote(q.id), listRemisiones())).toMatchObject({ ok: false });
    expect(remisionFromQuote(q.id).error).toContain('entregada completa');
    setRemisionStatus(r.id, 'cancelled');
    expect(remisionFromQuote(q.id).draft.items).toHaveLength(2);
  });
  it('reordenar o editar los ítems no confunde lo entregado (se usa un identificador estable)', () => {
    const q = seedQuote(base({ status: 'approved' }));
    remOf(q, { A: 3 });
    const edited = { ...getQuote(q.id), items: [...getQuote(q.id).items].reverse() };
    saveQuote(edited);
    const d = quoteDelivery(getQuote(q.id), listRemisiones());
    expect(Object.fromEntries(d.lines.map((l) => [l.ref, l.delivered]))).toEqual({ A: 3, B: 0 });
  });
  it('el editor de la cotización lista las entregas y sus remisiones', () => {
    const q = seedQuote(base({ status: 'approved' }));
    const r = remOf(q, { A: 4 });
    const root = mount(quoteEditor.render({ id: q.id }));
    const box = root.querySelector('[data-testid="delivery"]');
    expect(box.textContent).toContain('Entregado 4 de 30 unidades');
    expect(box.querySelector('[data-lid]').textContent).toContain('Pedido 10');
    expect(box.querySelector('[data-lid]').textContent).toContain('Pendiente 6');
    expect(box.querySelector(`a[data-remision="${r.number}"]`)).not.toBeNull();
  });
  it('una cotización sin aprobar ni remisiones no muestra Entregas', () => {
    const q = seedQuote(base({ status: 'sent' }));
    expect(mount(quoteEditor.render({ id: q.id })).querySelector('[data-testid="delivery"]')).toBeNull();
  });
  it('la remisión avisa la cantidad pedida/entregada/pendiente y advierte si se pasa', () => {
    const q = seedQuote(base({ status: 'approved' }));
    remOf(q, { A: 4 });
    const root = mount(remEditor.render({ id: 'new', from: q.id }));
    const hint = root.querySelector('[data-testid="delivery-hint"]');
    expect(hint.textContent).toContain('Pedido 10 · ya entregado 4 · pendiente 6');
    type(root.querySelector('.item-row'), 'qty', '9');
    expect(root.querySelector('[data-testid="delivery-hint"]').textContent).toContain('supera lo pendiente');
    expect(root.querySelector('[data-testid="delivery-hint"]').classList.contains('over')).toBe(true);
  });
  it('guardar la remisión parcial deja la cotización con lo pendiente', () => {
    const q = seedQuote(base({ status: 'approved' }));
    const root = mount(remEditor.render({ id: 'new', from: q.id }));
    type(root.querySelector('.item-row'), 'qty', '4');
    submit(root);
    const lines = quoteDelivery(getQuote(q.id), listRemisiones()).lines;
    expect(lines.map((l) => [l.ref, l.delivered, l.pending])).toEqual([['A', 4, 6], ['B', 20, 0]]);
  });
  it('el historial por cotización enlaza sus remisiones', () => {
    const q = seedQuote(base({ status: 'approved' }));
    remOf(q, { A: 1 }); remOf(q, { A: 1 });
    expect(mount(quoteEditor.render({ id: q.id })).querySelectorAll('[data-testid="delivery"] a[data-remision]')).toHaveLength(2);
  });
});

describe('7. Duplicados de clientes y productos', () => {
  it('normaliza el NIT con puntos, espacios y dígito de verificación', () => {
    expect(['901.747.177-1', '901747177', ' 901 747 177 - 1 '].map(normalizeNit)).toEqual(['901747177', '901747177', '901747177']);
    expect(normalizeNit('')).toBe('');
  });
  it('bloquea un cliente con el mismo NIT, aunque esté escrito distinto', () => {
    saveClient({ name: 'LOVAZ', nit: '901.747.177-1' });
    expect(() => saveClient({ name: 'Otro', nit: '901747177' })).toThrow('LOVAZ');
  });
  it('permite editar el mismo cliente y clientes sin NIT', () => {
    const c = saveClient({ name: 'LOVAZ', nit: '901747177' });
    expect(saveClient({ ...c, name: 'LOVAZ S.A.S' }).name).toBe('LOVAZ S.A.S');
    saveClient({ name: 'Uno', nit: '' }); saveClient({ name: 'Dos', nit: '' });
  });
  it('bloquea un producto con la misma referencia sin importar mayúsculas ni espacios', () => {
    saveProduct({ ref: 'PLG45', description: 'Plug' });
    expect(() => saveProduct({ ref: ' plg45 ', description: 'Otro' })).toThrow('referencia');
    saveProduct({ ref: '', description: 'Sin referencia A' }); saveProduct({ ref: '', description: 'Sin referencia B' });
  });
  it('el formulario muestra el aviso y no guarda', () => {
    saveClient({ name: 'LOVAZ', nit: '901747177' });
    const root = mount(clientsList.render());
    root.querySelector('[data-action="add"]').click();
    const form = document.querySelector('.sheet form');
    form.querySelector('[name="name"]').value = 'Copia'; form.querySelector('[name="nit"]').value = '901.747.177-1';
    submit(form);
    expect(form.querySelector('.form-error').hidden).toBe(false);
    expect(form.querySelector('.form-error').textContent).toContain('LOVAZ');
    expect(JSON.parse(localStorage.getItem('cotizador.clients'))).toHaveLength(1);
  });
  it('findClientDuplicate ignora al propio cliente', () => {
    const c = { id: '1', nit: '123' };
    expect(findClientDuplicate(c, [c])).toBeNull();
  });
});

describe('8. Historial por cliente', () => {
  it('desde el cliente se llega a sus cotizaciones y remisiones', () => {
    const c = saveClient({ name: 'ACME', nit: '901.747.177' });
    saveClient({ name: 'OTRO', nit: '800.000.000' });
    const q = seedQuote(base({ status: 'approved' }));
    seedQuote(base({ client: { name: 'OTRO', nit: '800000000' } }));
    remOf(q, { A: 2 });
    const root = mount(clientScreen.render({ id: c.id }));
    expect(root.querySelector('[data-t="quotes"]').textContent).toBe('1');
    expect(root.querySelector('[data-t="remisiones"]').textContent).toBe('1');
    expect(root.querySelectorAll('a[href^="#/quote/"]')).toHaveLength(1);
    expect(root.querySelectorAll('a[href^="#/remision/"]')).toHaveLength(1);
    expect(root.querySelector('[data-t="approved"]').textContent).toBe('$ 30.000');
  });
  it('reconoce al cliente por nombre si no tiene NIT', () => {
    const c = saveClient({ name: 'Sin NIT', nit: '' });
    seedQuote(base({ client: { name: ' sin nit ', nit: '' } }));
    expect(mount(clientScreen.render({ id: c.id })).querySelector('[data-t="quotes"]').textContent).toBe('1');
  });
  it('el panel del cliente tiene "Ver historial" y la ruta existe', () => {
    const c = saveClient({ name: 'ACME', nit: '1' });
    const root = mount(clientsList.render());
    root.querySelector(`[data-id="${c.id}"]`).click();
    expect(document.querySelector('.sheet [data-action="history"]')).not.toBeNull();
    expect(matchRoute(`#/client/${c.id}`)).toEqual({ name: 'client', params: { id: c.id } });
    expect(parentHash('client')).toBe('#/clients');
  });
  it('un cliente borrado lo explica', () => {
    expect(mount(clientScreen.render({ id: 'nada' })).textContent).toContain('ya no existe');
  });
});

describe('9. Alertas de vencimiento', () => {
  const q = (days, status = 'sent', validDays = 15) => ({ status, date: addDays(todayISO(), -validDays + days), validDays });
  it('clasifica vencida, por vencer y vigente', () => {
    expect(expiryOf(q(-1))).toMatchObject({ state: 'expired', days: -1, label: 'Venció ayer' });
    expect(expiryOf(q(-5)).label).toBe('Venció hace 5 días');
    expect(expiryOf(q(0))).toMatchObject({ state: 'soon', label: 'Vence hoy' });
    expect(expiryOf(q(1)).label).toBe('Vence mañana');
    expect(expiryOf(q(3))).toMatchObject({ state: 'soon', label: 'Vence en 3 días' });
    expect(expiryOf(q(4))).toMatchObject({ state: 'ok', label: '' });
  });
  it('solo aplica a borradores y enviadas', () => {
    expect(expiryOf(q(-10, 'approved'))).toBeNull();
    expect(expiryOf(q(-10, 'rejected'))).toBeNull();
    expect(expiryOf(q(-10, 'draft')).state).toBe('expired');
  });
  it('la lista marca las vencidas y por vencer, y el filtro las reúne', () => {
    seedQuote(base({ status: 'sent', date: addDays(todayISO(), -30) }));
    seedQuote(base({ status: 'sent', date: addDays(todayISO(), -14) }));
    seedQuote(base({ status: 'sent' }));
    seedQuote(base({ status: 'approved', date: addDays(todayISO(), -60) }));
    const root = mount(quotesScreen.render());
    expect([...root.querySelectorAll('[data-expiry]')].map((e) => e.dataset.expiry).sort()).toEqual(['expired', 'soon']);
    expect(root.querySelector('[data-status="expiring"]').textContent).toBe('Por vencer 2');
    root.querySelector('[data-status="expiring"]').click();
    expect(root.querySelectorAll('li.qitem')).toHaveLength(2);
  });
  it('Inicio cuenta las vencidas o por vencer', () => {
    seedQuote(base({ status: 'sent', date: addDays(todayISO(), -30) }));
    seedQuote(base({ status: 'sent' }));
    expect(mount(home.render()).querySelector('[data-t="expiring"]').textContent).toBe('1');
  });
  it('el editor muestra el aviso con la fecha límite', () => {
    const x = seedQuote(base({ status: 'sent', date: addDays(todayISO(), -16) }));
    expect(mount(quoteEditor.render({ id: x.id })).querySelector('[data-testid="expiry-note"]').textContent).toContain('Venció ayer');
  });
});

describe('10. Menos tarjetas: listados y reportes con divisores', () => {
  it('Reportes no usa tarjetas', () => {
    seedQuote(base({ status: 'approved' }));
    const root = mount(reports.render());
    expect(root.querySelectorAll('.card')).toHaveLength(0);
    expect(root.querySelectorAll('section.block').length).toBeGreaterThanOrEqual(4);
  });
  it('Inicio usa tarjetas solo para agrupar (el resumen), no una por cifra', () => {
    seedQuote(base({ status: 'approved' }));
    const root = mount(home.render());
    expect(root.querySelectorAll('.stat.card')).toHaveLength(0);
    expect(root.querySelectorAll('.card').length).toBeLessThanOrEqual(2);
  });
});

describe('11. Inicio compacto', () => {
  it('muestra al menos tres cotizaciones recientes', () => {
    for (let i = 0; i < 5; i++) seedQuote(base());
    expect(mount(home.render()).querySelectorAll('ul.list')[0].children.length).toBeGreaterThanOrEqual(3);
  });
});

describe('12. Nombres largos en Reportes', () => {
  it('el nombre completo queda disponible (en el texto y al mantener pulsado) y se muestra en dos líneas', () => {
    const name = 'COMERCIALIZADORA INTERNACIONAL DE MATERIALES ELÉCTRICOS Y FERRETERÍA INDUSTRIAL DEL CARIBE S.A.S.';
    seedQuote(base({ client: { name, nit: '1' } }));
    const label = [...mount(reports.render()).querySelectorAll('.barlabel')].find((l) => l.title === name);
    expect(label).toBeTruthy();
    expect(label.textContent).toBe(name);
    expect(label.title).toBe(name);
  });
  it('al tocar el nombre se muestra completo y al volver a tocarlo se recoge', () => {
    const name = 'COMERCIALIZADORA INTERNACIONAL DE MATERIALES ELÉCTRICOS Y FERRETERÍA INDUSTRIAL DEL CARIBE S.A.S.';
    seedQuote(base({ client: { name, nit: '1' } }));
    const label = [...mount(reports.render()).querySelectorAll('.barlabel')].find((l) => l.title === name);
    expect(label.getAttribute('aria-expanded')).toBe('false');
    label.click();
    expect(label.classList.contains('open')).toBe(true);
    expect(label.getAttribute('aria-expanded')).toBe('true');
    label.click();
    expect(label.classList.contains('open')).toBe(false);
  });
});

describe('13. Indicador de carga y errores al generar PDF', () => {
  it('muestra el aviso mientras trabaja y lo quita al terminar', async () => {
    let during = null;
    const out = await withBusy('Generando PDF…', async () => { during = document.querySelector('[data-testid="busy"]')?.textContent; return 7; });
    expect(during).toBe('Generando PDF…');
    expect(out).toBe(7);
    expect(document.querySelector('[data-testid="busy"]')).toBeNull();
  });
  it('si falla, quita el aviso y explica con un mensaje claro', async () => {
    await withBusy('Generando PDF…', async () => { throw new Error('foto dañada'); }, { failure: 'No se pudo generar el PDF.' });
    expect(document.querySelector('[data-testid="busy"]')).toBeNull();
    expect(document.querySelector('.toast').textContent).toBe('No se pudo generar el PDF. (foto dañada)');
  });
  it('cancelar la hoja de compartir no es un error', async () => {
    await withBusy('x', async () => { throw new Error('Share canceled'); });
    expect(document.querySelector('.toast')).toBeNull();
  });
  it('compartir una cotización con fotos dice cuántas incluye', async () => {
    const { shareQuotePdf } = await import('../src/lib/share.js');
    URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn();
    let text = null;
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { text = document.querySelector('[data-testid="busy"]')?.textContent; };
    await shareQuotePdf({ ...base(), id: 'x', number: 'COT-0001', attachments: [{ name: 'a', dataUrl: 'data:image/png;base64,xx' }, { name: 'b', dataUrl: 'x' }] }, defaultCompany());
    HTMLAnchorElement.prototype.click = orig;
    expect(text).toBe('Generando PDF con 2 fotos…');
  });
  it('un PDF que no se puede generar avisa y no deja la pantalla bloqueada', async () => {
    const { shareQuotePdf } = await import('../src/lib/share.js');
    await shareQuotePdf({ id: 'x', number: 'COT-0001', date: 'mal', client: null, items: null }, defaultCompany());
    expect(document.querySelector('[data-testid="busy"]')).toBeNull();
    expect(document.querySelector('.toast').textContent).toContain('No se pudo generar el PDF');
  });
});

describe('copias de seguridad conservan historial y lids', () => {
  it('ida y vuelta', () => {
    const q = seedQuote(base({ status: 'approved' }));
    remOf(q, { A: 2 });
    const backup = exportAll();
    localStorage.clear();
    importAll(backup);
    const back = getQuote(q.id);
    expect(back.history.length).toBeGreaterThanOrEqual(4);
    expect(quoteDelivery(back, listRemisiones()).delivered).toBe(2);
  });
});
