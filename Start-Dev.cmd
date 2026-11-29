@echo off
pushd "%~dp0"
node scripts\dev-all.mjs %*
set "devExit=%ERRORLEVEL%"
popd
if not "%devExit%"=="0" pause
exit /b %devExit%
