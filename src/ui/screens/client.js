import { h } from '../dom.js';
import { listClients, listQuotes, listRemisiones } from '../../lib/store.js';
import { sameClient } from '../../lib/workflow.js';
import { calcQuote } from '../../lib/totals.js';
import { formatCOP } from '../../lib/format.js';
import { qcard, rcard } from '../cards.js';

const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** Historial de un cliente: sus cotizaciones y remisiones (se reconocen por NIT, o por nombre si no tiene). */
export function render({ id } = {}) {
  const client = listClients().find((c) => c.id === id);
  if (!client) return h('div', { class: 'stack' }, h('p', { class: 'empty' }, 'Este cliente ya no existe.'), h('a', { class: 'btn', href: '#/clients' }, 'Volver a clientes'));

  const quotes = listQuotes().filter((q) => sameClient(client, q));
  const remisiones = listRemisiones().filter((r) => sameClient(client, r));
  const quoted = quotes.reduce((a, q) => a + calcQuote(q).total, 0);
  const approved = quotes.filter((q) => q.status === 'approved').reduce((a, q) => a + calcQuote(q).total, 0);
  const stat = (label, value, key) => h('div', { class: 'stat' }, h('span', { class: 'muted' }, label), h('b', { 'data-t': key }, value));
  const list = (items, make, empty) => h('ul', { class: 'list' }, items.length ? items.map((x) => h('li', {}, make(x))) : h('li', { class: 'muted empty' }, empty));

  return h('div', { class: 'stack' },
    h('section', { class: 'client-head' },
      h('strong', {}, client.name),
      h('span', { class: 'muted' }, [client.nit, client.city, client.phone, client.email].filter(Boolean).join(' · ') || 'Sin más datos')),
    h('section', { class: 'stats' },
      stat('Cotizado', formatCOP(quoted), 'quoted'), stat('Aprobado', formatCOP(approved), 'approved'),
      stat('Cotizaciones', String(quotes.length), 'quotes'), stat('Remisiones', String(remisiones.length), 'remisiones')),
    h('h3', {}, plural(quotes.length, 'cotización', 'cotizaciones')),
    list(quotes, (q) => qcard(q, 'a', { href: `#/quote/${q.id}` }), 'Aún no tiene cotizaciones.'),
    h('h3', {}, plural(remisiones.length, 'remisión', 'remisiones')),
    list(remisiones, (r) => rcard(r, 'a', { href: `#/remision/${r.id}` }), 'Aún no tiene remisiones.'),
  );
}
