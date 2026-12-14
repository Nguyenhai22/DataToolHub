@echo off
chcp 65001 >nul
title DataToolHub Launcher
cd /d "%~dp0"

echo ==== DataToolHub ====
where python >nul 2>nul || (echo [LOI] Chua cai Python. Tai tai python.org roi chay lai. & pause & exit /b 1)
where npm >nul 2>nul || (echo [LOI] Chua cai Node.js. Tai tai nodejs.org roi chay lai. & pause & exit /b 1)

REM --- Cai dat backend theo moi truong rieng cua du an ---
if not exist "backend\.venv\Scripts\python.exe" (
  python -m venv backend\.venv || (echo [LOI] Tao moi truong Python that bai. & pause & exit /b 1)
)
backend\.venv\Scripts\python.exe -c "import fastapi, uvicorn, multipart, pandas, openpyxl, xlrd, pypdf, PIL, black, sqlparse, pymysql, pymongo, cryptography" >nul 2>nul
if errorlevel 1 (
  echo [1/2] Cai thu vien backend...
  backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt || (echo [LOI] Cai backend that bai. & pause & exit /b 1)
)
set "NEED_FRONTEND="
for %%F in (".bin\vite.cmd" "jsonrepair\package.json" "lossless-json\package.json") do if not exist "frontend\node_modules\%%~F" set "NEED_FRONTEND=1"
if defined NEED_FRONTEND (
  echo [2/2] Cai thu vien frontend...
  pushd frontend
  call npm install || (echo [LOI] npm install that bai. & pause & exit /b 1)
  popd
)
if not exist "frontend\.env" copy "frontend\.env.example" "frontend\.env" >nul

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_local.ps1" %*
if errorlevel 1 (pause & exit /b 1)
