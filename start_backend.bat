@echo off
title BeforTym Django Backend
cd /d "%~dp0backend"
echo ====================================================
echo Starting BeforTym Django Backend on port 8001...
echo ====================================================
if exist "venv\Scripts\python.exe" (
    venv\Scripts\python.exe manage.py runserver 127.0.0.1:8001
) else (
    python manage.py runserver 127.0.0.1:8001
)
pause
