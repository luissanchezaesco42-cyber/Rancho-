import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseCsv, parseAmount, planImport, detectColumns, readTableFile, templateCsv } from '../src/lib/importTable.js';
import { saveClient, saveProduct, listClients, listProducts, importClients, importProducts } from '../src/lib/store.js';
import { suggestClients, knownClients } from '../src/lib/clientSuggest.js';
import { seedQuote } from './helpers.js';
import * as clientsScreen from '../src/ui/screens/clients.js';
import * as productsScreen from '../src/ui/screens/products.js';
import * as quoteEditor from '../src/ui/screens/quoteEditor.js';
import * as remisionEditor from '../src/ui/screens/remisionEditor.js';

beforeEach(() => { localStorage.clear(); document.body.replaceChildren(); location.hash = ''; });
const mount = (el) => { document.body.replaceChildren(el); return el; };
const tick = () => new Promise((r) => setTimeout(r, 0));
const file = (name, content) => new File([content], name);
const draft = (client, extra = {}) => ({ client, items: [{ description: 'x', qty: 1, unitPrice: 1000, discountPct: 0, ivaPct: 19 }], date: '2026-12-01', validDays: 15, ...extra });

describe('leer tablas', () => {
  it('CSV con ; comillas y saltos de línea dentro de una celda', () => {
    expect(parseCsv('a;b\r\n"x;y";"z ""q"""\r\n"l1\nl2";3')).toEqual([['a', 'b'], ['x;y', 'z "q"'], ['l1\nl2', '3']]);
  });
  it('detecta , y tabulación, ignora el BOM y las filas vacías', () => {
    expect(parseCsv('\uFEFFa,b\n\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('números como se escriben en Colombia', () => {
    expect(parseAmount('1.250.000')).toBe(1250000);
    expect(parseAmount('$ 1.250,50')).toBe(1250.5);
    expect(parseAmount('1,250.50')).toBe(1250.5);
    expect(parseAmount('2100')).toBe(2100);
    expect(parseAmount('19%')).toBe(19);
    expect(parseAmount('2,5')).toBe(2.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNaN();
  });
  it('un CSV guardado por Excel en español (Windows-1252) conserva las tildes', async () => {
    const bytes = Uint8Array.from([...'Nombre;Ciudad\r\nPérez;Bogotá'].map((c) => c.charCodeAt(0)));
    const rows = await readTableFile(new File([bytes], 'c.csv'));
    expect(rows[1]).toEqual(['Pérez', 'Bogotá']);
  });
  it('lee un archivo de Excel (.xlsx)', async () => {
    const buf = fs.readFileSync(path.resolve(process.cwd(), 'tests/fixtures/clientes.xlsx'));
    const rows = await readTableFile(new File([buf], 'clientes.xlsx'));
    expect(rows[0]).toEqual(['Nombre', 'NIT', 'Ciudad', 'Teléfono']);
    expect(rows[1].slice(0, 3)).toEqual(['ACME SAS', '900123456-1', 'Barranquilla']);
    expect(rows[1][3]).toBe('3001234567');
  });
  it('rechaza el .xls antiguo con una explicación', async () => {
    await expect(readTableFile(file('v.xls', 'x'))).rejects.toThrow(/\.xlsx/);
  });
});

describe('plan de importación', () => {
  it('reconoce encabezados con otro nombre, tildes y mayúsculas', () => {
    const rows = [['RAZÓN SOCIAL', 'Cédula', 'Celular', 'Observaciones'], ['Ana', '1', '300', 'x']];
    const d = detectColumns(rows, 'clients');
    expect(d.map).toEqual({ name: 0, nit: 1, phone: 2 });
    expect(d.unknown).toEqual(['Observaciones']);
  });
  it('sin encabezados usa el orden de la plantilla', () => {
    const p = planImport('clients', [['Ana', '123', 'Cali']], []);
    expect(p.hasHeader).toBe(false);
    expect(p.add).toEqual([{ name: 'Ana', nit: '123', city: 'Cali' }]);
  });
  it('separa nuevos, existentes con cambios, iguales y errores', () => {
    saveClient({ name: 'IGUAL', nit: '10-1', city: 'Cali' });
    saveClient({ name: 'VIEJO', nit: '20', city: 'Cali' });
    const rows = [['Nombre', 'NIT', 'Ciudad'], ['NUEVO', '30', 'Bogotá'], ['IGUAL', '10-1', 'Cali'], ['VIEJO NOMBRE', '20.', 'Cali'], ['', '40', 'x'], ['REPE', '30', 'y'], ['SIN NIT', '', 'z']];
    const p = planImport('clients', rows, listClients());
    expect(p.add.map((c) => c.name)).toEqual(['NUEVO', 'SIN NIT']);
    expect(p.update).toHaveLength(1);
    expect(p.update[0].data.name).toBe('VIEJO NOMBRE');
    expect(p.update[0].data.id).toBe(p.update[0].existing.id);
    expect(p.same).toBe(1);
    expect(p.errors.map((e) => e.line)).toEqual([5, 6]);
    expect(p.errors[0].message).toMatch(/nombre/i);
    expect(p.errors[1].message).toMatch(/Repetido/);
  });
  it('productos: precios con formato, IVA y duplicados por referencia', () => {
    saveProduct({ ref: 'CBL-12', description: 'CABLE', unit: 'Lm', unitPrice: 2000, ivaPct: 19 });
    const rows = [['Referencia', 'Descripción', 'Unidad', 'Precio', 'IVA'], ['CBL-12', 'CABLE', 'Lm', '$ 2.100', '19'], ['TOM-1', 'TOMA', 'UND', '18.000', '19%'], ['X', 'MALO', 'UND', 'abc', '']];
    const p = planImport('products', rows, listProducts());
    expect(p.add).toEqual([{ ref: 'TOM-1', description: 'TOMA', unit: 'UND', unitPrice: 18000, ivaPct: 19 }]);
    expect(p.update[0].changes).toEqual({ unitPrice: 2100 });
    expect(p.errors).toEqual([{ line: 4, message: 'Valor unitario no es un número válido: "abc".' }]);
  });
  it('si falta la columna obligatoria lo dice', () => {
    const p = planImport('clients', [['NIT', 'Ciudad'], ['1', 'x']], []);
    expect(p.errors[0].message).toMatch(/columna "Nombre"/);
    expect(p.add).toEqual([]);
  });
  it('una columna vacía en el archivo no borra datos al actualizar', () => {
    saveClient({ name: 'A', nit: '5', phone: '300' });
    const p = planImport('clients', [['Nombre', 'NIT', 'Teléfono'], ['A2', '5', '']], listClients());
    expect(p.update[0].data.phone).toBe('300');
    expect(p.update[0].data.name).toBe('A2');
  });
  it('la plantilla se puede volver a leer', () => {
    for (const kind of ['clients', 'products']) {
      const p = planImport(kind, parseCsv(templateCsv(kind)), []);
      expect(p.errors).toEqual([]);
      expect(p.add).toHaveLength(1);
    }
  });
  it('guardar en bloque agrega y actualiza en una sola escritura', () => {
    const a = saveClient({ name: 'A', nit: '1' });
    expect(importClients([{ ...a, name: 'A2' }, { name: 'B', nit: '2' }])).toEqual({ added: 1, updated: 1 });
    expect(listClients().map((c) => c.name).sort()).toEqual(['A2', 'B']);
    expect(importProducts([{ ref: 'R', description: 'D' }])).toEqual({ added: 1, updated: 0 });
  });
});

describe('importar desde la pantalla', () => {
  const pick = async (root, name, content) => {
    root.querySelector('[data-action="import"]').click();
    const input = document.querySelector('[data-action="import-file"]');
    Object.defineProperty(input, 'files', { value: [file(name, content)], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 10; i++) await tick();
  };
  it('muestra el resumen y guarda al confirmar', async () => {
    const root = mount(clientsScreen.render());
    await pick(root, 'c.csv', 'Nombre;NIT;Ciudad\r\nANA;1;Cali\r\nLUIS;2;Cali\r\n;3;x');
    expect(document.querySelector('[data-testid="import-box"]').textContent).not.toMatch(/false|undefined|null/);
    expect(document.querySelector('[data-testid="import-summary"]').textContent).toContain('2 clientes nuevos');
    expect(document.querySelector('[data-testid="import-summary"]').textContent).toContain('1 fila con problema');
    expect(listClients()).toHaveLength(0);
    document.querySelector('[data-action="import-go"]').click();
    expect(listClients().map((c) => c.name)).toEqual(['ANA', 'LUIS']);
    expect(root.textContent).toContain('ANA');
  });
  it('los existentes solo se actualizan si se marca la casilla', async () => {
    saveClient({ name: 'VIEJO', nit: '1' });
    const root = mount(clientsScreen.render());
    await pick(root, 'c.csv', 'Nombre;NIT\r\nNUEVO NOMBRE;1\r\nOTRO;2');
    document.querySelector('[data-action="import-go"]').click();
    expect(listClients().map((c) => c.name).sort()).toEqual(['OTRO', 'VIEJO']);
    const root2 = mount(clientsScreen.render());
    await pick(root2, 'c.csv', 'Nombre;NIT\r\nNUEVO NOMBRE;1');
    const box = document.querySelector('[data-action="do-update"]');
    box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('[data-action="import-go"]').click();
    expect(listClients().map((c) => c.name).sort()).toEqual(['NUEVO NOMBRE', 'OTRO']);
  });
  it('un archivo sin nada importable deja el botón apagado', async () => {
    const root = mount(productsScreen.render());
    await pick(root, 'p.csv', 'Referencia;Precio\r\nA;1');
    expect(document.querySelector('[data-action="import-go"]').disabled).toBe(true);
    expect(document.querySelector('.import-problems').textContent).toContain('columna "Descripción"');
  });
});

describe('sugerencias de clientes', () => {
  it('une guardados y usados antes, sin repetir, y completa datos que faltaban', () => {
    saveClient({ name: 'ACME SAS', nit: '900.1-1', city: 'Cali' });
    seedQuote(draft({ name: 'Acme S.A.S.', nit: '9001', city: '', phone: '300' }));
    seedQuote(draft({ name: 'Sólo en cotización', nit: '', city: 'Soledad' }));
    const all = knownClients();
    expect(all).toHaveLength(2);
    const acme = all.find((c) => c.nit === '900.1-1');
    expect(acme.saved).toBe(true);
    expect(acme.phone).toBe('300');
    expect(all.find((c) => c.name === 'Sólo en cotización').saved).toBe(false);
  });
  it('sugiere al escribir: sin importar tildes ni mayúsculas, primero los que empiezan igual', () => {
    saveClient({ name: 'Distribuidora Pérez' });
    saveClient({ name: 'Pérez e Hijos' });
    saveClient({ name: 'Ferretería Los Pérez' });
    saveClient({ name: 'Otro cliente' });
    expect(suggestClients('perez').map((c) => c.name)).toEqual(['Pérez e Hijos', 'Distribuidora Pérez', 'Ferretería Los Pérez']);
    expect(suggestClients('PÉR').map((c) => c.name)[0]).toBe('Pérez e Hijos');
    expect(suggestClients('')).toEqual([]);
    expect(suggestClients('zzz')).toEqual([]);
  });
  it('no sugiere lo que ya está escrito completo, y limita a 5', () => {
    saveClient({ name: 'Ana' });
    expect(suggestClients('ana')).toEqual([]);
    for (let i = 0; i < 8; i++) saveClient({ name: `Ana ${i}` });
    expect(suggestClients('ana')).toHaveLength(5);
  });
  it('también encuentra por NIT', () => {
    saveClient({ name: 'Cliente Uno', nit: '900.123.456-7' });
    expect(suggestClients('900123').map((c) => c.name)).toEqual(['Cliente Uno']);
  });
  it('entre iguales, los guardados van primero y luego los más usados', () => {
    seedQuote(draft({ name: 'Beta uno', nit: '1' })); seedQuote(draft({ name: 'Beta dos', nit: '2' })); seedQuote(draft({ name: 'Beta dos', nit: '2' }));
    saveClient({ name: 'Beta tres', nit: '3' });
    expect(suggestClients('beta').map((c) => c.name)).toEqual(['Beta tres', 'Beta dos', 'Beta uno']);
  });
});

describe('sugerencias en la cotización y en la remisión', () => {
  const type = (input, text) => { input.focus(); input.value = text; input.dispatchEvent(new Event('input', { bubbles: true })); };
  it('al escribir aparecen las sugerencias y al elegir una se llenan todos los datos', () => {
    seedQuote(draft({ name: 'Constructora Mar', nit: '900', city: 'Cali', address: 'Calle 1', phone: '300', email: 'a@b.co' }));
    const root = mount(quoteEditor.render({ id: 'new' }));
    const name = root.querySelector('[data-client="name"]');
    type(name, 'cons');
    const opts = root.querySelectorAll('[role="option"]');
    expect(opts).toHaveLength(1);
    expect(opts[0].textContent).toContain('Constructora Mar');
    expect(opts[0].textContent).toContain('de una cotización anterior');
    opts[0].dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    expect(name.value).toBe('Constructora Mar');
    for (const [k, v] of Object.entries({ nit: '900', city: 'Cali', address: 'Calle 1', phone: '300', email: 'a@b.co' })) expect(root.querySelector(`[data-client="${k}"]`).value).toBe(v);
    expect(root.querySelector('.suggest').hidden).toBe(true);
  });
  it('el cliente elegido llega a la cotización guardada', () => {
    saveClient({ name: 'Cliente Guardado', nit: '55', city: 'Cali' });
    const root = mount(quoteEditor.render({ id: 'new' }));
    type(root.querySelector('[data-client="name"]'), 'clie');
    root.querySelector('[role="option"]').dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    expect(root.querySelector('[data-client="nit"]').value).toBe('55');
    expect(root.querySelector('[data-client="city"]').value).toBe('Cali');
  });
  it('teclado: flecha abajo y Enter eligen; Escape cierra', () => {
    saveClient({ name: 'Ana Uno', nit: '1' }); saveClient({ name: 'Ana Dos', nit: '2' });
    const root = mount(quoteEditor.render({ id: 'new' }));
    const name = root.querySelector('[data-client="name"]');
    type(name, 'ana');
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(name.value).toBe('Ana Uno'); // orden alfabético: Ana Dos, Ana Uno
    type(name, 'ana');
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(root.querySelector('.suggest').hidden).toBe(true);
  });
  it('sin coincidencias no muestra nada, y en la remisión también funciona', () => {
    saveClient({ name: 'Taller Sur', nit: '7', city: 'Soledad' });
    const q = mount(quoteEditor.render({ id: 'new' }));
    type(q.querySelector('[data-client="name"]'), 'xyz');
    expect(q.querySelector('.suggest').hidden).toBe(true);
    const r = mount(remisionEditor.render({ id: 'new' }));
    type(r.querySelector('[data-client="name"]'), 'tall');
    r.querySelector('[role="option"]').dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    expect(r.querySelector('[data-client="city"]').value).toBe('Soledad');
  });
});
