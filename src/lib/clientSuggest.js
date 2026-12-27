import { listClients, listQuotes, listRemisiones } from './store.js';
import { normalizeNit } from './workflow.js';
import { plain } from './importTable.js';

const CLIENT_FIELDS = ['name', 'nit', 'city', 'address', 'phone', 'email'];
const clean = (c) => Object.fromEntries(CLIENT_FIELDS.map((f) => [f, String(c?.[f] ?? '').trim()]));
const keyOf = (c) => normalizeNit(c.nit) || `n:${plain(c.name)}`;

/**
 * Clientes que la persona ya conoce: los guardados y los que aparecen en cotizaciones o remisiones anteriores.
 * Si el mismo cliente está en varios lados, gana el guardado y luego el uso más reciente.
 */
export function knownClients() {
  const map = new Map();
  const add = (c, saved) => {
    const rec = clean(c);
    if (!rec.name) return;
    const k = keyOf(rec);
    const prev = map.get(k);
    if (!prev) map.set(k, { ...rec, saved, uses: 1, id: saved ? c.id : undefined });
    else {
      prev.uses += 1;
      if (saved && !prev.saved) Object.assign(prev, rec, { saved: true, id: c.id });
      else for (const f of CLIENT_FIELDS) if (!prev[f] && rec[f]) prev[f] = rec[f]; // completa datos que faltaban
    }
  };
  listClients().forEach((c) => add(c, true));
  const docs = [...listQuotes(), ...listRemisiones()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  docs.forEach((d) => add(d.client, false));
  return [...map.values()];
}

/** Hasta `limit` sugerencias para lo que se está escribiendo. Primero los que empiezan igual, luego los que lo contienen. */
export function suggestClients(text, { limit = 5, all = knownClients() } = {}) {
  const q = plain(text);
  if (q.length < 1) return [];
  const rank = (c) => {
    const name = plain(c.name);
    if (name === q) return -1; // idéntico: no hace falta sugerirlo
    if (name.startsWith(q)) return 0;
    if (name.split(' ').some((w) => w.startsWith(q))) return 1;
    if (name.includes(q)) return 2;
    if (normalizeNit(text) && normalizeNit(c.nit).startsWith(normalizeNit(text))) return 3;
    return 9;
  };
  return all
    .map((c) => ({ c, r: rank(c) }))
    .filter(({ r }) => r >= 0 && r < 9)
    .sort((a, b) => a.r - b.r || Number(b.c.saved) - Number(a.c.saved) || b.c.uses - a.c.uses || a.c.name.localeCompare(b.c.name, 'es'))
    .slice(0, limit)
    .map(({ c }) => c);
}
