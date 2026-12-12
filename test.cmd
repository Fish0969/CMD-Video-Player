@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo This needs Node.js: https://nodejs.org
  exit /b 1
)
node "%~dp0src\cli.js" %*
