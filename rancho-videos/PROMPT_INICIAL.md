# Primer mensaje para Claude Code

Pega esto como primer mensaje, desde la carpeta `rancho-videos`:

---
Lee `CLAUDE.md` completo: son las reglas de mi proyecto de videos para Rancho Ruiseñor. Luego:
1. Ejecuta `./setup.sh` (instala dependencias y descarga la voz).
2. Entra a `plantilla/`, corre `python3 voz.py` y `python3 -I build.py preview 3 15 30 45 60 70` y muéstrame `preview.png` para comprobar que todo funciona.
3. Cuando confirmes que funciona, dime qué tema de video quieres que empecemos (o te propongo 5) y sigue el flujo de la sección 5.
---

## Para pedir un video nuevo
"Haz un video sobre <TEMA>. Investiga primero, muéstrame el guion y las fuentes, y luego sigue el flujo del CLAUDE.md. Solo voz de narradora, escenarios complejos que cambian."

## Para pedir un cambio
"En el video <nombre>, cambia la frase '<...>' por '<...>' y vuelve a generarlo como _v2."
