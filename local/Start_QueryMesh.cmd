@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Creating the local Python 3.12 environment...
  py -3.12 -m venv .venv
  if errorlevel 1 goto fail
)
if not exist ".venv\.gitignore" echo *>.venv\.gitignore
fc /b requirements.txt .venv\qm-installed.txt >nul 2>&1
if errorlevel 1 (
  echo Installing the required packages. The first run needs internet access.
  .venv\Scripts\python.exe -m pip install -r requirements.txt
  if errorlevel 1 goto fail
  copy /y requirements.txt .venv\qm-installed.txt >nul
)
echo Open http://127.0.0.1:8000 when the server starts. Press Ctrl+C to stop.
.venv\Scripts\python.exe -m engine demo
if errorlevel 1 goto fail
exit /b 0
:fail
echo Could not start. Check Python 3.12, the port and START_HERE.md.
pause
exit /b 1
