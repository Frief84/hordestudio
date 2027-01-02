@echo off
setlocal
cd /d "%~dp0app" || exit /b 1
REM Prefer an environment beside the launchers, then one inside app.
if exist "%~dp0.venv\Scripts\python.exe" (
    "%~dp0.venv\Scripts\python.exe" horde_mcp_bridge.py --open
    exit /b
)
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" horde_mcp_bridge.py --open
    exit /b
)
where uv >nul 2>nul
if %errorlevel%==0 (
    uv run horde_mcp_bridge.py --open
    exit /b
)
where py >nul 2>nul
if %errorlevel%==0 (
    py -3 horde_mcp_bridge.py --open
    exit /b
)
where python >nul 2>nul
if %errorlevel%==0 (
    python horde_mcp_bridge.py --open
    exit /b
)
echo Python 3 is required. Install it from python.org or use uv.
pause
exit /b 1
