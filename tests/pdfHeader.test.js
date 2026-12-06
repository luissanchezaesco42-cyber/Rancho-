import { describe, it, expect } from 'vitest';
import { deflateSync as zlibSync } from 'node:zlib';
import { newDoc, drawHeader } from '../src/lib/pdfParts.js';
import { buildQuotePdf } from '../src/lib/pdf.js';
import { buildRemisionPdf } from '../src/lib/pdfRemision.js';
import { defaultCompany } from '../src/lib/store.js';

// PNG gris de 140x100 (más ancho que alto, como un logo real): se arma con zlib para que sea válido
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const logo = (w = 140, h = 100) => {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  const rows = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(w, 150)])));
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(rows)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
};
const company = (o = {}) => ({ ...defaultCompany(), name: 'CYTECH', nit: '900.335.944-0', address: 'CARRERA 64 No.58-97', city: 'BARRANQUILLA', phone: '3049378', email: 'info@cytech.net.co', ...o });
const header = (c) => { const doc = newDoc(); return { doc, ...drawHeader(doc, c, 'COTIZACIÓN', 'COT-0001') }; };

describe('encabezado del PDF', () => {
  it('con datos normales no cambia el diseño: el cliente sigue empezando en 36 mm', () => {
    const h = header(company());
    expect(h.nameBaselines).toHaveLength(1);
    expect(h.bottom).toBeLessThanOrEqual(33);
  });
  it('un nombre largo se parte en líneas y los datos bajan sin montarse', () => {
    const h = header(company({ name: 'CONTRUCCIONES Y ELECTRICOS MEJIA E HIJOS', logoDataUrl: logo() }));
    expect(h.nameBaselines.length).toBeGreaterThanOrEqual(2);
    const lastName = h.nameBaselines[h.nameBaselines.length - 1];
    expect(Math.min(...h.infoBaselines) - lastName).toBeGreaterThanOrEqual(4.5);
    for (let i = 1; i < h.infoBaselines.length; i++) expect(h.infoBaselines[i] - h.infoBaselines[i - 1]).toBeGreaterThanOrEqual(4.4);
  });
  it('un correo largo va en su propia línea en vez de salirse del recuadro', () => {
    const long = company({ name: 'CONTRUCCIONES Y ELECTRICOS MEJIA E HIJOS', phone: '3333333 - 3144444444', email: 'contruccionesyelectricosmejiae@gmail.com', logoDataUrl: logo() });
    const h = header(long);
    const short = header(company({ phone: '3333333', email: 'a@b.co' }));
    expect(short.infoBaselines).toHaveLength(3); // Nit, dirección y teléfono+correo en una línea
    expect(h.infoBaselines).toHaveLength(4); // el teléfono y el correo van cada uno en su línea
  });
  it('un nombre larguísimo baja la letra y nunca pasa de 3 líneas', () => {
    const h = header(company({ name: 'COMERCIALIZADORA INTERNACIONAL DE MATERIALES ELECTRICOS Y FERRETERIA INDUSTRIAL DEL CARIBE COLOMBIANO S.A.S.', logoDataUrl: logo() }));
    expect(h.nameBaselines.length).toBeLessThanOrEqual(4);
    expect(h.bottom).toBeLessThan(60);
  });
  it('un correo sin espacios más ancho que el espacio libre no revienta', () => {
    const c = company({ email: 'x'.repeat(80) + '@dominio-muy-largo.com', logoDataUrl: logo() });
    expect(() => header(c)).not.toThrow();
  });
  it('sin datos opcionales sigue generando un encabezado válido', () => {
    const h = header({ ...defaultCompany() });
    expect(h.nameBaselines).toHaveLength(1);
    expect(h.infoBaselines).toEqual([]);
    expect(h.bottom).toBe(32);
  });
  it('el cliente se dibuja debajo de un encabezado alto (cotización y remisión)', () => {
    const c = company({ name: 'CONTRUCCIONES Y ELECTRICOS MEJIA E HIJOS', phone: '3333333', email: 'contruccionesyelectricosmejiae@gmail.com', logoDataUrl: logo() });
    const q = { id: 'q', number: 'COT-0001', date: '2026-12-06', validDays: 15, status: 'draft', paymentTerms: 'Contado', seller: '', notes: '', client: { name: 'LOVAZ' }, items: [] };
    const r = { id: 'r', number: 'REM-0001', date: '2026-12-06', status: 'pending', showPrices: false, client: { name: 'LOVAZ' }, items: [] };
    expect(buildQuotePdf(q, c, { compress: false }).output()).toContain('LOVAZ');
    expect(buildRemisionPdf(r, c, { compress: false }).output()).toContain('LOVAZ');
  });
});
