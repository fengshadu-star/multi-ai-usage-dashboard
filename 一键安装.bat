@echo off
chcp 65001 >nul
echo ============================================================
echo   多 AI 用量与成本看板 (Multi-AI Usage Dashboard) 一键安装
echo ============================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
echo.
pause
