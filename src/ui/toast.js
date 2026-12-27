import { h } from './dom.js';

let el = null;
let timer = null;

/** Aviso breve de confirmación ("Cotización guardada"). Vive en el body, así sobrevive al cambio de pantalla. */
export function toast(message) {
  if (!el || !el.isConnected) {
    el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.remove('show');
  void el.offsetWidth; // reinicia la transición si llega otro aviso seguido
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 2800);
}
