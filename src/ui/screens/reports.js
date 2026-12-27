import { h } from '../dom.js';
import { listQuotes, listRemisiones, STATUSES, REMISION_STATUSES } from '../../lib/store.js';
import { buildReport, PERIODS } from '../../lib/reports.js';
import { formatCOP, formatNumber, todayISO } from '../../lib/format.js';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthLabel = (key) => { const [y, m] = key.split('-'); return `${MONTHS[Number(m) - 1]} ${y}`; };

const cot = (n) => (n === 1 ? '1 cotización' : `${n} cotizaciones`);
const kpi = (label, value, testid) => h('div', { class: 'stat' }, h('span', { class: 'muted' }, label), h('b', { 'data-t': testid }, value));

/** Tocar un nombre largo lo muestra completo; volver a tocarlo lo recoge a dos líneas. */
function toggleLabel(e) {
  const el = e.currentTarget;
  el.setAttribute('aria-expanded', String(el.classList.toggle('open')));
}

/** Fila con barra proporcional al máximo de la lista. */
function barRow(label, sub, value, max, text, i = 0) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return h('div', { class: 'barrow' },
    h('div', { class: 'row between top' }, h('span', { class: 'barlabel', title: label, role: 'button', tabindex: '0', 'aria-expanded': 'false', onClick: toggleLabel, onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleLabel(e); } } }, label), h('b', {}, text)),
    h('div', { class: 'bar', role: 'presentation' }, h('i', { style: `width:${value > 0 ? pct : 0}%;--i:${i}` })),
    sub && h('span', { class: 'muted' }, sub));
}

// Los reportes son bloques separados por divisores, no tarjetas.
const section = (title, ...children) => h('section', { class: 'block' }, h('h3', {}, title), ...children);
const none = (text) => h('p', { class: 'muted' }, text);

export function render() {
  const root = h('div', { class: 'stack' });
  let period = 'month';

  // Los filtros se crean una vez para que el cambio de color tenga transición; solo se repinta el contenido.
  const chips = PERIODS.map(([key, label]) => ({ key, el: h('button', { type: 'button', class: 'chip', 'data-period': key, onClick: () => { period = key; paint(); } }, label) }));
  const content = h('div', { class: 'stack' });

  const paint = () => {
    for (const c of chips) c.el.className = `chip${period === c.key ? ' active' : ''}`;
    const rep = buildReport({ quotes: listQuotes(), remisiones: listRemisiones(), period, today: todayISO() });
    const q = rep.quotes;
    const statusMax = Math.max(0, ...STATUSES.map(([k]) => q.byStatus[k].value));
    const clientMax = rep.topClients[0]?.value || 0;
    const productMax = rep.topProducts[0]?.value || 0;
    const trendMax = Math.max(0, ...rep.trend.map((t) => t.value));
    const empty = q.count === 0;

    content.replaceChildren(
      h('div', { class: 'stats' },
        kpi('Cotizado', formatCOP(q.value), 'quoted'),
        kpi('Aprobado', formatCOP(q.byStatus.approved.value), 'approved'),
        kpi('Tasa de aprobación', q.approvalRate == null ? '—' : `${Math.round(q.approvalRate * 100)} %`, 'rate'),
        kpi('Cotizaciones', String(q.count), 'count')),
      section('Cotizaciones por estado', empty ? none('No hay cotizaciones en este periodo.') : STATUSES.map(([key, label], i) =>
        barRow(label, cot(q.byStatus[key].count), q.byStatus[key].value, statusMax, formatCOP(q.byStatus[key].value), i))),
      section('Clientes principales', rep.topClients.length ? rep.topClients.map((c, i) =>
        barRow(c.name, cot(c.count), c.value, clientMax, formatCOP(c.value), i)) : none('Sin datos en este periodo.')),
      section('Productos más cotizados', rep.topProducts.length ? rep.topProducts.map((p, i) =>
        barRow(p.name, `${formatNumber(p.qty)} unidades`, p.value, productMax, formatCOP(p.value), i)) : none('Sin datos en este periodo.')),
      section('Últimos 6 meses', rep.trend.map((t, i) =>
        barRow(monthLabel(t.month), cot(t.count), t.value, trendMax, formatCOP(t.value), i))),
      section('Remisiones', rep.remisiones.count === 0 ? none('No hay remisiones en este periodo.') : [
        h('p', { class: 'muted' }, `${rep.remisiones.count} en total`),
        ...REMISION_STATUSES.map(([key, label]) => h('div', { class: 'row between' }, h('span', {}, label), h('b', { 'data-r': key }, String(rep.remisiones.byStatus[key])))),
      ]),
    );
  };

  root.append(h('div', { class: 'chips' }, ...chips.map((c) => c.el)), content);
  paint();
  return root;
}
