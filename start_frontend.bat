@echo off
title TaskMaster React Frontend
cd /d "%~dp0frontend"
echo ====================================================
echo Starting TaskMaster React Frontend on port 5173...
echo ====================================================
call npm.cmd run dev
pause
