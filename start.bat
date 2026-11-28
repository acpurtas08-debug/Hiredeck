@echo off
REM Bewerbungscockpit: startet Backend (FastAPI) und Frontend (Vite) in zwei Fenstern.
setlocal
cd /d "%~dp0"

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo .env wurde aus .env.example angelegt. Bitte GEMINI_API_KEY und GEMINI_MODEL eintragen.
)

if not exist ".venv\Scripts\python.exe" (
  echo Erstelle Python-Umgebung ...
  python -m venv .venv || goto :error
)
echo Installiere Backend-Pakete ...
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r backend\requirements.txt || goto :error

if not exist "frontend\node_modules" (
  echo Installiere Frontend-Pakete ...
  pushd frontend
  call npm install --no-audit --no-fund || goto :error
  popd
)

start "Bewerbungscockpit Backend" cmd /k "cd /d "%~dp0backend" && "%~dp0.venv\Scripts\python.exe" -m uvicorn main:app --reload --port 8000"
start "Bewerbungscockpit Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

timeout /t 4 >nul
start "" http://localhost:3000
echo Laeuft. Backend: http://localhost:8000/docs  Frontend: http://localhost:3000
exit /b 0

:error
echo Fehler beim Setup. Siehe Ausgabe oben.
pause
exit /b 1
