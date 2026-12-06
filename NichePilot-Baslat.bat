@echo off
chcp 65001 >nul
rem Windows: çift tıkla. İlk seferde gerekli paketleri kurar, uygulamayı başlatır ve tarayıcıyı açar.
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. Indirme sayfasi aciliyor; kurduktan sonra bu dosyaya tekrar cift tikla.
  start "" "https://nodejs.org/en/download"
  pause
  exit /b 1
)

if not exist node_modules (
  echo Ilk kurulum yapiliyor ^(1-2 dakika surebilir^)...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Kurulum basarisiz.
    pause
    exit /b 1
  )
)

echo NichePilot baslatiliyor: http://localhost:3000
echo Kapatmak icin bu pencereyi kapat.
start "" cmd /c "timeout /t 8 /nobreak >nul && start http://localhost:3000"
call npx next dev -p 3000
pause
