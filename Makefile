# ═══════════════════════════════════════════════════════
#  VoiceGuard — Developer Makefile
#  Usage: make <target>
# ═══════════════════════════════════════════════════════

.PHONY: help setup up down logs shell-backend shell-db \
        migrate migrate-new test test-backend test-cov lint \
        train-cnn train-svm evaluate \
        build push deploy clean

# ── Config ────────────────────────────────────────────────────
BACKEND_CONTAINER = vd_backend
WORKER_CONTAINER  = vd_worker
DB_CONTAINER      = vd_postgres
COMPOSE           = docker compose
COMPOSE_PROD      = docker compose -f docker-compose.prod.yml

# ── Help ──────────────────────────────────────────────────────
help:
	@echo ""
	@echo "  VoiceGuard — available targets"
	@echo ""
	@echo "  Dev environment"
	@echo "    make setup          Copy .env.example → .env and install deps"
	@echo "    make up             Start all containers (dev)"
	@echo "    make down           Stop all containers"
	@echo "    make logs           Tail all container logs"
	@echo "    make shell-backend  Open bash in backend container"
	@echo "    make shell-db       Open psql in postgres container"
	@echo ""
	@echo "  Database"
	@echo "    make migrate        Run Alembic migrations"
	@echo "    make migrate-new m=<message>  Create new migration"
	@echo "    make db-reset       Drop and recreate database"
	@echo ""
	@echo "  Testing"
	@echo "    make test           Run all backend tests"
	@echo "    make test-cov       Run tests with HTML coverage report"
	@echo "    make lint           Run ruff linter"
	@echo ""
	@echo "  ML Training"
	@echo "    make train-cnn      Train CNN model"
	@echo "    make train-svm      Train SVM model"
	@echo "    make train-all      Train both models sequentially"
	@echo "    make evaluate       Evaluate models on test set"
	@echo ""
	@echo "  Production"
	@echo "    make build          Build Docker images"
	@echo "    make push           Push images to registry"
	@echo "    make deploy         Deploy to production server"
	@echo "    make clean          Remove containers and volumes"
	@echo ""

# ── Dev environment ───────────────────────────────────────────
setup:
	@cp -n .env.example .env || true
	@echo "✓ .env file ready — edit it with your values"
	@cd frontend && npm install
	@echo "✓ Frontend dependencies installed"
	@cd backend && pip install -r requirements.txt --quiet
	@echo "✓ Backend dependencies installed"
	@echo ""
	@echo "Next: make up"

up:
	$(COMPOSE) up -d
	@echo ""
	@echo "  Services running:"
	@echo "    Frontend  → http://localhost:5173"
	@echo "    Backend   → http://localhost:8000"
	@echo "    API docs  → http://localhost:8000/docs"
	@echo "    Flower    → http://localhost:5555"
	@echo "    MinIO     → http://localhost:9001"

down:
	$(COMPOSE) down

restart:
	$(COMPOSE) restart backend worker

logs:
	$(COMPOSE) logs -f --tail=100

logs-backend:
	$(COMPOSE) logs -f backend

logs-worker:
	$(COMPOSE) logs -f worker

shell-backend:
	$(COMPOSE) exec $(BACKEND_CONTAINER) bash

shell-db:
	$(COMPOSE) exec $(DB_CONTAINER) psql -U vduser voicedetector

# ── Database ──────────────────────────────────────────────────
migrate:
	$(COMPOSE) exec $(BACKEND_CONTAINER) alembic upgrade head
	@echo "✓ Migrations applied"

migrate-new:
	$(COMPOSE) exec $(BACKEND_CONTAINER) alembic revision --autogenerate -m "$(m)"
	@echo "✓ Migration created — review before committing"

migrate-down:
	$(COMPOSE) exec $(BACKEND_CONTAINER) alembic downgrade -1

migrate-history:
	$(COMPOSE) exec $(BACKEND_CONTAINER) alembic history

db-reset:
	@echo "⚠ This will delete ALL data. Press Ctrl+C to cancel..."
	@sleep 5
	$(COMPOSE) exec $(DB_CONTAINER) psql -U vduser -c "DROP DATABASE IF EXISTS voicedetector;"
	$(COMPOSE) exec $(DB_CONTAINER) psql -U vduser -c "CREATE DATABASE voicedetector;"
	$(MAKE) migrate
	@echo "✓ Database reset complete"

# ── Testing ───────────────────────────────────────────────────
test:
	cd backend && pytest tests/ -v -x

test-cov:
	cd backend && pytest tests/ -v \
		--cov=app \
		--cov-report=term-missing \
		--cov-report=html:coverage_html \
		--cov-fail-under=70
	@echo "✓ Coverage report: backend/coverage_html/index.html"

test-watch:
	cd backend && ptw tests/ -- -v

lint:
	cd backend && ruff check app/ tests/
	cd frontend && npx eslint src/ --ext ts,tsx

format:
	cd backend && ruff format app/ tests/
	cd frontend && npx prettier --write src/

# ── ML Training ───────────────────────────────────────────────
# Run training OUTSIDE Docker (needs GPU optionally)
# Ensure: cd ml_training && python -m pip install -r ../backend/requirements.txt

DATA_DIR    ?= ./ml_training/data
WEIGHTS_DIR ?= ./backend/ml_weights

preprocess:
	cd ml_training && python preprocess.py --data_dir $(DATA_DIR) --out_dir $(DATA_DIR)_processed
	@echo "✓ Preprocessing complete"

train-cnn:
	cd ml_training && python train_cnn.py \
		--data_dir $(DATA_DIR) \
		--out_dir $(WEIGHTS_DIR) \
		--epochs 50 \
		--batch_size 32
	@echo "✓ CNN model saved to $(WEIGHTS_DIR)/cnn_v1.pt"

train-svm:
	cd ml_training && python train_svm.py \
		--data_dir $(DATA_DIR) \
		--out_dir $(WEIGHTS_DIR) \
		--cv 5
	@echo "✓ SVM model saved to $(WEIGHTS_DIR)/svm_v1.pkl"

train-all: train-cnn train-svm
	@echo "✓ Both models trained"

evaluate:
	cd ml_training && python evaluate.py \
		--data_dir $(DATA_DIR)/test \
		--weights_dir $(WEIGHTS_DIR) \
		--out_dir ./ml_training/reports
	@echo "✓ Evaluation report: ml_training/reports/evaluation_report.md"

# ── Production ────────────────────────────────────────────────
build:
	docker build -t voiceguard-backend:latest ./backend
	docker build -t voiceguard-frontend:latest ./frontend
	@echo "✓ Images built"

push:
	docker push $(DOCKER_REGISTRY)/voiceguard-backend:latest
	docker push $(DOCKER_REGISTRY)/voiceguard-frontend:latest

deploy:
	$(COMPOSE_PROD) pull
	$(COMPOSE_PROD) run --rm backend alembic upgrade head
	$(COMPOSE_PROD) up -d
	@echo "✓ Deployed to production"

ssl-init:
	@echo "Obtaining SSL certificate for $(DOMAIN)..."
	docker compose -f docker-compose.prod.yml run --rm certbot certonly \
		--webroot --webroot-path=/var/www/certbot \
		--email $(EMAIL) \
		--agree-tos --no-eff-email \
		-d $(DOMAIN) -d www.$(DOMAIN)

# ── Cleanup ───────────────────────────────────────────────────
clean:
	$(COMPOSE) down -v --remove-orphans
	docker system prune -f
	@echo "✓ Cleaned up containers and volumes"

clean-images:
	docker rmi voiceguard-backend voiceguard-frontend 2>/dev/null || true
