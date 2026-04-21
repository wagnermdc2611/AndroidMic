@echo off
REM ╔══════════════════════════════════════════════════════╗
REM ║  Configura VB-Cable como dispositivo de saída       ║
REM ║  padrão do Windows para que o ffplay envie           ║
REM ║  áudio diretamente para o VB-Cable                  ║
REM ╚══════════════════════════════════════════════════════╝

echo.
echo  ========================================
echo   Configurando VB-Cable como Padrao
echo  ========================================
echo.
echo  INSTRUCOES MANUAIS:
echo.
echo  1. Clique com botao direito no icone de som (systray)
echo  2. Selecione "Configuracoes de som"
echo  3. Em "Saida", selecione "CABLE Input (VB-Audio)"
echo.
echo  ALTERNATIVA:
echo  Execute: control mmsys.cpl sounds
echo.

REM Abrir painel de som
control mmsys.cpl sounds

echo  Apos configurar, o audio do AndroidMic sera
echo  redirecionado para o VB-Cable automaticamente.
echo.
pause
