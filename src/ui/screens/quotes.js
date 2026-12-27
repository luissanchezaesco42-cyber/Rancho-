import { h, icon } from '../dom.js';
import { listQuotes, listRemisiones, duplicateQuote, deleteQuote, setQuoteStatus, loadCompany, STATUSES, statusLabel } from '../../lib/store.js';
import { allowedNextStatuses, conversionState, expiryOf } from '../../lib/workflow.js';
import { calcQuote } from '../../lib/totals.js';
import { formatCOP, todayISO } from '../../lib/format.js';
import { quotesToCsv } from '../../lib/csv.js';
import { shareQuotePdf, viewQuotePdf, emailQuote, shareCsv } from '../../lib/share.js';
import { openSheet } from '../sheet.js';
import { navigate, takeFlash } from '../nav.js';
import { qcard, docTableHead } from '../cards.js';
import { toast } from '../toast.js';

export function render() {
  const root = h('div', { class: 'stack' });
  let query = '';
  let statusFilter = 'all';
  let shown = [];
  let flash = takeFlash(); // fila recién guardada: se resalta una vez

  const chooseStatus = (x) => {
    const next = allowedNextStatuses(x, listRemisiones());
    const items = [
      { label: `${statusLabel(x.status)} ✓`, action: `status-${x.status}`, primary: true, disabled: true },
      ...STATUSES.filter(([key]) => next.includes(key)).map(([key, label]) => ({
        label, action: `status-${key}`,
        onClick: () => {
          try { setQuoteStatus(x.id, key); } catch (err) { alert(err.message); return; }
          paint(); toast(`${x.number} marcada como ${label}`);
        },
      })),
    ];
    if (!next.length) items.push({ label: 'No hay cambios posibles', action: 'status-none', disabled: true, hint: x.status === 'approved' ? 'Tiene remisiones activas. Anúlalas para cambiar su estado.' : '' });
    openSheet('Cambiar estado', items);
  };

  const actionsFor = (x) => {
    const conv = conversionState(x, listRemisiones());
    return openSheet(`${x.number} · ${x.client?.name || 'Sin cliente'}`, [
      { label: 'Compartir PDF', action: 'share', primary: true, onClick: () => shareQuotePdf(x, loadCompany()) },
      { label: 'Ver PDF', action: 'view', onClick: () => viewQuotePdf(x, loadCompany()) },
      { label: 'Enviar por correo', action: 'email', onClick: () => emailQuote(x, loadCompany()) },
      { label: `Estado: ${statusLabel(x.status)}`, action: 'status', onClick: () => chooseStatus(x) },
      { label: 'Editar', action: 'edit', onClick: () => navigate(`#/quote/${x.id}`) },
      { label: 'Duplicar', action: 'duplicate', onClick: () => { const copy = duplicateQuote(x.id); flash = copy.id; paint(); toast(`Se creó ${copy.number}`); } },
      { label: 'Eliminar', action: 'delete', danger: true, onClick: () => {
        if (!confirm(`¿Eliminar ${x.number}?`)) return;
        try { deleteQuote(x.id); } catch (err) { alert(err.message); return; }
        paint(); toast(`${x.number} eliminada`);
      } },
      'divider',
      { label: 'Convertir en remisión', action: 'to-remision', disabled: !conv.ok, hint: conv.ok ? '' : conv.reason, onClick: () => navigate(`#/remision/from/${x.id}`) },
    ]);
  };

  // Los controles se crean una sola vez: así los filtros cambian de color con transición y el teclado no pierde el foco.
  const search = h('input', { class: 'search grow', type: 'search', placeholder: 'Buscar por número o cliente…', value: '', onInput: (e) => { query = e.target.value; paint(); } });
  const EXPIRING = 'expiring';
  const isExpiring = (x) => ['expired', 'soon'].includes(expiryOf(x)?.state);
  const chips = [['all', 'Todas'], ...STATUSES, [EXPIRING, 'Por vencer']].map(([key, label]) => ({ key, label, el: h('button', { type: 'button', class: 'chip', 'data-status': key, onClick: () => { statusFilter = key; paint(); } }) }));
  const summary = h('p', { class: 'muted summary' });
  const exportBtn = h('button', { type: 'button', class: 'btn ghost small', 'data-action': 'export', onClick: () => shareCsv(quotesToCsv(shown), `cotizaciones-${todayISO()}.csv`) }, icon('download'), 'Exportar');
  const list = h('ul', { class: 'list' });

  const paint = () => {
    const all = listQuotes();
    const q = query.toLowerCase();
    // Los contadores salen de lo que coincide con la búsqueda, para que siempre sumen lo que se ve.
    const matching = all.filter((x) => `${x.number} ${x.client?.name || ''}`.toLowerCase().includes(q));
    const inFilter = (x, key) => (key === 'all' ? true : key === EXPIRING ? isExpiring(x) : x.status === key);
    shown = matching.filter((x) => inFilter(x, statusFilter));
    const sum = shown.reduce((a, x) => a + calcQuote(x).total, 0);
    for (const c of chips) {
      c.el.className = `chip${statusFilter === c.key ? ' active' : ''}`;
      c.el.textContent = `${c.label} ${matching.filter((x) => inFilter(x, c.key)).length}`;
    }
    summary.textContent = `${shown.length === 1 ? '1 cotización' : `${shown.length} cotizaciones`} · ${formatCOP(sum)}`;
    exportBtn.disabled = !shown.length;
    list.replaceChildren(...(shown.length
      ? shown.map((x) => {
          const card = qcard(x, 'button', { type: 'button', onClick: () => actionsFor(x) });
          if (x.id === flash) card.classList.add('flash');
          return h('li', { class: 'qitem' }, card);
        })
      : [h('li', { class: 'empty' }, h('b', {}, all.length ? 'Nada coincide con el filtro' : 'Aún no hay cotizaciones'), h('span', { class: 'muted' }, all.length ? 'Prueba con otro estado o búsqueda.' : 'Crea la primera con el botón “Nueva”.'))]));
    flash = null;
  };

  root.append(
    h('div', { class: 'row wrap filters' }, search, h('a', { class: 'btn primary desk-only', href: '#/quote/new' }, icon('plus'), 'Nueva cotización')),
    h('div', { class: 'chips', role: 'tablist' }, ...chips.map((c) => c.el)),
    h('div', { class: 'row between' }, summary, exportBtn),
    docTableHead('Valor'),
    list,
    h('a', { class: 'fab', href: '#/quote/new', 'aria-label': 'Nueva cotización' }, icon('plus'), h('span', {}, 'Nueva')),
  );
  paint();
  return root;
}
