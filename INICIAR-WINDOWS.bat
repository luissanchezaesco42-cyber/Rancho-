@echo off
chcp 65001 >nul
where node >nul 2>nul || (echo Necesitas instalar Node.js desde https://nodejs.org ^(boton LTS^) y volver a abrir este archivo. & pause & exit /b)
cd /d "%~dp0"
start "" http://localhost:3000
node server.js
pause
