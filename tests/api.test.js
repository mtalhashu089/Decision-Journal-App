// Automated API tests. Run with:  npm test
// Each test name carries the requirement (FR/NFR) or acceptance criterion (AC) it verifies.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../server/db');
const { createApp } = require('../server/app');
const { addMonths, reviewStatus, today, addDays } = require('../server/logic');

let server, base, db;
before(async () => {
  db = openDb(':memory:');
  server = createApp({ db, demo: true, quiet: true, limits: { auth: 1000, api: 100000 } }).listen(0);
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.close(); db.close(); });

// Tiny HTTP client that remembers the session cookie per "browser".
function client() {
  let cookie = '';
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'DecisionJournal', ...(cookie ? { cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    let data = null; try { data = await res.json(); } catch {}
    return { status: res.status, data };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b), put: (u, b) => call('PUT', u, b), del: (u) => call('DELETE', u), raw: call, cookie: () => cookie };
}
const goodDecision = (o = {}) => ({ title: 'Take the job', description: 'Offer from company X', category: 'Career', decision_date: addDays(today(), -10), selected_option: 'Accept', reasons: 'Growth', expected_outcome: 'Promotion in a year', confidence: 4, risk: 2, ...o });
let n = 0;
async function newUser(name = 'Test User') {
  const c = client(); const email = `u${++n}_${Date.now()}@test.com`;
  const r = await c.post('/api/auth/register', { name, email, password: 'Passw0rd!' });
  assert.equal(r.status, 201); return { c, email };
}

test('FR-01 / AC-01.1 register succeeds and returns a success message', async () => {
  const c = client(); const r = await c.post('/api/auth/register', { name: 'Ali', email: 'ali@test.com', password: 'Passw0rd!' });
  assert.equal(r.status, 201); assert.match(r.data.message, /created/i);
  assert.notEqual(db.prepare('SELECT password_hash FROM users WHERE email=?').get('ali@test.com').password_hash, 'Passw0rd!'); // NFR-01 hashed
});
test('AC-01.2 / AC-01.3 missing fields and invalid email are rejected', async () => {
  const c = client();
  assert.equal((await c.post('/api/auth/register', { name: '', email: 'a@b.com', password: 'Passw0rd!' })).status, 400);
  const bad = await c.post('/api/auth/register', { name: 'X', email: 'not-an-email', password: 'Passw0rd!' });
  assert.equal(bad.status, 400); assert.ok(bad.data.fields.email);
  assert.equal((await c.post('/api/auth/register', { name: 'X', email: 'weak@test.com', password: 'short' })).status, 400);
});
test('AC-01.4 duplicate email is rejected (case-insensitive)', async () => {
  const c = client(); const r = await c.post('/api/auth/register', { name: 'Ali2', email: 'ALI@test.com', password: 'Passw0rd!' });
  assert.equal(r.status, 409); assert.ok(!/created/i.test(r.data.error));
});
test('FR-02 / AC-02.x login: correct, wrong password, unknown email', async () => {
  const c = client();
  assert.equal((await c.post('/api/auth/login', { email: 'ali@test.com', password: 'Passw0rd!' })).status, 200);
  assert.equal((await client().post('/api/auth/login', { email: 'ali@test.com', password: 'wrong' })).status, 401);
  assert.equal((await client().post('/api/auth/login', { email: 'nobody@test.com', password: 'Passw0rd!' })).status, 401);
});
test('NFR-01 protected routes require login', async () => {
  for (const u of ['/api/decisions', '/api/dashboard', '/api/reports', '/api/six-month', '/api/export']) assert.equal((await client().get(u)).status, 401, u);
});
test('FR-03 / AC-03.x logout ends the session', async () => {
  const { c } = await newUser(); assert.equal((await c.get('/api/dashboard')).status, 200);
  const old = (await c.raw('GET', '/api/auth/me')).status; assert.equal(old, 200);
  assert.equal((await c.post('/api/auth/logout')).status, 200);
  assert.equal((await c.get('/api/dashboard')).status, 401);
});
test('NFR-03 CSRF guard blocks state changes without the custom header', async () => {
  const { c } = await newUser(); const r = await c.raw('POST', '/api/decisions', goodDecision(), { 'X-Requested-With': '' });
  assert.equal(r.status, 403);
});
test('FR-06 / AC-06.x create decision, validation, ratings 1-5', async () => {
  const { c } = await newUser();
  const ok = await c.post('/api/decisions', goodDecision()); assert.equal(ok.status, 201);
  assert.equal((await c.post('/api/decisions', goodDecision({ title: '' }))).status, 400);
  assert.equal((await c.post('/api/decisions', goodDecision({ confidence: 6 }))).status, 400);
  assert.equal((await c.post('/api/decisions', goodDecision({ risk: 0 }))).status, 400);
  assert.equal((await c.post('/api/decisions', goodDecision({ decision_date: '2025-02-30' }))).status, 400);
  const list = await c.get('/api/decisions'); assert.equal(list.data.total, 1);
});
test('FR-13 default review date is six months later; earlier date allowed; before-decision rejected', async () => {
  const { c } = await newUser(); const dd = '2026-01-31';
  const a = (await c.post('/api/decisions', goodDecision({ decision_date: dd }))).data.id;
  assert.equal((await c.get('/api/decisions/' + a)).data.decision.review_date, '2026-07-31');
  const early = (await c.post('/api/decisions', goodDecision({ decision_date: dd, review_date: '2026-03-01' }))).data.id;
  assert.equal((await c.get('/api/decisions/' + early)).data.decision.review_date, '2026-03-01');
  assert.equal((await c.post('/api/decisions', goodDecision({ decision_date: dd, review_date: '2026-01-01' }))).status, 400);
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28'); // month-end clamping
});
test('FR-04 / NFR-02 / AC-04.x users cannot see, edit, delete or review each other\'s data', async () => {
  const A = await newUser('A'), B = await newUser('B');
  const id = (await A.c.post('/api/decisions', goodDecision())).data.id;
  assert.equal((await A.c.get('/api/decisions/' + id)).status, 200);
  assert.equal((await B.c.get('/api/decisions/' + id)).status, 404);
  assert.equal((await B.c.put('/api/decisions/' + id, { title: 'hacked' })).status, 404);
  assert.equal((await B.c.del('/api/decisions/' + id)).status, 404);
  assert.equal((await B.c.post(`/api/decisions/${id}/reviews`, { actual_outcome: 'x', match: 'matched', lessons: 'y' })).status, 404);
  assert.equal((await B.c.get('/api/decisions')).data.total, 0);
  assert.equal((await A.c.get('/api/decisions/' + id)).data.decision.title, 'Take the job');   // untouched
});
test('FR-08 edit keeps original date unless sent; partial update does not wipe other fields', async () => {
  const { c } = await newUser(); const dd = addDays(today(), -5);
  const id = (await c.post('/api/decisions', goodDecision({ decision_date: dd, alternatives: 'Stay' }))).data.id;
  assert.equal((await c.put('/api/decisions/' + id, { title: 'New title' })).status, 200);
  const d = (await c.get('/api/decisions/' + id)).data.decision;
  assert.equal(d.title, 'New title'); assert.equal(d.decision_date, dd); assert.equal(d.alternatives, 'Stay'); assert.equal(d.reasons, 'Growth');
  assert.equal((await c.put('/api/decisions/' + id, { title: '' })).status, 400);
});
test('FR-14 status calculation', () => {
  const t = '2026-06-10';
  assert.equal(reviewStatus('2026-07-01', 0, t), 'Not Yet Due'); assert.equal(reviewStatus(t, 0, t), 'Due');
  assert.equal(reviewStatus('2026-06-01', 0, t), 'Overdue'); assert.equal(reviewStatus('2026-06-01', 1, t), 'Completed');
});
test('FR-15/16/21 record review, status becomes Completed, history kept, original untouched', async () => {
  const { c } = await newUser(); const id = (await c.post('/api/decisions', goodDecision({ decision_date: addDays(today(), -200) }))).data.id;
  assert.equal((await c.get('/api/decisions/' + id)).data.decision.status, 'Overdue');
  assert.equal((await c.post(`/api/decisions/${id}/reviews`, { actual_outcome: '', match: 'matched', lessons: 'x' })).status, 400);
  assert.equal((await c.post(`/api/decisions/${id}/reviews`, { actual_outcome: 'Got it', match: 'maybe', lessons: 'x' })).status, 400);
  const r = await c.post(`/api/decisions/${id}/reviews`, { actual_outcome: 'Promoted', match: 'partial', lessons: 'Ask earlier', process_rating: 4, recalled_reasoning: 'I think money',
    reflections: [{ prompt_key: 'hindsight', answer: 'Not obvious' }] });
  assert.equal(r.status, 201);
  const d = (await c.get('/api/decisions/' + id)).data.decision;
  assert.equal(d.status, 'Completed'); assert.equal(d.expected_outcome, 'Promotion in a year');
  assert.equal(d.reviews.length, 1); assert.equal(d.reviews[0].reflections[0].prompt_key, 'hindsight');
  assert.equal((await c.put('/api/reviews/' + d.reviews[0].id, { lessons: 'Edited' })).status, 200);
  const d2 = (await c.get('/api/decisions/' + id)).data.decision;
  assert.equal(d2.reviews[0].lessons, 'Edited'); assert.equal(d2.reasons, 'Growth');
  assert.equal((await c.post(`/api/decisions/${id}/reviews`, { review_date: addDays(today(), 3), actual_outcome: 'x', match: 'matched', lessons: 'y' })).status, 400); // future
});
test('FR-09 delete removes decision and its reviews; dashboard updates (FR-05)', async () => {
  const { c } = await newUser(); const id = (await c.post('/api/decisions', goodDecision())).data.id;
  await c.post(`/api/decisions/${id}/reviews`, { actual_outcome: 'x', match: 'matched', lessons: 'y' });
  assert.equal((await c.get('/api/dashboard')).data.completed, 1);
  assert.equal((await c.del('/api/decisions/' + id)).status, 200);
  const dash = (await c.get('/api/dashboard')).data; assert.equal(dash.total, 0); assert.equal(dash.completed, 0);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM reviews WHERE decision_id=?').get(id).c, 0);
});
test('FR-20 search and filters', async () => {
  const { c } = await newUser();
  await c.post('/api/decisions', goodDecision({ title: 'Buy a laptop', category: 'Finance' }));
  await c.post('/api/decisions', goodDecision({ title: 'Learn guitar', category: 'Personal' }));
  assert.equal((await c.get('/api/decisions?q=LAPTOP')).data.total, 1);
  assert.equal((await c.get('/api/decisions?category=Personal')).data.total, 1);
  assert.equal((await c.get('/api/decisions?status=Not%20Yet%20Due')).data.total, 2);
  assert.equal((await c.get('/api/decisions?outcome=none')).data.total, 2);
  assert.equal((await c.get('/api/decisions?q=zzz')).data.total, 0);
});
test('FR-18 six-month analysis separates missing from recorded, never invents outcomes', async () => {
  const { c } = await newUser();
  const a = (await c.post('/api/decisions', goodDecision({ title: 'Old one', decision_date: addDays(today(), -250) }))).data.id;
  await c.post('/api/decisions', goodDecision({ title: 'Old reviewed', decision_date: addDays(today(), -250) }));
  await c.post('/api/decisions', goodDecision({ title: 'New', decision_date: addDays(today(), -5) }));
  const b = (await c.get('/api/decisions?q=Old%20reviewed')).data.decisions[0].id;
  await c.post(`/api/decisions/${b}/reviews`, { actual_outcome: 'ok', match: 'matched', lessons: 'l' });
  const s = (await c.get('/api/six-month')).data;
  assert.equal(s.needs_review.length, 1); assert.equal(s.needs_review[0].id, a); assert.equal(s.needs_review[0].outcome_recorded, false);
  assert.equal(s.analyzed.length, 1); assert.equal(s.upcoming.length, 1);
});
test('FR-19 reports + insights are produced from data', async () => {
  const { c } = await newUser();
  for (let i = 0; i < 8; i++) { const id = (await c.post('/api/decisions', goodDecision({ title: 'D' + i, confidence: i < 4 ? 5 : 2, decision_date: addDays(today(), -200) }))).data.id;
    await c.post(`/api/decisions/${id}/reviews`, { actual_outcome: 'x', match: i < 4 ? 'not_matched' : 'matched', lessons: 'l', process_rating: 3 }); }
  const r = (await c.get('/api/reports')).data;
  assert.equal(r.reviewed, 8); assert.equal(r.outcomes.matched, 4);
  assert.ok(r.insights.some((x) => x.type === 'calibration')); assert.match(r.note, /do not prove/);
});
test('NFR-20 prompts carry a non-diagnostic disclaimer', async () => {
  const { c } = await newUser(); const r = (await c.get('/api/prompts')).data;
  assert.match(r.disclaimer, /not a psychological/); assert.ok(r.prompts.length >= 6);
});
test('FR-23 profile update; email change needs password', async () => {
  const { c, email } = await newUser();
  assert.equal((await c.put('/api/auth/profile', { name: 'New Name', email })).status, 200);
  assert.equal((await c.put('/api/auth/profile', { name: 'New Name', email: 'changed@test.com' })).status, 400);
  assert.equal((await c.put('/api/auth/profile', { name: 'New Name', email: 'changed@test.com', current_password: 'Passw0rd!' })).status, 200);
  assert.equal((await c.get('/api/auth/me')).data.user.email, 'changed@test.com');
});
test('Security: XSS text is stored as text, CSV export neutralises formulas, JSON export has no password hash', async () => {
  const { c } = await newUser();
  await c.post('/api/decisions', goodDecision({ title: '=HYPERLINK("http://evil")' }));
  assert.equal((await fetch(base + '/api/export?format=csv')).status, 401);              // not logged in => no export
  const csv = await (await fetch(base + '/api/export?format=csv', { headers: { cookie: c.cookie() } })).text();
  assert.ok(csv.includes(`"'=HYPERLINK`) && !csv.includes(',"=HYPERLINK'));               // formula neutralised
  const j = JSON.stringify((await c.get('/api/export')).data); assert.ok(!j.includes('password_hash'));
});
test('NFR-12 malformed JSON and unknown API paths return clean errors', async () => {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'DecisionJournal' }, body: '{bad' });
  assert.equal(r.status, 400); assert.equal((await client().get('/api/nope')).status, 401);   // not logged in: nothing revealed
  const { c } = await newUser(); assert.equal((await c.get('/api/nope')).status, 404);
  assert.equal((await client().get('/api/health')).data.status, 'ok');
});
test('Sample data can be loaded once and removed; demo date shift changes statuses', async () => {
  const { c } = await newUser();
  assert.equal((await c.post('/api/sample')).status, 201); assert.equal((await c.post('/api/sample')).status, 409);
  const d = (await c.get('/api/dashboard')).data; assert.ok(d.total >= 15 && d.completed >= 10 && d.due_now >= 1);
  const before = d.pending; await c.post('/api/demo/shift', { days: 400 });
  assert.ok((await c.get('/api/dashboard')).data.due_now > d.due_now); await c.post('/api/demo/shift', { days: 0, reset: true });
  assert.equal((await c.get('/api/dashboard')).data.pending, before);
  assert.equal((await c.del('/api/sample')).status, 200); assert.equal((await c.get('/api/dashboard')).data.total, 0);
});
test('NFR-04/06/18 performance with 1,000 decisions (dashboard < 3 s, analysis < 5 s)', async () => {
  const { c } = await newUser(); const uid = db.prepare('SELECT id FROM users ORDER BY id DESC LIMIT 1').get().id;
  const ins = db.prepare('INSERT INTO decisions (user_id,title,description,category,decision_date,selected_option,reasons,expected_outcome,confidence,risk,review_date) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  db.transaction(() => { for (let i = 0; i < 1000; i++) ins.run(uid, 'P' + i, 'd', 'Career', addDays(today(), -(i % 400)), 'o', 'r', 'e', 1 + (i % 5), 1 + (i % 5), addMonths(addDays(today(), -(i % 400)), 6)); })();
  let t = Date.now(); const dash = (await c.get('/api/dashboard')).data; const t1 = Date.now() - t;
  t = Date.now(); await c.get('/api/six-month'); await c.get('/api/reports'); const t2 = Date.now() - t;
  assert.equal(dash.total, 1000); assert.ok(t1 < 3000, `dashboard ${t1}ms`); assert.ok(t2 < 5000, `analysis ${t2}ms`);
  console.log(`   (dashboard ${t1} ms, analysis+reports ${t2} ms)`);
});
test('confidence 0-100%, risk bands, rejected reasons, timeframe and review biases are saved and reported', async () => {
  const { c } = await newUser();
  assert.equal((await c.post('/api/decisions', goodDecision({ confidence: null, confidence_pct: 101 }))).status, 400);
  const id = (await c.post('/api/decisions', goodDecision({ confidence: null, confidence_pct: 80, risk: 5, rejected_reasons: 'Too far', timeframe: '6 months', decision_date: addDays(today(), -200) }))).data.id;
  let d = (await c.get('/api/decisions/' + id)).data.decision;
  assert.equal(d.confidence_pct, 80); assert.equal(d.confidence, 4); assert.equal(d.rejected_reasons, 'Too far'); assert.equal(d.timeframe, '6 months');
  assert.equal((await c.post(`/api/decisions/${id}/reviews`, { actual_outcome: 'x', match: 'matched', lessons: 'y', biases: ['not_a_bias'] })).status, 400);
  assert.equal((await c.post(`/api/decisions/${id}/reviews`, { actual_outcome: 'x', match: 'matched', lessons: 'y', wrong_assumptions: 'Costs', biases: ['optimism', 'optimism', 'anchoring'] })).status, 201);
  d = (await c.get('/api/decisions/' + id)).data.decision;
  assert.equal(d.reviews[0].biases, 'optimism,anchoring'); assert.equal(d.reviews[0].wrong_assumptions, 'Costs');
  const r = (await c.get('/api/reports')).data;
  assert.deepEqual(r.bias_patterns.map((b) => b.key).sort(), ['anchoring', 'optimism']); assert.equal(r.risk_distribution.high, 1);
  assert.equal(r.calibration_pct.find((x) => x.label === '61-80%').n, 1);
  assert.equal((await c.put('/api/decisions/' + id, { confidence_pct: 20 })).status, 200);
  assert.equal((await c.get('/api/decisions/' + id)).data.decision.confidence, 2);
});
test('admin portal: only admins, no decision text exposed, can disable / sign out / delete other users', async () => {
  const a = await newUser('Admin'); const u = await newUser('Normal');
  const aEmail = (await a.c.get('/api/auth/me')).data.user.email, uMe = (await u.c.get('/api/auth/me')).data.user;
  assert.equal((await a.c.get('/api/admin/stats')).status, 403, 'normal users are blocked');
  db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(aEmail);
  assert.equal((await a.c.get('/api/auth/me')).data.user.role, 'admin');
  await u.c.post('/api/decisions', goodDecision({ reasons: 'SECRET-REASON' }));
  const stats = await a.c.get('/api/admin/stats'); assert.equal(stats.status, 200); assert.ok(stats.data.users >= 2);
  const list = await a.c.get('/api/admin/users?q=' + encodeURIComponent(uMe.email)); assert.equal(list.data.users.length, 1); assert.equal(list.data.users[0].decisions, 1);
  assert.ok(!JSON.stringify(list.data).includes('SECRET-REASON') && !JSON.stringify(stats.data).includes('SECRET-REASON'), 'no decision text');
  assert.ok(!('password_hash' in list.data.users[0]));
  const me = (await a.c.get('/api/auth/me')).data.user;
  assert.equal((await a.c.raw('PATCH', '/api/admin/users/' + me.id, { role: 'user' })).status, 400, 'cannot demote yourself');
  assert.equal((await a.c.raw('PATCH', '/api/admin/users/' + uMe.id, { disabled: true })).status, 200);
  assert.equal((await u.c.get('/api/auth/me')).status, 401, 'disabled user signed out');
  assert.equal((await client().post('/api/auth/login', { email: uMe.email, password: 'Passw0rd!' })).status, 403);
  assert.equal((await a.c.raw('DELETE', '/api/admin/users/' + uMe.id)).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM decisions WHERE user_id = ?').get(uMe.id).n, 0, 'their data is deleted too');
});
test('live notifications: SSE stream sends due reviews and pushes again after a change', async () => {
  const { c } = await newUser('Live');
  const ctrl = new AbortController();
  const res = await fetch(base + '/api/notifications/stream', { headers: { cookie: c.cookie() }, signal: ctrl.signal });
  assert.equal(res.status, 200); assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
  const nextEvent = async () => { for (;;) { const i = buf.indexOf('event: reviews'); const j = i >= 0 ? buf.indexOf('\n\n', i) : -1; if (j >= 0) { const ev = buf.slice(i, j); buf = buf.slice(j + 2); return JSON.parse(ev.split('data: ')[1]); } const { value } = await reader.read(); buf += dec.decode(value); } };
  assert.equal((await nextEvent()).count, 0);
  await c.post('/api/decisions', goodDecision({ title: 'Overdue one', decision_date: addDays(today(), -200), review_date: addDays(today(), -5) }));
  const ev = await nextEvent(); assert.equal(ev.count, 1); assert.equal(ev.items[0].status, 'Overdue'); assert.equal(ev.items[0].title, 'Overdue one');
  ctrl.abort();
  assert.equal((await client().raw('GET', '/api/notifications/stream')).status, 401);
});
