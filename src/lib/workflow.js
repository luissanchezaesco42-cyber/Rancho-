import { addDays, todayISO } from './format.js';
import { toNumber } from './totals.js';

/**
 * Estados de una cotización y a cuáles se puede pasar. Es la única fuente de verdad: la pantalla y el
 * almacenamiento la consultan, así que un cambio no permitido no se puede hacer desde ningún lado.
 *
 *   Borrador  → Enviada
 *   Enviada   → Aprobada, Rechazada o volver a Borrador
 *   Aprobada  → volver a Enviada (solo si no tiene remisiones activas)
 *   Rechazada → volver a Borrador
 *
 * Una cotización nueva solo puede guardarse como Borrador o Enviada.
 */
export const STATUS_TRANSITIONS = {
  draft: ['sent'],
  sent: ['approved', 'rejected', 'draft'],
  approved: ['sent'],
  rejected: ['draft'],
};
export const NEW_QUOTE_STATUSES = ['draft', 'sent'];

export const activeRemisiones = (quoteId, remisiones) => remisiones.filter((r) => r.quoteId === quoteId && r.status !== 'cancelled');

/** Estados a los que se puede pasar desde el actual (sin incluirlo). */
export function allowedNextStatuses(quote, remisiones = []) {
  const next = STATUS_TRANSITIONS[quote.status] || [];
  if (quote.status === 'approved' && activeRemisiones(quote.id, remisiones).length) return [];
  return next;
}

/** Motivo por el que no se puede cambiar de `from` a `to`, o null si se puede. */
export function transitionError(quote, to, remisiones = []) {
  if (quote.status === to) return null;
  if (!(STATUS_TRANSITIONS[quote.status] || []).includes(to)) return 'Ese cambio de estado no está permitido.';
  if (!allowedNextStatuses(quote, remisiones).includes(to)) return `${quote.number} ya tiene remisiones; anúlalas antes de cambiar su estado.`;
  return null;
}

/** Cantidades pedidas, entregadas (en remisiones no anuladas) y pendientes por cada ítem de la cotización. */
export function quoteDelivery(quote, remisiones = []) {
  const done = activeRemisiones(quote.id, remisiones);
  const lines = (quote.items || []).map((it, i) => {
    const lid = it.lid || `l${i + 1}`;
    const ordered = toNumber(it.qty);
    const delivered = done.reduce((a, r) => a + (r.items || []).filter((x) => x.lid === lid).reduce((s, x) => s + toNumber(x.qty), 0), 0);
    return { lid, ref: it.ref, description: it.description, unit: it.unit, ordered, delivered, pending: Math.max(0, ordered - delivered) };
  });
  const ordered = lines.reduce((a, l) => a + l.ordered, 0);
  const delivered = lines.reduce((a, l) => a + Math.min(l.delivered, l.ordered), 0);
  return { lines, ordered, delivered, pending: Math.max(0, ordered - delivered), complete: ordered > 0 && delivered >= ordered, remisiones: done };
}

/** ¿Se puede crear una remisión desde esta cotización? Solo aprobadas y con algo por entregar. */
export function conversionState(quote, remisiones = []) {
  if (quote.status !== 'approved') return { ok: false, reason: 'Solo se puede convertir en remisión una cotización aprobada.' };
  if (quoteDelivery(quote, remisiones).complete) return { ok: false, reason: `${quote.number} ya fue entregada completa.` };
  return { ok: true, reason: '' };
}

const DAY = 86400000;
const toUTC = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };

export const EXPIRY_WARN_DAYS = 3;

/** Vigencia de una cotización abierta (borrador o enviada): vencida, por vencer (≤3 días) o vigente. */
export function expiryOf(quote, today = todayISO()) {
  if (!['draft', 'sent'].includes(quote.status)) return null;
  const until = addDays(quote.date, toNumber(quote.validDays));
  const days = Math.round((toUTC(until) - toUTC(today)) / DAY);
  if (days < 0) return { state: 'expired', days, until, label: days === -1 ? 'Venció ayer' : `Venció hace ${-days} días` };
  if (days <= EXPIRY_WARN_DAYS) return { state: 'soon', days, until, label: days === 0 ? 'Vence hoy' : days === 1 ? 'Vence mañana' : `Vence en ${days} días` };
  return { state: 'ok', days, until, label: '' };
}

/** NIT o cédula comparable: ignora puntos, espacios y el dígito de verificación después del guion. */
export function normalizeNit(v) {
  const s = String(v ?? '').trim();
  const base = s.includes('-') ? s.slice(0, s.lastIndexOf('-')) : s;
  return base.replace(/\D/g, '');
}
export const normalizeRef = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export function findClientDuplicate(client, clients) {
  const nit = normalizeNit(client.nit);
  if (!nit) return null;
  return clients.find((c) => c.id !== client.id && normalizeNit(c.nit) === nit) || null;
}
export function findProductDuplicate(product, products) {
  const ref = normalizeRef(product.ref);
  if (!ref) return null;
  return products.find((p) => p.id !== product.id && normalizeRef(p.ref) === ref) || null;
}

/** ¿Este documento es de este cliente? Por NIT si lo tiene, si no por nombre. */
export function sameClient(client, doc) {
  const a = normalizeNit(client.nit);
  const b = normalizeNit(doc.client?.nit);
  if (a && b) return a === b;
  return String(client.name || '').trim().toLowerCase() === String(doc.client?.name || '').trim().toLowerCase();
}
