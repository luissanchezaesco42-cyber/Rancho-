import { h, icon } from './dom.js';
import { openPanel, closeSheet } from './sheet.js';
import { toast } from './toast.js';
import { KINDS, readTableFile, planImport, templateCsv } from '../lib/importTable.js';
import { importClients, importProducts, listClients, listProducts } from '../lib/store.js';
import { shareCsv } from '../lib/share.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Panel "Importar desde Excel o CSV". `onDone` se llama al terminar para que la lista se vuelva a dibujar. */
export function openImportPanel(kind, onDone = () => {}) {
  const cfg = KINDS[kind];
  const existing = () => (kind === 'clients' ? listClients() : listProducts());
  const save = (records) => (kind === 'clients' ? importClients(records) : importProducts(records));
  const box = h('div', { class: 'stack', 'data-testid': 'import-box' });

  const choose = () => {
    const input = h('input', { type: 'file', accept: '.xlsx,.csv,.txt,text/csv', class: 'visually-hidden', 'data-action': 'import-file',
      onChange: async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        box.replaceChildren(h('p', { class: 'muted', role: 'status' }, 'Leyendo el archivo…'));
        try {
          const rows = await readTableFile(file);
          if (!rows.length) throw new Error('El archivo está vacío.');
          preview(file.name, planImport(kind, rows, existing()));
        } catch (err) {
          box.replaceChildren(h('p', { class: 'form-error', role: 'alert' }, err.message || 'No se pudo leer el archivo.'), chooseButtons());
        }
      } });
    return input;
  };
  function chooseButtons() {
    return h('div', { class: 'stack' },
      h('label', { class: 'btn primary' }, icon('upload'), ' Elegir archivo (Excel o CSV)', choose()),
      h('button', { class: 'btn', type: 'button', 'data-action': 'template', onClick: () => shareCsv(templateCsv(kind), `plantilla-${cfg.noun}.csv`) }, icon('download'), ' Descargar plantilla'));
  }

  function preview(name, plan) {
    let doUpdate = false;
    const summary = h('ul', { class: 'import-sum', 'data-testid': 'import-summary' },
      h('li', {}, h('b', {}, plural(plan.add.length, `${cfg.singular} nuevo`, `${cfg.noun} nuevos`))),
      plan.update.length > 0 && h('li', {}, `${plural(plan.update.length, `${cfg.singular} ya existe`, `${cfg.noun} ya existen`)} con datos distintos`),
      plan.same > 0 && h('li', { class: 'muted' }, `${plural(plan.same, `${cfg.singular} igual`, `${cfg.noun} iguales`)} a los guardados (no se tocan)`),
      plan.errors.length > 0 && h('li', { class: 'warn' }, `${plural(plan.errors.length, 'fila con problema', 'filas con problemas')} (no se importan)`));
    const upd = plan.update.length > 0 && h('label', { class: 'check' },
      h('input', { type: 'checkbox', 'data-action': 'do-update', onChange: (e) => { doUpdate = e.target.checked; refresh(); } }),
      h('span', {}, `Actualizar los ${plan.update.length} que ya existen con los datos del archivo`));
    const go = h('button', { class: 'btn primary', type: 'button', 'data-action': 'import-go', onClick: () => {
      const records = [...plan.add, ...(doUpdate ? plan.update.map((u) => u.data) : [])];
      try {
        const r = save(records);
        closeSheet();
        onDone();
        toast(`${plural(r.added, 'agregado', 'agregados')}${r.updated ? ` · ${plural(r.updated, 'actualizado', 'actualizados')}` : ''}`);
      } catch (err) {
        box.querySelector('[role="alert"]')?.remove();
        box.append(h('p', { class: 'form-error', role: 'alert' }, err.message));
      }
    } });
    const refresh = () => { const n = plan.add.length + (doUpdate ? plan.update.length : 0); go.textContent = n ? `Importar ${n}` : 'No hay nada que importar'; go.disabled = n === 0; };
    refresh();
    const problems = plan.errors.length > 0 && h('details', { class: 'import-problems', open: plan.errors.length <= 5 },
      h('summary', {}, 'Ver problemas'),
      h('ul', {}, plan.errors.slice(0, 50).map((e) => h('li', {}, h('b', {}, `Fila ${e.line}: `), e.message)), plan.errors.length > 50 && h('li', { class: 'muted' }, `…y ${plan.errors.length - 50} más`)));
    box.replaceChildren(...[
      h('p', { class: 'muted' }, name, ` · ${plural(plan.total, 'fila', 'filas')}`),
      !plan.hasHeader && h('p', { class: 'muted' }, 'El archivo no tiene encabezados: usé el orden de la plantilla.'),
      plan.unknown.length > 0 && h('p', { class: 'muted' }, `No se usaron las columnas: ${plan.unknown.join(', ')}.`),
      summary, upd, problems,
      h('div', { class: 'row' }, go, h('button', { class: 'btn ghost', type: 'button', 'data-action': 'import-back', onClick: () => box.replaceChildren(intro(), chooseButtons()) }, 'Otro archivo'))].filter(Boolean));
  }

  const intro = () => h('p', { class: 'muted' },
    `Sube una tabla de ${cfg.noun} en Excel (.xlsx) o CSV. La primera fila debe tener los encabezados: ${cfg.columns.map((c) => c.label).join(', ')}. `,
    'Antes de guardar verás un resumen. Lo que ya tienes no se borra.');
  box.append(intro(), chooseButtons());
  openPanel(`Importar ${cfg.noun}`, box);
}
