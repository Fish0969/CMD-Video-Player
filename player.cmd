@echo off
rem Double click this file for the menu, or drag a video onto it.
rem It also works in a command window: player test eye, player camera, player film
setlocal
rem Programs downloaded by the setup come first.
set "PATH=%~dp0tools\node;%~dp0tools\ffmpeg;%PATH%"
title CMD Video Player
where node >nul 2>nul && where ffmpeg >nul 2>nul && where ffplay >nul 2>nul || powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
where node >nul 2>nul
if errorlevel 1 (
  pause
  exit /b 1
)
node "%~dp0src\cli.js" menu %*
set "result=%errorlevel%"
rem Keep the window open after an error when this was not started from a command window.
if not "%result%"=="0" echo %cmdcmdline% | "%SystemRoot%\System32\find.exe" /i "%~nx0" >nul && pause
exit /b %result%
