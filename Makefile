SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help setup frontend-deps db-up db-down db-reset backend frontend dev build test clean stack-up stack-down ai

help: ## Show available commands
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-10s %s\n", $$1, $$2}'

setup: ## Install frontend dependencies and restore backend packages
	cd Frontend && npm install
	cd Backend && dotnet restore LearnSpace.sln

frontend-deps: ## Install frontend dependencies when package-lock changed (e.g. after git pull)
	@if [ ! -f Frontend/node_modules/.package-lock.json ] || [ Frontend/package-lock.json -nt Frontend/node_modules/.package-lock.json ]; then \
		echo "Frontend dependencies changed — running npm install..."; \
		cd Frontend && npm install; \
	fi

db-up: ## Start PostgreSQL (localhost:5433)
	cd Backend && docker compose up -d

db-down: ## Stop PostgreSQL
	cd Backend && docker compose down

db-reset: ## Delete the local development database volume and start fresh
	cd Backend && docker compose down -v
	cd Backend && docker compose up -d

backend: db-up ## Start PostgreSQL and run the API on http://localhost:5080
	cd Backend/LearnSpace.Api && dotnet run

frontend: frontend-deps ## Run the React app on http://localhost:5173
	cd Frontend && npm run dev

dev: db-up frontend-deps ## Start PostgreSQL, API, AI service, and frontend (Ctrl+C stops all)
	@trap 'kill 0' INT TERM EXIT; \
	(cd Backend/LearnSpace.Api && dotnet run) & \
	(cd Frontend && npm run dev) & \
	(cd ai_services && LECTURES_DIR=../Backend/LearnSpace.Api/storage FAKE_TRANSCRIBE=$${FAKE_TRANSCRIBE:-true} uvicorn app:app --port 8000) & \
	wait

build: frontend-deps ## Build backend and frontend
	cd Backend && dotnet build LearnSpace.sln -v:minimal
	cd Frontend && npm run build

test: build ## Build everything (API E2E is run separately against a fresh DB)

clean: ## Remove frontend build output
	rm -rf Frontend/dist

stack-up: ## Full Docker stack: web + API + AI transcription + PostgreSQL (needs .env)
	docker compose up -d --build

stack-down: ## Stop the full Docker stack
	docker compose down

ai: ## Run AI transcription service locally (FAKE_TRANSCRIBE=true for no-Gemini mode)
	cd ai_services && LECTURES_DIR=../Backend/LearnSpace.Api/storage uvicorn app:app --port 8000
