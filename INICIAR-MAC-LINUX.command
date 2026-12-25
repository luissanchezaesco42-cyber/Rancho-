#!/bin/bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Necesitas instalar Node.js desde https://nodejs.org (boton LTS) y volver a abrir este archivo."; read -p "Enter para salir"; exit 1; }
(sleep 1; (open http://localhost:3000 || xdg-open http://localhost:3000) >/dev/null 2>&1) &
node server.js
