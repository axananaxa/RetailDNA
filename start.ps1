# RETAIL DNA — one-click local start (Windows PowerShell)
#   powershell -ExecutionPolicy Bypass -File .\start.ps1            # setup if needed, run backend + frontend dev server
#   powershell -ExecutionPolicy Bypass -File .\start.ps1 -Rebuild   # also re-run the ML pipeline
param([switch]$Rebuild)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
$py = Join-Path $root ".venv\Scripts\python.exe"

if (-not (Test-Path $py)) {
    Write-Host "Creating Python venv..."
    py -3 -m venv .venv
    & $py -m pip install --no-cache-dir -r requirements.txt
}
if ($Rebuild -or -not (Test-Path (Join-Path $root "artifacts\pairs.parquet"))) {
    Write-Host "Running ML pipeline (about 5 minutes)..."
    & $py run_pipeline.py
}
if (-not (Test-Path (Join-Path $root "frontend\node_modules"))) {
    Push-Location frontend; npm.cmd install; Pop-Location
}
Write-Host "Starting API on http://127.0.0.1:8000 ..."
Start-Process -FilePath $py -ArgumentList "-m","uvicorn","backend.app.main:app","--host","127.0.0.1","--port","8000" -WorkingDirectory $root
Write-Host "Starting web app on http://127.0.0.1:5173 ..."
Start-Process -FilePath "npm.cmd" -ArgumentList "run","dev" -WorkingDirectory (Join-Path $root "frontend")
Start-Sleep -Seconds 4
Start-Process "http://127.0.0.1:5173"
