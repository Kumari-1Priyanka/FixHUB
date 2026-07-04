@echo off
echo Installing FixHub packages...
echo.
npm install --prefix server
if errorlevel 1 (
  echo Backend package install failed.
  pause
  exit /b 1
)
npm install --prefix client
if errorlevel 1 (
  echo Frontend package install failed.
  pause
  exit /b 1
)
echo.
echo Starting FixHub backend and frontend...
start "FixHub Backend" cmd /k "cd /d %~dp0server && npm run dev"
start "FixHub Frontend" cmd /k "cd /d %~dp0client && npm run dev"
echo.
echo Open http://localhost:5173 in your browser.
pause

