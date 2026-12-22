@echo off
setlocal
rem Script khud ko TEMP me copy karke wahan se chalta hai - taaki update ke
rem dauran yeh file overwrite hone par script beech me kharab na ho.
if /i not "%~nx0"=="capcut-update-runner.bat" (
    copy /y "%~f0" "%TEMP%\capcut-update-runner.bat" >nul
    "%TEMP%\capcut-update-runner.bat" "%~dp0.."
    exit /b
)

title CapCut Automation Pro - Update
set "ROOT=%~f1"
cd /d "%ROOT%"

set "REPO=soubickdas-lab/capcut-automation-pro"
set "BRANCH=master"
set "TMP=%TEMP%\capcut-automation-update"

echo ============================================================
echo   CapCut Automation Pro - Update
echo ============================================================
echo.
echo GitHub se latest version download ho raha hai...

if exist "%TMP%" rd /s /q "%TMP%"
mkdir "%TMP%"

curl -L --fail -o "%TMP%\update.zip" "https://codeload.github.com/%REPO%/zip/refs/heads/%BRANCH%"
if %errorlevel% neq 0 (
    echo.
    echo ERROR: Download fail ho gaya. Internet connection check karein.
    echo.
    pause
    exit /b 1
)

tar -xf "%TMP%\update.zip" -C "%TMP%"
if %errorlevel% neq 0 (
    echo ERROR: Zip extract nahi ho paya.
    pause
    exit /b 1
)

rem Purani version file delete karo
del /q "version *.txt" >nul 2>nul

rem Nayi files copy karo (node_modules aur .git ko chhod kar)
robocopy "%TMP%\capcut-automation-pro-%BRANCH%" "%ROOT%" /E /XD node_modules .git >nul
if %errorlevel% geq 8 (
    echo ERROR: Files copy nahi ho payi.
    pause
    exit /b 1
)

rd /s /q "%TMP%"

rem Dependencies update karo (agar package.json badla ho)
set "PATH=%PATH%;C:\Program Files\nodejs\"
cd /d "%ROOT%\app"
call npm install --no-audit --no-fund >nul 2>nul
cd /d "%ROOT%"

echo.
if exist "version *.txt" (
    for %%f in ("version *.txt") do echo   Update complete! Ab aap "%%~nf" par ho.
) else (
    echo   Update complete!
)
echo.
pause
