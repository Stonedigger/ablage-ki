@echo off
rem Baut dist\AblageKI.exe (eine Datei, Oberfläche und Programm zusammen). Benötigt Python 3.11+ und Node.js 20+.
pushd web
call npm ci || exit /b 1
call npm run build || exit /b 1
popd
pip install -r requirements.txt || exit /b 1
pyinstaller --noconfirm --onefile --windowed --name AblageKI --add-data "web/dist;web/dist" app.py || exit /b 1
echo.
echo Fertig: dist\AblageKI.exe
