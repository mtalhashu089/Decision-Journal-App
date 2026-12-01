@echo off
setlocal
title Making the portable Decision Journal folder
cd /d "%~dp0"
set "OUT=%~dp0..\DecisionJournal-Portable"
echo.
echo  Building a portable copy at: %OUT%
if exist "%OUT%" rmdir /s /q "%OUT%"
mkdir "%OUT%"
robocopy "%~dp0." "%OUT%" /E /XD "%~dp0data" "%~dp0tests" "%~dp0.git" /XF *.db *.db-wal *.db-shm ngrok.exe Make-Portable.bat /NFL /NDL /NJH /NJS >nul
mkdir "%OUT%\data"
set "NODEEXE="
for /f "delims=" %%i in ('where node 2^>nul') do if not defined NODEEXE set "NODEEXE=%%i"
if not defined NODEEXE (
  echo  ERROR: Node.js was not found on this laptop. Install it first, then run this file again.
  pause
  exit /b 1
)
copy "%NODEEXE%" "%OUT%\node.exe" >nul
echo.
echo  DONE. The folder "DecisionJournal-Portable" is ready, next to your project folder.
echo  Right-click it, choose Send to ^> Compressed (zipped) folder, and share that zip.
echo.
pause
