import { saveQuote, setQuoteStatus } from '../src/lib/store.js';

// Camino legal hasta cada estado: una cotización nueva solo puede nacer como borrador o enviada.
const PATH = { draft: [], sent: ['sent'], approved: ['sent', 'approved'], rejected: ['sent', 'rejected'] };

/** Guarda una cotización y la lleva al estado pedido por las transiciones permitidas, como lo haría una persona. */
export function seedQuote(data) {
  const { status = 'draft', ...rest } = data;
  let q = saveQuote({ ...rest, status: 'draft' });
  for (const s of PATH[status] || []) q = setQuoteStatus(q.id, s);
  return q;
}
