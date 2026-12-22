@echo off
setlocal
title CapCut Automation Pro
cd /d "%~dp0..\app"

rem Node.js ki standard install location PATH me add karo (is session ke liye)
set "PATH=%PATH%;C:\Program Files\nodejs\"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo Node.js nahi mila - pehle one-time setup chalaya ja raha hai...
    call "%~dp0setup.bat"
    if errorlevel 1 exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
    echo Dependencies poori nahi hain - pehle one-time setup chalaya ja raha hai...
    call "%~dp0setup.bat"
    if errorlevel 1 exit /b 1
)

echo App start ho raha hai... app ki apni window khulegi.
echo Yeh kali window band karne se app band ho jayega - isse khula rehne dein.
echo.
call npm start
if %errorlevel% neq 0 (
    echo.
    echo ERROR: App start nahi ho paya. Upar ka error message dekhein.
    echo.
    pause
    exit /b 1
)
