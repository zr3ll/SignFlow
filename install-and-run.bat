@echo off
setlocal
title SignFlow - install and run
cd /d "%~dp0"
set "LOG=%~dp0setup-log.txt"
echo SignFlow setup log > "%LOG%"
echo.
echo  ==========================================================
echo   SignFlow - automatic install and start
echo   Keep this window open. Click "Yes" if Windows asks for
echo   permission to install Node.js or PostgreSQL.
echo  ==========================================================
echo.

set "PATH=%PATH%;C:\Program Files\nodejs;%APPDATA%\npm;C:\Program Files\PostgreSQL\16\bin"

REM ---------- 1. Node.js ----------
where node >nul 2>nul
if errorlevel 1 (
  echo [1/4] Installing Node.js LTS ... this can take a few minutes.
  echo [1/4] winget install Node.js >> "%LOG%"
  winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements >> "%LOG%" 2>&1
) else (
  echo [1/4] Node.js is already installed.
)
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  ERROR: Node.js could not be installed automatically.
  echo  Install it from https://nodejs.org ^(LTS^) and run this file again.
  echo NODE_INSTALL_FAILED >> "%LOG%"
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo        Node.js %%v
echo NODE_OK >> "%LOG%"

REM ---------- 2. PostgreSQL ----------
sc query postgresql-x64-16 >nul 2>nul
if errorlevel 1 (
  echo [2/4] Installing PostgreSQL 16 ^(password: postgres^) ... this can take 5-10 minutes.
  echo [2/4] winget install PostgreSQL >> "%LOG%"
  winget install --id PostgreSQL.PostgreSQL.16 -e --silent --accept-package-agreements --accept-source-agreements --override "--mode unattended --unattendedmodeui minimal --superpassword postgres --serverport 5432 --disable-components stackbuilder" >> "%LOG%" 2>&1
) else (
  echo [2/4] PostgreSQL is already installed.
)
sc query postgresql-x64-16 >nul 2>nul
if errorlevel 1 (
  echo.
  echo  ERROR: PostgreSQL could not be installed automatically.
  echo  Install PostgreSQL 16 from https://www.postgresql.org/download/windows/
  echo  ^(password: postgres^) and run this file again.
  echo PG_INSTALL_FAILED >> "%LOG%"
  pause
  exit /b 1
)
net start postgresql-x64-16 >nul 2>nul
echo PG_OK >> "%LOG%"

REM ---------- 3. Project setup ----------
if not exist "server\node_modules" (
  echo [3/4] Installing SignFlow packages and creating the database ... 3-5 minutes.
) else (
  echo [3/4] Updating packages and database ...
)
call npm run setup >> "%LOG%" 2>&1
if errorlevel 1 (
  echo.
  echo  ERROR during setup. See setup-log.txt in this folder.
  echo SETUP_FAILED >> "%LOG%"
  pause
  exit /b 1
)
echo SETUP_OK >> "%LOG%"

REM ---------- 4. Start ----------
echo [4/4] Starting SignFlow ...
start "SignFlow server" /D "%~dp0." cmd /k start-signflow.bat
echo STARTED >> "%LOG%"
echo.
echo  SignFlow is running at http://localhost:4000
echo  Demo password for every account: Password123!
echo  To stop it, close the "SignFlow server" window.
echo  Next time, just double-click start-signflow.bat
echo.
pause
