@echo off
setlocal
pushd "%~dp0" || exit /b 1
node.exe scripts\editor-access.mjs
popd
pause
