$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

Write-Host "Odim CRM ishga tushirilmoqda..." -ForegroundColor Cyan

# Free stale listeners if already running
foreach ($port in @(8000, 3001, 5173)) {
  Get-NetTCPConnection -LocalPort $port -State Listen | ForEach-Object {
    Stop-Process -Id $_.OwningProcess -Force
  }
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; python -m uvicorn server_py.main:app --host 127.0.0.1 --port 8000" -WindowStyle Minimized
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; node server/server.js" -WindowStyle Minimized
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev" -WindowStyle Minimized

$tunnelLog = Join-Path $env:TEMP "odim_friends_tunnel.log"
if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force }

Start-Process cmd -ArgumentList "/c npx --yes cloudflared tunnel --protocol http2 --url http://127.0.0.1:5173 > `"$tunnelLog`" 2>&1" -WindowStyle Minimized

$friendsUrl = $null
for ($i = 0; $i -lt 25; $i++) {
  if (Test-Path $tunnelLog) {
    $txt = Get-Content $tunnelLog -Raw
    if ($txt -match 'https://[a-z0-9-]+\.trycloudflare\.com') {
      $friendsUrl = $Matches[0]
      break
    }
  }
  Start-Sleep -Seconds 1
}

Clear-Host
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "  ODIM CRM MUVAFFAQIYATLI ISHGA TUSHDI!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  1. SIZ UCHUN (Lokal):        http://localhost:5173/" -ForegroundColor White
if ($friendsUrl) {
  Write-Host "  2. DO'STLAR UCHUN (Internet): $friendsUrl" -ForegroundColor Yellow
  Write-Host "     Ro'yxatdan o'tish:         $friendsUrl/register" -ForegroundColor Yellow
} else {
  Write-Host "  2. DO'STLAR UCHUN havola hali yaratilmoqda. Log: $tunnelLog" -ForegroundColor Yellow
}
Write-Host ""
Write-Host "  Serverlar alohida oynalarda ishlayapti va uzilib qolmaydi." -ForegroundColor Gray
Write-Host "  Bu oynani yopishingiz mumkin (serverlar ishlayveradi)." -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Green
Pause
