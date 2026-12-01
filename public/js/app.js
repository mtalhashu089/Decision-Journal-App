// App shell: theme, session check, sidebar + top navigation, router.
import { html, $, $$, api, toast, icon, fdate } from './lib.js';
import * as V from './views.js';

const NAV = [['#/', 'Overview', 'home'], ['#/decisions', 'My Decisions', 'list'], ['#/decisions/new', 'New Decision', 'plus', 'hide-sm'], ['#/reviews', 'Reviews', 'clock'],
  ['#/reports', 'Analytics', 'chart'], ['#/analysis', 'Reports', 'file', 'hide-sm'], ['#/account', 'Settings', 'settings', 'hide-sm']];
const ADMIN_NAV = [['#/admin', 'Overview', 'home'], ['#/admin/users', 'Users', 'users'], ['#/admin/activity', 'Activity', 'chart']];
const root = $('#root');
const theme = { get: () => localStorage.getItem('dj_theme'), set(t) { try { localStorage.setItem('dj_theme', t); } catch {} document.documentElement.dataset.theme = t; } };
try { if (theme.get()) document.documentElement.dataset.theme = theme.get(); } catch {}
const initials = (n = '') => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
const dark = () => (document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches));

let mode = null;
function shell(m) {
  mode = m; const adm = m === 'admin'; disconnectLive();
  root.innerHTML = html`<div class="shell ${adm ? 'is-admin' : ''}"><aside class="side" id="side"><button class="iconbtn drawer-x" id="closenav" aria-label="Close menu">${icon('x')}</button><a class="brand" href="${adm ? '#/admin' : '#/'}"><span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>Decision Journal${adm ? html`<span class="admtag">Admin</span>` : ''}</a>
    <div class="eyebrow navlabel">${adm ? 'Administration' : 'Workspace'}</div>
    <nav class="nav" aria-label="Main">${adm ? ADMIN_NAV.map(([h, l, i]) => html`<a href="${h}" data-nav="${h}">${icon(i)}<span>${l}</span></a>`) : NAV.map(([h, l, i, cls]) => html`<a href="${h}" data-nav="${h}" class="${cls || ''}">${icon(i)}<span>${l}</span>${h === '#/reviews' ? html`<span class="count" id="navcount" hidden></span>` : ''}</a>`)}${adm ? html`<a href="#/" class="backlink">${icon('arrow')}<span>My journal</span></a>` : ''}</nav><div class="grow"></div>
    <div id="adminnav"></div>
    <div class="profile"><span class="avatar" id="av1"></span><div class="who"><b id="meName"></b><span id="meMail"></span></div></div>
    <div class="me" id="me"></div><button class="btn drawer-out" id="logout">${icon('logout')}Log out</button></aside>
    <div class="scrim" id="scrim"></div><div class="content"><header class="topnav"><button class="iconbtn burger" id="opennav" aria-label="Open menu" aria-controls="side" aria-expanded="false">${icon('menu')}</button><nav class="crumbs" id="crumbs" aria-label="Breadcrumb"></nav><div class="spacer"></div>
      <form class="search" id="gsearch" role="search">${icon('search')}<input type="search" name="q" placeholder="${adm ? 'Search users' : 'Search decisions'}" aria-label="${adm ? 'Search users' : 'Search decisions'}"><kbd>/</kbd></form>
      ${adm ? '' : html`<div class="menuwrap"><button class="iconbtn" id="bell" aria-label="Notifications" aria-haspopup="true" aria-expanded="false">${icon('bell')}<span class="pip" id="pip" hidden></span></button><div class="menu" id="bellmenu" role="menu"></div></div>`}
      <button class="iconbtn" id="theme" aria-label="Switch light or dark theme">${icon('moon')}</button>
      <div class="menuwrap"><button class="userbtn" id="userbtn" aria-label="Account menu" aria-haspopup="true" aria-expanded="false"><span class="avatar" id="av2"></span></button>
        <div class="menu" id="usermenu" role="menu"><div class="mhead"><b id="mName" style="display:block;font-size:.88rem"></b><span class="muted small" id="mMail"></span></div>
          ${V.state.user?.role === 'admin' ? (adm ? html`<a href="#/" role="menuitem">${icon('book')}My journal</a>` : html`<a href="#/admin" role="menuitem">${icon('shield')}Admin portal</a>`) : ''}<a href="#/account" role="menuitem">${icon('settings')}Settings</a><button id="theme2" role="menuitem">${icon('moon')}Switch theme</button><button id="logout2" role="menuitem">${icon('logout')}Log out</button></div></div>
    </header><main id="main" tabindex="-1"></main></div></div>`.__raw;
  const nav = (open) => { document.body.classList.toggle('navopen', open); $('#opennav').setAttribute('aria-expanded', open); };
  $('#opennav').addEventListener('click', () => nav(true)); $('#closenav').addEventListener('click', () => nav(false)); $('#scrim').addEventListener('click', () => nav(false));
  $('#side').addEventListener('click', (e) => { if (e.target.closest('a')) nav(false); });
  for (const id of ['#theme', '#theme2']) $(id).addEventListener('click', () => { theme.set(dark() ? 'light' : 'dark'); route(); });
  for (const id of ['#logout', '#logout2']) $(id).addEventListener('click', async () => { try { await api('POST', '/auth/logout'); } catch {} disconnectLive(); V.state.user = null; toast('You have been logged out.'); location.hash = '#/login'; route(); });
  const menus = adm ? [['#userbtn', '#usermenu']] : [['#bell', '#bellmenu'], ['#userbtn', '#usermenu']];
  for (const [b, m] of menus) $(b).addEventListener('click', (e) => { e.stopPropagation(); const open = !$(m).classList.contains('open'); closeMenus(); if (open) { $(m).classList.add('open'); $(b).setAttribute('aria-expanded', 'true'); if (b === '#bell') loadNotes(); } });
  if (!shell.wired) { shell.wired = true; document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenus(); document.body.classList.remove('navopen'); } if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#gsearch input')?.focus(); } }); }
  $('#gsearch').addEventListener('submit', (e) => { e.preventDefault(); const q = e.target.elements.q.value.trim(); e.target.reset();
    if (mode === 'admin') { V.state.pendingUserSearch = q; if (location.hash === '#/admin/users') route(); else location.hash = '#/admin/users'; return; }
    V.state.pendingSearch = q; if (location.hash === '#/decisions') route(); else location.hash = '#/decisions'; });
  updateMe(); if (!adm) connectLive();   // route() refreshes the reminder count right after building the shell
}
function adminNav() { const el = $('#adminnav'); if (!el) return; el.innerHTML = V.state.user?.role === 'admin' && mode !== 'admin' ? html`<div class="eyebrow navlabel" style="margin:0 0 .5rem">Administration</div><nav class="nav" aria-label="Admin"><a href="#/admin" data-nav="#/admin">${icon('shield')}<span>Admin portal</span></a></nav>`.__raw : ''; }
const closeMenus = () => $$('.menu.open').forEach((m) => { m.classList.remove('open'); m.previousElementSibling?.setAttribute('aria-expanded', 'false'); });
let notes = [], notesAt = 0, es = null, live = false, seen = null;
// Live reminders: one Server-Sent Events connection. If it cannot connect, we fall back to checking once a minute.
function connectLive() {
  if (es || typeof EventSource === 'undefined') return;
  es = new EventSource('/api/notifications/stream');
  es.addEventListener('reviews', (e) => {
    live = true; notesAt = Date.now();
    const d = JSON.parse(e.data); const fresh = seen ? d.items.filter((n) => !seen.has(n.id)) : [];
    seen = new Set(d.items.map((n) => n.id)); notes = d.items; paintNotes();
    if ($('#bellmenu')?.classList.contains('open')) renderBell();
    if (fresh.length) alertNew(fresh);
  });
  es.onerror = () => { live = false; };
}
function disconnectLive() { es?.close(); es = null; live = false; seen = null; }
function alertNew(items) {
  const msg = items.length === 1 ? `A review is now due: ${items[0].title}` : `${items.length} reviews are now due`;
  toast(msg);
  try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    const n = new Notification('Decision Journal', { body: msg, tag: 'dj-review' }); n.onclick = () => { window.focus(); location.hash = items.length === 1 ? `#/decisions/${items[0].id}/review` : '#/reviews'; n.close(); }; } } catch {}
}
async function refreshNotes(force) {
  if (live) return paintNotes();
  if (!force && Date.now() - notesAt < 60000) return paintNotes();
  notesAt = Date.now();
  try { const d = await api('GET', '/dashboard'); notes = d.attention || []; } catch { notes = []; }
  paintNotes();
}
function paintNotes() {
  const c = $('#navcount'), pip = $('#pip'); if (!c) return;
  const over = notes.filter((n) => n.status === 'Overdue').length;
  c.hidden = !notes.length; c.textContent = notes.length; c.classList.toggle('warn', !over); pip.hidden = !notes.length;
}
async function loadNotes() {
  if (!live) await refreshNotes(true);
  renderBell();
}
function renderBell() {
  const canAsk = 'Notification' in window && Notification.permission === 'default';
  $('#bellmenu').innerHTML = html`<div class="mhead row between" style="flex-wrap:nowrap"><b style="font-size:.88rem">Review reminders</b><span class="livedot ${live ? 'on' : ''}" title="${live ? 'Live updates on' : 'Checking every minute'}">${live ? 'Live' : 'Auto'}</span></div>${canAsk ? html`<button id="askperm" style="color:var(--primary);font-weight:550">Turn on desktop alerts</button>` : ''}${notes.length ? notes.map((n) => html`<a class="nitem" href="#/decisions/${n.id}/review">${n.title}<span>${n.status === 'Overdue' ? `Overdue by ${n.days_overdue} day${n.days_overdue === 1 ? '' : 's'}` : 'Due today'} &middot; review date ${fdate(n.review_date)}</span></a>`) : html`<div class="mempty">You are all caught up. No reviews are waiting.</div>`}
    <a href="#/reviews" style="border-top:1px solid var(--line);border-radius:0;margin-top:.3rem;color:var(--primary);font-weight:550">See all reviews</a>`.__raw;
  $('#askperm')?.addEventListener('click', async (e) => { e.stopPropagation(); try { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Desktop alerts are on. You will get a pop-up when a review becomes due.' : 'Desktop alerts stay off. You will still see reminders here.'); } catch {} renderBell(); });
}
const updateMe = () => { const u = V.state.user; if (!u || !$('#me')) return; adminNav();
  $('#me').textContent = `${u.name} · ${u.email}`; for (const id of ['#av1', '#av2']) $(id).textContent = initials(u.name);
  $('#meName').textContent = u.name; $('#mName').textContent = u.name; $('#meMail').textContent = u.email; $('#mMail').textContent = u.email; };

const TITLES = [[/^\/$/, ['Overview']], [/^\/decisions$/, ['My Decisions']], [/^\/decisions\/new$/, ['My Decisions', 'New decision']], [/^\/decisions\/\d+$/, ['My Decisions', 'Decision']],
  [/^\/decisions\/\d+\/edit$/, ['My Decisions', 'Edit']], [/^\/decisions\/\d+\/review$/, ['Reviews', 'Review']], [/^\/reviews\/\d+\/edit$/, ['Reviews', 'Edit review']], [/^\/reviews$/, ['Reviews']],
  [/^\/admin$/, ['Admin', 'Overview']], [/^\/admin\/users$/, ['Admin', 'Users']], [/^\/admin\/activity$/, ['Admin', 'Activity']], [/^\/analysis$/, ['Reports', 'Six-month analysis']], [/^\/reports$/, ['Analytics']], [/^\/account$/, ['Settings']]];
const LINKS = { Admin: '#/admin', 'My Decisions': '#/decisions', Reviews: '#/reviews', Reports: '#/analysis' };
function crumbs(path) {
  const t = (TITLES.find(([re]) => re.test(path)) || [, ['Page']])[1];
  $('#crumbs').innerHTML = html`${t.map((x, i) => (i === t.length - 1 ? html`<b>${x}</b>` : html`<a href="${LINKS[x] || '#/'}">${x}</a>${icon('chev')}`))}`.__raw;
}

window.addEventListener('profile', updateMe);
window.addEventListener('attention', (e) => { if (!live) { notes = e.detail || []; notesAt = Date.now(); paintNotes(); } });
window.addEventListener('data-changed', () => { notesAt = 0; refreshNotes(true); });
window.addEventListener('authed', () => { location.hash = V.state.user?.role === 'admin' ? '#/admin' : '#/'; route(); });
window.addEventListener('session-ended', () => { if (V.state.user) { disconnectLive(); V.state.user = null; toast('Your session has ended. Please log in again.', 'err'); location.hash = '#/login'; route(); } });

const ROUTES = [[/^\/$/, (m) => V.dashboard(m)], [/^\/decisions$/, (m) => V.decisions(m)], [/^\/decisions\/new$/, (m) => V.decisionForm(m)],
  [/^\/decisions\/(\d+)$/, (m, id) => V.decisionDetail(m, id)], [/^\/decisions\/(\d+)\/edit$/, (m, id) => V.decisionForm(m, id)], [/^\/decisions\/(\d+)\/review$/, (m, id) => V.reviewForm(m, id)],
  [/^\/reviews\/(\d+)\/edit$/, (m, id) => V.reviewForm(m, null, id)], [/^\/reviews$/, (m) => V.reviews(m)], [/^\/admin$/, (m) => V.admin(m)], [/^\/admin\/users$/, (m) => V.admin(m, 'users')], [/^\/admin\/activity$/, (m) => V.admin(m, 'activity')], [/^\/analysis$/, (m) => V.sixMonth(m)], [/^\/reports$/, (m) => V.reports(m)], [/^\/account$/, (m) => V.account(m)]];

let seq = 0;
async function route() {
  const my = ++seq, path = location.hash.replace(/^#/, '') || '/';
  if (!V.state.user) { if (path === '/register') V.authView(root, 'register'); else { if (path !== '/login') history.replaceState(null, '', '#/login'); V.authView(root, 'login'); } return; }
  if (path === '/login' || path === '/register') { location.hash = '#/'; return; }
  const want = path.startsWith('/admin') && V.state.user.role === 'admin' ? 'admin' : 'user';
  if (!$('#main') || mode !== want) shell(want);
  closeMenus(); document.body.classList.remove('navopen'); crumbs(path); if (mode === 'user' && path !== '/') refreshNotes();   // the Overview page fetches /dashboard itself and shares it (see 'attention' event)
  const main = $('#main'); $$('[data-nav]').forEach((a) => { const h = a.dataset.nav.slice(1);
    const on = h === '/admin' ? path === '/admin' : h === '/' ? path === '/' : h === '/decisions' ? path === '/decisions' || /^\/decisions\/\d+(\/edit)?$/.test(path) : h === '/reviews' ? path === '/reviews' || /review/.test(path) : path.startsWith(h);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  main.innerHTML = '<div class="loading">Loading...</div>';
  for (const [re, fn] of ROUTES) { const m = path.match(re); if (!m) continue;
    try { await fn(main, m[1]); if (my === seq) { document.title = (main.querySelector('h1')?.textContent || 'Decision Journal') + ' · Decision Journal'; scrollTo({ top: 0 }); } }
    catch (e) { if (my === seq && V.state.user) main.innerHTML = html`<div class="card empty"><div class="ico">${icon('alert')}</div><h3>${e.status === 404 ? 'We could not find that' : 'Something went wrong'}</h3><p>${e.message}</p><div class="row" style="justify-content:center"><a class="btn" href="#/">Go to overview</a>${e.status === 404 ? '' : html`<button class="btn primary" id="retry">Try again</button>`}</div></div>`.__raw; $('#retry')?.addEventListener('click', route); }
    return; }
  main.innerHTML = html`<div class="card empty"><div class="ico">${icon('alert')}</div><h3>Page not found</h3><a class="btn" href="#/">Go to overview</a></div>`.__raw;
}
window.addEventListener('hashchange', route);
(async () => {
  // Both boot requests in parallel (each one is a slow tunnel round-trip in production).
  const [config, me] = await Promise.all([api('GET', '/config').catch(() => null), api('GET', '/auth/me').catch(() => null)]);
  if (config) V.state.config = config; if (me) V.state.user = me.user;
  route();
})();
