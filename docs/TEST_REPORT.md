# Testing report

Team laptop, 2 December 2026. Command: `npm test`. Latest run: 34 tests, 34 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo; duration 18,037.3099 ms. Dashboard 31 ms and analysis/reports 66 ms with 1,000 decisions. Previous run also passed 34/34 (18,898.4938 ms). Evidence: [terminal screenshot](screenshots/tools/tests.png).

Team-reported manual checks: public access, registration, login, decision persistence and automatic startup after restart. These results are supplied by the team, not independently rerun in the preparation environment.

## Automated test coverage

| Area | Requirement / criterion | Test file | Result |
|---|---|---|---|
| Registration, validation, duplicate email | FR-01, AC-01.1 to 01.4 | api.test.js | Pass |
| Login (right / wrong password / unknown email) | FR-02, AC-02.x | api.test.js | Pass |
| Logout ends session | FR-03, AC-03.x | api.test.js | Pass |
| Login required for every private route | NFR-01 | api.test.js | Pass |
| CSRF header guard | NFR-03 | api.test.js | Pass |
| Create decision, 1-5 ratings, date checks | FR-06, AC-06.x | api.test.js | Pass |
| Six-month default, earlier date, month-end rule | FR-13 | api.test.js | Pass |
| Users cannot read, edit, delete or review others' data | FR-04, NFR-02 | api.test.js | Pass |
| Edit keeps original date and other fields | FR-08 | api.test.js | Pass |
| Status: Not Yet Due / Due / Overdue / Completed | FR-14 | api.test.js | Pass |
| Review recorded, history kept, original untouched | FR-15, FR-16, FR-21 | api.test.js | Pass |
| Delete decision removes reviews, dashboard updates | FR-09, FR-05 | api.test.js | Pass |
| Search and filters | FR-20 | api.test.js | Pass |
| Six-month analysis never invents outcomes | FR-18 | api.test.js | Pass |
| Reports and insights | FR-19 | api.test.js | Pass |
| Non-diagnostic disclaimer on prompts | NFR-20 | api.test.js | Pass |
| Profile update, password needed for email change | FR-23 | api.test.js | Pass |
| CSV formula injection, no password hash in export | Security | api.test.js | Pass |
| Clean errors for bad JSON / unknown paths | NFR-12 | api.test.js | Pass |
| Sample data and demo time travel | Extra | api.test.js | Pass |
| 1,000 decisions: dashboard < 3 s, analysis < 5 s | NFR-04, 06, 18 | api.test.js | Pass (31 ms dashboard; 66 ms analysis and reports) |
| Login screen, registration, validation messages | FR-01, FR-02 | ui.test.js | Pass |
| Every screen renders without errors | NFR-07 | ui.test.js | Pass |
| Search / filter / empty state on screen | FR-20 | ui.test.js | Pass |
| Wizard validation and save; script text stays inert (XSS) | FR-06, NFR-01 | ui.test.js | Pass |
| Blind review hides original, saves, status Completed | FR-15, FR-21 | ui.test.js | Pass |
| Delete with confirmation | FR-09 | ui.test.js | Pass |
| Demo time travel, logout | Extra | ui.test.js | Pass |

Additional passing tests: extended decision fields and review biases; admin authorization and user management; SSE notifications; sample data UI.

## Not covered by automated tests (do these by hand before the demo)
* Visual look in a real browser (colours, spacing, dark mode, 360 px phone width), because automated tests run in a virtual browser without rendering.
* Chart drawing (Chart.js is replaced by a stub in tests).
* Firefox and Edge check (NFR-13). Keyboard-only walk-through and a Lighthouse accessibility run in Chrome DevTools.
