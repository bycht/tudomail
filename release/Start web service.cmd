@echo off
pushd "%~dp0.."
echo Breeze Mail - http://127.0.0.1:5274/
echo Press Ctrl+C in this window to stop the service.
call npm.cmd start
if errorlevel 1 pause
popd
