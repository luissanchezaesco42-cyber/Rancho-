#!/usr/bin/env bash
# Prepara el entorno: dependencias de Python, ffmpeg y modelos de voz (Kokoro, ~340 MB).
set -e
cd "$(dirname "$0")"
command -v ffmpeg >/dev/null || { echo "Falta ffmpeg. Instálalo (macOS: brew install ffmpeg | Ubuntu: sudo apt install ffmpeg | Windows: winget install ffmpeg)"; exit 1; }
python3 -m pip install -r requirements.txt
mkdir -p modelos
BASE=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -f modelos/kokoro-v1.0.onnx ] || curl -L -o modelos/kokoro-v1.0.onnx $BASE/kokoro-v1.0.onnx
[ -f modelos/voices-v1.0.bin ]  || curl -L -o modelos/voices-v1.0.bin  $BASE/voices-v1.0.bin
echo "Listo. Prueba: cd plantilla && python3 voz.py && python3 -I build.py preview 3 10 20"
