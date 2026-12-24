@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Frozen Horizon
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo 未找到 Node.js，请先安装 Node.js 18 以上并加入 PATH。
  pause
  exit /b 1
)
node server\launcher.js
if errorlevel 1 (
  echo.
  echo 启动失败，请查看上面的提示。
  pause
)
