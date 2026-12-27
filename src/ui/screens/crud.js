import { h, icon, field, formData } from '../dom.js';
import { openPanel, closeSheet } from '../sheet.js';
import { takeFlash, navigate } from '../nav.js';
import { toast } from '../toast.js';
import { openImportPanel } from '../importPanel.js';

/**
 * Pantalla genérica de lista + formulario en un panel (se abre con el botón "+" flotante).
 * cfg: { noun: {new, edit}, fabLabel, empty, fields: [{name,label,attrs,number,required}], defaults(), list, save, remove,
 *        title(item), subtitle(item), right?(item), searchText(item), searchPlaceholder }
 */
export function crudScreen(cfg) {
  const root = h('div', { class: 'stack' });
  let query = '';
  let flash = takeFlash();

  const openForm = (item) => {
    const editing = item || null;
    const values = editing || cfg.defaults();
    const error = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const form = h('form', {
      class: 'form',
      onSubmit: (e) => {
        e.preventDefault();
        const d = formData(form);
        const missing = cfg.fields.find((f) => f.required && !String(d[f.name] ?? '').trim());
        if (missing) {
          error.textContent = `Escribe ${missing.label.toLowerCase()}.`;
          error.hidden = false;
          form.querySelector(`[name="${missing.name}"]`)?.focus();
          return;
        }
        for (const f of cfg.fields) if (f.number) d[f.name] = Number(String(d[f.name]).replace(',', '.')) || 0;
        try {
          flash = cfg.save({ ...(editing || {}), ...d })?.id || null;
          toast(editing ? 'Cambios guardados' : `${cfg.noun.saved} guardado`);
        } catch (err) {
          error.textContent = err.message;
          error.hidden = false;
          return;
        }
        closeSheet();
        paint();
      },
    },
      cfg.fields.map((f) => field(f.label, f.name, values[f.name], f.attrs)),
      error,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary grow', type: 'submit', 'data-action': 'save' }, 'Guardar'),
        h('button', { class: 'btn ghost', type: 'button', 'data-action': 'cancel', onClick: () => closeSheet() }, 'Cancelar')),
      editing && cfg.history && h('button', { class: 'btn', type: 'button', 'data-action': 'history', onClick: () => { closeSheet(); navigate(cfg.history(editing)); } }, 'Ver historial'),
      editing && h('button', { class: 'btn danger', type: 'button', 'data-action': 'delete', onClick: () => {
        if (confirm('¿Eliminar?')) { cfg.remove(editing.id); closeSheet(); paint(); toast(`${cfg.noun.saved} eliminado`); }
      } }, 'Eliminar'));
    openPanel(editing ? cfg.noun.edit : cfg.noun.new, form);
    if (!editing) form.querySelector('input')?.focus();
  };

  // Buscador, lista y botón + se crean una vez; solo se repinta la lista (sin perder el foco ni repetir la entrada del botón).
  const search = h('input', { class: 'search', type: 'search', placeholder: cfg.searchPlaceholder || 'Buscar…', value: '', onInput: (e) => { query = e.target.value; paint(); } });
  const list = h('ul', { class: 'list' });
  const fab = h('button', { type: 'button', class: 'fab', 'data-action': 'add', 'aria-label': cfg.noun.new, onClick: () => openForm(null) }, icon('plus'), h('span', {}, cfg.fabLabel || 'Nuevo'));

  const paint = () => {
    const q = query.toLowerCase();
    const all = cfg.list();
    const items = all.filter((x) => cfg.searchText(x).toLowerCase().includes(q));
    list.replaceChildren(...(items.length
      ? items.map((it) => {
          const card = h('button', { type: 'button', class: `qcard${it.id === flash ? ' flash' : ''}`, 'data-id': it.id, onClick: () => openForm(it) },
            h('span', { class: 'qinfo' }, h('strong', {}, cfg.title(it)), h('span', { class: 'muted' }, cfg.subtitle(it))),
            cfg.right ? h('b', { class: 'qamount' }, cfg.right(it)) : icon('chevron'));
          return h('li', { class: 'qitem' }, card);
        })
      : [h('li', { class: 'empty' }, h('b', {}, all.length ? 'Nada coincide con la búsqueda' : cfg.empty.title), h('span', { class: 'muted' }, all.length ? 'Prueba con otro texto.' : cfg.empty.hint))]));
    flash = null;
  };

  const importBtn = cfg.importKind && h('button', { type: 'button', class: 'btn ghost small', 'data-action': 'import', onClick: () => openImportPanel(cfg.importKind, paint) }, icon('upload'), ' Importar');
  root.append(importBtn ? h('div', { class: 'row listtools' }, search, importBtn) : search, list, fab);
  paint();
  return root;
}
