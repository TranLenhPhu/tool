@echo off
setlocal
title CapCut Automation Pro - Publish (Developer Only)
cd /d "%~dp0.."

echo ============================================================
echo   Publish - naya release banao (sirf developer ke liye)
echo ============================================================
echo.
set "VER="
set /p VER=Naya version number likho (jaise 1.1):
if "%VER%"=="" (
    echo Version number zaroori hai.
    pause
    exit /b 1
)
set "NOTE="
set /p NOTE=Is release me kya naya hai (ek line):
if "%NOTE%"=="" set "NOTE=Minor updates"

rem Purani version file hatao, nayi banao
del /q "version *.txt" >nul 2>nul
> "version %VER%.txt" echo %NOTE%

rem Changelog me entry add karo
(
    echo.
    echo ## v%VER% - %date%
    echo - %NOTE%
) >> CHANGELOG.md

rem Share zip rebuild (node_modules / .git / dist ke bina)
if not exist "dist" mkdir dist
del /q "dist\capcut-automation-pro.zip" >nul 2>nul
set "STAGE=%TEMP%\capcut-share-stage"
if exist "%STAGE%" rd /s /q "%STAGE%"
robocopy . "%STAGE%" /E /XD node_modules .git dist /XF .DS_Store >nul
if %errorlevel% geq 8 (
    echo ERROR: Share zip ke liye files copy nahi ho payi.
    pause
    exit /b 1
)
powershell -NoProfile -Command "Compress-Archive -Path '%STAGE%\*' -DestinationPath 'dist\capcut-automation-pro.zip' -Force"
if %errorlevel% neq 0 (
    echo ERROR: Share zip nahi ban payi.
    pause
    exit /b 1
)
rd /s /q "%STAGE%"
echo Share zip ban gayi: dist\capcut-automation-pro.zip

rem Git commit + push
git add -A
git commit -m "release: v%VER% - %NOTE%"
git push origin master
if %errorlevel% neq 0 (
    echo ERROR: git push fail ho gaya. Internet / GitHub login check karein.
    pause
    exit /b 1
)

rem GitHub release me zip replace (gh CLI installed ho to)
where gh >nul 2>nul
if %errorlevel%==0 (
    gh release delete v%VER% --yes >nul 2>nul
    gh release create v%VER% "dist\capcut-automation-pro.zip" --title "v%VER%" --notes "%NOTE%"
) else (
    echo.
    echo NOTE: gh CLI installed nahi hai - GitHub par release manually banakar
    echo dist\capcut-automation-pro.zip upload kar dein.
)

echo.
echo Done! Version %VER% publish ho gaya.
pause
