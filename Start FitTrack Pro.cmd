@echo off
title FitTrack Pro
cd /d "%~dp0"
echo.
echo   FitTrack Pro - starting local server...
echo   Close this window to stop the app.
echo.
call npm run dev -- --open
if errorlevel 1 (
  echo.
  echo Failed to start. Make sure Node.js is installed and run: npm install
  pause
)
