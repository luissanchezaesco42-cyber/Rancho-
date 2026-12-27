import { crudScreen } from './crud.js';
import { listClients, saveClient, deleteClient } from '../../lib/store.js';

export function render() {
  return crudScreen({
    noun: { new: 'Nuevo cliente', edit: 'Editar cliente', saved: 'Cliente' },
    fabLabel: 'Nuevo',
    importKind: 'clients',
    empty: { title: 'Aún no hay clientes', hint: 'Toca “Nuevo” para agregar el primero.' },
    searchPlaceholder: 'Buscar por nombre o NIT…',
    fields: [
      { name: 'name', label: 'Nombre o razón social', required: true },
      { name: 'nit', label: 'NIT / Cédula' },
      { name: 'city', label: 'Ciudad' },
      { name: 'address', label: 'Dirección' },
      { name: 'phone', label: 'Teléfono', attrs: { inputmode: 'tel' } },
      { name: 'email', label: 'Correo', attrs: { inputmode: 'email', autocapitalize: 'none' } },
    ],
    defaults: () => ({ name: '', nit: '', city: '', address: '', phone: '', email: '' }),
    list: listClients,
    save: saveClient,
    remove: deleteClient,
    history: (c) => `#/client/${c.id}`,
    searchText: (c) => `${c.name} ${c.nit}`,
    title: (c) => c.name,
    subtitle: (c) => [c.nit, c.city, c.phone].filter(Boolean).join(' · ') || 'Sin más datos',
  });
}
