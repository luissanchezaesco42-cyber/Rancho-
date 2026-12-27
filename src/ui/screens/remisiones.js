import { h, icon } from '../dom.js';
import { listRemisiones, deleteRemision, duplicateRemision, setRemisionStatus, loadCompany, REMISION_STATUSES, remisionStatusLabel } from '../../lib/store.js';
import { todayISO } from '../../lib/format.js';
import { remisionesToCsv } from '../../lib/csv.js';
import { shareRemisionPdf, viewRemisionPdf, shareCsv } from '../../lib/share.js';
import { openSheet } from '../sheet.js';
import { navigate, takeFlash } from '../nav.js';
import { rcard, docTableHead } from '../cards.js';
import { toast } from '../toast.js';

export function render() {
  const root = h('div', { class: 'stack' });
  let query = '';
  let statusFilter = 'all';
  let shown = [];
  let flash = takeFlash();

  const chooseStatus = (x) => openSheet('Cambiar estado', REMISION_STATUSES.map(([key, label]) => ({
    label: key === x.status ? `${label} ✓` : label, action: `status-${key}`, primary: key === x.status,
    onClick: () => { setRemisionStatus(x.id, key); paint(); toast(`${x.number} marcada como ${label}`); },
  })));

  const actionsFor = (x) => openSheet(`${x.number} · ${x.client?.name || 'Sin cliente'}`, [
    { label: 'Compartir PDF', action: 'share', primary: true, onClick: () => shareRemisionPdf(x, loadCompany()) },
    { label: 'Ver PDF', action: 'view', onClick: () => viewRemisionPdf(x, loadCompany()) },
    { label: `Estado: ${remisionStatusLabel(x.status)}`, action: 'status', onClick: () => chooseStatus(x) },
    { label: 'Editar', action: 'edit', onClick: () => navigate(`#/remision/${x.id}`) },
    { label: 'Duplicar', action: 'duplicate', onClick: () => { const copy = duplicateRemision(x.id); flash = copy.id; paint(); toast(`Se creó ${copy.number}`); } },
    { label: 'Eliminar', action: 'delete', danger: true, onClick: () => { if (confirm(`¿Eliminar ${x.number}?`)) { deleteRemision(x.id); paint(); toast(`${x.number} eliminada`); } } },
  ]);

  const search = h('input', { class: 'search grow', type: 'search', placeholder: 'Buscar por número, cliente u orden de compra…', value: '', onInput: (e) => { query = e.target.value; paint(); } });
  const chips = [['all', 'Todas'], ...REMISION_STATUSES].map(([key, label]) => ({ key, label, el: h('button', { type: 'button', class: 'chip', 'data-status': key, onClick: () => { statusFilter = key; paint(); } }) }));
  const summary = h('p', { class: 'muted summary' });
  const exportBtn = h('button', { type: 'button', class: 'btn ghost small', 'data-action': 'export', onClick: () => shareCsv(remisionesToCsv(shown), `remisiones-${todayISO()}.csv`) }, icon('download'), 'Exportar');
  const list = h('ul', { class: 'list' });

  const paint = () => {
    const all = listRemisiones();
    const q = query.toLowerCase();
    const matching = all.filter((x) => `${x.number} ${x.client?.name || ''} ${x.purchaseOrder || ''} ${x.quoteNumber || ''}`.toLowerCase().includes(q));
    shown = matching.filter((x) => statusFilter === 'all' || x.status === statusFilter);
    for (const c of chips) {
      c.el.className = `chip${statusFilter === c.key ? ' active' : ''}`;
      c.el.textContent = `${c.label} ${c.key === 'all' ? matching.length : matching.filter((x) => x.status === c.key).length}`;
    }
    summary.textContent = shown.length === 1 ? '1 remisión' : `${shown.length} remisiones`;
    exportBtn.disabled = !shown.length;
    list.replaceChildren(...(shown.length
      ? shown.map((x) => {
          const card = rcard(x, 'button', { type: 'button', onClick: () => actionsFor(x) });
          if (x.id === flash) card.classList.add('flash');
          return h('li', { class: 'qitem' }, card);
        })
      : [h('li', { class: 'empty' }, h('b', {}, all.length ? 'Nada coincide con el filtro' : 'Aún no hay remisiones'),
          h('span', { class: 'muted' }, all.length ? 'Prueba con otro estado o búsqueda.' : 'Crea una con “Nueva” o convierte una cotización.'))]));
    flash = null;
  };

  root.append(
    h('div', { class: 'row wrap filters' }, search, h('a', { class: 'btn primary desk-only', href: '#/remision/new' }, icon('plus'), 'Nueva remisión')),
    h('div', { class: 'chips' }, ...chips.map((c) => c.el)),
    h('div', { class: 'row between' }, summary, exportBtn),
    docTableHead('Ítems'),
    list,
    h('a', { class: 'fab', href: '#/remision/new', 'aria-label': 'Nueva remisión' }, icon('plus'), h('span', {}, 'Nueva')),
  );
  paint();
  return root;
}
