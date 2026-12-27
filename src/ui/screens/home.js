import { h, icon } from '../dom.js';
import { loadCompany, listQuotes, listRemisiones } from '../../lib/store.js';
import { calcQuote } from '../../lib/totals.js';
import { formatCOP, todayISO, monthLabel } from '../../lib/format.js';
import { expiryOf } from '../../lib/workflow.js';
import { qcard, rcard } from '../cards.js';

const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const miniStat = (label, value, id, title) => h('div', { class: 'stat', title }, h('span', { class: 'muted' }, label), h('b', { 'data-t': id }, value));
const tile = (ic, label, href, primary) => h('a', { class: `tile${primary ? ' primary' : ''}`, href }, icon(ic), h('span', {}, label));

export function render() {
  const company = loadCompany();
  const quotes = listQuotes();
  const remisiones = listRemisiones();
  const month = todayISO().slice(0, 7);
  const monthQuotes = quotes.filter((q) => q.date.startsWith(month));
  const monthValue = monthQuotes.reduce((a, q) => a + calcQuote(q).total, 0);
  const approvedValue = monthQuotes.filter((q) => q.status === 'approved').reduce((a, q) => a + calcQuote(q).total, 0);
  const waiting = quotes.filter((q) => q.status === 'sent').length;
  const monthRemisiones = remisiones.filter((r) => r.date.startsWith(month)).length;
  const toDeliver = remisiones.filter((r) => r.status === 'pending').length;
  const expiring = quotes.filter((q) => ['expired', 'soon'].includes(expiryOf(q)?.state)).length;

  const period = monthLabel(todayISO());
  return h('div', { class: 'stack home' },
    !(company.address || company.phone || company.email) && h('a', { class: 'card notice', href: '#/company' }, h('b', {}, 'Completa los datos de tu empresa'), h('span', { class: 'muted' }, 'Faltan la dirección y el teléfono, que salen en el encabezado de tus cotizaciones y remisiones.')),
    h('div', { class: 'home-head' }, company.name && h('strong', {}, company.name), h('span', { class: 'muted' }, `Resumen de ${period}`)),
    h('section', { class: 'card hero' },
      h('span', { class: 'hero-label' }, `Cotizado en ${period.split(' de ')[0]}`),
      h('b', { class: 'hero-value' }, formatCOP(monthValue)),
      h('span', { class: 'hero-sub' }, `${plural(monthQuotes.length, 'cotización', 'cotizaciones')} · ${quotes.length} en total`)),
    h('section', { class: 'tiles' }, tile('plus', 'Cotización', '#/quote/new', true), tile('truck', 'Remisión', '#/remision/new'), tile('chart', 'Reportes', '#/reports')),
    h('h3', { class: 'cap' }, 'Este mes'),
    h('section', { class: 'stats' },
      miniStat('Aprobado', formatCOP(approvedValue), 'approved'),
      miniStat('Remisiones', String(monthRemisiones), 'rem-month')),
    h('h3', { class: 'cap' }, 'Pendiente ahora'),
    h('section', { class: 'stats three' },
      miniStat('Sin respuesta', plural(waiting, 'enviada', 'enviadas'), 'waiting'),
      miniStat('Vencimientos', String(expiring), 'expiring', 'Cotizaciones vencidas o que vencen en 3 días o menos'),
      miniStat('Por entregar', plural(toDeliver, 'remisión', 'remisiones'), 'rem-pending')),
    h('div', { class: 'row between' }, h('h3', {}, 'Últimas cotizaciones'), h('a', { href: '#/quotes' }, 'Ver todas')),
    h('ul', { class: 'list' }, quotes.length ? quotes.slice(0, 4).map((q) => h('li', {}, qcard(q, 'a', { href: `#/quote/${q.id}` }))) : h('li', { class: 'muted empty' }, 'Aún no hay cotizaciones.')),
    h('div', { class: 'row between' }, h('h3', {}, 'Últimas remisiones'), h('a', { href: '#/remisiones' }, 'Ver todas')),
    h('ul', { class: 'list' }, remisiones.length ? remisiones.slice(0, 3).map((r) => h('li', {}, rcard(r, 'a', { href: `#/remision/${r.id}` }))) : h('li', { class: 'muted empty' }, 'Aún no hay remisiones.')),
  );
}
