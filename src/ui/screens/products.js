import { crudScreen } from './crud.js';
import { listProducts, saveProduct, deleteProduct, loadCompany } from '../../lib/store.js';
import { formatCOP } from '../../lib/format.js';

export function render() {
  return crudScreen({
    noun: { new: 'Nuevo producto', edit: 'Editar producto', saved: 'Producto' },
    fabLabel: 'Nuevo',
    importKind: 'products',
    empty: { title: 'Aún no hay productos', hint: 'Toca “Nuevo” para agregar el primero.' },
    searchPlaceholder: 'Buscar por referencia o descripción…',
    fields: [
      { name: 'ref', label: 'Referencia' },
      { name: 'description', label: 'Descripción', required: true },
      { name: 'unit', label: 'Unidad (UND, Lm…)' },
      { name: 'unitPrice', label: 'Valor unitario', number: true, attrs: { inputmode: 'decimal' } },
      { name: 'ivaPct', label: 'IVA (%)', number: true, attrs: { inputmode: 'decimal' } },
    ],
    defaults: () => ({ ref: '', description: '', unit: 'UND', unitPrice: '', ivaPct: loadCompany().defaultIva }),
    list: listProducts,
    save: saveProduct,
    remove: deleteProduct,
    searchText: (p) => `${p.ref} ${p.description}`,
    title: (p) => p.description || p.ref,
    subtitle: (p) => `${p.ref || 'Sin referencia'} · ${p.unit} · IVA ${p.ivaPct}%`,
    right: (p) => formatCOP(p.unitPrice),
  });
}
