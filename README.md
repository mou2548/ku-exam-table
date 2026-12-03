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
```

## Running it

You need Python 3.12, [uv](https://docs.astral.sh/uv/), Node and PostgreSQL.

```
cp .env.example .env
```

Fill in `.env`. `TOKEN_SECRET` and `OWNER_PEPPER` must be set, and losing the pepper orphans every saved exam.

Backend:

```
cd backend
uv sync --extra dev
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --env-file ../.env
```

The API is at http://localhost:8000 and the docs are at `/api/docs`.

To load an exam PDF by hand:

```
uv run python -m app.ingest.cli --file path/to/schedule.pdf --publisher registrar --term 2569/2 --exam-type final
```

To run the fetch worker:

```
uv run python -m app.ingest.worker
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

## Docker

`backend/Dockerfile` builds one image that runs either the API or the worker. The default command starts the API on port 8000. To run the worker, override the command. The `DATABASE_URL` in `.env` has to be reachable from inside the container, so `localhost` will not work.

```
docker build -t kuexam-backend backend/
docker run --rm --env-file .env -p 8000:8000 kuexam-backend
docker run --rm --env-file .env kuexam-backend python -m app.ingest.worker
```

## License

MIT, see `LICENSE`. The Sarabun font files in `design/assets/fonts` are under the SIL Open Font License, see `design/assets/fonts/OFL.txt`.
