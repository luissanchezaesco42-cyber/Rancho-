import { h } from './dom.js';
import { toast } from './toast.js';

/** Cancelar la hoja de compartir no es un error: no se avisa nada. */
const isCancel = (e) => e?.name === 'AbortError' || /cancel/i.test(String(e?.message || e));

/**
 * Ejecuta una tarea larga (generar un PDF con fotos) mostrando un aviso con progreso. Se deja pintar el aviso
 * antes de empezar, porque jsPDF trabaja de forma síncrona y bloquearía la pantalla. Si la tarea falla, se explica
 * con un mensaje claro y la aplicación sigue usable.
 */
export async function withBusy(message, task, { failure = 'No se pudo completar la acción.' } = {}) {
  const explain = (e) => (typeof failure === 'function' ? failure(e) : failure);
  const box = h('div', { class: 'busy', role: 'status', 'aria-live': 'polite', 'data-testid': 'busy' },
    h('div', { class: 'busy-box' }, h('b', {}, message), h('div', { class: 'busy-bar' }, h('i', {}))));
  document.body.append(box);
  await new Promise((resolve) => setTimeout(resolve, 40));
  try {
    return await task();
  } catch (e) {
    if (!isCancel(e)) toast(`${explain(e)} ${e?.message ? `(${e.message})` : ''}`.trim());
    return undefined;
  } finally {
    box.remove();
  }
}
