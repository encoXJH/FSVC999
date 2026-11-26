@echo off
setlocal
cd /d "%~dp0"
title 999 Days Campus

where node >nul 2>nul
if errorlevel 1 goto python_fallback

if not exist "node_modules\three\build\three.module.js" (
    echo First run: installing project dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install project dependencies.
        pause
        exit /b 1
    )
)

echo Starting the campus server...
start "Campus Server" /min node server.mjs
ping 127.0.0.1 -n 3 >nul
start "" "http://127.0.0.1:8000/"
goto opened

:python_fallback
where python >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js or Python 3 is required.
    pause
    exit /b 1
)
echo Node.js not found. Starting offline mode with Python...
start "Campus Offline Server" /min python -m http.server 8000 --bind 127.0.0.1
ping 127.0.0.1 -n 3 >nul
start "" "http://127.0.0.1:8000/"

:opened
echo.
echo The campus is open in your browser.
echo URL: http://127.0.0.1:8000/
echo Close the Campus Server window to stop the server.
echo.
pause
