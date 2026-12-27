import { describe, it, expect, vi, beforeEach } from 'vitest';

// Simula la app instalada en Android: los plugins nativos se reemplazan por dobles.
const share = vi.fn();
const writeFile = vi.fn();
const open = vi.fn();
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/filesystem', () => ({ Filesystem: { writeFile: (...a) => writeFile(...a) }, Directory: { Cache: 'CACHE' } }));
vi.mock('@capacitor/share', () => ({ Share: { share: (...a) => share(...a) } }));
vi.mock('@capacitor-community/file-opener', () => ({ FileOpener: { open: (...a) => open(...a) } }));

const { shareQuotePdf, viewQuotePdf } = await import('../src/lib/share.js');
const { defaultCompany } = await import('../src/lib/store.js');

const quote = (o = {}) => ({ id: 'x', number: 'COT-0001', date: '2026-12-01', validDays: 15, paymentTerms: '', seller: '', notes: '',
  client: { name: 'ACME', nit: '', city: '', address: '', phone: '', email: '' }, items: [{ ref: 'A', description: 'x', unit: 'UND', qty: 1, unitPrice: 1000, discountPct: 0, ivaPct: 0 }], ...o });
const toast = () => document.querySelector('.toast')?.textContent;

beforeEach(() => { document.querySelector('.toast')?.remove(); document.querySelector('.busy')?.remove(); share.mockReset(); writeFile.mockReset(); open.mockReset(); writeFile.mockResolvedValue({ uri: 'file:///cache/COT-0001.pdf' }); });

describe('compartir y ver PDF en Android', () => {
  it('muestra el aviso de progreso mientras se comparte y lo quita después', async () => {
    let during = null;
    share.mockImplementation(async () => { during = document.querySelector('[data-testid="busy"]')?.textContent; });
    await shareQuotePdf(quote(), defaultCompany());
    expect(during).toBe('Generando PDF…');
    expect(document.querySelector('[data-testid="busy"]')).toBeNull();
    expect(share).toHaveBeenCalledOnce();
    expect(toast()).toBeUndefined();
  });
  it('si falla guardar o compartir, lo dice con claridad (no habla de "generar")', async () => {
    writeFile.mockRejectedValue(new Error('sin espacio'));
    await shareQuotePdf(quote(), defaultCompany());
    expect(toast()).toBe('No se pudo compartir el PDF. Inténtalo de nuevo. (sin espacio)');
    expect(document.querySelector('[data-testid="busy"]')).toBeNull();
  });
  it('si falla la generación, dice que no se pudo generar el PDF', async () => {
    await shareQuotePdf(quote({ items: null }), defaultCompany());
    expect(toast()).toContain('No se pudo generar el PDF');
    expect(share).not.toHaveBeenCalled();
  });
  it('cancelar la hoja de compartir no muestra ningún error', async () => {
    share.mockRejectedValue(new Error('Share canceled'));
    await shareQuotePdf(quote(), defaultCompany());
    expect(toast()).toBeUndefined();
    expect(document.querySelector('[data-testid="busy"]')).toBeNull();
  });
  it('"Ver PDF" lo abre en el lector del teléfono, con aviso mientras se prepara', async () => {
    let during = null;
    open.mockImplementation(async () => { during = document.querySelector('[data-testid="busy"]')?.textContent; });
    await viewQuotePdf(quote(), defaultCompany());
    expect(open).toHaveBeenCalledWith({ filePath: 'file:///cache/COT-0001.pdf', contentType: 'application/pdf', openWithDefault: true });
    expect(share).not.toHaveBeenCalled();
    expect(during).toBe('Generando PDF…');
  });
});
