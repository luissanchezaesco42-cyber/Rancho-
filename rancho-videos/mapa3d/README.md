# Mapa de Colombia por municipios (pruebas 2D y 3D)
Datos: DANE MGN 2018 vía john-guerra/geoColombia (MIT), en `data/`.
- `python3 -I prep.py` proyecta los datos a km → `data/colombia.json`.
- `python3 -I mapa2d.py` → `mapa2d_colombia.png`, `mapa2d_atlantico.png`.
- 3D: `npm install` y `node render3d.cjs stills` (imágenes) o `node render3d.cjs video 9 30 1.5` (cuadros en `frames/`, luego ffmpeg). Altura y color = población (DANE).
