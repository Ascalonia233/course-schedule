@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动本地课程表服务...
start "" http://localhost:8091
node server.js
pause
