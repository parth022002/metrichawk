#!/usr/bin/env bash
set -euo pipefail

docker compose -f infra/docker-compose.yml up -d postgres
if [[ ! -d python/.venv ]]; then python3 -m venv python/.venv; fi
source python/.venv/bin/activate
python -m pip install --upgrade pip
pip install -e "python/.[dev]"
[[ -f python/.env ]] || cp python/.env.example python/.env
[[ -f apps/web/.env.local ]] || cp apps/web/.env.example apps/web/.env.local
npm install
cat <<'MSG'
Setup complete. Set INGESTION_KEY_PEPPER in python/.env, then run:
  cd python && alembic upgrade head && python -m metrichawk.seed_demo
MSG
