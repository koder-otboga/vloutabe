@echo off
cd /d "%~dp0"
if exist RobotVoice.exe (
    echo RobotVoice.exe already exists in this folder.
    pause
    goto :eof
)
if not exist model (
    echo Model not found. Downloading it first...
    call download_model.bat
)
if not exist model (
    echo Model is missing. Build cancelled.
    pause
    goto :eof
)
echo Installing PyInstaller...
.venv\Scripts\pip install pyinstaller 2>nul || pip install pyinstaller || goto :error
echo Building RobotVoice.exe (takes a few minutes)...
pyinstaller --noconfirm --onefile --windowed --name RobotVoice ^
    --add-data "model;model" ^
    --collect-all vosk ^
    --collect-all customtkinter ^
    --hidden-import pyttsx3.drivers ^
    --hidden-import pyttsx3.drivers.sapi5 ^
    --hidden-import comtypes ^
    main.py || goto :error
copy /y dist\RobotVoice.exe RobotVoice.exe >nul
echo.
echo Done! RobotVoice.exe is ready in this folder.
echo You can copy it anywhere and run it without installing Python.
pause
goto :eof

:error
echo.
echo Build failed. See messages above.
pause
