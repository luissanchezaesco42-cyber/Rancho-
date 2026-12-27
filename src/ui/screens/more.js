import { h, icon } from '../dom.js';
import { exportAll, importAll } from '../../lib/store.js';
import { todayISO } from '../../lib/format.js';
import { shareBackup } from '../../lib/share.js';
import { navigate } from '../nav.js';
import { toast } from '../toast.js';
import { statusLine } from './account.js';
import { getStatus } from '../../lib/sync/index.js';

const VERSION = typeof __VERSION__ === 'undefined' ? '' : __VERSION__;
const BUILD = typeof __BUILD__ === 'undefined' || __BUILD__ === 'desarrollo' ? '' : __BUILD__;
/** "Cotizador · versión 1.0 · compilación 15" (sin la compilación cuando se corre en desarrollo). */
export const versionText = () => ['Cotizador', VERSION && `versión ${VERSION}`, BUILD].filter(Boolean).join(' · ');

const row = (ic, label, hash, detail) => h('a', { class: 'row-link', href: hash }, icon(ic), h('span', { class: 'grow' }, label, detail && h('small', { class: 'muted rowdetail' }, detail)), icon('chevron'));

export function render() {
  const status = h('p', { class: 'muted center', role: 'status' });
  const restore = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!confirm('Esto reemplaza todos los datos actuales (empresa, clientes, productos y cotizaciones) por los de la copia. ¿Continuar?')) return;
    try {
      const r = await importAll(await file.text());
      status.textContent = `Copia restaurada: ${r.quotes} cotizaciones, ${r.clients} clientes, ${r.products} productos.`;
      navigate('#/home');
      toast('Copia restaurada');
    } catch (err) {
      status.textContent = err.message;
    }
  };

  return h('div', { class: 'stack' },
    h('div', { class: 'group' },
      row('products', 'Productos', '#/products'),
      row('chart', 'Reportes', '#/reports'),
      row('company', 'Mi empresa (datos, logo y firma)', '#/company'),
      row('company', 'Cuenta y sincronización', '#/account', statusLine(getStatus()))),
    h('h3', {}, 'Tus datos'),
    h('div', { class: 'group' },
      h('button', { type: 'button', class: 'row-link', 'data-action': 'backup', onClick: async () => { await shareBackup(exportAll(), `cotizador-copia-${todayISO()}.json`); status.textContent = 'Copia de seguridad lista.'; toast('Copia de seguridad lista'); } },
        icon('download'), h('span', { class: 'grow' }, 'Guardar copia de seguridad'), icon('chevron')),
      h('label', { class: 'row-link' }, icon('upload'), h('span', { class: 'grow' }, 'Restaurar copia de seguridad'), icon('chevron'),
        h('input', { type: 'file', accept: 'application/json,.json', 'data-action': 'restore', class: 'visually-hidden', onChange: restore }))),
    status,
    h('p', { class: 'muted center', 'data-testid': 'build' }, versionText()),
  );
}
