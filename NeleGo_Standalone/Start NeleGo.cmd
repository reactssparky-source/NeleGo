@echo off
setlocal
title NeleGo - Standalone
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or newer, then reopen this file.
  pause
  exit /b 1
)
node.exe "scripts\windows-start.mjs"
if errorlevel 1 (
  echo.
  echo Read the message above. If you need help, share the error without your .env file.
  pause
)
popd
endlocal
