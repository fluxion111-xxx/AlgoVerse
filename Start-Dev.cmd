@echo off
call "%~dp0scripts\windows\Start-Dev.cmd" %*
exit /b %ERRORLEVEL%
