@echo off
title Decision Journal - keep this window open while presenting
cd /d "%~dp0"
set "OPEN_BROWSER=1"
set "NODE=node"
if exist "%~dp0node.exe" set "NODE=%~dp0node.exe"
echo.
echo  Starting Decision Journal. Your browser will open in a few seconds.
echo  Login:  demo@example.com   /   Demo@12345
echo  Keep this window open. Close it to stop the app.
echo.
"%NODE%" server\seed.js
"%NODE%" server\index.js --demo
echo.
echo  The app has stopped. If this was a mistake, close this window and double-click Start-Demo.bat again.
pause >nul
