import { h } from './dom.js';
import { statusLabel, remisionStatusLabel } from '../lib/store.js';
import { calcQuote } from '../lib/totals.js';
import { formatCOP, formatDate } from '../lib/format.js';
import { expiryOf } from '../lib/workflow.js';

export const statusPill = (status) => h('span', { class: `status s-${status}` }, statusLabel(status));
/** Aviso de vigencia: solo aparece si la cotización está vencida o vence en pocos días. */
export const expiryTag = (q) => {
  const e = expiryOf(q);
  return e && e.state !== 'ok' ? h('span', { class: `expiry e-${e.state}`, 'data-expiry': e.state }, e.label) : null;
};
export const remisionPill = (status) => h('span', { class: `status r-${status}` }, remisionStatusLabel(status));

// Fila de documento. En celular: nombre arriba y código · fecha · estado debajo.
// En PC (CSS): columnas alineadas Código | Cliente | Fecha | Estado | Valor.
const card = (tag, attrs, name, code, date, pill, amount) => h(tag, { class: 'qcard doc', ...attrs },
  h('span', { class: 'qinfo' },
    h('strong', { class: 'qname' }, name || 'Sin cliente'),
    h('span', { class: 'qmeta' }, h('span', { class: 'qcode' }, code), h('span', { class: 'qdate' }, formatDate(date)), h('span', { class: 'qstate' }, ...[].concat(pill).filter(Boolean)))),
  h('b', { class: 'qamount' }, amount));

export const qcard = (q, tag, attrs) =>
  card(tag, { 'data-number': q.number, 'data-id': q.id, ...attrs }, q.client?.name, q.number, q.date, [statusPill(q.status), expiryTag(q)], formatCOP(calcQuote(q).total));

export function rcard(r, tag, attrs) {
  const n = (r.items || []).length;
  return card(tag, { 'data-number': r.number, 'data-id': r.id, ...attrs }, r.client?.name, r.number, r.date, remisionPill(r.status),
    r.showPrices ? formatCOP(calcQuote(r).total) : `${n} ítem${n === 1 ? '' : 's'}`);
}

/** Encabezado de columnas que solo se ve en PC, sobre la lista de documentos. */
export const docTableHead = (amountLabel = 'Valor') => h('div', { class: 'table-head', 'aria-hidden': 'true' },
  h('span', {}, 'Código'), h('span', {}, 'Cliente'), h('span', {}, 'Fecha'), h('span', {}, 'Estado'), h('span', {}, amountLabel));
