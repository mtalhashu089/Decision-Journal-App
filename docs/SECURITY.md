# Security measures (NFR-01, 02, 03, 19)

| Risk | Protection | Where |
|---|---|---|
| Stolen database / plain passwords | bcrypt hashing (cost 12); password rules (8+ chars, letter + number) | routes/auth.js |
| Session theft | Random 256-bit token; only its SHA-256 hash is stored; HttpOnly + SameSite cookie, Secure over HTTPS; 7-day expiry; deleted on logout | routes/auth.js |
| Seeing other users' data | Every query includes user_id; other users' records answer "not found" (tested) | routes/*.js |
| SQL injection | Parameterised queries only | all routes |
| XSS (script in text) | All user text is HTML-escaped by the html template helper; strict Content-Security-Policy | lib.js, app.js |
| CSRF | Custom X-Requested-With header required for changes + SameSite cookies | app.js |
| Password guessing | Rate limit on login/register; same error for unknown email and wrong password; dummy hash keeps timing similar | app.js, auth.js |
| Bad / huge input | Zod validation, size limits (100 kb body, field max lengths) | logic.js |
| CSV formula injection | Cells starting with = + - @ are neutralised in exports | analysis.js |
| Information leaks in errors | Users see friendly messages; stack traces only in the server log with a reference code; request bodies are never logged | app.js |
| Clickjacking / sniffing | Helmet headers: frame-ancestors none, nosniff, no-referrer | app.js |
| Secrets in the repo | None needed. .env and the database are git-ignored | .gitignore |

**Known limits:** no email-based password reset (no cloud service, by design); if you share the app through a public link the traffic is protected by the tunnel's HTTPS
but the app still runs on your laptop; the SQLite file is not encrypted at rest (use disk encryption such as BitLocker).
