@echo off
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel%==0 (
  python "%~dp0serve-lab.py"
) else (
  where py >nul 2>nul
  if errorlevel 1 (
    echo Python 3 was not found. Install Python 3 and add it to PATH.
  ) else (
    py -3 "%~dp0serve-lab.py"
  )
)
pause
