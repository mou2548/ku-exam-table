# KU Exam Table

A website that turns Kasetsart University's exam schedule PDFs into a personal schedule. A student logs in with their Nontri account, and the site shows the date, time and room of every course they are enrolled in, flags clashes, and exports a calendar file (.ics).

Independent student project. It is not affiliated with or endorsed by Kasetsart University, and every date should be checked again with the instructor.

## Why it is not just a table

The registrar publishes the schedule as PDFs, and the Thai text layer in them comes out scrambled. So the parser reads only the digits (course IDs, sections, student ID ranges, times) and never matches on Thai names. Course names come from MyKU after login.

A few things that make the data awkward, and how the code handles them:

- One course can be split by section, by student ID range, or both. Rows are matched on course ID, curriculum year suffix, section and ID range together.
- The registrar re-uploads revised PDFs under new filenames. The SHA-256 of each file decides whether it is new, and the site keeps every published version.
- Each parsed document goes through checks before it is published. A bad row is flagged and never matched. A bad document is quarantined and the previous version stays live.
- Dates in the PDFs are in the Buddhist Era.

## Features

- Exam schedule with a calendar of exam weeks, a day-by-day list, clash warnings and a version dropdown per publisher (registrar, Engineering, Business Administration).
- Class schedule from MyKU.
- Students can add their own exam dates for courses that have none listed. These are saved on the server under an anonymous code, so they follow the student across devices, and can be deleted at any time.
- Thai and English.
- A fetch worker that polls the registrar page, ingests new PDFs and can report to a Discord webhook.

## Privacy

The Nontri password is used once for the login request and held only in memory. It is never written to the database, logs, cookies or browser storage. The only student data stored on the server is the exams a student adds themselves, keyed by an HMAC of the student ID, so it cannot be traced back to a student without the server's secret.

## Stack

- Backend: Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic, pdfplumber, httpx, PostgreSQL
- Frontend: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, react-i18next
- Tests: pytest, Vitest

## Layout

```
backend/
  app/api/        routes
  app/core/       matching and .ics export
  app/db/         models
  app/ingest/     PDF fetching, parsers, checks, worker
  app/myku/       MyKU client
  migrations/     Alembic
  tests/          unit tests, with real exam PDFs as fixtures
frontend/
  src/            pages, components, API client, locales
design/           the visual mockup
ansible/          server setup: users, SSH, firewall, Docker
deploy/           production compose override: GHCR images and Cloudflare Tunnel
```

## Running it

### With Docker

You need Docker. Compose starts PostgreSQL, runs the migrations, then starts the API and the fetch worker.

```
cp .env.example .env
cp env/api.env.example env/api.env
cp env/worker.env.example env/worker.env
```

Set `DB_PASSWORD` in `.env`, and avoid `@ : / ? # %` in it because it ends up inside the database URL. In `env/api.env` set `TOKEN_SECRET` and `OWNER_PEPPER` (`openssl rand -hex 32` makes a good value). Losing the pepper orphans every saved exam. Login stays off until you set `LOGIN_ENABLED=true` and the MyKU keys.

```
docker compose up --build
```

The API is at http://127.0.0.1:8000 and the docs are at `/api/docs`. The worker fills the database from the registrar's PDFs within a minute or two. Each service only gets its own env file, so the worker never sees the API's secrets. `docker compose down` stops everything and keeps the data, `docker compose down -v` also deletes the database.

The frontend is not part of the compose file yet, run it as shown below.

### Without Docker

You need Python 3.12, [uv](https://docs.astral.sh/uv/), Node and your own PostgreSQL. Set `DATABASE_URL` in `env/api.env` and `env/worker.env` to point at it.

Backend:

```
cd backend
uv sync --extra dev
uv run --env-file ../env/api.env alembic upgrade head
uv run uvicorn app.main:app --reload --env-file ../env/api.env
```

The API is at http://localhost:8000 and the docs are at `/api/docs`.

To load an exam PDF by hand:

```
uv run --env-file ../env/api.env python -m app.ingest.cli --file path/to/schedule.pdf --publisher registrar --term 2569/2 --exam-type final
```

To run the fetch worker:

```
uv run --env-file ../env/worker.env python -m app.ingest.worker
```

Frontend:

```
cd frontend
npm install
npm run dev
```

Vite serves the site at http://localhost:5173 and proxies `/api` to the backend. To try the interface without a backend, run `VITE_DEMO=1 npm run dev` and open `http://localhost:5173/?autologin`. It uses invented sample data.

## Tests

```
cd backend && uv run python -m pytest && uv run ruff check .
cd frontend && npm run typecheck && npm run lint && npm test
```

The fixtures in `backend/tests/fixtures` are public exam schedule PDFs from the registrar at https://registrar.ku.ac.th/exam.

## Docker image

`backend/Dockerfile` builds one image that runs either the API or the worker. The default command starts the API on port 8000, and `python -m app.ingest.worker` starts the worker. Compose builds it once and uses it for `migrate`, `api` and `worker`.

## Server setup

`ansible/` prepares an Ubuntu or Debian host for the stack. It upgrades packages and turns on automatic security updates, creates a `deploy` user, turns off SSH password and root login, allows SSH only from the local network and Tailscale, and installs Docker and Tailscale from their own repositories.

Hosts in `ansible/inventory/hosts.yml` are SSH aliases, so addresses and login users live in `~/.ssh/config`. The deploy user's public key is read from `~/.ssh/ku_deploy.pub`.

```
cd ansible
ansible all -m ansible.builtin.ping
ansible-playbook site.yml --limit lab --check --diff
ansible-playbook site.yml --limit lab
```

## Deploying

Production runs the images CI publishes to GHCR, and a Cloudflare Tunnel brings traffic in, so the server opens no ports. `deploy/compose.prod.yml` swaps the local builds for the GHCR images and adds `cloudflared`, which forwards to `web:80`. Nginx takes the visitor's address from the `CF-Connecting-IP` header the tunnel passes along.

The server needs only the two compose files and the env files:

```
docker-compose.yml
deploy/compose.prod.yml
.env                    DB_PASSWORD, and COMPOSE_FILE=docker-compose.yml:deploy/compose.prod.yml
env/api.env
env/worker.env
env/cloudflared.env     TUNNEL_TOKEN from the Cloudflare dashboard
```

The images are private, so log in once with a GitHub token that has only `read:packages`, then pull and start:

```
docker login ghcr.io -u <github user>
docker compose pull
docker compose up -d --no-build
```

To roll back, set `TAG=sha-<short commit>` in `.env` and run the same pull and up. CI tags every image with its commit.

After the images are published, the `deploy` job in CI does the pull and up by itself. The server has no public SSH, so the job joins the tailnet with the Tailscale GitHub Action (workload identity, tag `tag:ci`, no stored Tailscale secret), then connects as the deploy user. It needs these in the `production` environment:

| Name | Kind | Value |
|---|---|---|
| `TS_OAUTH_CLIENT_ID`, `TS_AUDIENCE` | secret | from the Tailscale trust credential |
| `DEPLOY_SSH_KEY` | secret | the deploy user's private key |
| `DEPLOY_HOST` | variable | the server's Tailscale IP |
| `DEPLOY_HOST_KEY` | variable | the server's SSH host key, for example `ssh-ed25519 AAAA...` |

## License

MIT, see `LICENSE`. The Sarabun font files in `design/assets/fonts` are under the SIL Open Font License, see `design/assets/fonts/OFL.txt`.
