import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadCompany, listClients, listProducts, listQuotes, saveQuote, saveClient } from '../src/lib/store.js';
import { goBack } from '../src/ui/nav.js';
import { closeSheet } from '../src/ui/sheet.js';
import * as company from '../src/ui/screens/company.js';
import * as clients from '../src/ui/screens/clients.js';
import * as products from '../src/ui/screens/products.js';
import * as editor from '../src/ui/screens/quoteEditor.js';
import * as quotes from '../src/ui/screens/quotes.js';

const type = (root, name, value) => {
  const el = root.querySelector(`[name="${name}"]`);
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
const submit = (form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const mount = (el) => { document.body.replaceChildren(el); return el; };

beforeEach(() => { localStorage.clear(); location.hash = ''; closeSheet(); });

describe('empresa', () => {
  it('guarda los datos', () => {
    const root = mount(company.render());
    type(root, 'name', 'CYTECH'); type(root, 'nit', '900.335.944-0');
    submit(root);
    expect(loadCompany()).toMatchObject({ name: 'CYTECH', nit: '900.335.944-0', defaultIva: 19 });
  });
});

describe('clientes y productos', () => {
  const panel = () => document.querySelector('.sheet.panel');
  const pType = (name, value) => type(panel(), name, value);
  it('crea un cliente desde el botón + y lo muestra en la lista', () => {
    const root = mount(clients.render());
    expect(root.querySelector('form')).toBeNull(); // el formulario ya no está siempre visible
    root.querySelector('[data-action="add"]').click();
    expect(panel()).not.toBeNull();
    pType('name', 'LOVAZ LOGISTICA AVANZADA S.A.S'); pType('nit', '901747177');
    submit(panel().querySelector('form'));
    expect(panel()).toBeNull();
    expect(listClients()).toHaveLength(1);
    expect(root.textContent).toContain('LOVAZ LOGISTICA AVANZADA S.A.S');
  });
  it('crea un producto', () => {
    const root = mount(products.render());
    root.querySelector('[data-action="add"]').click();
    pType('ref', 'PLG45'); pType('description', 'PLUG RJ-45 NETLINK'); pType('unitPrice', '500');
    submit(panel().querySelector('form'));
    expect(listProducts()[0]).toMatchObject({ ref: 'PLG45', unitPrice: 500, ivaPct: 19, unit: 'UND' });
    expect(root.textContent).toContain('PLUG RJ-45 NETLINK');
    expect(root.textContent).toContain('$ 500');
  });
  it('el nombre es obligatorio: avisa y no guarda', () => {
    const root = mount(clients.render());
    root.querySelector('[data-action="add"]').click();
    pType('nit', '123');
    submit(panel().querySelector('form'));
    expect(panel().querySelector('.form-error').hidden).toBe(false);
    expect(panel().querySelector('.form-error').textContent).toContain('nombre');
    expect(listClients()).toHaveLength(0);
    pType('name', '   '); submit(panel().querySelector('form'));
    expect(listClients()).toHaveLength(0);
  });
  it('tocar un cliente abre el formulario con sus datos y permite editar sin duplicar', () => {
    saveClient({ name: 'ACME', nit: '1', city: '', address: '', phone: '', email: '' });
    const root = mount(clients.render());
    root.querySelector('li.qitem button').click();
    expect(panel().querySelector('[name="name"]').value).toBe('ACME');
    expect(panel().textContent).toContain('Editar cliente');
    pType('city', 'BAQ'); submit(panel().querySelector('form'));
    expect(listClients()).toHaveLength(1);
    expect(listClients()[0]).toMatchObject({ name: 'ACME', city: 'BAQ' });
  });
  it('eliminar pide confirmación y solo aparece al editar', () => {
    saveClient({ name: 'ACME', nit: '1', city: '', address: '', phone: '', email: '' });
    const root = mount(clients.render());
    root.querySelector('[data-action="add"]').click();
    expect(panel().querySelector('[data-action="delete"]')).toBeNull();
    panel().querySelector('[data-action="cancel"]').click();
    root.querySelector('li.qitem button').click();
    vi.stubGlobal('confirm', () => false);
    panel().querySelector('[data-action="delete"]').click();
    expect(listClients()).toHaveLength(1);
    vi.stubGlobal('confirm', () => true);
    panel().querySelector('[data-action="delete"]').click();
    expect(listClients()).toHaveLength(0);
    expect(panel()).toBeNull();
    expect(root.textContent).toContain('Aún no hay clientes');
  });
  it('cancelar y el botón atrás cierran el panel sin guardar', () => {
    const root = mount(clients.render());
    root.querySelector('[data-action="add"]').click();
    pType('name', 'X');
    panel().querySelector('[data-action="cancel"]').click();
    expect(panel()).toBeNull();
    root.querySelector('[data-action="add"]').click();
    expect(goBack('clients')).toBe(true); // atrás cierra el panel y no sale de la pantalla
    expect(panel()).toBeNull();
    expect(listClients()).toHaveLength(0);
  });
  it('buscar filtra y avisa cuando nada coincide', () => {
    saveClient({ name: 'ACME', nit: '1', city: '', address: '', phone: '', email: '' });
    saveClient({ name: 'GLOBEX', nit: '2', city: '', address: '', phone: '', email: '' });
    const root = mount(clients.render());
    const s = root.querySelector('.search');
    s.value = 'glo'; s.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelectorAll('li.qitem')).toHaveLength(1);
    const s2 = root.querySelector('.search'); // la lista se redibuja y crea un campo nuevo
    s2.value = 'zzz'; s2.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.textContent).toContain('Nada coincide');
  });
  it('si no hay espacio al guardar muestra el aviso dentro del panel y no lo cierra', () => {
    const root = mount(clients.render());
    root.querySelector('[data-action="add"]').click();
    pType('name', 'ACME');
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    submit(panel().querySelector('form'));
    spy.mockRestore();
    expect(panel().querySelector('.form-error').textContent).toContain('No hay espacio');
  });
});

describe('editor de cotización', () => {
  const total = (root) => root.querySelector('[data-t="total"]').textContent;
  it('calcula totales en vivo', () => {
    const root = mount(editor.render({ id: 'new' }));
    type(root, 'qty', '2'); type(root, 'unitPrice', '10000'); type(root, 'discountPct', '10'); type(root, 'ivaPct', '19');
    expect(total(root)).toBe('$ 21.420');
  });
  it('campos vacíos o inválidos dan 0 y nunca NaN', () => {
    const root = mount(editor.render({ id: 'new' }));
    type(root, 'qty', ''); type(root, 'unitPrice', 'abc');
    expect(total(root)).toBe('$ 0');
    expect(root.textContent).not.toContain('NaN');
  });
  it('descuento mayor a 100 se limita', () => {
    const root = mount(editor.render({ id: 'new' }));
    type(root, 'qty', '1'); type(root, 'unitPrice', '1000'); type(root, 'discountPct', '150'); type(root, 'ivaPct', '0');
    expect(root.querySelector('[data-t="discount"]').textContent).toBe('$ 1.000');
  });
  it('guarda y vuelve a la lista', () => {
    const root = mount(editor.render({ id: 'new' }));
    type(root, 'client_name', 'ACME'); type(root, 'qty', '1'); type(root, 'unitPrice', '5000');
    submit(root);
    expect(listQuotes()).toHaveLength(1);
    expect(listQuotes()[0].number).toBe('COT-0001');
    expect(location.hash).toBe('#/quotes');
  });
  it('edita una existente sin cambiar el número', () => {
    const q = saveQuote({ date: '2026-11-15', validDays: 15, paymentTerms: '', seller: '', notes: '',
      client: { name: 'A', nit: '', city: '', address: '', phone: '', email: '' },
      items: [{ ref: 'R', description: 'D', unit: 'UND', qty: 3, unitPrice: 100, discountPct: 0, ivaPct: 0 }] });
    const root = mount(editor.render({ id: q.id }));
    expect(root.querySelector('[name="qty"]').value).toBe('3');
    type(root, 'seller', 'Luis');
    submit(root);
    expect(listQuotes()).toHaveLength(1);
    expect(listQuotes()[0]).toMatchObject({ number: 'COT-0001', seller: 'Luis' });
  });
});

describe('historial', () => {
  const mk = (name) => saveQuote({ date: '2026-11-15', validDays: 15, paymentTerms: '', seller: '', notes: '',
    client: { name, nit: '', city: '', address: '', phone: '', email: '' },
    items: [{ ref: '', description: 'x', unit: 'UND', qty: 1, unitPrice: 1000, discountPct: 0, ivaPct: 0 }] });
  const act = (name) => document.querySelector(`.sheet [data-action="${name}"]`);
  it('lista, busca, duplica y elimina desde la hoja de acciones', () => {
    mk('ACME'); mk('GLOBEX');
    const root = mount(quotes.render());
    expect(root.querySelectorAll('li.qitem')).toHaveLength(2);
    const s = root.querySelector('.search'); s.value = 'globex'; s.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelectorAll('li.qitem')).toHaveLength(1);
    s.value = ''; root.querySelector('.search').dispatchEvent(new Event('input', { bubbles: true }));
    root.querySelector('li.qitem button').click();
    expect(document.querySelector('.sheet')).not.toBeNull();
    act('duplicate').click();
    expect(document.querySelector('.sheet')).toBeNull();
    expect(listQuotes()).toHaveLength(3);
    vi.stubGlobal('confirm', () => true);
    root.querySelector('li.qitem button').click();
    act('delete').click();
    expect(listQuotes()).toHaveLength(2);
  });
});
