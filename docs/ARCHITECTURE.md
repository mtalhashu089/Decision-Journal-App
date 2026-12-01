# Architecture

```
Browser (HTML/CSS/JS single-page app)  --JSON over HTTP-->  Express server  -->  SQLite file (data/decision-journal.db)
 public/js/views.js (screens)                 routes/auth | decisions | reviews | analysis
 public/js/lib.js   (safe templates, API)     logic.js (dates, status, validation)  db.js (schema)
```

Modules match NFR-16: authentication, decision management, review management and analysis are separate files.

## Database (ER diagram)
```mermaid
erDiagram
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ DECISIONS : owns
  DECISIONS ||--o{ REVIEWS : "reviewed by"
  DECISIONS ||--o{ REFLECTIONS : has
  REVIEWS ||--o{ REFLECTIONS : has
  USERS { int id PK  text name  text email UK  text password_hash }
  DECISIONS { int id PK  int user_id FK  text title  text category  date decision_date  text reasons  text expected_outcome  int confidence  int risk  date review_date }
  REVIEWS { int id PK  int decision_id FK  date review_date  text actual_outcome  text match  text lessons  int process_rating }
  REFLECTIONS { int id PK  int decision_id FK  int review_id FK  text stage  text prompt_key  text answer }
```
Deleting a decision deletes its reviews and reflections (FR-09) through `ON DELETE CASCADE`.

## Key design decisions
* **Review status is calculated, never stored** (FR-14): from the review date, today's date and whether a review exists. It cannot drift out of date.
* **Six-month date = decision date + 6 calendar months**, clamped to month end (31 Aug + 6 months = 28 Feb).
* **Original reasoning is separate from reviews** (FR-21). Editing a review never touches the decision.
* **No outcome is ever guessed** (FR-18). Missing outcomes show as "not recorded yet".
* **Insights are plain rules** (e.g. match rate of confidence 4-5 vs 1-3, needing at least 3 reviewed decisions per group), never AI predictions (out of scope per proposal 5.3.2).
* **Why SQLite**: one file, zero installation (it is built into Node.js, so nothing to compile), ACID transactions, WAL mode for safe writes. Fits "all data stays on the local machine".

## Main flow
```mermaid
sequenceDiagram
  actor U as User
  U->>App: Fill decision wizard
  App->>Server: POST /api/decisions (validated by Zod)
  Server->>DB: INSERT (user_id from session)
  Server-->>App: 201 saved
  Note over U,DB: six months later
  U->>App: Record outcome (Blind Review)
  App->>Server: POST /api/decisions/:id/reviews
  Server->>DB: INSERT review
  Server-->>App: status becomes Completed
```
