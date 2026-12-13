# KU Exam Table

Kasetsart University publishes its exam schedule as PDFs with thousands of rows. This site reads them and shows each student only their own exams. Log in with your Nontri account and you get the date, time and room for every course you're enrolled in, a warning if two exams overlap, and a calendar file to import.

Live at **[ku-exam-table.patiphat.dev](https://ku-exam-table.patiphat.dev)**. No Nontri account? [Try it with sample data](https://ku-exam-table.patiphat.dev/demo). A student project, not affiliated with Kasetsart University.

<p>
  <img src=".github/assets/desktop.png" alt="Final exam schedule on desktop: a calendar of exam weeks with an overlap flagged, and the day list beside it" width="100%">
</p>
<p>
  <img src=".github/assets/mobile.png" alt="The same schedule on a phone, in Thai" width="49%">
  <img src=".github/assets/mobile-dark.png" alt="The day list on a phone in dark mode, with two overlapping exams" width="49%">
</p>

<sub>Screenshots use the sample data from <code>/demo</code>.</sub>

## Features

- Calendar of exam weeks and a day-by-day list, with overlaps and unclear entries flagged
- Every published version of a PDF, with the latest selected by default
- Your own exams for courses the PDFs don't list, synced across devices
- `.ics` export for Apple Calendar, Outlook and Google Calendar
- Class schedule from MyKU
- Thai and English, light and dark

## The interesting part: parsing the PDFs

The Thai text layer in the registrar's PDFs comes out scrambled, so the parser never reads course names. It works only from digits: course IDs, sections, student ID ranges and times. Course names come from MyKU after login.

The data is messier than it looks:

- One course can be split across rooms by section, by student ID range, or both, and `01355131-63` and `01355131-68` are different courses.
- The registrar re-uploads revised PDFs under new filenames, so a file's SHA-256 decides whether it's new.
- Engineering and Business Administration publish their own PDFs in different layouts, each with its own parser.
- Dates are in the Buddhist Era.

Every parsed document is checked before it goes live. A bad row is flagged, and students in that course are told to check with the instructor. If a whole document looks wrong, such as too many flagged rows or a sudden drop in row count, it's quarantined and the previous version stays up. A worker polls the registrar page every few hours and posts new versions and problems to Discord.

The parser tests run against real exam PDFs in `backend/tests/fixtures`.

## Privacy

The Nontri password is used once to log in to MyKU and is never stored or logged. There's a test that checks it never reaches a log line. The only student data on the server is the exams a student adds themselves, keyed by an HMAC of the student ID, so the database alone can't tie them to a student.

## How it's built

| | |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy, Alembic, PostgreSQL, pdfplumber |
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query, react-i18next |
| Infra | Docker Compose, Nginx, Cloudflare Tunnel, Ansible, GitHub Actions, Tailscale |

```mermaid
flowchart LR
  student([Student]) --> cf[Cloudflare Tunnel]
  cf --> nginx[Nginx<br/>static site, rate limits]
  nginx --> api[FastAPI]
  api --> db[(PostgreSQL)]
  api --> myku[MyKU]
  worker[Fetch worker] --> registrar[Registrar PDFs]
  worker --> db
```

It runs on a home server: a Proxmox VM set up by the Ansible playbook in `ansible/`. The tunnel means no ports are open at home. On every push to `main`, CI runs the tests and linters, builds the images to GHCR, then joins a Tailscale network and restarts the stack on the server.

## Running it

With Docker:

```
cp .env.example .env
cp env/api.env.example env/api.env
cp env/worker.env.example env/worker.env
docker compose up --build
```

Set `DB_PASSWORD` in `.env`, and `TOKEN_SECRET` and `OWNER_PEPPER` in `env/api.env` (`openssl rand -hex 32`). The site is at http://localhost:8080, and the worker fills the database from the registrar within a minute or two. Login stays off until you set `LOGIN_ENABLED=true` and the MyKU keys.

To try the interface without a backend or a KU account:

```
cd frontend
npm install
VITE_DEMO=1 npm run dev
```

Then open http://localhost:5173/?autologin.

## Tests

```
make test
make lint
```

`make help` lists the other targets.

## Layout

```
backend/    API, MyKU client, PDF parsers and checks, fetch worker, migrations
frontend/   React app and the Nginx config baked into its image
deploy/     production compose override
ansible/    server setup
design/     the original mockup
```

## License

MIT. The Sarabun font in `design/assets/fonts` is under the SIL Open Font License.
