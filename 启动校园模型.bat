@echo off
setlocal
cd /d "%~dp0"
title 999 Days Campus
if exist "runtime\node.exe" (
  "runtime\node.exe" server.mjs --open
  goto done
)
where node >nul 2>nul
if not errorlevel 1 (
  node server.mjs --open
  goto done
)
where python >nul 2>nul
if errorlevel 1 (
  echo Please use the Windows x64 portable edition or install Node.js.
  pause
  exit /b 1
)
start "" "http://127.0.0.1:8000/"
python -m http.server 8000 --bind 127.0.0.1
:done
if errorlevel 1 pause
