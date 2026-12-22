@echo off
:: Batch script to clear stuck Windows print queue and restart Spooler
:: Run as Administrator

echo ===================================================
echo   Reoti Handloom - Print Queue Reset Utility
echo ===================================================
echo.

net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [ERROR] Please right-click this file and select "Run as administrator".
    echo.
    pause
    exit /b 1
)

echo 1. Stopping Windows Print Spooler service...
net stop spooler
echo.

echo 2. Deleting stuck print files from Spool directory...
del /Q /F /S "%systemroot%\System32\Spool\Printers\*.*" >nul 2>&1
echo    Done.
echo.

echo 3. Restarting Windows Print Spooler service...
net start spooler
echo.

echo ===================================================
echo   Print queue cleared successfully!
echo   You can now reprint your bills.
echo ===================================================
echo.
pause
