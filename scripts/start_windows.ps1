<#
  NIDAA - one-command local start on Windows (PowerShell 5.1+). Run from the repository root:

      powershell -ExecutionPolicy Bypass -File scripts\start_windows.ps1            # full system
      powershell -ExecutionPolicy Bypass -File scripts\start_windows.ps1 -NoVision  # skip CLIP (GPS-only location)

  What it does (each step is skipped when already done):
    1. creates .venv with Python 3.12 and installs backend + M01 runtime (+ torch/transformers for M05)
    2. builds the visitor app (frontend/dist) and the operations dashboard (frontend/dist/operations)
    3. creates a random staff token in %LOCALAPPDATA%\NIDAA\secrets\staff.txt (never in the repo)
    4. starts the API on http://127.0.0.1:8000 with real providers (USE_FIXTURES=false)

  The OpenAI key is read server-side from OPENAI_API_KEY or a .env file next to the repo (git-ignored).
  Without a key the language engine reports "unavailable" and requests fail with 503 - nothing is faked.
#>
param([switch]$NoVision, [int]$Port = 8000)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path "$root\backend\main.py")) { throw "Run this from the NIDAA repository root." }

$py = "$root\.venv\Scripts\python.exe"
if (-not (Test-Path $py)) {
  Write-Host "[1/4] Creating .venv (Python 3.12)"
  py -3.12 -m venv .venv
}
& $py -m pip install -q --disable-pip-version-check -r backend\requirements.txt -r ai\nlp\requirements-runtime.txt
if (-not $NoVision) {
  & $py -c "import torch, transformers" 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[1/4] Installing PyTorch (CPU) + transformers for visual landmark recognition"
    & $py -m pip install -q --disable-pip-version-check torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu
    & $py -m pip install -q --disable-pip-version-check transformers==4.57.6
  }
}

if (-not (Test-Path "$root\frontend\dist\index.html")) {
  Write-Host "[2/4] Building the visitor app"
  Push-Location frontend; npm ci --ignore-scripts --no-fund --no-audit; npm run build; Pop-Location
}
if (-not (Test-Path "$root\frontend\dist\operations\index.html")) {
  Write-Host "[2/4] Building the operations dashboard"
  Push-Location frontend\src\operations; npm ci --ignore-scripts --no-fund --no-audit; npm run build:backend; Pop-Location
}

$home_ = Join-Path $env:LOCALAPPDATA "NIDAA"
$secret = Join-Path $home_ "secrets\staff.txt"
if (-not (Test-Path $secret)) {
  New-Item -ItemType Directory -Force (Split-Path $secret) | Out-Null
  $bytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  [IO.File]::WriteAllText($secret, ([Convert]::ToBase64String($bytes) -replace '[+/=]', ''))
  Write-Host "[3/4] Staff token created in $secret (open the file to sign in to the dashboard)"
}

Remove-Item env:STAFF_TOKEN -ErrorAction SilentlyContinue
$env:STAFF_TOKEN_FILE = $secret
$env:USE_FIXTURES = "false"
$env:NIDAA_MODE = "local"
$env:DB_PATH = Join-Path $home_ "nidaa.db"
$env:PORT = "$Port"
$env:HF_HUB_DISABLE_XET = "1"
# OpenAI speech-to-text latency varies (5-29 s measured for one 5 s clip); give voice requests room.
if (-not $env:NIDAA_ANALYSIS_TIMEOUT_SECONDS) { $env:NIDAA_ANALYSIS_TIMEOUT_SECONDS = "35" }
if ($NoVision) { $env:NIDAA_VISION_PRELOAD = "false" }

Write-Host "[4/4] NIDAA on http://127.0.0.1:$Port"
Write-Host "      Visitor app : http://127.0.0.1:$Port/"
Write-Host "      Dashboard   : http://127.0.0.1:$Port/operations/"
Write-Host "      API docs    : http://127.0.0.1:$Port/docs"
Write-Host "      First start downloads the CLIP model (~1.7 GB) once; /api/v1/health shows vision=loaded when ready."
& $py -m backend.serve
