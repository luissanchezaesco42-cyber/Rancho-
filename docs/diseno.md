# Sistema de diseño de Cotizador

Todo el estilo vive en `src/styles.css`. Los valores salen de las variables de la sección 1, así que cambiar la marca es cambiar unas pocas líneas.

## Idea
Una herramienta de trabajo, sobria y rápida de leer. Neutros cálidos para casi todo y **un solo acento**, el cobre del logo. Nada decorativo: si algo no ayuda a leer, decidir o presionar, no está.

## Color
| Variable | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | `#f5f4f1` | `#14161a` | fondo de la app |
| `--surface` | `#ffffff` | `#1c1f25` | tarjetas, grupos, barras |
| `--fill` | `#eceae5` | `#262a31` | fondos suaves, elemento pulsado |
| `--line` | `#dedbd4` | `#2e323a` | líneas finas |
| `--ink` | `#1d2025` | `#eceae6` | texto |
| `--muted` | `#646a73` | `#9ba0a9` | texto secundario |
| `--accent` | `#b2511b` | `#e3894a` | **solo** acción principal, pestaña activa, enlaces y foco |
| `--steel` | `#50586a` | `#8d97ab` | íconos secundarios y gráficos |
| `--ok` / `--warn` / `--err` / `--info` | `#267b50` / `#9a5b06` / `#b7463c` / `#315f91` | versiones claras | estados (verde, ámbar, rojo, azul) |

Todos los textos cumplen contraste AA (≥ 4,5:1) sobre su fondo, en claro y oscuro.

## Reglas
1. **El cobre es escaso.** Una acción principal por pantalla. Si hay dos botones cobre, uno sobra.
2. **Los estados son punto + texto**, nunca píldoras de color de fondo.
3. **Listas agrupadas:** una superficie con líneas finas entre filas, no una tarjeta por fila.
4. **Sin sombras**, salvo el botón flotante y la hoja inferior.
5. **Radios:** 6 (chips, fotos) · 10 (campos y botones) · 14 (grupos, tarjetas) · 16 (hoja inferior).
6. **Espacios** en múltiplos de 4.
7. **Títulos en minúscula normal.** Nada de mayúsculas con espaciado.
8. **Montos con números tabulares** para que queden alineados.
9. **Cada cifra dice su periodo**: lo mensual bajo "Este mes", lo acumulado bajo "Pendiente ahora".
10. **Los contadores de los filtros suman lo que se ve**, también al buscar.
11. **Nombres largos: hasta dos líneas**, nunca una sola con "…".
12. **Confirmar toda acción** (guardar, duplicar, eliminar, cambiar estado) con un aviso breve.
13. **PDF y app comparten paleta** (tinta, cobre, líneas cálidas).

## Tipografía
IBM Plex Sans (incluida en la app, sin internet), 400 / 500 / 600.
Escala: 12 · 13 · 15 (texto) · 17 · 22 (título de pantalla) · 32 (cifra principal). Campos en 16 px para que el celular no haga zoom.

## Componentes
- **Barra superior:** título 22 px; flecha atrás solo en pantallas internas.
- **Barra inferior (celular):** 5 pestañas; la activa lleva una línea cobre arriba y texto en tinta.
- **Menú lateral (PC):** mismas secciones; la activa en `--fill` con ícono cobre.
- **Fila de lista (celular):** nombre (600) y monto a la derecha; debajo, código · fecha · estado.
- **Fila de lista (PC):** tabla con columnas alineadas Código | Cliente | Fecha | Estado | Valor, con encabezado; el botón "Nueva" va en línea con la búsqueda y no flota.
- **Filtros:** chips rectangulares; el activo en tinta invertida. Se acomodan en varias filas para que ninguno quede oculto.
- **Botones:** primario cobre · secundario con borde · peligro en texto rojo.
- **Hoja inferior y panel:** suben con la curva de cajón; solo el fondo oscuro se desvanece.

## Íconos de la app
El ícono y la pantalla de inicio de Android salen del logo de la empresa (`assets/logo-mejia.jpg`): en el ícono va solo la marca (casa con enchufe) sobre blanco, y en la pantalla de inicio el logo completo. Para regenerarlos: `python3 tools/make-icons.py` (requiere Pillow).

## Movimiento
Ver la sección 12 de `styles.css`: transform y opacidad, curvas fuertes, menos de 300 ms, y versión reducida si el celular lo pide.

## Por qué el cobre es #B2511B y no #D96A25
El informe de revisión sugirió #D96A25 como naranja de marca. Con texto blanco encima da un contraste de 3,6:1 (no llega a 4,5:1, el mínimo para texto de 15 px). #B2511B da 5,2:1 y conserva el mismo tono. Si se prefiere el naranja más vivo, debe usarse solo en elementos sin texto (indicadores, íconos) o con texto oscuro encima.
