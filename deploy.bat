@echo off
cd /d "%~dp0"
echo Deploying market-dashboard to Vercel (https://mak-ashy.vercel.app)...
echo.
npx vercel --prod
echo.
pause
