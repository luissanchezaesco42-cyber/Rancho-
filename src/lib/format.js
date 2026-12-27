const withDots = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function formatCOP(n) {
  const v = Math.round(Number.isFinite(n) ? n : 0);
  return `${v < 0 ? '-' : ''}$ ${withDots(Math.abs(v))}`;
}

export function formatNumber(n) {
  const v = Number.isFinite(n) ? n : 0;
  if (Number.isInteger(v)) return withDots(v);
  const [int, dec] = (Math.round(v * 100) / 100).toString().split('.');
  return dec ? `${withDots(int)},${dec}` : withDots(int);
}

export function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function todayISO() {
  const d = new Date();
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** '2026-12-27' → 'diciembre de 2026' */
export function monthLabel(iso) {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTHS_ES[m - 1]} de ${y}`;
}

/** '2026-12-27T14:05:00.000Z' → '27/12/2026 9:05 a. m.' (hora local del dispositivo) */
export function formatDateTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (x) => String(x).padStart(2, '0');
  const h24 = d.getHours();
  const h12 = h24 % 12 || 12;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${h12}:${pad(d.getMinutes())} ${h24 < 12 ? 'a. m.' : 'p. m.'}`;
}
