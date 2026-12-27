import { h } from './dom.js';
import { suggestClients } from '../lib/clientSuggest.js';

let uid = 0;

/**
 * Sugerencias de clientes debajo de un campo de texto. Al elegir una se llama `onPick(cliente)`.
 * Devuelve el elemento a poner en lugar del input (un contenedor que lo incluye).
 */
export function withClientSuggestions(input, onPick, { source = suggestClients } = {}) {
  const id = `sug${++uid}`;
  const list = h('ul', { class: 'suggest', id, role: 'listbox', hidden: true });
  let items = []; let active = -1;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', id);
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('autocomplete', 'off');

  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = () => {
    [...list.children].forEach((li, i) => { li.classList.toggle('on', i === active); li.setAttribute('aria-selected', String(i === active)); });
    if (active >= 0) input.setAttribute('aria-activedescendant', `${id}-${active}`); else input.removeAttribute('aria-activedescendant');
  };
  const pick = (c) => { close(); onPick(c); };
  const open = () => {
    items = source(input.value);
    if (!items.length) { close(); return; }
    list.replaceChildren(...items.map((c, i) => h('li', {
      id: `${id}-${i}`, role: 'option', class: 'suggest-item', 'aria-selected': 'false',
      // pointerdown + preventDefault: elegir sin que el campo pierda el foco ni se cierre el teclado antes de tiempo
      onPointerdown: (e) => { e.preventDefault(); pick(c); },
      onClick: (e) => { e.preventDefault(); },
    },
    h('strong', {}, c.name),
    h('span', { class: 'muted' }, [c.nit, c.city, c.saved ? '' : 'de una cotización anterior'].filter(Boolean).join(' · ')))));
    list.hidden = false; active = -1; input.setAttribute('aria-expanded', 'true'); mark();
  };

  input.addEventListener('input', open);
  input.addEventListener('focus', () => { if (input.value.trim()) open(); });
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; mark(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(items[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  return h('div', { class: 'suggest-wrap' }, input, list);
}
