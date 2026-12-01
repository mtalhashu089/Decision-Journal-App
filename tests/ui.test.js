// UI smoke test: runs the real front-end code in a virtual browser (jsdom) against a real test server.
// It clicks through registration, sample data, every page, the decision wizard, the blind review and an XSS attempt.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { openDb } = require('../server/db');
const { createApp } = require('../server/app');

let server, db, dom, W, D;
const until = async (fn, label, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = fn(); if (v) return v; } catch {} await new Promise((r) => setTimeout(r, 15)); } throw new Error('Timed out waiting for: ' + label + '\nPage text: ' + D.body.textContent.replace(/\s+/g, ' ').slice(0, 400)); };
const main = () => D.querySelector('#main');
const text = () => D.body.textContent.replace(/\s+/g, ' ');
const nav = async (hash, expect) => { W.location.hash = hash; await until(() => text().includes(expect), `page ${hash} to show "${expect}"`); assert.ok(!/Something went wrong/.test(text()), `${hash} shows an error`); };
const click = (sel) => D.querySelector(sel).dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true }));
const setv = (form, name, v) => { const el = form.elements[name]; el.value = v; el.dispatchEvent(new W.Event('input', { bubbles: true })); el.dispatchEvent(new W.Event('change', { bubbles: true })); };
const submit = (form) => form.dispatchEvent(new W.Event('submit', { bubbles: true, cancelable: true }));

before(async () => {
  db = openDb(':memory:'); server = createApp({ db, demo: true, quiet: true, limits: { auth: 1000, api: 100000 } }).listen(0);
  const base = `http://localhost:${server.address().port}`;
  dom = new JSDOM('<!doctype html><html><body><div id="root"></div><div id="toasts"></div></body></html>', { url: base + '/', pretendToBeVisual: true });
  W = dom.window; D = W.document; let cookie = '';
  Object.assign(globalThis, { window: W, document: D, localStorage: W.localStorage, history: W.history, FormData: W.FormData, Event: W.Event, CustomEvent: W.CustomEvent, getComputedStyle: W.getComputedStyle.bind(W),
    matchMedia: () => ({ matches: false }), scrollTo: () => {} });
  Object.defineProperty(globalThis, 'location', { value: W.location, configurable: true });
  W.Element.prototype.scrollIntoView = () => {}; W.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; W.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new W.Event('close')); };
  globalThis.Chart = class { static defaults = { color: '', font: {}, borderColor: '' }; destroy() {} };
  const realFetch = fetch;
  globalThis.fetch = async (url, opt = {}) => { const r = await realFetch(base + url, { ...opt, headers: { ...opt.headers, ...(cookie ? { cookie } : {}) } }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r; };
  await import('../public/js/app.js');
});
after(() => { server.close(); db.close(); W.close(); });

test('login screen shows first, then registration works and lands on an empty dashboard', async () => {
  await until(() => D.querySelector('#authform'), 'login form'); assert.match(text(), /Welcome back/);
  await nav('#/register', 'Create your account'); const f = D.querySelector('#authform');
  setv(f, 'name', 'Ayesha Khan'); setv(f, 'email', 'bad'); setv(f, 'password', 'Passw0rd1'); submit(f);
  await until(() => D.querySelector('.formerr'), 'validation error'); assert.match(D.querySelector('.formerr').textContent, /valid email/i);
  setv(f, 'email', 'ayesha@test.com'); submit(f);
  await until(() => D.querySelector('#main h1')?.textContent.startsWith('Good'), 'dashboard'); assert.match(text(), /Record your first decision/);
});
test('sample data loads from the dashboard and stats appear', async () => {
  click('#addsample'); await until(() => text().includes('Needs your attention'), 'populated dashboard');
  assert.match(text(), /Decisions recorded/); assert.match(text(), /Reviews due now/); assert.match(text(), /sample data/i);
});
test('every page renders without errors', async () => {
  await nav('#/decisions', 'My decisions'); await until(() => D.querySelectorAll('#results .item').length > 10, 'list rows');
  await nav('#/decisions/1', 'Review plan'); assert.ok(D.querySelector('.sealed'), 'sealed original record');
  await nav('#/decisions/1/edit', 'Edit decision'); await nav('#/analysis', 'Ready for review'); await nav('#/reports', 'What your data suggests');
  assert.ok(D.querySelectorAll('.insight').length >= 1, 'insights shown'); await nav('#/account', 'Download everything'); await nav('#/nothing-here', 'Page not found');
});
test('search and filters work and show an empty state', async () => {
  await nav('#/decisions', 'My decisions'); const f = D.querySelector('#flt'); setv(f, 'q', 'laptop'); await until(() => D.querySelectorAll('#results .item').length === 1, 'one result');
  setv(f, 'q', 'zzzzz'); await until(() => text().includes('No decisions match these filters'), 'empty state'); click('#clr2'); await until(() => D.querySelectorAll('#results .item').length > 10, 'cleared');
});
test('wizard: validation per step, then saves a new decision (XSS text stays inert)', async () => {
  await nav('#/decisions/new', 'Record a decision'); const f = D.querySelector('#df');
  click('#next'); await until(() => D.querySelector('.formerr'), 'step 1 validation');
  setv(f, 'title', '<img src=x onerror="window.hacked=1">'); setv(f, 'category', 'Career'); setv(f, 'description', 'Test situation'); click('#next');
  await until(() => D.querySelector('[data-step="1"].on'), 'step 2'); setv(f, 'selected_option', 'Option A'); setv(f, 'reasons', 'Because'); click('#next');
  await until(() => D.querySelector('[data-step="2"].on'), 'step 3'); setv(f, 'expected_outcome', 'It works'); setv(f, 'confidence_pct', '80'); D.querySelector('input[name="risk"][value="3"]').checked = true; click('#next');
  await until(() => D.querySelector('[data-step="3"].on'), 'step 4 bias reflection'); click('#next');
  await until(() => D.querySelector('[data-step="4"].on'), 'step 5'); assert.ok(f.elements.review_date.value, 'default review date filled'); assert.match(D.querySelector('#summary').textContent, /80% confident/); submit(f);
  await until(() => D.querySelector('.sealed'), 'detail page after save'); assert.ok(text().includes('<img src=x'), 'title shown as text');
  assert.equal(D.querySelectorAll('main img, #main img').length, 0); assert.equal(W.hacked, undefined);
});
test('blind review: hides original first, then saves review and status becomes Completed', async () => {
  const id = location.hash.match(/decisions\/(\d+)/)[1]; await nav(`#/decisions/${id}/review`, 'Before you look back');
  assert.ok(!D.querySelector('.sealed'), 'original notes hidden at first'); D.querySelector('#recall').value = 'I thought it was about money'; click('#go');
  await until(() => D.querySelector('#rf'), 'review form'); assert.ok(D.querySelector('.sealed')); const f = D.querySelector('#rf');
  submit(f); await until(() => D.querySelector('.formerr'), 'review validation');
  setv(f, 'actual_outcome', 'It mostly worked'); setv(f, 'lessons', 'Plan earlier'); D.querySelector('input[name="match"][value="partial"]').checked = true; submit(f);
  await until(() => text().includes('What you expected') && text().includes('It mostly worked'), 'review shown on detail'); assert.match(text(), /Completed/); assert.match(text(), /Why you remembered deciding/);
});
test('delete asks for confirmation, then removes the decision', async () => {
  const id = location.hash.match(/decisions\/(\d+)/)[1]; click('#del'); await until(() => D.querySelector('dialog[open]'), 'confirm dialog');
  D.querySelector('dialog button[value="yes"]').dispatchEvent(new W.MouseEvent('click', { bubbles: true })); await until(() => location.hash === '#/decisions', 'redirect to list');
  await nav(`#/decisions/${id}`, 'We could not find that');
});
test('demo time travel makes more reviews due; logout returns to login', async () => {
  await nav('#/', 'Reviews due now'); const before = Number([...D.querySelectorAll('.stat')].find((s) => /due now/.test(s.textContent)).querySelector('b').textContent);
  await nav('#/account', 'Demo tools'); click('[data-shift="183"]'); await until(() => /Pretending today/.test(text()) || D.querySelector('.toast'), 'shift toast');
  await nav('#/', 'Reviews due now'); const after = Number([...D.querySelectorAll('.stat')].find((s) => /due now/.test(s.textContent)).querySelector('b').textContent); assert.ok(after > before, `${after} > ${before}`);
  click('#logout'); await until(() => D.querySelector('#authform'), 'login screen after logout'); await nav('#/decisions', 'Welcome back');
});
