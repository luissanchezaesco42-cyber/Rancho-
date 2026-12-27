import { h, icon, scrollIntoViewSoon } from '../dom.js';
import { withClientSuggestions } from '../suggest.js';
import { readImage } from '../image.js';
import { calcLine, calcQuote, toNumber } from '../../lib/totals.js';
import { formatCOP, formatDate, formatDateTime, formatNumber, todayISO } from '../../lib/format.js';
import { setGuard, navigate, setFlash } from '../nav.js';
import { toast } from '../toast.js';
import { saveQuote, getQuote, listClients, listProducts, listRemisiones, loadCompany, STATUSES, MAX_ATTACHMENTS, remisionStatusLabel } from '../../lib/store.js';
import { allowedNextStatuses, conversionState, expiryOf, quoteDelivery, NEW_QUOTE_STATUSES } from '../../lib/workflow.js';

const emptyItem = (iva) => ({ lid: crypto.randomUUID(), ref: '', description: '', unit: 'UND', qty: 1, unitPrice: 0, discountPct: 0, ivaPct: iva });

export function render({ id } = {}) {
  const company = loadCompany();
  const existing = id && id !== 'new' ? getQuote(id) : null;
  const q = existing
    ? structuredClone(existing)
    : {
        date: todayISO(), validDays: 15, paymentTerms: 'Contado', seller: '', notes: '', status: 'draft', retefuentePct: 0, reteivaPct: 0, reteicaPct: 0, attachments: [],
        client: { name: '', nit: '', city: '', address: '', phone: '', email: '' },
        items: [emptyItem(company.defaultIva)],
      };
  const clients = listClients();
  const products = listProducts();
  const remisiones = listRemisiones();

  // Solo se ofrecen los estados a los que se puede pasar desde el actual (reglas en lib/workflow.js).
  const statusChoices = existing ? [existing.status, ...allowedNextStatuses(existing, remisiones)] : NEW_QUOTE_STATUSES;
  const statusNote = existing && existing.status === 'approved' && !allowedNextStatuses(existing, remisiones).length ? 'Tiene remisiones activas: no se puede cambiar el estado.' : '';

  const conv = existing ? conversionState(existing, remisiones) : { ok: false, reason: '' };
  const expiry = existing ? expiryOf(existing) : null;
  const expiryNote = expiry && expiry.state !== 'ok' ? h('p', { class: `expiry e-${expiry.state}`, 'data-testid': 'expiry-note' }, `${expiry.label} (válida hasta ${formatDate(expiry.until)})`) : null;

  let dirty = false;
  setGuard(() => !dirty || confirm('¿Descartar los cambios sin guardar?'));
  const isFuture = (d) => d > todayISO();
  const dateHint = h('span', { class: 'hint', 'data-testid': 'date-hint', hidden: !isFuture(q.date) }, 'La fecha es posterior a hoy.');
  const barTotal = h('b', { 'data-t': 'bar-total' });
  const totalsBox = h('div', { class: 'card totals', 'data-testid': 'totals' });
  const itemsBox = h('div', { class: 'items' });

  const paintTotals = () => {
    const t = calcQuote(q);
    barTotal.textContent = formatCOP(t.total);
    const row = (label, key, value, cls = '') => h('div', { class: `trow ${cls}`.trim() }, h('span', {}, label), h('b', { 'data-t': key }, formatCOP(value)));
    totalsBox.replaceChildren(...[
      row('Total bruto', 'gross', t.gross),
      row('Descuento', 'discount', t.discount),
      row('IVA', 'iva', t.iva),
      t.retefuente ? row('Retención en la fuente', 'retefuente', -t.retefuente) : null,
      t.reteiva ? row('Retención de IVA', 'reteiva', -t.reteiva) : null,
      t.reteica ? row('Retención de ICA', 'reteica', -t.reteica) : null,
      row('Total a pagar', 'total', t.total, 'big'),
    ].filter(Boolean));
  };

  const numInput = (item, key, label, extra = {}) =>
    h('label', { class: 'field small' }, h('span', {}, label),
      h('input', {
        name: key, inputmode: 'decimal', value: item[key],
        onInput: (e) => { item[key] = e.target.value; paintTotals(); lineTotal(item); },
        ...extra,
      }));

  const lineTotals = new Map();
  const lineTotal = (item) => { const el = lineTotals.get(item); if (el) el.textContent = formatCOP(calcLine(item).total); };

  const paintItems = (added = -1) => {
    lineTotals.clear();
    itemsBox.replaceChildren(
      ...q.items.map((item, i) => {
        const total = h('b', {}, formatCOP(calcLine(item).total));
        lineTotals.set(item, total);
        const picker = products.length
          ? h('select', {
              class: 'picker',
              onChange: (e) => {
                const p = products.find((x) => x.id === e.target.value);
                if (!p) return;
                Object.assign(item, { ref: p.ref, description: p.description, unit: p.unit, unitPrice: p.unitPrice, ivaPct: p.ivaPct });
                paintItems(); paintTotals();
              },
            }, h('option', { value: '' }, '— Producto guardado —'), products.map((p) => h('option', { value: p.id }, `${p.ref} ${p.description}`)))
          : null;
        return h('div', { class: `card item-row${i === added ? ' added' : ''}` },
          h('div', { class: 'row between' }, h('b', {}, `Ítem ${i + 1}`),
            h('button', { type: 'button', class: 'btn ghost', onClick: () => { q.items.splice(i, 1); paintItems(); paintTotals(); } }, 'Quitar')),
          picker,
          h('label', { class: 'field' }, h('span', {}, 'Referencia'), h('input', { name: 'ref', value: item.ref, onInput: (e) => { item.ref = e.target.value; } })),
          h('label', { class: 'field' }, h('span', {}, 'Descripción'), h('input', { name: 'description', value: item.description, onInput: (e) => { item.description = e.target.value; } })),
          h('div', { class: 'grid4' },
            h('label', { class: 'field small' }, h('span', {}, 'Unidad'), h('input', { name: 'unit', value: item.unit, onInput: (e) => { item.unit = e.target.value; } })),
            numInput(item, 'qty', 'Cantidad'),
            numInput(item, 'unitPrice', 'Valor unitario'),
            numInput(item, 'discountPct', '% Dcto'),
            numInput(item, 'ivaPct', '% IVA')),
          h('div', { class: 'row between' }, h('span', { class: 'muted' }, 'Total del ítem'), total));
      }),
    );
    if (added >= 0) scrollIntoViewSoon(itemsBox.children[added]);
  };

  const clientPicker = h('select', {
    class: 'picker',
    onChange: (e) => {
      const c = clients.find((x) => x.id === e.target.value);
      if (!c) return;
      const { id: _id, ...rest } = c;
      q.client = rest;
      for (const [k, v] of Object.entries(rest)) {
        const input = form.querySelector(`[data-client="${k}"]`);
        if (input) input.value = v;
      }
    },
  }, h('option', { value: '' }, '— Cliente guardado —'), clients.map((c) => h('option', { value: c.id }, c.name)));

  /** Rellena todos los datos del cliente elegido (sugerencia o lista) y deja el cursor donde sigue. */
  const fillClient = (c) => {
    const { name, nit, city, address, phone, email } = c;
    q.client = { ...q.client, name, nit, city, address, phone, email };
    for (const [k, v] of Object.entries(q.client)) { const el = form.querySelector(`[data-client="${k}"]`); if (el) el.value = v ?? ''; }
    dirty = true;
  };
  const clientField = (label, key, attrs = {}) => {
    const input = h('input', { name: `client_${key}`, 'data-client': key, value: q.client[key] || '', onInput: (e) => { q.client[key] = e.target.value; }, ...attrs });
    return h('label', { class: 'field' }, h('span', {}, label), key === 'name' ? withClientSuggestions(input, fillClient) : input);
  };

  // Anexos: fotos que salen como páginas al final del PDF
  q.attachments = q.attachments || [];
  const attachBox = h('div', { class: 'attach' });
  const attachInfo = h('p', { class: 'muted', 'data-testid': 'attach-info' });
  const attachInput = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', 'data-action': 'attach',
    onChange: async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f || q.attachments.length >= MAX_ATTACHMENTS) return;
      try {
        q.attachments.push({ name: f.name, dataUrl: await readImage(f, { maxWidth: 1280, type: 'image/jpeg', quality: 0.7, background: '#ffffff' }) });
        dirty = true;
        paintAttach(q.attachments.length - 1);
      } catch (err) {
        alert(err.message);
      }
    } });
  const attachBtn = h('label', { class: 'btn ghost' }, icon('clip'), 'Adjuntar foto', attachInput);
  const paintAttach = (added = -1) => {
    attachBox.replaceChildren(...q.attachments.map((a, i) => h('div', { class: `thumb${i === added ? ' added' : ''}` },
      h('img', { src: a.dataUrl, alt: a.name }),
      h('button', { type: 'button', class: 'thumb-x', 'data-action': 'remove-attach', 'aria-label': `Quitar ${a.name}`, onClick: () => { q.attachments.splice(i, 1); dirty = true; paintAttach(); } }, icon('x')))));
    const full = q.attachments.length >= MAX_ATTACHMENTS;
    attachInput.disabled = full;
    attachBtn.classList.toggle('is-disabled', full);
    attachInfo.textContent = `${q.attachments.length} de ${MAX_ATTACHMENTS} fotos · salen como páginas al final del PDF.`;
  };

  const pctField = (label, key) => h('label', { class: 'field' }, h('span', {}, label),
    h('input', { name: key, inputmode: 'decimal', value: q[key] || '', placeholder: '0', onInput: (e) => { q[key] = e.target.value; paintTotals(); } }));

  const form = h('form', {
    class: 'quote-form',
    onSubmit: (e) => {
      e.preventDefault();
      q.validDays = toNumber(q.validDays);
      for (const k of ['retefuentePct', 'reteivaPct', 'reteicaPct']) q[k] = Math.min(100, toNumber(q[k]));
      q.items = q.items.map((it) => ({
        ...it, qty: toNumber(it.qty), unitPrice: toNumber(it.unitPrice), discountPct: Math.min(100, toNumber(it.discountPct)), ivaPct: toNumber(it.ivaPct),
      }));
      let saved;
      try {
        saved = saveQuote(q);
      } catch (err) {
        alert(err.message);
        return;
      }
      setFlash(saved.id);
      toast(existing ? `${saved.number}: cambios guardados` : `Cotización ${saved.number} guardada`);
      dirty = false;
      setGuard(null);
      location.hash = '#/quotes';
    },
  },
    existing && h('p', { class: 'muted' }, `${existing.number}${existing.createdBy ? ` · creada por ${existing.createdBy}` : ''}`),
    expiryNote,
    existing && h('div', { class: 'row wrap' },
      h('button', { type: 'button', class: 'btn ghost', 'data-action': 'to-remision', disabled: !conv.ok, onClick: () => navigate(`#/remision/from/${existing.id}`) }, 'Convertir en remisión'),
      !conv.ok && h('span', { class: 'hint-muted', 'data-testid': 'convert-note' }, conv.reason)),
    h('section', { class: 'card form' }, h('h3', {}, 'Cliente'), clients.length ? clientPicker : null,
      clientField('Nombre o razón social', 'name'), clientField('NIT / Cédula', 'nit'), clientField('Ciudad', 'city'),
      clientField('Dirección', 'address'), clientField('Teléfono', 'phone', { inputmode: 'tel' }), clientField('Correo', 'email', { inputmode: 'email', autocapitalize: 'none' })),
    h('section', { class: 'card form' }, h('h3', {}, 'Condiciones'),
      h('label', { class: 'field' }, h('span', {}, 'Fecha'), h('input', { type: 'date', name: 'date', value: q.date, onInput: (e) => { q.date = e.target.value || todayISO(); dateHint.hidden = !isFuture(q.date); } }), dateHint),
      h('label', { class: 'field' }, h('span', {}, 'Validez (días)'), h('input', { name: 'validDays', inputmode: 'numeric', value: q.validDays, onInput: (e) => { q.validDays = e.target.value; } })),
      h('label', { class: 'field' }, h('span', {}, 'Forma de pago'), h('input', { name: 'paymentTerms', value: q.paymentTerms, onInput: (e) => { q.paymentTerms = e.target.value; } })),
      h('label', { class: 'field' }, h('span', {}, 'Vendedor'), h('input', { name: 'seller', value: q.seller, onInput: (e) => { q.seller = e.target.value; } })),
      h('label', { class: 'field' }, h('span', {}, 'Estado'),
        h('select', { name: 'status', onChange: (e) => { q.status = e.target.value; } },
          STATUSES.filter(([key]) => statusChoices.includes(key)).map(([key, label]) => h('option', { value: key, selected: q.status === key ? true : null }, label))),
        statusNote && h('span', { class: 'hint-muted', 'data-testid': 'status-note' }, statusNote))),
    h('h3', {}, 'Ítems'),
    itemsBox,
    h('button', { type: 'button', class: 'btn ghost', 'data-action': 'add-item', onClick: () => { q.items.push(emptyItem(company.defaultIva)); paintItems(q.items.length - 1); paintTotals(); } }, '+ Añadir ítem'),
    h('label', { class: 'field' }, h('span', {}, 'Observaciones'), h('textarea', { name: 'notes', rows: 3, onInput: (e) => { q.notes = e.target.value; } }, q.notes)),
    totalsBox,
    h('section', { class: 'card form' }, h('h3', {}, 'Retenciones'),
      h('p', { class: 'muted' }, 'Opcional. Se restan del total a pagar.'),
      pctField('Retención en la fuente (% de la base)', 'retefuentePct'),
      pctField('Retención de IVA (% del IVA)', 'reteivaPct'),
      pctField('Retención de ICA (% de la base)', 'reteicaPct')),
    h('section', { class: 'card form' }, h('h3', {}, 'Anexos'), attachInfo, attachBox, attachBtn),
    existing && deliverySection(existing, remisiones),
    existing && historySection(existing),
    h('div', { class: 'savebar' },
      h('div', { class: 'savetotal' }, h('span', { class: 'muted' }, 'Total'), barTotal),
      h('button', { class: 'btn primary', type: 'submit' }, 'Guardar')),
  );
  form.addEventListener('input', () => { dirty = true; });
  paintItems();
  paintTotals();
  paintAttach();
  return form;
}

/** Entregas de la cotización: por ítem, lo pedido, lo entregado y lo pendiente, y las remisiones que lo respaldan. */
function deliverySection(quote, remisiones) {
  const d = quoteDelivery(quote, remisiones);
  if (quote.status !== 'approved' && !d.remisiones.length) return null;
  return h('section', { class: 'block', 'data-testid': 'delivery' },
    h('h3', {}, 'Entregas'),
    h('p', { class: 'muted' }, d.complete ? 'Entregada completa.' : `Entregado ${formatNumber(d.delivered)} de ${formatNumber(d.ordered)} unidades · pendiente ${formatNumber(d.pending)}.`),
    h('ul', { class: 'plain' }, d.lines.map((l) => h('li', { class: 'dline', 'data-lid': l.lid },
      h('span', { class: 'grow' }, h('b', {}, l.description || l.ref || 'Ítem'), l.ref && l.description ? h('span', { class: 'muted' }, ` ${l.ref}`) : null),
      h('span', { class: 'dnums' }, `Pedido ${formatNumber(l.ordered)} · Entregado ${formatNumber(l.delivered)} · `, h('b', { class: l.pending ? 'warn' : 'ok' }, `Pendiente ${formatNumber(l.pending)}`))))),
    d.remisiones.length ? h('ul', { class: 'plain linked' }, d.remisiones.map((r) => h('li', {},
      h('a', { href: `#/remision/${r.id}`, 'data-remision': r.number }, `${r.number} · ${formatDate(r.date)}`), h('span', { class: 'muted' }, ` ${remisionStatusLabel(r.status)}`)))) : h('p', { class: 'muted' }, 'Aún no hay remisiones.'));
}

/** Historial: quién creó, modificó, envió, aprobó o convirtió la cotización, y cuándo. Lo más reciente primero. */
function historySection(quote) {
  const events = [...(quote.history || [])].reverse();
  return h('section', { class: 'block', 'data-testid': 'history' },
    h('h3', {}, 'Historial'),
    events.length
      ? h('ul', { class: 'plain timeline' }, events.map((e) => h('li', { 'data-action-type': e.action },
          h('b', {}, e.text), h('span', { class: 'muted' }, `${e.by} · ${formatDateTime(e.at)}`))))
      : h('p', { class: 'muted' }, 'Esta cotización es anterior al historial; los cambios nuevos quedarán registrados.'));
}
