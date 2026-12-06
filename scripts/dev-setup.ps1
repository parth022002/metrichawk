$ErrorActionPreference = "Stop"

Write-Host "[1/5] Starting local PostgreSQL..."
docker compose -f infra/docker-compose.yml up -d postgres

Write-Host "[2/5] Creating Python virtual environment if missing..."
if (-not (Test-Path "python/.venv")) { python -m venv python/.venv }
& "python/.venv/Scripts/Activate.ps1"

Write-Host "[3/5] Installing Python project..."
python -m pip install --upgrade pip
pip install -e "python/.[dev]"

Write-Host "[4/5] Copy .env templates if missing..."
if (-not (Test-Path "python/.env")) { Copy-Item "python/.env.example" "python/.env" }
if (-not (Test-Path "apps/web/.env.local")) { Copy-Item "apps/web/.env.example" "apps/web/.env.local" }

Write-Host "[5/5] Installing JavaScript workspaces..."
npm install
Write-Host "Set INGESTION_KEY_PEPPER in python/.env, then run: cd python; alembic upgrade head; python -m metrichawk.seed_demo"
