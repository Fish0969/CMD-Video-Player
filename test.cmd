@echo off
rem The test animations: test blossom, test eye, test earth
setlocal
rem Programs downloaded by setup.cmd come first.
set "PATH=%~dp0tools\node;%~dp0tools\ffmpeg;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. Open setup.cmd first.
  exit /b 1
)
node "%~dp0src\cli.js" test %*
