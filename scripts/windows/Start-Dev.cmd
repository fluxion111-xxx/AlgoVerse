@echo off
pushd "%~dp0..\.."
if "%~1"=="" (call npm run dev) else (node scripts\dev-all.mjs %*)
set "devExit=%ERRORLEVEL%"
popd
if not "%devExit%"=="0" pause
exit /b %devExit%
