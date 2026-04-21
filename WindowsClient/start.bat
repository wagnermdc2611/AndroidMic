@echo off
title AndroidMic Server
color 0A
echo.
echo  ========================================
echo   AndroidMic Server - Iniciando...
echo  ========================================
echo.
cd /d "%~dp0"
node server.js
pause
