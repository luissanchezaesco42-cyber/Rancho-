import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { navDirection } from '../src/ui/router.js';
import { openSheet, openPanel, closeSheet } from '../src/ui/sheet.js';
import { goBack, setFlash, takeFlash, setGuard } from '../src/ui/nav.js';
import { saveQuote, saveRemision, saveClient, listQuotes } from '../src/lib/store.js';
import * as quotes from '../src/ui/screens/quotes.js';
import * as remisiones from '../src/ui/screens/remisiones.js';
import * as clients from '../src/ui/screens/clients.js';
import * as reports from '../src/ui/screens/reports.js';
import * as quoteEditor from '../src/ui/screens/quoteEditor.js';
import * as remisionEditor from '../src/ui/screens/remisionEditor.js';

const mount = (el) => { document.body.replaceChildren(el); return el; };
const type = (root, name, value) => { const el = root.querySelector(`[name="${name}"]`); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); };
const submit = (form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const today = () => new Date().toISOString().slice(0, 10);
const mkQuote = (name) => saveQuote({ date: today(), validDays: 15, paymentTerms: '', seller: '', notes: '', client: { name }, items: [{ description: 'x', qty: 1, unitPrice: 1000, discountPct: 0, ivaPct: 0 }] });

beforeEach(() => { localStorage.clear(); closeSheet({ instant: true }); setGuard(null); takeFlash(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('dirección de la transición entre pantallas', () => {
  it('la primera pantalla no se anima', () => expect(navDirection(null, 'home')).toBe('none'));
  it('entre pestañas hermanas solo se desvanece', () => {
    for (const [a, b] of [['home', 'quotes'], ['quotes', 'remisiones'], ['clients', 'more'], ['more', 'home']]) expect(navDirection(a, b)).toBe('fade');
  });
  it('al abrir un nivel más profundo entra desde la derecha y al volver sale hacia la izquierda', () => {
    for (const [a, b] of [['quotes', 'quote'], ['remisiones', 'remision'], ['more', 'products'], ['more', 'reports'], ['more', 'company']]) {
      expect(navDirection(a, b)).toBe('forward');
      expect(navDirection(b, a)).toBe('back');
    }
  });
  it('entre dos pantallas del mismo nivel profundo (cotización → remisión) es un fundido', () => expect(navDirection('quote', 'remision')).toBe('fade'));
  it('una ruta desconocida no rompe', () => expect(navDirection('quotes', 'zzz')).toBe('fade'));
});

describe('salida animada de la hoja de acciones', () => {
  const withMotion = () => vi.stubGlobal('matchMedia', () => ({ matches: false }));

  it('sin animaciones (pruebas) se quita al instante', () => {
    openSheet('t', [{ label: 'A', action: 'a' }]);
    closeSheet();
    expect(document.querySelector('.sheet-overlay')).toBeNull();
  });
  it('con animaciones queda con la clase "closing" y se retira sola, aunque el navegador no avise', () => {
    withMotion(); vi.useFakeTimers();
    openSheet('t', [{ label: 'A', action: 'a' }]);
    closeSheet();
    const el = document.querySelector('.sheet-overlay');
    expect(el.classList.contains('closing')).toBe(true);
    vi.advanceTimersByTime(449);
    expect(document.querySelector('.sheet-overlay')).not.toBeNull();
    vi.advanceTimersByTime(2);
    expect(document.querySelector('.sheet-overlay')).toBeNull();
  });
  it('se retira apenas termina la animación', () => {
    withMotion(); vi.useFakeTimers();
    openSheet('t', [{ label: 'A', action: 'a' }]);
    closeSheet();
    const el = document.querySelector('.sheet-overlay');
    el.dispatchEvent(new Event('animationend', { bubbles: true })); // el fondo oscuro termina antes: no debe cortar la hoja
    expect(document.querySelector('.sheet-overlay')).not.toBeNull();
    el.querySelector('.sheet').dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(document.querySelector('.sheet-overlay')).toBeNull();
  });
  it('mientras sale, el estado ya está libre: atrás no la cierra de nuevo y se puede abrir otra', () => {
    withMotion(); vi.useFakeTimers();
    openSheet('uno', [{ label: 'A', action: 'a' }]);
    closeSheet();
    expect(goBack('home')).toBe(false); // ya no hay hoja que cerrar: en el inicio no hace nada
    openSheet('dos', [{ label: 'B', action: 'b' }]);
    expect(document.querySelectorAll('.sheet-overlay')).toHaveLength(1); // la que salía se quitó de golpe
    expect(document.querySelector('.sheet').getAttribute('aria-label')).toBe('dos');
  });
  it('abrir una sub-hoja desde una acción reemplaza la anterior sin superponerlas', () => {
    withMotion(); vi.useFakeTimers();
    openSheet('uno', [{ label: 'Sub', action: 'sub', onClick: () => openSheet('dos', [{ label: 'X', action: 'x' }]) }]);
    document.querySelector('[data-action="sub"]').click();
    expect(document.querySelectorAll('.sheet-overlay')).toHaveLength(1);
    expect(document.querySelector('.sheet').getAttribute('aria-label')).toBe('dos');
  });
  it('el panel también sale animado y se puede cerrar de golpe', () => {
    withMotion(); vi.useFakeTimers();
    openPanel('p', document.createElement('div'));
    closeSheet();
    expect(document.querySelector('.sheet-overlay').classList.contains('closing')).toBe(true);
    openPanel('q', document.createElement('div'));
    closeSheet({ instant: true });
    expect(document.querySelectorAll('.sheet-overlay')).toHaveLength(0);
  });
  it('cerrar sin nada abierto no falla', () => expect(() => { closeSheet(); closeSheet({ instant: true }); }).not.toThrow());
});

describe('resalte de lo recién guardado', () => {
  it('takeFlash entrega el id una sola vez', () => {
    setFlash('abc');
    expect(takeFlash()).toBe('abc');
    expect(takeFlash()).toBeNull();
  });
  it('la lista de cotizaciones resalta solo la fila indicada, y una sola vez', () => {
    const a = mkQuote('A'); mkQuote('B');
    setFlash(a.id);
    const root = mount(quotes.render());
    const flashed = root.querySelectorAll('.qcard.flash');
    expect(flashed).toHaveLength(1);
    expect(flashed[0].dataset.id).toBe(a.id);
    const s = root.querySelector('.search'); s.value = 'a'; s.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelectorAll('.qcard.flash')).toHaveLength(0); // al buscar no se repite
  });
  it('la lista de remisiones también', () => {
    const r = saveRemision({ date: today(), client: { name: 'A' }, items: [] });
    setFlash(r.id);
    expect(mount(remisiones.render()).querySelector('.qcard.flash').dataset.id).toBe(r.id);
  });
  it('guardar una cotización nueva deja marcado su id para la lista', () => {
    const root = mount(quoteEditor.render({ id: 'new' }));
    type(root, 'client_name', 'ACME');
    submit(root);
    expect(takeFlash()).toBe(listQuotes()[0].id);
  });
  it('guardar una remisión nueva también', () => {
    const root = mount(remisionEditor.render({ id: 'new' }));
    submit(root);
    expect(takeFlash()).toBeTruthy();
  });
  it('en clientes se resalta lo recién guardado en el panel', () => {
    const root = mount(clients.render());
    root.querySelector('[data-action="add"]').click();
    type(document.querySelector('.sheet'), 'name', 'ACME');
    submit(document.querySelector('.sheet form'));
    expect(root.querySelectorAll('.qcard.flash')).toHaveLength(1);
    expect(root.querySelector('.qcard.flash').textContent).toContain('ACME');
  });
  it('duplicar resalta la copia', () => {
    mkQuote('A');
    const root = mount(quotes.render());
    root.querySelector('li.qitem button').click();
    document.querySelector('.sheet [data-action="duplicate"]').click();
    expect(root.querySelectorAll('.qcard.flash')).toHaveLength(1);
  });
});

describe('los controles de las listas se crean una sola vez', () => {
  it('buscar no recrea el campo ni los filtros (así hay transición y no se pierde el teclado)', () => {
    mkQuote('ACME'); mkQuote('GLOBEX');
    const root = mount(quotes.render());
    const search = root.querySelector('.search');
    const chip = root.querySelector('[data-status="draft"]');
    const fab = root.querySelector('.fab');
    search.value = 'glo'; search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector('.search')).toBe(search);
    expect(root.querySelector('[data-status="draft"]')).toBe(chip);
    expect(root.querySelector('.fab')).toBe(fab); // el botón + no vuelve a entrar con cada tecla
    expect(root.querySelectorAll('li.qitem')).toHaveLength(1);
  });
  it('cambiar de filtro solo actualiza clases y contadores', () => {
    mkQuote('A');
    const root = mount(quotes.render());
    const sent = root.querySelector('[data-status="sent"]');
    sent.click();
    expect(root.querySelector('[data-status="sent"]')).toBe(sent);
    expect(sent.classList.contains('active')).toBe(true);
    expect(root.querySelector('[data-status="all"]').classList.contains('active')).toBe(false);
    expect(root.querySelector('[data-status="all"]').textContent).toBe('Todas 1');
  });
  it('en remisiones y clientes también se conservan', () => {
    saveRemision({ date: today(), client: { name: 'A' }, items: [] });
    const r = mount(remisiones.render());
    const chip = r.querySelector('[data-status="pending"]'); chip.click();
    expect(r.querySelector('[data-status="pending"]')).toBe(chip);
    saveClient({ name: 'ACME' });
    const c = mount(clients.render());
    const s = c.querySelector('.search'); const fab = c.querySelector('.fab');
    s.value = 'ac'; s.dispatchEvent(new Event('input', { bubbles: true }));
    expect(c.querySelector('.search')).toBe(s);
    expect(c.querySelector('.fab')).toBe(fab);
  });
  it('en reportes el filtro de periodo persiste y las barras traen su retraso escalonado', () => {
    mkQuote('ACME');
    const root = mount(reports.render());
    const chip = root.querySelector('[data-period="all"]'); chip.click();
    expect(root.querySelector('[data-period="all"]')).toBe(chip);
    expect(chip.classList.contains('active')).toBe(true);
    const bars = [...root.querySelectorAll('.bar i')];
    expect(bars.length).toBeGreaterThan(6);
    expect(bars.every((b) => /--i:\d+/.test(b.getAttribute('style')))).toBe(true);
    expect(bars[0].getAttribute('style')).toContain('--i:0');
    expect(bars[1].getAttribute('style')).toContain('--i:1');
  });
});

describe('solo se anima lo que es nuevo', () => {
  it('al añadir un ítem solo el nuevo lleva la clase "added"', () => {
    const root = mount(quoteEditor.render({ id: 'new' }));
    expect(root.querySelectorAll('.item-row.added')).toHaveLength(0); // al abrir, nada se anima aparte de la pantalla
    root.querySelector('[data-action="add-item"]').click();
    const cards = root.querySelectorAll('.item-row');
    expect(cards).toHaveLength(2);
    expect(root.querySelectorAll('.item-row.added')).toHaveLength(1);
    expect(cards[1].classList.contains('added')).toBe(true);
  });
  it('quitar un ítem no vuelve a animar los demás', () => {
    const root = mount(quoteEditor.render({ id: 'new' }));
    root.querySelector('[data-action="add-item"]').click();
    root.querySelector('.item-row .btn').click(); // quita el primero
    expect(root.querySelectorAll('.item-row')).toHaveLength(1);
    expect(root.querySelectorAll('.item-row.added')).toHaveLength(0);
  });
  it('lo mismo en remisiones', () => {
    const root = mount(remisionEditor.render({ id: 'new' }));
    root.querySelector('[data-action="add-item"]').click();
    expect(root.querySelectorAll('.item-row.added')).toHaveLength(1);
    expect(root.querySelectorAll('.item-row')[1].classList.contains('added')).toBe(true);
  });
  it('la barra de guardar y el botón + existen para animar su entrada', () => {
    expect(mount(quoteEditor.render({ id: 'new' })).querySelector('.savebar')).not.toBeNull();
    expect(mount(quotes.render()).querySelector('.fab')).not.toBeNull();
  });
});
