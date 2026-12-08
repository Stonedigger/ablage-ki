@echo off
rem Baut dist\AblageKI.exe (eine Datei, kein Python beim Anwender nötig)
pip install -r requirements.txt || exit /b 1
pyinstaller --noconfirm --onefile --windowed --name AblageKI app.py || exit /b 1
echo.
echo Fertig: dist\AblageKI.exe
