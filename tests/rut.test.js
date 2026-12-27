import { describe, it, expect, beforeEach } from 'vitest';
import { loadCompany, saveCompany, defaultCompany } from '../src/lib/store.js';
import { RUT } from '../src/lib/brand.js';
import { buildQuotePdf } from '../src/lib/pdf.js';
import * as home from '../src/ui/screens/home.js';

beforeEach(() => localStorage.clear());
const mount = (el) => { document.body.replaceChildren(el); return document.body; };

describe('datos de la empresa tomados del RUT', () => {
  it('una instalación nueva trae razón social, NIT con dígito de verificación y ciudad', () => {
    const c = loadCompany();
    expect(c.name).toBe('CONSTRUCCIONES Y ELECTRICOS MEJIA E HIJOS S.A.S');
    expect(c.nit).toBe('902.134.987-1');
    expect(c.city).toBe('Barranquilla, Atlántico');
  });
  it('no inventa lo que el RUT no trae: dirección, teléfono y correo quedan vacíos', () => {
    const c = loadCompany();
    expect([c.address, c.phone, c.email]).toEqual(['', '', '']);
  });
  it('lo que el usuario escribe manda sobre el RUT', () => {
    saveCompany({ ...defaultCompany(), name: 'MEJÍA E HIJOS', nit: '1', city: 'Soledad' });
    const c = loadCompany();
    expect([c.name, c.nit, c.city]).toEqual(['MEJÍA E HIJOS', '1', 'Soledad']);
  });
  it('una empresa guardada con campos vacíos (de versiones anteriores) se completa con el RUT', () => {
    saveCompany({ ...defaultCompany(), address: 'Calle 1', phone: '300' });
    const c = loadCompany();
    expect(c.name).toBe(RUT.name);
    expect(c.address).toBe('Calle 1');
  });
  it('la responsabilidad de IVA del RUT sale junto al NIT en el PDF, y desaparece si se borra del documento', () => {
    const q = { id: 'x', number: 'COT-0001', date: '2026-12-01', validDays: 15, paymentTerms: '', seller: '', notes: '', client: { name: 'ACME' }, items: [] };
    const out = buildQuotePdf(q, loadCompany(), { compress: false }).output();
    expect(out).toContain('Nit: 902.134.987-1 · Responsable de IVA');
    const sinNota = buildQuotePdf(q, { ...loadCompany(), taxNote: '' }, { compress: false }).output();
    expect(sinNota).toContain('Nit: 902.134.987-1');
    expect(sinNota).not.toContain('Responsable de IVA');
  });
  it('el aviso de Inicio pide lo que falta (dirección y teléfono), no el nombre', () => {
    expect(mount(home.render()).querySelector('.notice').textContent).toContain('dirección y el teléfono');
    saveCompany({ ...defaultCompany(), address: 'Calle 1' });
    expect(mount(home.render()).querySelector('.notice')).toBeNull();
  });
});
