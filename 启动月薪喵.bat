@echo off
chcp 65001 >nul
title 月薪喵
cd /d "%~dp0"

echo.
echo   🐱 正在召唤月薪喵...
echo.

REM 首次运行若没装依赖，自动安装
if not exist "node_modules\electron" (
    echo   📦 检测到未安装依赖，正在安装（仅首次需要，请稍候）...
    call npm install
)

npm start
