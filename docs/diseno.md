# Sistema de diseño de Cotizador

Todo el estilo vive en `src/styles.css`. Los valores salen de las variables de la sección 1, así que cambiar la marca es cambiar unas pocas líneas.

## Idea
Una herramienta de trabajo, sobria y rápida de leer. Neutros cálidos para casi todo y **un solo acento**, el dorado del logo (con texto negro encima). Nada decorativo: si algo no ayuda a leer, decidir o presionar, no está.

## Color
Marca: **negro y dorado**, tomados del logo de la empresa (dorado `#D0A850`).

| Variable | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | `#f6f4ee` | `#100f0c` | fondo de la app |
| `--surface` | `#ffffff` | `#181611` | tarjetas, grupos, barras |
| `--fill` | `#eceae5` | `#221f18` | fondos suaves, elemento pulsado |
| `--line` | `#dedbd4` | `#2d291f` | líneas finas |
| `--ink` | `#1a1812` | `#efeadc` | texto (el negro del logo) |
| `--muted` | `#605b50` | `#a19b8c` | texto secundario |
| `--accent` | `#d0a850` | `#dcba6a` | **relleno** de la acción principal, botón flotante y selección; el texto encima usa `--on-accent` (negro) |
| `--accent-ink` | `#7a5c10` | `#dcba6a` | dorado oscuro para **texto**, enlaces, íconos activos, foco y barras (6,2:1 sobre blanco) |
| `--steel` | `#5b574d` | `#a39d8f` | íconos secundarios |
| `--ok` / `--warn` / `--err` / `--info` | `#267b50` / `#a3490c` / `#b7463c` / `#315f91` | versiones claras | estados (verde, naranja, rojo, azul) |

El dorado claro sobre fondo blanco **no** alcanza contraste para texto (unos 2,2:1), por eso se usa solo como relleno con texto negro (8,2:1) y el dorado oscuro para todo lo que se lee. En el PDF, el nombre del documento y los títulos usan el dorado oscuro, y una franja del dorado del logo marca el recuadro.

## Reglas
1. **El dorado es escaso.** Una acción principal por pantalla. Si hay dos botones dorados, uno sobra.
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
13. **PDF y app comparten paleta** (tinta, dorado, líneas cálidas).

## Tipografía
IBM Plex Sans (incluida en la app, sin internet), 400 / 500 / 600.
Escala: 12 · 13 · 15 (texto) · 17 · 22 (título de pantalla) · 32 (cifra principal). Campos en 16 px para que el celular no haga zoom.

## Componentes
- **Barra superior:** título 22 px; flecha atrás solo en pantallas internas.
- **Barra inferior (celular):** 5 pestañas; la activa lleva una línea dorada arriba y texto en tinta.
- **Menú lateral (PC):** mismas secciones; la activa en `--fill` con ícono dorado oscuro.
- **Fila de lista (celular):** nombre (600) y monto a la derecha; debajo, código · fecha · estado.
- **Fila de lista (PC):** tabla con columnas alineadas Código | Cliente | Fecha | Estado | Valor, con encabezado; el botón "Nueva" va en línea con la búsqueda y no flota.
- **Filtros:** chips rectangulares; el activo en tinta invertida. Se acomodan en varias filas para que ninguno quede oculto.
- **Botones:** primario dorado con texto negro · secundario con borde · peligro en texto rojo.
- **Hoja inferior y panel:** suben con la curva de cajón; solo el fondo oscuro se desvanece.

## Íconos de la app
El ícono y la pantalla de inicio de Android salen del logo de la empresa (`assets/logo-mejia.jpg`): en el ícono va solo la marca (casa con enchufe) sobre blanco, y en la pantalla de inicio el logo completo. Para regenerarlos: `python3 tools/make-icons.py` (requiere Pillow).

## Movimiento
Ver la sección 12 de `styles.css`: transform y opacidad, curvas fuertes, menos de 300 ms, y versión reducida si el celular lo pide.

## Historia de la marca
Las primeras versiones usaban un cobre (`#B2511B`) tomado de una foto antigua. Al recibir el logo real (negro y dorado) se cambió la paleta para que coincida con la marca. El cobre ya no se usa.
