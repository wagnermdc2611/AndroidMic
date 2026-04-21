@echo off
REM ╔══════════════════════════════════════════════════╗
REM ║  AndroidMic Server - Instalação de Auto-Start   ║
REM ║  Adiciona o servidor para iniciar com o Windows  ║
REM ╚══════════════════════════════════════════════════╝

echo.
echo  ========================================
echo   AndroidMic Server - Auto-Start Setup
echo  ========================================
echo.

set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SCRIPT_DIR=%~dp0"
set "SHORTCUT_NAME=AndroidMicServer.vbs"
set "VBS_PATH=%STARTUP_FOLDER%\%SHORTCUT_NAME%"

echo  Criando script de auto-start...
echo.

REM Criar VBS que executa o servidor em modo oculto (sem janela de console)
(
echo Set WshShell = WScript.CreateObject^("WScript.Shell"^)
echo WshShell.CurrentDirectory = "%SCRIPT_DIR%"
echo WshShell.Run "cmd /c node ""%SCRIPT_DIR%server.js""", 0, False
) > "%VBS_PATH%"

if exist "%VBS_PATH%" (
    echo  [OK] Script criado em:
    echo       %VBS_PATH%
    echo.
    echo  [OK] O servidor agora inicia automaticamente com o Windows!
    echo.
    echo  Para REMOVER o auto-start, delete o arquivo:
    echo       %VBS_PATH%
) else (
    echo  [ERRO] Falha ao criar script de auto-start!
    echo         Tente executar como administrador.
)

echo.
echo  ========================================
echo.
pause
