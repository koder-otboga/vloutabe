@echo off
cd /d "%~dp0"
if exist model (
    echo Model already downloaded.
    pause
    goto :eof
)
echo Downloading Vosk Russian model (~45 MB)...
curl -L -o model.zip https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip || goto :error
powershell -NoProfile -Command "Expand-Archive -Path model.zip -DestinationPath ." || goto :error
ren vosk-model-small-ru-0.22 model || goto :error
del model.zip
echo Done. Model is in the 'model' folder.
pause
goto :eof

:error
echo.
echo Download failed. Download the model manually from
echo https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip
echo and extract it into a folder named 'model' next to main.py.
pause
