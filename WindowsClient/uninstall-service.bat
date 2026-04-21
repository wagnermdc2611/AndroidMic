@echo off
REM Remove o auto-start do AndroidMic Server

set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "VBS_PATH=%STARTUP_FOLDER%\AndroidMicServer.vbs"

if exist "%VBS_PATH%" (
    del "%VBS_PATH%"
    echo [OK] Auto-start removido com sucesso!
) else (
    echo [INFO] Auto-start nao estava instalado.
)
pause
