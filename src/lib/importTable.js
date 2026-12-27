import { normalizeNit, normalizeRef } from './workflow.js';

/** Texto sin tildes, en minúscula y sin signos: para comparar encabezados y nombres. */
export const plain = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Convierte texto CSV en filas. Detecta el separador (; , o tabulación) y respeta las comillas. */
export function parseCsv(text) {
  const src = String(text ?? '').replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/).find((l) => l.trim()) || '';
  const count = (ch) => (first.match(new RegExp(ch === '\t' ? '\\t' : `\\${ch}`, 'g')) || []).length;
  const sep = [';', ',', '\t'].map((s) => [s, count(s)]).sort((a, b) => b[1] - a[1])[0];
  const delim = sep[1] ? sep[0] : ',';
  const rows = [];
  let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

/** Lee el archivo que eligió la persona (CSV o Excel) y devuelve filas de texto. */
export async function readTableFile(file) {
  const name = String(file?.name || '').toLowerCase();
  if (/\.xlsx$/.test(name)) {
    const { default: readXlsx } = await import('read-excel-file/browser');
    const sheets = await readXlsx(file);
    const rows = (Array.isArray(sheets) && sheets[0] && !Array.isArray(sheets[0]) ? (sheets.find((x) => x.data?.length) || sheets[0]).data : sheets) || [];
    return rows.map((r) => r.map((c) => (c == null ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c)))).filter((r) => r.some((c) => c.trim() !== ''));
  }
  if (/\.xls$/.test(name)) throw new Error('Los archivos .xls antiguos no se pueden leer. En Excel usa Guardar como → Libro de Excel (.xlsx) o CSV.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); } // CSV de Excel en español
  return parseCsv(text);
}

export const CLIENT_COLUMNS = [
  { key: 'name', label: 'Nombre', names: ['nombre', 'razon social', 'nombre o razon social', 'cliente', 'empresa', 'nombre completo'] },
  { key: 'nit', label: 'NIT', names: ['nit', 'cedula', 'nit cedula', 'nit o cedula', 'documento', 'identificacion', 'cc', 'c c'] },
  { key: 'city', label: 'Ciudad', names: ['ciudad', 'municipio'] },
  { key: 'address', label: 'Dirección', names: ['direccion', 'dir'] },
  { key: 'phone', label: 'Teléfono', names: ['telefono', 'tel', 'celular', 'movil', 'whatsapp'] },
  { key: 'email', label: 'Correo', names: ['correo', 'email', 'e mail', 'correo electronico'] },
];
export const PRODUCT_COLUMNS = [
  { key: 'ref', label: 'Referencia', names: ['referencia', 'ref', 'codigo', 'cod', 'sku'] },
  { key: 'description', label: 'Descripción', names: ['descripcion', 'producto', 'nombre', 'articulo', 'item', 'detalle'] },
  { key: 'unit', label: 'Unidad', names: ['unidad', 'und', 'um', 'unidad de medida'] },
  { key: 'unitPrice', label: 'Valor unitario', number: true, names: ['valor unitario', 'precio', 'valor', 'precio unitario', 'costo', 'vr unitario', 'vlr unitario'] },
  { key: 'ivaPct', label: 'IVA (%)', number: true, names: ['iva', 'iva %', 'porcentaje iva', 'impuesto'] },
];
export const KINDS = {
  clients: { columns: CLIENT_COLUMNS, required: 'name', noun: 'clientes', singular: 'cliente' },
  products: { columns: PRODUCT_COLUMNS, required: 'description', noun: 'productos', singular: 'producto' },
};

/** Número tal como lo escribe una persona en Colombia: 1.250.000 · 1.250,50 · $ 1,250.50 · 19% */
export function parseAmount(v) {
  let s = String(v ?? '').replace(/[$%\s]/g, '').replace(/COP/i, '');
  if (!s) return null;
  const dots = (s.match(/\./g) || []).length; const commas = (s.match(/,/g) || []).length;
  if (dots && commas) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (commas) s = commas > 1 || /,\d{3}$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (dots > 1 || /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Une columnas del archivo con campos de la app según el encabezado. Devuelve { map: {campo: columna}, hasHeader, unknown: [encabezados sin usar] }. */
export function detectColumns(rows, kind) {
  const { columns } = KINDS[kind];
  const head = (rows[0] || []).map(plain);
  const map = {};
  for (const col of columns) {
    const at = head.findIndex((h, i) => h && !Object.values(map).includes(i) && col.names.includes(h));
    if (at >= 0) map[col.key] = at;
  }
  const hasHeader = Object.keys(map).length > 0;
  if (!hasHeader) columns.forEach((c, i) => { if (i < (rows[0] || []).length) map[c.key] = i; }); // sin encabezado: el orden de la plantilla
  const used = new Set(Object.values(map));
  const unknown = hasHeader ? (rows[0] || []).filter((h, i) => String(h).trim() && !used.has(i)).map(String) : [];
  return { map, hasHeader, unknown };
}

/**
 * Prepara la importación sin guardar nada.
 * Devuelve { add: [...], update: [{ existing, data }], same: n, errors: [{ line, message }], unknown, hasHeader }
 *  · "update": ya existe (mismo NIT, o misma referencia) y el archivo trae datos distintos.
 */
export function planImport(kind, rows, existing = []) {
  const cfg = KINDS[kind];
  const { map, hasHeader, unknown } = detectColumns(rows, kind);
  const body = hasHeader ? rows.slice(1) : rows;
  const out = { add: [], update: [], same: 0, errors: [], unknown, hasHeader, total: body.length };
  if (!(cfg.required in map)) {
    out.errors.push({ line: 1, message: `No encontré la columna "${cfg.columns.find((c) => c.key === cfg.required).label}". Revisa los encabezados del archivo.` });
    return out;
  }
  const keyOf = (rec) => (kind === 'clients' ? normalizeNit(rec.nit) : normalizeRef(rec.ref));
  const known = new Map(existing.filter((e) => keyOf(e)).map((e) => [keyOf(e), e]));
  const seen = new Set();
  body.forEach((cells, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const rec = {};
    for (const col of cfg.columns) {
      if (!(col.key in map)) continue;
      const raw = String(cells[map[col.key]] ?? '').trim();
      if (col.number) {
        if (raw === '') { rec[col.key] = ''; continue; }
        const n = parseAmount(raw);
        if (Number.isNaN(n) || n < 0) { out.errors.push({ line, message: `${col.label} no es un número válido: "${raw}".` }); rec.__bad = true; }
        else rec[col.key] = n;
      } else rec[col.key] = raw;
    }
    if (rec.__bad) return;
    if (!String(rec[cfg.required] ?? '').trim()) { out.errors.push({ line, message: `Falta ${cfg.columns.find((c) => c.key === cfg.required).label.toLowerCase()}.` }); return; }
    const k = keyOf(rec);
    if (k) {
      if (seen.has(k)) { out.errors.push({ line, message: `Repetido en el archivo (${kind === 'clients' ? 'NIT' : 'referencia'} ${rec[kind === 'clients' ? 'nit' : 'ref']}).` }); return; }
      seen.add(k);
    }
    const found = k && known.get(k);
    if (!found) { out.add.push(rec); return; }
    const changes = Object.fromEntries(Object.entries(rec).filter(([f, v]) => v !== '' && String(found[f] ?? '') !== String(v)));
    if (Object.keys(changes).length) out.update.push({ existing: found, data: { ...found, ...changes }, changes });
    else out.same += 1;
  });
  return out;
}

/** Plantilla para descargar (CSV con ; y tildes para Excel en español). */
export function templateCsv(kind) {
  const cols = KINDS[kind].columns;
  const example = kind === 'clients'
    ? ['CONSTRUCTORA EJEMPLO S.A.S', '900.123.456-7', 'Barranquilla', 'Calle 1 # 2-3', '3001234567', 'compras@ejemplo.co']
    : ['CBL-12', 'CABLE THHN #12 AWG', 'Lm', '2100', '19'];
  return `\uFEFF${[cols.map((c) => c.label), example].map((r) => r.join(';')).join('\r\n')}`;
}
