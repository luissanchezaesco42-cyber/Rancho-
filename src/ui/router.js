const SIMPLE = ['quotes', 'remisiones', 'clients', 'products', 'company', 'account', 'more', 'reports'];

export function matchRoute(hash) {
  const parts = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
  const [first, second, third] = parts;
  if (first === 'quote' && second) return { name: 'quote', params: { id: second } };
  if (first === 'client' && second) return { name: 'client', params: { id: second } };
  if (first === 'remision' && second === 'from' && third) return { name: 'remision', params: { id: 'new', from: third } };
  if (first === 'remision' && second) return { name: 'remision', params: { id: second } };
  if (SIMPLE.includes(first)) return { name: first, params: {} };
  return { name: 'home', params: {} };
}

/** A dónde lleva "atrás" desde cada pantalla; null = estamos en el inicio. */
export function parentHash(name) {
  switch (name) {
    case 'quote': return '#/quotes';
    case 'remision': return '#/remisiones';
    case 'client': return '#/clients';
    case 'products':
    case 'company':
    case 'account':
    case 'reports': return '#/more';
    case 'quotes':
    case 'remisiones':
    case 'clients':
    case 'more': return '#/home';
    default: return null;
  }
}

// Profundidad: las pantallas de la barra de pestañas son hermanas (0); las que se abren desde ellas, un nivel más (1).
const DEPTH = { home: 0, quotes: 0, remisiones: 0, clients: 0, more: 0, quote: 1, remision: 1, client: 1, products: 1, company: 1, account: 1, reports: 1 };

/** 'forward' al entrar a un nivel más profundo, 'back' al salir, 'fade' entre hermanas, 'none' en la primera pantalla. */
export function navDirection(prev, next) {
  if (!prev) return 'none';
  const d = (DEPTH[next] ?? 0) - (DEPTH[prev] ?? 0);
  return d > 0 ? 'forward' : d < 0 ? 'back' : 'fade';
}
