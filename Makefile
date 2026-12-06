.PHONY: db-up py-install migrate seed api worker web test-py test-sdk typecheck

db-up:
	docker compose -f infra/docker-compose.yml up -d postgres

py-install:
	cd python && python -m pip install -e ".[dev]"

migrate:
	cd python && alembic upgrade head

seed:
	cd python && python -m metrichawk.seed_demo

api:
	cd python && uvicorn metrichawk.api.main:app --reload --host 127.0.0.1 --port 8000

worker:
	cd python && python -m metrichawk.worker.main

web:
	npm run dev:web

test-py:
	cd python && pytest

test-sdk:
	npm run test:sdk

typecheck:
	npm run typecheck:web && npm run typecheck:sdk
