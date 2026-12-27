import { h } from './dom.js';
import { setSheetCloser } from './nav.js';

let current = null;
let closing = null; // hoja que ya salió del estado pero aún se está animando hacia afuera

/** Sin matchMedia (pruebas) no hay animaciones: se quita al instante. */
const canAnimate = () => typeof matchMedia === 'function';

function clearClosing() {
  if (closing) { closing.remove(); closing = null; }
}

/**
 * Cierra la hoja o panel abierto. Primero se libera el estado (otro código ya puede abrir otra hoja)
 * y luego se anima la salida; { instant: true } la quita de golpe.
 */
export function closeSheet({ instant = false } = {}) {
  if (!current) return;
  clearClosing();
  const el = current;
  current = null;
  setSheetCloser(null);
  if (instant || !canAnimate()) { el.remove(); return; }
  closing = el;
  el.classList.add('closing');
  const done = () => { el.remove(); if (closing === el) closing = null; };
  // Termina cuando acaba la animación de la propia hoja (el fondo oscuro dura un poco menos).
  el.addEventListener('animationend', (e) => { if (e.target.classList?.contains('sheet')) done(); });
  setTimeout(done, 450); // respaldo por si el navegador no avisa el fin de la animación
}

/** Hoja de acciones desde abajo. actions: {label, action, onClick, danger, primary, disabled, hint} o 'divider'. */
export function openSheet(title, actions) {
  closeSheet({ instant: true });
  clearClosing();
  const items = actions.map((a) => a === 'divider'
    ? h('hr', { class: 'sheet-div' })
    : h('button', {
        type: 'button',
        class: ['sheet-item', a.danger && 'danger', a.primary && 'primary'].filter(Boolean).join(' '),
        'data-action': a.action,
        disabled: a.disabled ? true : null,
        onClick: () => { closeSheet(); if (a.onClick) a.onClick(); },
      }, h('span', { class: 'sheet-label' }, a.label), a.hint && h('small', { class: 'sheet-hint' }, a.hint)));
  const overlay = h('div', { class: 'sheet-overlay', onClick: (e) => { if (e.target === overlay) closeSheet(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': title },
      h('div', { class: 'sheet-grip' }), h('div', { class: 'sheet-title' }, title), ...items));
  document.body.append(overlay);
  current = overlay;
  setSheetCloser(() => closeSheet());
  return () => closeSheet();
}

/**
 * Panel con contenido propio (un formulario), desde abajo. No se cierra al tocar fuera para no perder
 * lo escrito; se cierra con Cancelar, al guardar o con el botón/gesto de atrás del celular.
 */
export function openPanel(title, content) {
  closeSheet({ instant: true });
  clearClosing();
  const overlay = h('div', { class: 'sheet-overlay' },
    h('div', { class: 'sheet panel', role: 'dialog', 'aria-label': title },
      h('div', { class: 'sheet-grip' }), h('div', { class: 'sheet-title' }, title), content));
  document.body.append(overlay);
  current = overlay;
  setSheetCloser(() => closeSheet());
  return () => closeSheet();
}
