/**
 * Datos de la empresa tomados del RUT. Se usan como valores iniciales: si el campo
 * de "Mi empresa" está vacío se muestra este dato, y lo que el usuario escriba manda.
 * El RUT no trae dirección, teléfono ni correo; esos los escribe el usuario.
 */
export const RUT = Object.freeze({
  name: 'CONSTRUCCIONES Y ELECTRICOS MEJIA E HIJOS S.A.S',
  nit: '902.134.987-1',
  city: 'Barranquilla, Atlántico',
  taxNote: 'Responsable de IVA', // responsabilidad 48 del RUT
});
