.DEFAULT_GOAL := help
.PHONY: help test test-api test-web lint lint-api lint-web lint-docker lint-actions lint-ansible build up down logs clean

IMAGE := ku-exam-table-app

help: ## show this list
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "%-12s%s\n", $$1, $$2}'

test: test-api test-web ## run every test

test-api:
	cd backend/ && uv run --extra dev python -m pytest

test-web:
	cd frontend/ && npm run typecheck && npm test

lint: lint-api lint-web lint-docker lint-actions lint-ansible ## run every linter

lint-api:
	cd backend/ && uv run --extra dev ruff check .

lint-web:
	cd frontend/ && npm run lint

lint-docker:
	cd backend/ && hadolint Dockerfile
	cd frontend/ && hadolint Dockerfile

lint-actions:
	actionlint

lint-ansible:
	cd ansible/ && ansible-lint

build: ## build the app image
	docker build -t $(IMAGE) backend/

up: ## start the stack in the background
	docker compose up -d --build

down: ## stop the stack, keep the data
	docker compose down

logs: ## follow the API logs
	docker compose logs -f api

clean: ## remove build output
	rm -rf backend/.pytest_cache backend/.ruff_cache backend/.coverage frontend/dist


