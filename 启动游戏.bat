@echo off
cd /d "%~dp0"
title Frozen Horizon
node server\server.js
if errorlevel 1 pause
