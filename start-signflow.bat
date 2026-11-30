@echo off
title SignFlow server - close this window to stop SignFlow
cd /d "%~dp0"
set "PATH=%PATH%;C:\Program Files\nodejs;%APPDATA%\npm"
net start postgresql-x64-16 >nul 2>nul
echo Starting SignFlow at http://localhost:4000 ...
start "" cmd /c "timeout /t 6 /nobreak >nul && start http://localhost:4000"
npm start --prefix server
pause
