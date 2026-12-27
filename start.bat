@echo off
REM =====================================================
REM  UpCard - Dashboard local (schema upcard no Supabase)
REM  Sobe um servidor HTTP local e abre o dashboard.
REM =====================================================
setlocal enabledelayedexpansion
cd /d "%~dp0"

REM Porta padrao (mude se ja estiver em uso)
set PORT=8080
set HOST=127.0.0.1
set URL=http://%HOST%:%PORT%/dashboard.html

echo.
echo ========================================
echo    UpCard - Cavalcante Supermercado
echo    Servidor local UP380
echo ========================================
echo.

REM Detecta Python (python ou py)
set PYCMD=
where python >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    set PYCMD=python
) else (
    where py >nul 2>nul
    if %ERRORLEVEL% EQU 0 (
        set PYCMD=py
    )
)

if "%PYCMD%"=="" (
    echo [ERRO] Python nao encontrado nesta maquina.
    echo.
    echo Para instalar:
    echo   1. Baixe em https://www.python.org/downloads/
    echo   2. Na instalacao MARQUE a opcao "Add Python to PATH"
    echo   3. Depois de instalar, execute este start.bat novamente
    echo.
    pause
    exit /b 1
)

echo [OK] Python detectado: %PYCMD%
echo [OK] Endereco:         %URL%
echo [OK] Conectado ao:     Supabase UP-380 (schema upcard, somente leitura)
echo.
echo Para parar o servidor: feche esta janela ou pressione Ctrl+C
echo.

REM Abre o navegador em segundo plano (aguarda 2s pra o servidor subir)
start "" cmd /c "timeout /t 2 /nobreak >nul & start %URL%"

REM Sobe servidor HTTP na pasta atual (frontend/)
%PYCMD% -m http.server %PORT% --bind %HOST%

pause
