@echo off
title TaskMaster Django Backend
cd /d "%~dp0backend"
echo ====================================================
echo Starting TaskMaster Django Backend on port 8000...
echo ====================================================
if exist "venv\Scripts\python.exe" (
    venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
) else (
    python manage.py runserver 127.0.0.1:8000
)
pause
