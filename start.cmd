@echo off
chcp 65001 >nul
cd /d "%~dp0"
node tools\serve.mjs 8137
if errorlevel 1 pause

