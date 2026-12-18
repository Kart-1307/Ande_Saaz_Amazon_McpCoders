$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Andaaz Se..." -ForegroundColor Yellow

$pythonExe = $null
$pythonCandidates = @(
  (Join-Path $env:LOCALAPPDATA "Programs\Python\Python313\python.exe"),
  (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"),
  "python"
)

foreach ($cand in $pythonCandidates) {
  if ($cand -eq "python" -or (Test-Path $cand)) {
    try {
      & $cand -c "import uvicorn, fastapi" 2>$null
      if ($LASTEXITCODE -eq 0) {
        $pythonExe = $cand
        break
      }
    } catch {
      # try next candidate
    }
  }
}

if (-not $pythonExe) {
  Write-Host "ERROR: Could not find Python with uvicorn & fastapi installed. Run: python -m pip install -r backend/auth_api/requirements.txt" -ForegroundColor Red
  exit 1
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root'; & '$pythonExe' -m uvicorn backend.auth_api.app:app --host 127.0.0.1 --port 8001 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend\node_api'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host "All 3 servers launched! Open http://localhost:5173/ in your browser." -ForegroundColor Green
