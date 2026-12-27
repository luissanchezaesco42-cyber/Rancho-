// Pruebas de los puntos del "Informe de mejoras y rediseño" (coherencia de datos, estados, identidad, confirmaciones).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { saveQuote, saveRemision, saveClient, listQuotes, setQuoteStatus } from '../src/lib/store.js';
import { monthLabel, todayISO, addDays } from '../src/lib/format.js';
import * as home from '../src/ui/screens/home.js';
import * as quotes from '../src/ui/screens/quotes.js';
import * as remisiones from '../src/ui/screens/remisiones.js';
import * as clients from '../src/ui/screens/clients.js';
import * as quoteEditor from '../src/ui/screens/quoteEditor.js';
import * as remisionEditor from '../src/ui/screens/remisionEditor.js';
import { toast } from '../src/ui/toast.js';
import { closeSheet } from '../src/ui/sheet.js';
import { setGuard, takeFlash } from '../src/ui/nav.js';
import { calcQuote } from '../src/lib/totals.js';
import { qcard } from '../src/ui/cards.js';
import { seedQuote } from './helpers.js';

const mount = (el) => { document.body.replaceChildren(el); return el; };
const type = (root, name, value) => { const el = root.querySelector(`[name="${name}"]`); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
const submit = (form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const today = todayISO();
const mkQ = (name, status, o = {}) => seedQuote({ date: today, validDays: 15, paymentTerms: '', seller: '', notes: '', status, client: { name }, items: [{ description: 'x', qty: 1, unitPrice: 1000, discountPct: 0, ivaPct: 0 }], ...o });
const toastText = () => document.querySelector('.toast')?.textContent;

beforeEach(() => { localStorage.clear(); closeSheet({ instant: true }); setGuard(null); takeFlash(); document.querySelector('.toast')?.remove(); });

describe('1. Coherencia: cada indicador dice su periodo', () => {
  it('monthLabel arma "diciembre de 2026"', () => {
    expect(monthLabel('2026-12-27')).toBe('diciembre de 2026');
    expect(monthLabel('2026-01-01')).toBe('enero de 2026');
  });
  it('el inicio nombra el mes en el encabezado y en la cifra principal', () => {
    const month = monthLabel(today).split(' de ')[0];
    const root = mount(home.render());
    expect(root.querySelector('.home-head').textContent).toContain(`Resumen de ${monthLabel(today)}`);
    expect(root.querySelector('.hero-label').textContent).toBe(`Cotizado en ${month}`);
  });
  it('separa lo "de este mes" de lo "pendiente ahora" con títulos', () => {
    const root = mount(home.render());
    const titles = [...root.querySelectorAll('h3')].map((h) => h.textContent);
    expect(titles).toEqual(expect.arrayContaining(['Este mes', 'Pendiente ahora']));
  });
  it('lo pendiente cuenta todo el tiempo y lo mensual solo el mes (una enviada vieja sigue pendiente)', () => {
    mkQ('VIEJA', 'sent', { date: '2020-01-15' });
    mkQ('NUEVA', 'approved');
    saveRemision({ date: '2020-02-01', status: 'pending', client: { name: 'A' }, items: [] });
    const root = mount(home.render());
    expect(root.querySelector('[data-t="waiting"]').textContent).toBe('1 enviada');
    expect(root.querySelector('[data-t="rem-pending"]').textContent).toBe('1 remisión');
    expect(root.querySelector('[data-t="rem-month"]').textContent).toBe('0');
    expect(root.querySelector('[data-t="approved"]').textContent).toBe('$ 1.000');
    expect(root.querySelector('.hero-value').textContent).toBe('$ 1.000'); // la vieja no entra al mes
  });
  it('la misma cotización muestra el mismo valor en el inicio y en el listado', () => {
    mkQ('ACME', 'draft', { retefuentePct: 2.5, items: [{ description: 'x', qty: 3, unitPrice: 12345, discountPct: 10, ivaPct: 19 }] });
    const expected = qcard(listQuotes()[0], 'div', {}).querySelector('.qamount').textContent;
    expect(mount(home.render()).textContent).toContain(expected);
    expect(mount(quotes.render()).textContent).toContain(expected);
    expect(expected).toBe(`$ ${String(calcQuote(listQuotes()[0]).total).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`);
  });
});

describe('2. Contadores de filtros = filas visibles', () => {
  const counts = (root) => Object.fromEntries([...root.querySelectorAll('.chip')].map((c) => [c.dataset.status, Number(c.textContent.match(/(\d+)$/)[1])]));
  const rows = (root) => root.querySelectorAll('li.qitem').length;
  const search = (root, v) => { const s = root.querySelector('.search'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); };

  it('con búsqueda, los contadores cuentan lo que coincide, no todo', () => {
    mkQ('ACME norte', 'draft'); mkQ('ACME sur', 'sent'); mkQ('GLOBEX', 'sent');
    const root = mount(quotes.render());
    expect(counts(root)).toMatchObject({ all: 3, draft: 1, sent: 2 });
    search(root, 'acme');
    expect(counts(root)).toMatchObject({ all: 2, draft: 1, sent: 1, approved: 0, rejected: 0 });
    expect(rows(root)).toBe(counts(root).all); // "Todas" == filas visibles
    root.querySelector('[data-status="sent"]').click();
    expect(rows(root)).toBe(counts(root).sent);
  });
  it('tras cambiar un estado, los contadores y la lista se actualizan juntos', () => {
    const q = mkQ('ACME', 'sent');
    const root = mount(quotes.render());
    root.querySelector('li.qitem button').click();
    document.querySelector('.sheet [data-action="status"]').click();
    document.querySelector('.sheet [data-action="status-approved"]').click();
    expect(counts(root)).toMatchObject({ all: 1, sent: 0, approved: 1 });
    root.querySelector('[data-status="draft"]').click();
    expect(rows(root)).toBe(0);
    expect(q.id).toBeTruthy();
  });
  it('la suma de los contadores por estado es igual a "Todas"', () => {
    ['draft', 'sent', 'approved', 'rejected', 'approved'].forEach((st, i) => mkQ('Cliente ' + i, st));
    const c = counts(mount(quotes.render()));
    expect(c.draft + c.sent + c.approved + c.rejected).toBe(c.all);
  });
  it('en remisiones también', () => {
    saveRemision({ date: today, status: 'pending', client: { name: 'ACME' }, items: [] });
    saveRemision({ date: today, status: 'delivered', client: { name: 'GLOBEX' }, items: [] });
    const root = mount(remisiones.render());
    search(root, 'glo');
    expect(counts(root)).toMatchObject({ all: 1, pending: 0, delivered: 1, cancelled: 0 });
    expect(rows(root)).toBe(1);
  });
  it('todos los filtros están en pantalla, incluido "Rechazada" (ya no se esconden al hacer scroll)', () => {
    const root = mount(quotes.render());
    expect([...root.querySelectorAll('.chip')].map((c) => c.dataset.status)).toEqual(['all', 'draft', 'sent', 'approved', 'rejected', 'expiring']);
  });
});

describe('3. Documentos legibles: nombres largos y columnas', () => {
  const long = 'COMERCIALIZADORA INTERNACIONAL DE MATERIALES ELÉCTRICOS Y FERRETERÍA INDUSTRIAL DEL CARIBE COLOMBIANO S.A.S.';
  it('el nombre completo está en la fila (el CSS lo muestra en dos líneas, no lo recorta el código)', () => {
    mkQ(long, 'draft');
    expect(mount(quotes.render()).querySelector('.qname').textContent).toBe(long);
  });
  it('cada fila separa código, fecha y estado para poder alinearlos en columnas', () => {
    mkQ('ACME', 'approved');
    const row = mount(quotes.render()).querySelector('.qcard.doc');
    expect(row.querySelector('.qcode').textContent).toBe('COT-0001');
    expect(row.querySelector('.qdate').textContent).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(row.querySelector('.status.s-approved').textContent).toBe('Aprobada');
    expect(row.querySelector('.qamount').textContent).toBe('$ 1.000');
  });
  it('las listas de documentos traen el encabezado de columnas y el botón "Nueva" para PC', () => {
    const q = mount(quotes.render());
    expect([...q.querySelectorAll('.table-head span')].map((s) => s.textContent)).toEqual(['Código', 'Cliente', 'Fecha', 'Estado', 'Valor']);
    expect(q.querySelector('.desk-only').getAttribute('href')).toBe('#/quote/new');
    const r = mount(remisiones.render());
    expect([...r.querySelectorAll('.table-head span')].map((s) => s.textContent)).toContain('Ítems');
    expect(r.querySelector('.desk-only').getAttribute('href')).toBe('#/remision/new');
  });
});

describe('4. Fechas futuras', () => {
  const tomorrow = addDays(today, 1);
  it('cotización: avisa si la fecha es posterior a hoy y deja de avisar al corregirla', () => {
    const root = mount(quoteEditor.render({ id: 'new' }));
    const hint = root.querySelector('[data-testid="date-hint"]');
    expect(hint.hidden).toBe(true);
    type(root, 'date', tomorrow);
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toContain('posterior a hoy');
    type(root, 'date', today);
    expect(hint.hidden).toBe(true);
  });
  it('no bloquea guardar una fecha futura (es un aviso, no un error)', () => {
    const root = mount(quoteEditor.render({ id: 'new' }));
    type(root, 'client_name', 'ACME'); type(root, 'date', tomorrow);
    submit(root);
    expect(listQuotes()[0].date).toBe(tomorrow);
  });
  it('una cotización guardada con fecha futura se abre ya con el aviso', () => {
    const q = mkQ('ACME', 'draft', { date: tomorrow });
    expect(mount(quoteEditor.render({ id: q.id })).querySelector('[data-testid="date-hint"]').hidden).toBe(false);
  });
  it('remisión: mismo aviso', () => {
    const root = mount(remisionEditor.render({ id: 'new' }));
    const hint = root.querySelector('[data-testid="date-hint"]');
    expect(hint.hidden).toBe(true);
    type(root, 'date', tomorrow);
    expect(hint.hidden).toBe(false);
  });
});

describe('5. Confirmaciones claras', () => {
  it('el aviso muestra el texto y se reutiliza (no se apilan)', () => {
    toast('Uno'); toast('Dos');
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(toastText()).toBe('Dos');
    expect(document.querySelector('.toast').getAttribute('role')).toBe('status');
    expect(document.querySelector('.toast').classList.contains('show')).toBe(true);
  });
  it('se oculta solo', () => {
    vi.useFakeTimers();
    toast('Hola');
    vi.advanceTimersByTime(2900);
    expect(document.querySelector('.toast').classList.contains('show')).toBe(false);
    vi.useRealTimers();
  });
  it('guardar una cotización nueva dice su número; editar dice "cambios guardados"', () => {
    let root = mount(quoteEditor.render({ id: 'new' }));
    type(root, 'client_name', 'ACME'); submit(root);
    expect(toastText()).toBe('Cotización COT-0001 guardada');
    root = mount(quoteEditor.render({ id: listQuotes()[0].id }));
    submit(root);
    expect(toastText()).toBe('COT-0001: cambios guardados');
  });
  it('guardar una remisión', () => {
    submit(mount(remisionEditor.render({ id: 'new' })));
    expect(toastText()).toBe('Remisión REM-0001 guardada');
  });
  it('cambiar estado, duplicar y eliminar en la lista', () => {
    mkQ('ACME', 'sent');
    const root = mount(quotes.render());
    const open = () => root.querySelector('li.qitem button').click();
    const act = (a) => document.querySelector(`.sheet [data-action="${a}"]`).click();
    open(); act('status'); act('status-approved');
    expect(toastText()).toBe('COT-0001 marcada como Aprobada');
    open(); act('duplicate');
    expect(toastText()).toBe('Se creó COT-0002');
    vi.stubGlobal('confirm', () => true);
    open(); act('delete');
    expect(toastText()).toMatch(/eliminada$/);
  });
  it('clientes: guardar, editar y eliminar', () => {
    const root = mount(clients.render());
    root.querySelector('[data-action="add"]').click();
    type(document.querySelector('.sheet'), 'name', 'ACME'); submit(document.querySelector('.sheet form'));
    expect(toastText()).toBe('Cliente guardado');
    root.querySelector('li.qitem button').click();
    submit(document.querySelector('.sheet form'));
    expect(toastText()).toBe('Cambios guardados');
    root.querySelector('li.qitem button').click();
    vi.stubGlobal('confirm', () => true);
    document.querySelector('.sheet [data-action="delete"]').click();
    expect(toastText()).toBe('Cliente eliminado');
  });
});

describe('6. Identidad', () => {
  it('el menú lateral no muestra "desarrollo" (solo el número de compilación de las versiones reales)', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    location.hash = '#/home';
    vi.resetModules();
    await import('../src/main.js');
    expect(document.querySelector('.side-foot').textContent).not.toMatch(/desarrollo/i);
  });
});

describe('7. Selector de imagen con el estilo de la app', () => {
  it('Empresa usa un botón "Elegir imagen" y oculta el selector de archivo nativo', async () => {
    const company = await import('../src/ui/screens/company.js');
    const root = mount(company.render());
    const inputs = root.querySelectorAll('input[type="file"]');
    expect(inputs).toHaveLength(2); // logo y firma
    for (const i of inputs) {
      expect(i.classList.contains('visually-hidden')).toBe(true);
      expect(i.closest('label.btn').textContent).toBe('Elegir imagen');
    }
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toEqual(expect.arrayContaining(['Quitar logo', 'Quitar firma']));
  });
});
