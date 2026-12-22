@echo off
rem Double-click to serve Baby Feed Care at http://babycare.local
rem Extra options are passed on, e.g.:  start-babycare.bat -Firewall
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-babycare.ps1" %*
pause
