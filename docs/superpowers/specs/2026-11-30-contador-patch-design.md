# Contador Patch — diseño

## Objetivo
App Android (APK) para contar patch cords en bolsas CommScope NETCONNECT escaneando la etiqueta.
Los modelos se detectan automáticamente (un solo modelo o varios mezclados).

## Decisiones acordadas
- Conteo por **escaneo de código de barras** de la etiqueta de cada bolsa.
- Agrupación automática por modelo, con total general.
- Compilación del APK en **GitHub Actions** (el entorno de desarrollo no tiene Android SDK).

## Comportamiento
- Cámara en vivo (CameraX) + ML Kit Barcode Scanning (modelo incluido, sin internet).
- Cada etiqueta tiene 3 códigos (1P producto, 3P UPC, Q cantidad). Se cuenta **una bolsa por lectura**,
  usando como clave: código con prefijo `1P` → otro alfanumérico → numérico largo (UPC). La cantidad se ignora.
- Antirrepetición: una bolsa frente a la cámara cuenta una vez; el mismo código vuelve a contar si salió de la vista >800 ms.
- Retroalimentación por pitido, vibración y banner `+1 MODELO`.
- Lista por modelo con botones +1 / −1, total grande, reiniciar (con confirmación) y exportar CSV (compartir texto).
- Persistencia local (SharedPreferences).

## Limitaciones conocidas
- Una bolsa a la vez frente a la cámara (si hay dos del mismo modelo a la vez, cuenta una).
- Si en un fotograma solo se ve el UPC, esa bolsa se registra bajo el UPC y no bajo el código de producto.

## Fuera de alcance
Detección por foto con IA, cuentas de usuario, sincronización en la nube.

## Pruebas
Tests unitarios JVM de `LabelLogic` y `ScanGate` (se ejecutan en CI antes de compilar).
