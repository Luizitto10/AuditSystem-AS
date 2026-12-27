@echo off
REM =======================================================
REM  UpCard Cavalcante - Standalone (Desktop)
REM =======================================================
title UpCard Cavalcante - UP380
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "PORT=8081"
set "HOST=127.0.0.1"
set "URL=http://%HOST%:%PORT%/dashboard.html"
set "PORTABLE=%~dp0python-portable"
set "PORTABLE_EXE=%PORTABLE%\python.exe"
set "PY_URL=https://www.python.org/ftp/python/3.12.7/python-3.12.7-embed-amd64.zip"

echo.
echo ==========================================================
echo    UpCard Cavalcante - Grupo Supermercado
echo    (Atacadao + HD + Com.Cavalcante + Genilda)
echo ==========================================================
echo.

REM ---- Se ja tem portable, usa
if exist "%PORTABLE_EXE%" (
    set "PYCMD=%PORTABLE_EXE%"
    goto :run
)

REM ---- Procura Python real (ignora fake do WindowsApps)
set "PYCMD="
for /f "delims=" %%P in ('where python 2^>nul') do (
    echo %%P | findstr /I /C:"WindowsApps" >nul
    if errorlevel 1 (
        "%%P" -c "import sys; sys.exit(0)" >nul 2>nul
        if not errorlevel 1 (
            set "PYCMD=%%P"
            goto :found
        )
    )
)
where py >nul 2>nul
if not errorlevel 1 (
    py -c "import sys; sys.exit(0)" >nul 2>nul
    if not errorlevel 1 ( set "PYCMD=py" & goto :found )
)
if defined PYCMD (
    :found
    echo [OK] Python detectado: !PYCMD!
    goto :run
)

REM ---- Baixar portable
echo Nenhum Python funcional detectado. Baixando Python portable (~10 MB)...
where curl >nul 2>nul
if errorlevel 1 (
    echo [ERRO] Windows sem 'curl'. Instale Python de https://www.python.org/downloads/
    pause & exit /b 1
)
set "ZIP=%TEMP%\upcard-python.zip"
if exist "%ZIP%" del "%ZIP%"
curl -L --progress-bar -o "%ZIP%" "%PY_URL%"
if not exist "%ZIP%" ( echo [ERRO] Download falhou & pause & exit /b 1 )
mkdir "%PORTABLE%" >nul 2>nul
powershell -NoProfile -Command "Expand-Archive -Force -Path '%ZIP%' -DestinationPath '%PORTABLE%'" >nul
del "%ZIP%" >nul 2>nul
if not exist "%PORTABLE_EXE%" ( echo [ERRO] Falha extracao & pause & exit /b 1 )
for %%F in ("%PORTABLE%\python*._pth") do (
    powershell -NoProfile -Command "(Get-Content '%%F') -replace '#import site','import site' | Set-Content '%%F'"
)
set "PYCMD=%PORTABLE_EXE%"
echo [OK] Python portable instalado.

:run
echo [OK] URL:      %URL%
echo [OK] Servidor: serve.py (Cache-Control no-store)
echo.
echo Para parar: feche esta janela ou Ctrl+C
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul & start %URL%?v=!RANDOM!!RANDOM!"
"%PYCMD%" "%~dp0serve.py" %PORT%
pause
