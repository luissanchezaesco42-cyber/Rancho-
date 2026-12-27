# Sincronización entre dispositivos

Prototipo para una persona con 2 o 3 dispositivos. Los datos siguen guardándose en el teléfono y la app funciona sin internet; la nube es una copia compartida.

## Cómo funciona
- `src/lib/sync/engine.js`: detecta qué registros cambiaron (huella de contenido), los sube con una hora de cambio, y aplica lo que llega. Gana el cambio más reciente de cada registro. Los borrados viajan como marcas, para que una copia vieja no resucite lo borrado. Los contadores de numeración nunca bajan.
- Las imágenes (logo, firma, fotos anexas) se guardan aparte (`users/{uid}/files`), porque un documento de Firestore admite ~1 MiB.
- `src/lib/sync/firebaseRemote.js`: Firebase Auth (correo y contraseña) y Firestore con copia local persistente. Todo cuelga de `users/{uid}`.
- `src/lib/sync/index.js`: sesión, estado y primer inicio. Si el teléfono y la cuenta ya tienen datos, pide elegir entre unir o usar solo los de la cuenta.
- Pantalla: Más → Cuenta y sincronización.

## Límites conocidos
- Si se crean documentos a la vez en dos teléfonos sin conexión, el consecutivo puede repetirse. Con internet, el contador se comparte.
- Si se edita el mismo registro en dos teléfonos sin conexión, gana el que tenga la hora más reciente (la hora de cada dispositivo).
- Una imagen de más de ~950 KB no se sincroniza.

## Puesta en marcha
1. Crear el proyecto en la consola de Firebase, activar Authentication (correo/contraseña) y Firestore.
2. Pegar la configuración de la app web en `src/lib/sync/config.js`.
3. Publicar las reglas de `firestore.rules`.
