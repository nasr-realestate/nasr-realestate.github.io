@echo off
REM Bootstrapped Gradle wrapper for Windows.
REM Downloads Gradle 8.7 once, then runs it.
setlocal

set "APP_HOME=%~dp0"
set "CACHE=%USERPROFILE%\.gradle\wrapper\dists\gradle-8.7"
set "DIST=%CACHE%\gradle-8.7"
set "URL=https://services.gradle.org/distributions/gradle-8.7-bin.zip"

if exist "%DIST%\bin\gradle.bat" goto run

echo Downloading Gradle 8.7 - first run only...
if not exist "%CACHE%" mkdir "%CACHE%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -Uri '%URL%' -OutFile '%CACHE%\gradle.zip' } catch { Write-Host $_.Exception.Message; exit 1 }"
if errorlevel 1 goto fail
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Path '%CACHE%\gradle.zip' -DestinationPath '%CACHE%' -Force"
if errorlevel 1 goto fail
del "%CACHE%\gradle.zip"

:run
"%DIST%\bin\gradle.bat" %*
goto end

:fail
echo.
echo Download failed. Check internet, proxy, or firewall.
exit /b 1

:end
endlocal
