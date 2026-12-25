# 100 Latinos Ligeros

Juego de encuestas en español para jugar en familia. Se usan **3 celulares**: uno de timbre por equipo (azul y rojo) y uno para el **presentador**, que es el único que ve las respuestas.

## Antes de jugar (una sola vez)
1. Instala **Node.js** (botón LTS): https://nodejs.org
2. Descarga esta carpeta en tu portátil (botón verde *Code → Download ZIP* en GitHub, o `git clone`) y descomprímela.

## Para jugar
1. Conecta el portátil y los 3 celulares **al mismo wifi**.
2. Abre el lanzador:
   - **Windows:** doble clic en `INICIAR-WINDOWS.bat`
   - **Mac / Linux:** doble clic en `INICIAR-MAC-LINUX.command`
   - (o en una terminal: `node server.js`)
3. Se abre el juego en el portátil. Arriba verás las direcciones para los celulares, por ejemplo:
   - **Celular 1 (equipo azul):** `http://192.168.1.20:3000/azul`
   - **Celular 2 (equipo rojo):** `http://192.168.1.20:3000/rojo`
   - **Celular 3 (presentador):** `http://192.168.1.20:3000/presentador`
4. Escribe esas direcciones en el navegador de cada celular. Cuando se conecten, el portátil muestra un punto verde.
5. El **presentador** ve en su celular todas las respuestas y sus puntos (¡que no las vea nadie más!).
6. En cada pregunta, el primero que presione su botón gana el turno: su celular se pone de su color y el portátil muestra de quién es el turno. El equipo dice su respuesta en voz alta; el presentador toca esa respuesta en su celular y se revela en el tablero grande. Si no está, toca «Fallaron». Al final, «Terminar ronda» y «Siguiente pregunta». Todo se puede hacer también desde el portátil.

Conviene conectar el portátil a la TV para que todos vean el tablero.

## Si algo falla
- **El celular no abre la dirección:** revisa que esté en el mismo wifi (no datos móviles). Si el wifi tiene "aislamiento de clientes" (redes de invitados), usa otra red o el hotspot del celular.
- **Windows pregunta por el Firewall:** pulsa **Permitir acceso** (redes privadas).
- **Puerto ocupado:** `PORT=3001 node server.js` (en Windows: `set PORT=3001 && node server.js`).
- **Sin celulares:** abre `index.html` directo; cada equipo usa las teclas **A** y **L**.

Hay sonidos, confeti y animaciones (botón de altavoz arriba a la derecha para silenciar). Los celulares también suenan y vibran.

Para detener el servidor, cierra la ventana o pulsa Ctrl+C.
