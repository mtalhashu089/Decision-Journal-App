# Decision Journal App

Write down **why** you made a decision. Come back later (six months by default), record **what actually happened**,
and learn from the difference. Built for the Software Engineering course project (PEF26).

* **Frontend:** plain HTML + CSS + JavaScript (no build step). **Charts:** Chart.js
* **Backend:** Node.js + Express. **Database:** SQLite (built into Node.js), a single file on your own computer
* **Cost:** nothing. No paid tools. No internet needed to run it.

## Quick start (5 minutes)

1. Install **Node.js 24.15.0 (recommended for the locked test dependencies)** from https://nodejs.org (accept the defaults). Check it worked: open a terminal and type `node -v`.
2. Open a terminal **inside this project folder** (in VS Code: *Terminal > New Terminal*).
3. Run:
   ```bash
   npm install
   npm run demo
   ```
4. Open **http://localhost:3000** in Chrome, Edge or Firefox.
5. Log in with `demo@example.com` / `Demo@12345` (sample data is already loaded). Press `Ctrl+C` in the terminal to stop.

`npm run demo` loads sample users and decisions and switches on the presentation-only **time-travel tools** (Account page).
For your own real use run `npm start` instead (empty journal, no demo tools).

## Commands

| Command | What it does |
|---|---|
| `npm install` | Downloads the libraries (once) |
| `npm start` | Starts the app on http://localhost:3000 with your own empty database |
| `npm run demo` | Adds demo users + sample decisions, starts in demo mode |
| `npm run seed:perf` | Adds a user with 1,000 decisions to check performance (NFR-18) |
| `npm test` | Runs all automated tests (API + user interface) |

## Configuration (all optional)
Copy `.env.example` to `.env` and edit. `PORT` changes the port. `DB_FILE` changes where the database file lives. No passwords or keys are needed anywhere.

## Where is my data?
In `data/decision-journal.db` on this computer. To back up: stop the app, copy that file (and any `.db-wal` / `.db-shm` beside it). Or use **Account > Download everything**.

## Folder structure
```
public/ ............... the screens (index.html, css/style.css, js/lib.js, js/views.js, js/app.js)
server/
  index.js ............ starts the server       app.js ......... security + routing
  db.js ............... tables (schema)         logic.js ....... dates, status, validation rules
  routes/auth.js ...... register, login, logout, profile
  routes/decisions.js . decisions + new reviews (create/read/update/delete, search)
  routes/reviews.js ... edit / delete a review
  routes/analysis.js .. dashboard, six-month analysis, reports, insights, export
  seed.js, sample.js .. demo data
tests/ ................ api.test.js (backend) + ui.test.js (screens in a virtual browser)
docs/ ................. architecture, UX psychology, security, tools, sharing, test report
```

## Features
All 23 functional requirements of the SRS (registration, login/logout, private data, dashboard, decision CRUD, categories, alternatives/reasoning,
confidence and risk 1-5, review scheduling with a six-month default, status Not Yet Due / Due / Overdue / Completed, outcome recording,
expected-vs-actual, bias prompts, six-month analysis, reports, search/filter, review history, validation, profile) **plus**:

* **Blind Review** hides your original notes until you write what you *remember*, which exposes hindsight bias.
* **Process vs. outcome** grid: judge your thinking separately from luck.
* **Calibration chart**: does high confidence actually match better results?
* **Pre-mortem** question and **mood tag** when deciding.
* **Plain-language insights** from simple rules (no AI, no predictions: both are out of scope in the proposal).
* Quick mode, templates, dark mode, CSV/JSON export, sample data, demo time-travel.

## Sharing the app with another person
See `docs/DEPLOYMENT_AND_SHARING.md`. Short version: your laptop is the server; Tailscale Funnel provides the current public HTTPS link: https://pk-mp14l7at.tail2023f0.ts.net/. The host must be awake and connected.

## Troubleshooting
* *"Port 3000 is already in use"*: close the other program, or use another port (Windows PowerShell: `$env:PORT=3001; npm start`).
* *Error about `node:sqlite` or "Unexpected token"*: your Node.js is too old. Install Node.js 24.15.0 from https://nodejs.org and run `node -v` to check.
* *Forgot a password*: there is no email reset (no cloud). Register a new account, ; do not delete a database containing real user records.

## Security summary
Passwords hashed with bcrypt | random server-side sessions in HttpOnly cookies, ended on logout | every database query limited to the logged-in user |
server-side input validation | parameterised SQL | HTML-escaped output | CSRF header check | security headers (CSP, nosniff, frame protection) |
rate limiting on login | no secrets in the repo. Details: `docs/SECURITY.md`.

## Team
Muhammad Abdullah (F25CSC108), Muhammad Talha (F25CSC089), Issac Shamoon (F25CSC092). BS Computer Science, Semester 3.

## Submission and public hosting
Use `npm ci` for reproducible installation, then `npm start`. The data directory is created automatically. Do not run demo mode on a public host. The team reports successful external registration, login, decision persistence and restart testing. Windows Task Scheduler runs start-server.bat at startup; Tailscale Funnel forwards HTTPS to port 3000. The public URL is not guaranteed to be continuously available. Admin access is optional and configured locally using `npm run make-admin` (see server/make-admin.js). Do not commit live databases or credentials. See docs for the SRS, tools and test evidence.

## Project Access Links

- [Open Live Decision Journal Web App](https://pk-mp14l7at.tail2023f0.ts.net/)
- [View GitHub Repository](https://github.com/mtalhashu089/Decision-Journal-App)
- [View Project Links](PROJECT_LINKS.md)

