@echo off
cd /d "%~dp0"
if not exist .venv (
    echo First run: creating virtual environment and installing dependencies...
    python -m venv .venv || goto :error
    .venv\Scripts\python -m pip install --upgrade pip
    .venv\Scripts\pip install -r requirements.txt || goto :error
)
.venv\Scripts\python main.py
goto :eof

:error
echo.
echo Failed to start. Make sure Python 3.9+ is installed and in PATH.
pause
