@echo off
rem Double click this file to open a command window in this folder.
title CMD Video Player
cd /d "%~dp0"
set "PATH=%~dp0tools\node;%~dp0tools\ffmpeg;%PATH%"
where node >nul 2>nul
if errorlevel 1 (echo Node.js is missing. Type: setup) else node "%~dp0src\cli.js" help
rem In this window "camera" is short for "play camera choose".
doskey camera="%~dp0play.cmd" camera choose
echo.
cmd /k
