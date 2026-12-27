# Reglas de negocio

Estas reglas viven en `src/lib/workflow.js` y se aplican en el almacenamiento (`src/lib/store.js`),
así que ninguna pantalla puede saltárselas. Cada una tiene pruebas en `tests/segunda-ronda.test.js`.

## Estados de una cotización

| Desde | Puede pasar a |
|---|---|
| Borrador | Enviada |
| Enviada | Aprobada, Rechazada, Borrador |
| Aprobada | Enviada (solo si no tiene remisiones activas) |
| Rechazada | Borrador |

- Una cotización **nueva** solo puede guardarse como Borrador o Enviada.
- Una cotización **aprobada con remisiones activas** (no anuladas) no cambia de estado: primero se anulan las remisiones.
- Una cotización con remisiones activas **no se puede eliminar**.
- Un cambio no permitido se rechaza con un mensaje; la pantalla solo ofrece los estados permitidos.

## Convertir en remisión

- Solo una cotización **Aprobada** se convierte en remisión, y solo si le queda algo por entregar.
- La remisión copia el cliente y **solo lo pendiente** de cada ítem (entregas parciales).
- Una remisión siempre cita la cotización de la que sale; el vínculo es por identificador, no por número.

## Entregas parciales

Cada ítem de la cotización tiene un identificador estable (`lid`) que las remisiones copian.
Por ítem: **pedido**, **entregado** (suma de las remisiones no anuladas de esa cotización) y **pendiente**.
Anular una remisión devuelve sus cantidades a "pendiente". Si una remisión supera lo pendiente, se avisa
(no se bloquea: a veces se entrega de más). "Entregado" cuenta toda remisión no anulada, esté pendiente o entregada,
para no despachar dos veces lo mismo.

## Vencimiento

Solo para Borrador y Enviada. Vence en `fecha + días de validez`.
**Vencida** si ya pasó; **por vencer** si faltan 3 días o menos (incluye "vence hoy").
Se ve en la lista (etiqueta y filtro "Por vencer"), en Inicio ("Vencimientos") y en el editor.

## Historial y responsable

Cada cotización guarda quién y cuándo: creada, modificada, enviada, aprobada, rechazada, devuelta a borrador,
remisión creada y creada como copia. El responsable es el nombre que se escribe en *Más → Mi empresa*
("Tu nombre"); si está vacío se registra "Sin nombre". Guardar sin cambios no agrega eventos.

## Duplicados

- Cliente: mismo **NIT o cédula**, ignorando puntos, espacios y el dígito de verificación (`901.747.177-1` = `901747177`).
- Producto: misma **referencia**, sin distinguir mayúsculas ni espacios extra.
- Se **bloquea** el guardado con un mensaje que nombra al registro existente. Sin NIT o sin referencia no se compara.
