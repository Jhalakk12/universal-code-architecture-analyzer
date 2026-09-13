@echo off
setlocal
title Polycode System Health Check
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0verify_system.ps1"
pause
