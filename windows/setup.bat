@echo off
setlocal
title CapCut Automation Pro - Setup
cd /d "%~dp0..\app"

echo ============================================================
echo   CapCut Automation Pro - One Time Setup
echo ============================================================
echo.

rem Node.js ki standard install location PATH me add karo (is session ke liye)
set "PATH=%PATH%;C:\Program Files\nodejs\"

where node >nul 2>nul
if %errorlevel%==0 goto node_ok

echo Node.js installed nahi hai. winget se install kiya ja raha hai...
echo.
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if %errorlevel% neq 0 (
    echo.
    echo ERROR: winget se Node.js install nahi ho paya.
    echo Manually install karein: https://nodejs.org/  ^(LTS version^)
    echo Phir setup.bat dobara chalayen.
    echo.
    pause
    exit /b 1
)

set "PATH=%PATH%;C:\Program Files\nodejs\"
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo.
    echo Node.js install ho gaya, lekin is window me PATH abhi refresh nahi hua.
    echo Yeh window band karke setup.bat dobara chalayen.
    echo.
    pause
    exit /b 1
)

:node_ok
for /f "delims=" %%v in ('node -v') do echo Node.js %%v mil gaya.
echo.
echo Dependencies install ho rahi hain ^(npm install^)... thoda time lagega.
echo.
call npm install --no-audit --no-fund
if %errorlevel% neq 0 (
    echo.
    echo ERROR: npm install fail ho gaya. Internet connection check karke dobara try karein.
    echo.
    pause
    exit /b 1
)

rem Agar project folder Mac se copy hua ho to Electron ka Windows binary
rem missing hota hai - check karke re-download karo.
if not exist "node_modules\electron\dist\electron.exe" (
    echo Electron ka Windows binary download ho raha hai...
    if exist "node_modules\electron\dist" rd /s /q "node_modules\electron\dist"
    node "node_modules\electron\install.js"
    if not exist "node_modules\electron\dist\electron.exe" (
        echo.
        echo ERROR: Electron download nahi ho paya. Internet check karke dobara try karein.
        echo.
        pause
        exit /b 1
    )
)

echo.
echo ============================================================
echo   Setup complete! Ab app chalane ke liye start-local.bat chalayen.
echo ============================================================
echo.
pause
exit /b 0
