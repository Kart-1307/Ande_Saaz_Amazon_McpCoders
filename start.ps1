$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Andaaz Se..." -ForegroundColor Yellow

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; python -m uvicorn backend.auth_api.app:app --host 127.0.0.1 --port 8001 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend\node_api'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host "All 3 servers launched! Open http://localhost:5173/ in your browser." -ForegroundColor Green
