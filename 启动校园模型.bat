@echo off
setlocal
cd /d "%~dp0"
title 999 Days Campus

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js was not found. Install Node.js 20+ and add it to PATH.
    pause
    exit /b 1
)

if not exist "node_modules\three" (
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

echo.
echo The campus is open in your browser.
echo URL: http://127.0.0.1:8000/
echo Close the Campus Server window to stop the server.
echo.
pause
