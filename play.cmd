@echo off
rem Drag a video onto this file, double click it, or type: play video film
setlocal
rem Programs downloaded by setup.cmd come first.
set "PATH=%~dp0tools\node;%~dp0tools\ffmpeg;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. Open setup.cmd first.
  pause
  exit /b 1
)
title CMD Video Player
node "%~dp0src\cli.js" play %*
set "result=%errorlevel%"
rem Keep the window open after an error when this was not started from a command window.
if not "%result%"=="0" echo %cmdcmdline% | "%SystemRoot%\System32\find.exe" /i "%~nx0" >nul && pause
exit /b %result%
