import { h, field, formData } from '../dom.js';
import { getStatus, onSync, signIn, signOut, chooseMode, syncNow } from '../../lib/sync/index.js';
import { toast } from '../toast.js';

/** "hace un momento" / "hace 5 min" / "hace 2 h" */
export function ago(ms, now = Date.now()) {
  if (!ms) return '';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return 'hace un momento';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const hrs = Math.round(m / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  return `hace ${Math.round(hrs / 24)} d`;
}

/** Resumen corto del estado, para la pantalla de Más. */
export function statusLine(s = getStatus()) {
  if (s.phase === 'off') return 'No configurada';
  if (s.phase === 'signed-out') return 'Sin iniciar sesión';
  if (s.phase === 'choose') return 'Falta elegir cómo unir los datos';
  if (s.phase === 'starting') return 'Conectando…';
  if (s.phase === 'error') return 'Con error';
  if (s.pending > 0) return s.online ? 'Subiendo cambios…' : 'Cambios por subir (sin conexión)';
  return s.online ? `Sincronizado ${ago(s.lastSync)}`.trim() : 'Sin conexión';
}

export function render() {
  const root = h('div', { class: 'stack', 'data-testid': 'account' });
  const paint = (s) => {
    root.replaceChildren(...body(s));
  };

  const body = (s) => {
    if (s.phase === 'off') {
      return [h('div', { class: 'card' }, h('b', {}, 'La sincronización no está configurada'),
        h('p', { class: 'muted' }, 'Esta versión todavía no está conectada a una cuenta en la nube. Tus datos siguen guardándose en este teléfono.'))];
    }
    if (s.phase === 'signed-out') {
      const status = h('p', { class: 'muted', role: 'status', 'data-testid': 'login-status' });
      const form = h('form', {
        class: 'card stack',
        onSubmit: async (e) => {
          e.preventDefault();
          const { email, password } = formData(form);
          status.textContent = 'Entrando…';
          try {
            await signIn(email, password);
          } catch (err) {
            status.textContent = err.message;
          }
        },
      },
      h('b', {}, 'Inicia sesión para usar tus datos en varios dispositivos'),
      h('p', { class: 'muted' }, 'Entra con el mismo correo en cada teléfono. Los cambios que hagas en uno aparecen en los demás.'),
      field('Correo', 'email', '', { type: 'email', inputmode: 'email', autocapitalize: 'none', autocomplete: 'username', required: true }),
      field('Contraseña', 'password', '', { type: 'password', autocomplete: 'current-password', required: true }),
      h('button', { class: 'btn primary', type: 'submit' }, 'Iniciar sesión'),
      status);
      return [form];
    }
    if (s.phase === 'choose') {
      return [h('div', { class: 'card stack', 'data-testid': 'choose' },
        h('b', {}, 'Este teléfono ya tiene datos y la cuenta también'),
        h('p', { class: 'muted' }, 'Elige cómo seguir. Si no estás seguro, une los datos: no se pierde nada.'),
        h('button', { class: 'btn primary', type: 'button', 'data-action': 'merge', onClick: () => chooseMode('merge') }, 'Unir los datos (recomendado)'),
        h('p', { class: 'muted' }, 'Deja en el teléfono lo que ya tiene y le suma lo de la cuenta; lo del teléfono también sube a la cuenta.'),
        h('button', { class: 'btn', type: 'button', 'data-action': 'replace', onClick: () => { if (confirm('Esto borra los datos de este teléfono y deja solo los de la cuenta. ¿Continuar?')) chooseMode('replace'); } }, 'Usar solo los datos de la cuenta'),
        h('p', { class: 'muted' }, 'Borra lo que hay en este teléfono y deja lo de la cuenta.'))];
    }
    if (s.phase === 'starting') return [h('div', { class: 'card' }, h('b', {}, 'Conectando…'), h('p', { class: 'muted' }, 'Subiendo y descargando tus datos. Puede tardar un poco la primera vez.'))];
    const rows = [
      h('div', { class: 'card stack' },
        h('div', {}, h('span', { class: 'muted' }, 'Cuenta'), h('div', { 'data-testid': 'account-email' }, s.email)),
        h('div', {}, h('span', { class: 'muted' }, 'Estado'), h('div', { 'data-testid': 'sync-status' }, statusLine(s))),
        s.unresolved > 0 && h('p', { class: 'muted' }, `${s.unresolved} elemento(s) esperan una imagen que aún no llega.`),
        s.error && h('p', { class: 'dhint over', role: 'alert', 'data-testid': 'sync-error' }, s.error),
        h('button', { class: 'btn', type: 'button', 'data-action': 'sync-now', onClick: async () => { await syncNow(); toast('Sincronizado'); } }, 'Sincronizar ahora')),
      h('button', { class: 'btn danger', type: 'button', 'data-action': 'sign-out', onClick: async () => { if (confirm('Cerrar sesión deja de sincronizar este teléfono. Tus datos se quedan aquí. ¿Continuar?')) await signOut(); } }, 'Cerrar sesión'),
      h('p', { class: 'muted' }, 'Sin internet puedes seguir trabajando: los cambios se suben solos al volver la conexión.'),
    ];
    return rows;
  };

  paint(getStatus());
  const off = onSync((s) => { if (!root.isConnected) { off(); return; } paint(s); });
  return root;
}
