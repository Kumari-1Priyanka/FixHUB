@echo off
echo Starting FixHub...
echo.
echo Make sure you already ran:
echo npm install --prefix server
echo npm install --prefix client
echo.
start "FixHub Backend" cmd /k "cd /d %~dp0server && npm run dev"
start "FixHub Frontend" cmd /k "cd /d %~dp0client && npm run dev"

