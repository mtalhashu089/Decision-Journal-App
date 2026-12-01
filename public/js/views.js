// All screens. Each view receives the <main> element and fills it.
import { html, raw, $, $$, api, ApiError, toast, confirmDialog, fdate, addMonths, localToday, MATCH, statusBadge, matchBadge, dueText, dots, CATEGORIES, MOODS, nl, icon, level, RISK, confPct, pctLevel } from './lib.js';

export const state = { user: null, config: {}, prompts: null };
const go = (h) => { location.hash = h; };
const getPrompts = async () => (state.prompts ||= await api('GET', '/prompts'));
// Chart.js (~200KB) is only needed on chart pages: load it on demand, once, in parallel with the page's data.
let chartP = null;
const loadChart = () => (chartP ||= new Promise((res) => {
  if (typeof Chart !== 'undefined') return res(true);
  const el = document.createElement('script'); el.src = '/vendor/chart.js';
  el.onload = () => res(true); el.onerror = () => { chartP = null; res(false); }; document.head.appendChild(el);
}));
// Draw now if Chart.js is ready, otherwise once it arrives (only if this page's canvases are still on screen).
const withChart = (main, draw) => { const c = main.querySelector('canvas'); if (!c) return; if (typeof Chart !== 'undefined') return draw(); loadChart().then((ok) => { if (ok && c.isConnected) draw(); }); };

/* ---------- form helpers ---------- */
function showErrors(form, err) {
  $$('.err, .formerr', form).forEach((e) => e.remove()); $$('.invalid', form).forEach((e) => e.classList.remove('invalid'));
  const box = document.createElement('div'); box.className = 'formerr'; box.setAttribute('role', 'alert'); box.textContent = err.message; form.prepend(box);
  let first = null;
  for (const [k, msg] of Object.entries(err.fields || {})) {
    const input = form.elements[k]; const wrap = input?.closest?.('label.f') || input?.closest?.('.fieldset'); if (!wrap) continue;
    wrap.classList.add('invalid'); const d = document.createElement('div'); d.className = 'err'; d.textContent = msg; wrap.append(d); first ||= input;
  }
  (first || box).scrollIntoView({ block: 'center', behavior: 'smooth' }); first?.focus?.();
}
const field = (label, name, o = {}) => {
  const { type = 'text', value = '', req, hint, rows, ph = '', opt } = o;
  const control = rows ? html`<textarea name="${name}" id="f_${name}" rows="${rows}" placeholder="${ph}" ${req ? raw('required') : ''}>${value ?? ''}</textarea>`
    : html`<input type="${type}" name="${name}" id="f_${name}" value="${value ?? ''}" placeholder="${ph}" ${req ? raw('required') : ''}>`;
  return html`<label class="f ${opt ? 'opt' : ''}" for="f_${name}">${label}${req ? html` <span class="req" aria-hidden="true">*</span>` : ''}${hint ? html`<span class="hint">${hint}</span>` : ''}${control}</label>`;
};
const scale = (label, name, value, lo, hi, hint) => html`<div class="fieldset" style="margin-bottom:1rem"><div style="font-weight:600" id="l_${name}">${label}</div><div class="hint muted small">${hint}</div>
  <div class="scale" role="radiogroup" aria-labelledby="l_${name}">${[1, 2, 3, 4, 5].map((n) => html`<label class="pill"><input type="radio" name="${name}" value="${n}" ${value === n ? raw('checked') : ''}><span>${n}</span></label>`)}</div>
  <div class="scalenote"><span>1 = ${lo}</span><span>5 = ${hi}</span></div></div>`;
const promptBox = (p, answer = '') => html`<div class="prompt"><strong>${p.title}</strong><p class="small" style="margin:.2rem 0 .4rem">${p.question}</p><textarea name="refl_${p.key}" aria-label="${p.title}: your thoughts" placeholder="Your thoughts (optional)">${answer}</textarea></div>`;
const submitLock = async (btn, fn) => { btn.disabled = true; try { await fn(); } finally { btn.disabled = false; } };

/* ---------- auth ---------- */
export function authView(root, mode) {
  const reg = mode === 'register';
  root.innerHTML = html`<div class="auth"><section class="hero"><div class="row"><div class="brand" style="color:#fff"><span class="logo" style="background:rgba(255,255,255,.2)"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="stroke:#fff"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>Decision Journal</div></div>
    <div><h1>Write down why you decided. Check back later.</h1>
    <ul><li>Save your reasoning before you know how things turn out.</li><li>Come back after six months and compare what you expected with what happened.</li><li>Spot recurring habits and biases in your own thinking. Your journal stays private.</li></ul></div>
    <p class="quote">&ldquo;What decisions am I waiting to learn from?&rdquo;</p></section>
    <section class="authform"><form class="card" id="authform" novalidate><h2>${reg ? 'Create your account' : 'Welcome back'}</h2><p class="muted small">${reg ? 'It takes less than a minute.' : 'Log in to open your journal.'}</p>
      ${reg ? field('Your name', 'name', { req: true, ph: 'e.g. Ayesha Khan' }) : ''}
      ${field('Email', 'email', { type: 'email', req: true, ph: 'you@example.com' })}
      ${field('Password', 'password', { type: 'password', req: true, hint: reg ? 'At least 8 characters, with a letter and a number.' : '' })}
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">${reg ? 'Create account' : 'Log in'}</button>
      <p class="small" style="margin:1rem 0 0;text-align:center">${reg ? html`Already have an account? <a href="#/login">Log in</a>` : html`New here? <a href="#/register">Create an account</a>`}</p>
      ${state.config.demo && !reg ? html`<p class="note small">Demo mode: log in with <b>demo@example.com</b> / <b>Demo@12345</b></p>` : ''}</form></section></div>`.__raw;
  const form = $('#authform'); const pw = form.elements.password; pw.autocomplete = reg ? 'new-password' : 'current-password';
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = $('button', form);
    await submitLock(btn, async () => {
      try {
        const body = { email: form.elements.email.value, password: pw.value }; if (reg) body.name = form.elements.name.value;
        const r = await api('POST', reg ? '/auth/register' : '/auth/login', body);
        state.user = r.user; toast(r.message || `Welcome back, ${r.user.name}.`); window.dispatchEvent(new Event('authed'));
      } catch (err) { showErrors(form, err); }
    });
  });
}

/* ---------- dashboard ---------- */
export async function dashboard(main) {
  const d = await api('GET', '/dashboard'); window.dispatchEvent(new CustomEvent('attention', { detail: d.attention || [] })); const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; const rev = d.outcomes.matched + d.outcomes.partial + d.outcomes.not_matched;
  const overdue = d.attention.filter((x) => x.status === 'Overdue').length;
  main.innerHTML = html`<div class="welcome"><div><div class="eyebrow" style="margin-bottom:.4rem">${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div><h1>${greet}, ${state.user.name.split(' ')[0]}. Let&rsquo;s reflect on your decisions.</h1><p>Track your thinking, evaluate your predictions, and learn from your experiences.</p></div><a class="btn primary" href="#/decisions/new">${icon('plus')}New Decision</a></div>
  ${d.has_sample ? html`<div class="banner"><span><b>You are looking at sample data.</b> Remove it whenever you are ready to start your own.</span><button class="btn sm" id="rmsample">Remove sample data</button></div>` : ''}
  ${!d.total ? html`<div class="card" style="padding:1.75rem"><div class="eyebrow">Getting started</div><h2 style="font-size:1.2rem;margin:.3rem 0 1.2rem">How your journal works</h2><div class="grid g4"><div><h3>1. Record a decision</h3><p class="muted small">Write what you chose and why. It is saved exactly as you wrote it.</p></div><div><h3>2. Pick a review date</h3><p class="muted small">Six months is suggested. Long enough for results to show.</p></div><div><h3>3. Look back</h3><p class="muted small">Compare what you expected with what happened, and note what you learned.</p></div><div><h3>4. See your patterns</h3><p class="muted small">Analytics show where your judgment is strong and where to slow down.</p></div></div>
    <div class="row" style="margin-top:1.2rem"><a class="btn primary" href="#/decisions/new">Record your first decision</a><button class="btn" id="addsample">Try it with sample data</button></div></div>` : html`
  <div class="bento">
    <section class="card waiting span-7"><div class="cardhead" style="align-items:flex-start"><div><div class="eyebrow">Needs your attention</div><p class="q">What decisions am I waiting to learn from?</p><p class="muted small" style="margin:0">${d.due_now ? `${d.due_now} review${d.due_now === 1 ? ' is' : 's are'} ready${overdue ? `, ${overdue} overdue` : ''}.` : 'Nothing is due right now.'}</p></div><a href="#/reviews">All reviews</a></div>
      ${d.attention.length ? html`<ul class="wl">${d.attention.map((x) => html`<li class="${x.status === 'Overdue' ? 'overdue' : ''}"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta" style="margin-top:.3rem;display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">${statusBadge(x.status)}<span class="chip">${x.category}</span><span class="muted small">${x.status === 'Overdue' ? `${x.days_overdue} days overdue` : 'due today'}</span></div></div><a class="btn sm ${x.status === 'Overdue' ? 'primary' : ''}" href="#/decisions/${x.id}/review">Review now</a></li>`)}</ul>`
        : html`<div class="empty" style="padding:1.25rem"><h3>You are all caught up</h3><p class="small" style="margin:0">No reviews are waiting. Nice work.</p></div>`}
      ${d.upcoming?.length ? html`<div class="eyebrow" style="margin:1.2rem 0 .3rem">Coming up next</div><ul class="list">${d.upcoming.slice(0, 3).map((x) => html`<li class="item" style="padding:.55rem 0"><a class="title small" href="#/decisions/${x.id}">${x.title}</a><span class="muted small">in ${x.days_left} day${x.days_left === 1 ? '' : 's'} &middot; ${fdate(x.review_date)}</span></li>`)}</ul>` : ''}
    </section>
    <div class="span-5 grid" style="grid-template-columns:1fr 1fr;align-content:start">
      ${kpi('Total decisions', d.total, 'layers', 'prim', 'All entries in your journal')}
      ${kpi('Reviews due now', d.due_now, 'hourglass', overdue ? 'alert' : d.due_now ? 'warn' : '', `${d.pending} pending in total`)}
      ${kpi('Completed reviews', d.completed, 'check', 'good', d.total ? `${Math.round((d.completed / d.total) * 100)}% of decisions` : '')}
      ${kpi('Average confidence', d.avg_confidence_pct != null ? `${d.avg_confidence_pct}%` : '-', 'gauge', '', 'At decision time, not accuracy')}
    </div>
    <section class="card span-8"><div class="cardhead"><div><h2>Decision activity</h2><p class="muted small" style="margin:0">Decisions recorded per month, last 12 months</p></div></div><div class="chartbox sm"><canvas id="actChart" aria-label="Decisions recorded per month" role="img"></canvas></div></section>
    <section class="card span-4"><div class="cardhead"><h2>Expected vs actual</h2><a href="#/reports">Analytics</a></div>${rev ? html`<div class="bar" role="img" aria-label="${d.outcomes.matched} matched, ${d.outcomes.partial} partly matched, ${d.outcomes.not_matched} did not match">${['matched', 'partial', 'not_matched'].map((k) => html`<i class="c-${k}" style="width:${(d.outcomes[k] / rev) * 100}%"></i>`)}</div>
      <div class="legend" style="flex-direction:column;gap:.35rem">${['matched', 'partial', 'not_matched'].map((k) => html`<span><b class="c-${k}"></b>${MATCH[k]}: <strong style="color:var(--text)">${d.outcomes[k]}</strong></span>`)}</div><p class="note small" style="margin-bottom:0">A result that did not match is information, not a failure.</p>` : html`<div class="empty" style="padding:1rem"><h3>No outcomes yet</h3><p class="small">Complete a review to see how your expectations held up.</p></div>`}</section>
  </div>
  <section class="card" style="padding:0;overflow:hidden"><div class="cardhead" style="padding:1.1rem 1.25rem 0"><h2>Recent decisions</h2><a href="#/decisions">See all decisions</a></div>
    <div class="tablewrap" style="margin-top:.6rem"><table class="dt"><thead><tr><th>Decision</th><th>Category</th><th>Confidence</th><th>Risk</th><th>Created</th><th>Status</th></tr></thead>
    <tbody>${d.recent.map((x) => html`<tr><td><a href="#/decisions/${x.id}">${x.title}</a></td><td><span class="chip">${x.category}</span></td><td>${pctLevel(confPct(x))}</td><td>${riskTag(x.risk)}</td><td class="muted">${fdate(x.decision_date)}</td><td><div class="row" style="flex-wrap:nowrap">${statusBadge(x.status)}${matchBadge(x.match)}</div></td></tr>`)}</tbody></table></div></section>`}`.__raw;
  $('#addsample')?.addEventListener('click', async () => { try { toast((await api('POST', '/sample')).message); window.dispatchEvent(new Event('data-changed')); dashboard(main); } catch (e) { toast(e.message, 'err'); } });
  $('#rmsample')?.addEventListener('click', async () => { if (await confirmDialog('Remove sample data?', 'Only the sample decisions are removed. Your own entries stay.', 'Remove')) { toast((await api('DELETE', '/sample')).message); window.dispatchEvent(new Event('data-changed')); dashboard(main); } });
  const cv = $('#actChart'); if (cv && typeof Chart !== 'undefined' && d.activity) {
    const css = getComputedStyle(document.documentElement); const col = (v) => css.getPropertyValue(v).trim();
    Chart.defaults.font.family = css.getPropertyValue('--font'); Chart.defaults.color = col('--muted');
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    new Chart(cv, { type: 'bar', data: { labels: d.activity.map((a) => M[+a.month.slice(5) - 1]), datasets: [{ label: 'Decisions', data: d.activity.map((a) => a.count), backgroundColor: col('--primary'), borderRadius: 5, maxBarThickness: 26 }] },
      options: { maintainAspectRatio: false, responsive: true, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, border: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: col('--line') }, border: { display: false } } } } });
  }
}
const riskTag = (n) => (n ? html`<span class="risk r-${RISK(n).toLowerCase()}">${RISK(n)}</span>` : html`<span class="muted small">-</span>`);
const kpi = (label, value, ic, cls, sub) => html`<div class="card stat ${cls}" style="margin:0"><div class="top"><span>${label}</span><span class="ico">${icon(ic)}</span></div><b>${value}</b><small>${sub}</small></div>`;

/* ---------- reviews ---------- */
export async function reviews(main) {
  const ST = ['Due', 'Overdue', 'Not Yet Due', 'Completed'];
  // One request instead of four; split by status client-side (same order: sorted by review date). Fall back if the list is truncated.
  const all = await api('GET', '/decisions?sort=review&limit=500');
  const [due, over, notyet, done] = all.decisions.length >= all.total
    ? ST.map((st) => { const decisions = all.decisions.filter((x) => x.status === st); return { total: decisions.length, decisions: decisions.slice(0, 100) }; })
    : await Promise.all(ST.map((st) => api('GET', '/decisions?sort=review&status=' + encodeURIComponent(st))));
  const waiting = [...over.decisions, ...due.decisions];
  const rowItem = (x, extra) => html`<li class="item"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta">${statusBadge(x.status)}<span class="chip">${x.category}</span><span class="muted small">${dueText(x)} &middot; ${fdate(x.review_date)}</span></div></div>${extra}</li>`;
  main.innerHTML = html`<div class="pagehead"><div><h1>Reviews</h1><p class="muted">Revisit past decisions and compare what you expected with what actually happened.</p></div><a class="btn" href="#/analysis">${icon('file')}Six-month analysis</a></div>
  <section class="card waiting"><div class="cardhead"><div><div class="eyebrow">Ready now</div><p class="q">What decisions am I waiting to learn from?</p></div><span class="muted small">${waiting.length} waiting</span></div>
    ${waiting.length ? html`<ul class="wl">${waiting.map((x) => html`<li class="${x.status === 'Overdue' ? 'overdue' : ''}"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div style="margin-top:.3rem;display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">${statusBadge(x.status)}<span class="chip">${x.category}</span><span class="muted small">${dueText(x)}</span></div></div><a class="btn sm primary" href="#/decisions/${x.id}/review">Start review</a></li>`)}</ul>`
      : html`<div class="empty" style="padding:1.25rem"><div class="ico">${icon('check')}</div><h3>You are all caught up</h3><p class="small" style="margin:0">No reviews are due. Upcoming ones are listed below.</p></div>`}</section>
  <div class="grid g2"><section class="card"><div class="cardhead"><h2>Upcoming</h2><span class="muted small">${notyet.total}</span></div>${notyet.decisions.length ? html`<ul class="list">${notyet.decisions.slice(0, 10).map((x) => rowItem(x, ''))}</ul>` : html`<p class="muted small">Nothing scheduled yet.</p>`}</section>
  <section class="card"><div class="cardhead"><h2>Completed</h2><span class="muted small">${done.total}</span></div>${done.decisions.length ? html`<ul class="list">${done.decisions.slice(0, 10).map((x) => rowItem(x, matchBadge(x.latest_match)))}</ul>` : html`<p class="muted small">Completed reviews will appear here.</p>`}</section></div>`.__raw;
}

/* ---------- decision list ---------- */
export async function decisions(main) {
  const pre = state.pendingSearch || ''; state.pendingSearch = ''; let view = 'table'; try { view = localStorage.getItem('dj_view') || 'table'; } catch {}
  main.innerHTML = html`<div class="pagehead"><div><h1>My decisions</h1><p class="muted">Search and filter everything you have recorded.</p></div><a class="btn primary" href="#/decisions/new">${icon('plus')}New Decision</a></div>
  <form class="card filters" id="flt" role="search"><label class="wide">Search<input type="text" name="q" placeholder="Search by title" value="${pre}"></label>
    <label>Category<select name="category"><option value="">All</option>${CATEGORIES.map((c) => html`<option>${c}</option>`)}</select></label>
    <label>Status<select name="status"><option value="">All</option>${['Not Yet Due', 'Due', 'Overdue', 'Completed'].map((c) => html`<option>${c}</option>`)}</select></label>
    <label>Confidence<select name="conf"><option value="">Any</option><option value="low">Under 50%</option><option value="mid">50-74%</option><option value="high">75% or more</option></select></label>
    <label>Risk<select name="risk"><option value="">Any</option><option value="low">Low</option><option value="mid">Medium</option><option value="high">High</option></select></label>
    <label>Outcome<select name="outcome"><option value="">All</option><option value="matched">Matched</option><option value="partial">Partly matched</option><option value="not_matched">Did not match</option><option value="none">Not recorded yet</option></select></label>
    <label>From<input type="date" name="from"></label><label>To<input type="date" name="to"></label>
    <label>Sort by<select name="sort"><option value="">Newest first</option><option value="review">Review date</option><option value="title">Title A-Z</option></select></label><button type="button" class="btn" id="clr">Clear filters</button></form>
  <div id="results" aria-live="polite"></div>`.__raw;
  const form = $('#flt'); let timer;
  const band = (v, n) => !v || (!!n && (v === 'low' ? n <= 2 : v === 'mid' ? n === 3 : n >= 4));
  async function load() {
    const fd = [...new FormData(form)].filter(([, v]) => v); const conf = form.elements.conf.value, risk = form.elements.risk.value;
    const q = new URLSearchParams(fd.filter(([k]) => k !== 'conf' && k !== 'risk')).toString();
    const r = await api('GET', '/decisions?' + q); const filtered = fd.length > 0;
    const cband = (v, p) => !v || (p != null && (v === 'low' ? p < 50 : v === 'mid' ? p < 75 : p >= 75));
    const list = r.decisions.filter((x) => cband(conf, confPct(x)) && band(risk, x.risk));
    const seg = html`<div class="seg" role="group" aria-label="View"><button type="button" data-view="table" aria-pressed="${view === 'table'}">${icon('table')}Table</button><button type="button" data-view="cards" aria-pressed="${view === 'cards'}">${icon('grid')}Cards</button></div>`;
    const head = html`<div class="row between" style="margin-bottom:.75rem"><span class="muted small">${list.length} decision${list.length === 1 ? '' : 's'}</span>${seg}</div>`;
    const body = view === 'cards' ? html`<ul class="dgrid list">${list.map((x) => html`<li class="dcard item"><div class="row between" style="width:100%"><span class="chip">${x.category}</span>${statusBadge(x.status)}</div><a class="title" href="#/decisions/${x.id}">${x.title}</a>
        <div class="row" style="gap:1rem"><span class="small muted">Confidence ${pctLevel(confPct(x))}</span><span class="small muted">Risk ${riskTag(x.risk)}</span></div>
        <div class="foot" style="width:100%"><span>Created ${fdate(x.decision_date)}</span><span>Review ${fdate(x.review_date)}</span>${matchBadge(x.latest_match)}</div></li>`)}</ul>`
      : html`<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap"><table class="dt"><thead><tr><th>Title</th><th>Category</th><th>Confidence</th><th>Risk</th><th>Created</th><th>Review date</th><th>Status</th></tr></thead>
        <tbody>${list.map((x) => html`<tr class="item"><td><a class="title" href="#/decisions/${x.id}">${x.title}</a></td><td><span class="chip">${x.category}</span></td><td>${pctLevel(confPct(x))}</td><td>${riskTag(x.risk)}</td><td class="muted">${fdate(x.decision_date)}</td><td class="muted">${fdate(x.review_date)}</td><td><div class="row" style="flex-wrap:nowrap">${statusBadge(x.status)}${matchBadge(x.latest_match)}</div></td></tr>`)}</tbody></table></div></div>`;
    $('#results').innerHTML = (list.length ? html`${head}${body}`
      : html`<div class="card empty"><div class="ico">${icon('search')}</div><h3>${filtered ? 'No decisions match these filters' : 'No decisions yet'}</h3><p>${filtered ? 'Try removing a filter or searching different words.' : 'Record your first decision to start your journal.'}</p><a class="btn ${filtered ? '' : 'primary'}" href="#/decisions${filtered ? '' : '/new'}" id="${filtered ? 'clr2' : ''}">${filtered ? 'Clear filters' : 'Record a decision'}</a></div>`).__raw;
    $('#clr2')?.addEventListener('click', (e) => { e.preventDefault(); form.reset(); form.elements.q.value = ''; load(); });
    $$('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; try { localStorage.setItem('dj_view', view); } catch {} load(); }));
  }
  form.addEventListener('input', (e) => { clearTimeout(timer); timer = setTimeout(load, e.target.name === 'q' ? 250 : 0); });
  $('#clr').addEventListener('click', () => { form.reset(); form.elements.q.value = ''; load(); }); form.addEventListener('submit', (e) => e.preventDefault()); await load();
}

/* ---------- decision form (new / edit) ---------- */
const TEMPLATES = {
  job: { category: 'Career', title: 'Job offer: ' },
  study: { category: 'Education', title: 'Course choice: ' },
  buy: { category: 'Finance', title: 'Purchase: ' },
  invest: { category: 'Finance', title: 'Money decision: ' },
  other: { category: 'Other', title: '' },
};
export async function decisionForm(main, id) {
  const edit = !!id; const [P, got] = await Promise.all([getPrompts(), edit ? api('GET', '/decisions/' + id) : null]); const d = got ? got.decision : {};
  const rf = (k) => d.reflections?.find((x) => x.prompt_key === k)?.answer || '';
  const dprompts = P.prompts.filter((p) => p.stage === 'decision'); const date0 = d.decision_date || localToday();
  const pct0 = edit ? confPct(d) : null; const risk0 = d.risk ? (d.risk <= 2 ? 1 : d.risk === 3 ? 3 : 5) : null;
  const STEPS = ['Details', 'Reasoning', 'Predictions', 'Bias reflection', 'Review schedule'];
  const TF = ['1 month', '3 months', '6 months', '1 year', 'More than a year'];
  main.innerHTML = html`<div class="pagehead"><div><h1>${edit ? 'Edit decision' : 'Record a decision'}</h1><p class="muted">${edit ? 'Fix a typo or add detail. Your original reasoning stays on record.' : 'Write it the way you think it right now. Honest beats polished.'}</p></div>
    <label class="row small" style="cursor:pointer"><input type="checkbox" id="quick"> Quick mode (required fields only)</label></div>
  <form class="card" id="df" novalidate><ol class="steps" aria-label="Progress">${STEPS.map((s, i) => html`<li class="${i === 0 ? 'on' : ''}">${s}</li>`)}</ol>
  <section class="step on" data-step="0"><h2>Decision details</h2>
    ${!edit ? html`<label class="f opt">Start from a template <span class="hint">Optional. Fills in a few helpful starting points.</span><select id="tpl"><option value="">No template</option><option value="job">Job offer</option><option value="study">Course or degree choice</option><option value="buy">Big purchase</option><option value="invest">Money or investment</option><option value="other">Other</option></select></label>` : ''}
    ${field('Decision title', 'title', { req: true, value: d.title, ph: 'e.g. Accept the internship offer' })}
    ${field('Decision description', 'description', { req: true, rows: 3, value: d.description, ph: 'What is going on, and what needs to be decided?' })}
    <div class="grid g2" style="gap:0 1rem"><label class="f" for="f_category">Category <span class="req" aria-hidden="true">*</span><select name="category" id="f_category"><option value="">Choose a category</option>${CATEGORIES.map((c) => html`<option ${d.category === c ? raw('selected') : ''}>${c}</option>`)}</select></label>
    ${field('Decision date', 'decision_date', { type: 'date', req: true, value: date0 })}</div></section>
  <section class="step" data-step="1"><h2>Your reasoning</h2>
    ${field('What did you choose?', 'selected_option', { req: true, value: d.selected_option, ph: 'The option you picked or the action you will take' })}
    ${field('Why am I making this decision?', 'reasons', { req: true, rows: 4, value: d.reasons, hint: 'Your main reasons, in your own words.' })}
    ${field('Why did I reject the other options?', 'rejected_reasons', { rows: 3, value: d.rejected_reasons, opt: true, hint: 'Optional. What made the alternatives less attractive?' })}
    ${field('Evidence you used', 'evidence', { rows: 2, value: d.evidence, opt: true, hint: 'Optional. Facts, numbers, advice you relied on.' })}</section>
  <section class="step" data-step="2"><h2>Your predictions</h2>
    ${field('What do you expect to happen?', 'expected_outcome', { req: true, rows: 3, value: d.expected_outcome, hint: 'Be specific enough that you can check it later.' })}
    <label class="f opt" for="f_timeframe">Expected timeframe<span class="hint">Optional. When should the result be visible?</span><select name="timeframe" id="f_timeframe"><option value="">Not sure</option>${TF.map((t) => html`<option ${d.timeframe === t ? raw('selected') : ''}>${t}</option>`)}</select></label>
    <div class="fieldset"><div style="font-weight:600" id="l_conf">Confidence level</div><div class="hint muted small">How sure are you that this will turn out as you expect? Move the slider. Confidence is not the same as a good decision.</div>
      <div class="range"><input type="range" name="confidence_pct" min="0" max="100" step="5" value="${pct0 ?? 50}" aria-labelledby="l_conf" data-touched="${pct0 != null ? '1' : ''}"><output id="confout" class="${pct0 != null ? '' : 'unset'}">${pct0 != null ? pct0 + '%' : 'Not set'}</output></div></div>
    <div class="fieldset"><div style="font-weight:600" id="l_risk">Risk level</div><div class="hint muted small">How much could go wrong?</div>
      <div class="choice" role="radiogroup" aria-labelledby="l_risk">${[[1, 'Low', 'Little to lose'], [3, 'Medium', 'Some real downside'], [5, 'High', 'Hard to undo']].map(([v, l, h]) => html`<label><input type="radio" name="risk" value="${v}" ${risk0 === v ? raw('checked') : ''}><span>${l}<small>${h}</small></span></label>`)}</div></div></section>
  <section class="step" data-step="3"><h2>Bias reflection</h2>
    <p class="note small" style="margin-top:0">${P.disclaimer}</p>
    <div class="opt">${dprompts.map((p) => promptBox(p, rf(p.key)))}
    <div class="prompt"><strong>Failure risk</strong><p class="small" style="margin:.2rem 0 .4rem">What could make this decision fail? Imagine it went badly: what is the most likely reason?</p><textarea name="premortem" id="f_premortem" aria-label="What could make this decision fail" placeholder="Your thoughts (optional)">${d.premortem || ''}</textarea></div>
    <label class="f" for="f_mood">How are you feeling right now?<span class="hint">Optional. Mood can quietly shape decisions.</span><select name="mood" id="f_mood"><option value="">Prefer not to say</option>${Object.entries(MOODS).map(([k, v]) => html`<option value="${k}" ${d.mood === k ? raw('selected') : ''}>${v}</option>`)}</select></label></div></section>
  <section class="step" data-step="4"><h2>When will you look back?</h2>
    <label class="f" for="f_review_date">Review date <span class="hint">Six months is the default: long enough for results to show, short enough to remember how you felt.</span><input type="date" name="review_date" id="f_review_date" value="${d.review_date || addMonths(date0, 6)}"></label>
    <div class="row" style="margin-bottom:1rem"><button type="button" class="btn" data-m="1">In 1 month</button><button type="button" class="btn" data-m="3">In 3 months</button><button type="button" class="btn" data-m="6">In 6 months (default)</button><button type="button" class="btn" data-m="12">In 1 year</button></div>
    <div class="opt">${field('Extra notes', 'notes', { rows: 2, value: d.notes, hint: 'Optional.' })}</div><div id="summary" class="opt"></div></section>
  <div class="row between stepnav"><button type="button" class="btn" id="back">Back</button><div class="row"><a class="btn ghost" href="#/decisions">Cancel</a><button type="button" class="btn primary" id="next">Continue</button><button type="submit" class="btn primary" id="save" hidden>${edit ? 'Save changes' : 'Save decision'}</button></div></div>
  <div class="row end quicksave"><a class="btn ghost" href="#/decisions">Cancel</a><button type="submit" class="btn primary" id="qsave">${edit ? 'Save changes' : 'Save decision'}</button></div></form>`.__raw;

  const form = $('#df'); const LAST = STEPS.length - 1; let step = 0, reviewTouched = edit; const secs = $$('.step', form), marks = $$('.steps li', form);
  const slider = form.elements.confidence_pct, out = $('#confout');
  slider.addEventListener('input', () => { slider.dataset.touched = '1'; out.textContent = slider.value + '%'; out.classList.remove('unset'); });
  const show = (n) => { step = n; secs.forEach((s, i) => s.classList.toggle('on', i === n)); marks.forEach((m, i) => { m.className = i === n ? 'on' : i < n ? 'done' : ''; });
    $('#back').style.visibility = n ? 'visible' : 'hidden'; $('#next').hidden = n === LAST; $('#save').hidden = n !== LAST; if (n === LAST) summary(); scrollTo({ top: 0 }); };
  const summary = () => { const v = (k) => form.elements[k]?.value.trim(); const r = form.querySelector('input[name="risk"]:checked')?.value;
    $('#summary').innerHTML = html`<section class="recap" style="margin-top:.5rem"><span class="stamp">Summary before saving</span><dl style="margin:0"><dt>Decision</dt><dd>${v('title') || '-'} <span class="chip">${v('category') || '-'}</span></dd><dt>What you chose</dt><dd>${v('selected_option') || '-'}</dd><dt>You expect</dt><dd>${v('expected_outcome') || '-'}${v('timeframe') ? ` (within ${v('timeframe')})` : ''}</dd>
      <dt>Confidence / risk</dt><dd>${slider.dataset.touched ? slider.value + '% confident' : 'Confidence not set'} &middot; ${r ? `${RISK(+r)} risk` : 'risk not set'}</dd><dt>Review on</dt><dd>${fdate(v('review_date'))}</dd></dl></section>`.__raw; };
  const REQ = { 0: ['title', 'description', 'category', 'decision_date'], 1: ['selected_option', 'reasons'], 2: ['expected_outcome'] };
  const NAMES = { title: 'Title', category: 'Category', decision_date: 'Date', description: 'Description', selected_option: 'Your choice', reasons: 'Reasons', expected_outcome: 'Expected outcome' };
  const check = (n) => { const fields = {}; for (const k of REQ[n] || []) if (!form.elements[k].value.trim()) fields[k] = `${NAMES[k]} is required.`; if (Object.keys(fields).length) { showErrors(form, { message: 'Please fill in the highlighted fields.', fields }); return false; } return true; };
  $('#next').addEventListener('click', () => { if (check(step)) { $$('.err, .formerr', form).forEach((e) => e.remove()); show(step + 1); } });
  $('#back').addEventListener('click', () => show(step - 1));
  $('#quick').addEventListener('change', (e) => form.classList.toggle('quick', e.target.checked));
  form.elements.decision_date.addEventListener('change', (e) => { if (!reviewTouched && e.target.value) form.elements.review_date.value = addMonths(e.target.value, 6); });
  form.elements.review_date.addEventListener('input', () => { reviewTouched = true; summary(); });
  $$('[data-m]', form).forEach((b) => b.addEventListener('click', () => { $$('[data-m]', form).forEach((x) => x.classList.toggle('primary', x === b)); form.elements.review_date.value = addMonths(form.elements.decision_date.value || localToday(), +b.dataset.m); reviewTouched = true; summary(); }));
  $('#tpl')?.addEventListener('change', (e) => { const t = TEMPLATES[e.target.value]; if (!t) return; form.elements.category.value = t.category; if (!form.elements.title.value) form.elements.title.value = t.title; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const quick = form.classList.contains('quick'); if (!check(0) || !check(1) || !check(2)) return;
    const g = (n) => form.elements[n].value.trim(); const rk = form.querySelector('input[name="risk"]:checked'); let risk = rk ? +rk.value : null;
    if (edit && risk && d.risk && RISK(risk) === RISK(d.risk)) risk = d.risk;   // keep the exact older value if the band did not change
    const body = { title: g('title'), category: g('category'), decision_date: g('decision_date'), description: g('description'), selected_option: g('selected_option'), reasons: g('reasons'), expected_outcome: g('expected_outcome'),
      alternatives: d.alternatives || '', evidence: g('evidence'), assumptions: d.assumptions || '', rejected_reasons: g('rejected_reasons'), timeframe: g('timeframe'), risk, mood: g('mood') || null, premortem: g('premortem'), notes: g('notes'),
      review_date: g('review_date') || addMonths(g('decision_date'), 6), reflections: $$('[name^="refl_"]', form).map((t) => ({ prompt_key: t.name.slice(5), answer: t.value.trim() })) };
    if (slider.dataset.touched) body.confidence_pct = +slider.value; else if (!edit) body.confidence_pct = null;
    if (quick && !edit) { body.review_date = addMonths(body.decision_date, 6); }
    await submitLock($(quick ? '#qsave' : '#save'), async () => {
      try { const r = edit ? await api('PUT', '/decisions/' + id, body) : await api('POST', '/decisions', body); toast(r.message); window.dispatchEvent(new Event('data-changed')); go('#/decisions/' + (edit ? id : r.id)); }
      catch (err) { const bad = Object.keys(err.fields || {})[0]; if (bad) { const s = form.elements[bad]?.closest?.('.step') || form.elements[bad]?.[0]?.closest?.('.step'); if (s) show(+s.dataset.step); } showErrors(form, err); }
    });
  });
  show(0);
}

/* ---------- decision detail ---------- */
export async function decisionDetail(main, id) {
  const [{ decision: d }, P] = await Promise.all([api('GET', '/decisions/' + id), getPrompts()]); const pt = (k) => P.prompts.find((p) => p.key === k)?.title || k;
  const row = (label, val) => (val ? html`<dt>${label}</dt><dd>${nl(val)}</dd>` : '');
  main.innerHTML = html`<p><a href="#/decisions">&larr; All decisions</a></p>
  <div class="pagehead"><div><h1>${d.title}</h1><div class="row"><span class="chip">${d.category}</span>${statusBadge(d.status)}${matchBadge(d.latest_match)}<span class="muted small">${dueText(d)}</span></div></div>
    <div class="row"><a class="btn primary" href="#/decisions/${d.id}/review">${d.review_count ? 'Add another review' : 'Record outcome'}</a><a class="btn" href="#/decisions/${d.id}/edit">Edit</a><button class="btn dangerline" id="del">Delete</button></div></div>
  <section class="sealed" aria-label="Original record"><span class="stamp">&#128274; Recorded ${fdate(d.decision_date)}</span><p class="muted small" style="margin:0">This is what you thought at the time. Later reviews never overwrite it.</p>
    <dl style="margin:0">${row('Situation', d.description)}${row('What you chose', d.selected_option)}${row('Why', d.reasons)}${row('You expected', d.expected_outcome)}${row('Expected timeframe', d.timeframe)}${row('Other options considered', d.alternatives)}${row('Why you rejected the other options', d.rejected_reasons)}${row('Evidence', d.evidence)}${row('Assumptions', d.assumptions)}${row('What could make this decision fail', d.premortem)}${row('Notes', d.notes)}
    ${d.reflections.map((r) => row(`Reflection: ${pt(r.prompt_key)}`, r.answer))}</dl>
    <div class="row" style="margin-top:1rem"><span class="small">Confidence ${pctLevel(confPct(d))}</span><span class="small">Risk ${riskTag(d.risk)}</span>${d.mood ? html`<span class="chip">Felt ${MOODS[d.mood].toLowerCase()}</span>` : ''}</div></section>
  <div class="card"><h2>Review plan</h2><p>Review date: <b>${fdate(d.review_date)}</b> &middot; Six-month mark: <b>${fdate(d.six_month_date)}</b></p></div>
  <h2>Reviews (${d.reviews.length})</h2>
  ${d.reviews.length ? d.reviews.map((v, i) => html`<div class="card"><div class="row between"><h3 style="margin:0">Review ${i + 1} &middot; ${fdate(v.review_date)}</h3><div class="row">${matchBadge(v.match)}<a class="btn" href="#/reviews/${v.id}/edit">Edit</a><button class="btn dangerline" data-delrev="${v.id}">Delete</button></div></div>
    <div class="versus" style="margin:1rem 0"><div class="then"><h4>What you expected</h4>${nl(d.expected_outcome)}</div><div class="now"><h4>What actually happened</h4>${nl(v.actual_outcome)}</div></div>
    ${v.recalled_reasoning ? html`<div class="versus" style="margin-bottom:1rem"><div class="then"><h4>Why you wrote you decided, back then</h4>${nl(d.reasons)}</div><div class="now"><h4>Why you remembered deciding, at review time</h4>${nl(v.recalled_reasoning)}</div></div>` : ''}
    <dl style="margin:0"><dt class="muted small">What you learned</dt><dd style="margin:0 0 .6rem">${nl(v.lessons)}</dd>
    ${v.assumptions_correct ? html`<dt class="muted small">Were your assumptions correct?</dt><dd style="margin:0 0 .6rem">${{ yes: 'Yes', partly: 'Partly', no: 'No' }[v.assumptions_correct]}</dd>` : ''}
    ${v.wrong_assumptions ? html`<dt class="muted small">Assumptions that turned out wrong</dt><dd style="margin:0 0 .6rem">${nl(v.wrong_assumptions)}</dd>` : ''}${v.biases ? html`<dt class="muted small">Biases you noticed</dt><dd style="margin:0 0 .6rem"><div class="row">${v.biases.split(',').map((k) => html`<span class="chip">${(P.biases || []).find((b) => b.key === k)?.title || k}</span>`)}</div></dd>` : ''}
    ${v.factors ? html`<dt class="muted small">Factors you overlooked</dt><dd style="margin:0 0 .6rem">${nl(v.factors)}</dd>` : ''}${v.observations ? html`<dt class="muted small">Other observations</dt><dd style="margin:0 0 .6rem">${nl(v.observations)}</dd>` : ''}
    ${v.reflections.map((r) => html`<dt class="muted small">Reflection: ${pt(r.prompt_key)}</dt><dd style="margin:0 0 .6rem">${nl(r.answer)}</dd>`)}
    ${v.process_rating ? html`<dt class="muted small">How good was your decision process? (independent of the result)</dt><dd style="margin:0">${dots(v.process_rating, 'Process')}</dd>` : ''}</dl></div>`)
    : html`<div class="card empty"><h3>No outcome recorded yet</h3><p>When the time comes, record what happened and compare it with what you expected.</p><a class="btn primary" href="#/decisions/${d.id}/review">Record outcome</a></div>`}`.__raw;
  $('#del').addEventListener('click', async () => { if (await confirmDialog('Delete this decision?', 'This also deletes its reviews and cannot be undone.')) { try { toast((await api('DELETE', '/decisions/' + id)).message); go('#/decisions'); } catch (e) { toast(e.message, 'err'); } } });
  $$('[data-delrev]').forEach((b) => b.addEventListener('click', async () => { if (await confirmDialog('Delete this review?', 'The original decision stays. Only this review is removed.')) { try { toast((await api('DELETE', '/reviews/' + b.dataset.delrev)).message); decisionDetail(main, id); } catch (e) { toast(e.message, 'err'); } } }));
}

/* ---------- review form (new with blind step, or edit) ---------- */
export async function reviewForm(main, id, editReviewId) {
  const pP = getPrompts(); pP.catch(() => {}); let v = {}, d;
  if (editReviewId) { v = (await api('GET', '/reviews/' + editReviewId)).review; d = (await api('GET', '/decisions/' + v.decision_id)).decision; id = d.id; } else d = (await api('GET', '/decisions/' + id)).decision;
  const P = await pP; const rprompts = P.prompts.filter((p) => p.stage === 'review');
  const rf = (k) => v.reflections?.find((x) => x.prompt_key === k)?.answer || '';
  const radio = (name, val, opts) => html`<div class="scale" role="radiogroup">${opts.map(([k, l]) => html`<label class="pill"><input type="radio" name="${name}" value="${k}" ${val === k ? raw('checked') : ''}><span style="width:auto;padding:0 .9rem">${l}</span></label>`)}</div>`;
  function blind() {
    main.innerHTML = html`<p><a href="#/decisions/${d.id}">&larr; Back</a></p><div class="card" style="max-width:640px"><h1>Before you look back</h1><p><b>${d.title}</b> &middot; decided ${fdate(d.decision_date)}</p>
      <p class="muted">Memory changes once we know the result. Write what you remember about why you decided. Your original notes stay hidden until you continue.</p>
      <label class="f" for="recall">In your own words: why did you decide this, and what did you expect?<textarea id="recall" rows="5" placeholder="What I remember..."></textarea></label>
      <div class="row"><button class="btn primary" id="go">Reveal my original notes</button><button class="btn ghost" id="skip">Skip this step</button></div></div>`.__raw;
    $('#go').addEventListener('click', () => full($('#recall').value.trim())); $('#skip').addEventListener('click', () => full(''));
  }
  function full(recalled) {
    main.innerHTML = html`<p><a href="#/decisions/${d.id}">&larr; Back</a></p><div class="pagehead"><div><h1>${editReviewId ? 'Edit review' : 'Record the outcome'}</h1><p class="muted">${d.title}</p></div></div>
    <section class="sealed"><span class="stamp">&#128274; Your original notes &middot; ${fdate(d.decision_date)}</span><dl style="margin:0"><dt>Decision</dt><dd>${nl(d.selected_option)}</dd><dt>Why you decided</dt><dd>${nl(d.reasons)}</dd><dt>You expected</dt><dd>${nl(d.expected_outcome)}</dd></dl>
      <div class="row" style="margin-top:.8rem"><span class="small">Confidence then ${pctLevel(confPct(d))}</span><span class="small">Risk ${riskTag(d.risk)}</span>${d.timeframe ? html`<span class="small muted">Expected within ${d.timeframe}</span>` : ''}</div>
      ${(recalled || v.recalled_reasoning) ? html`<dl style="margin:1rem 0 0;border-top:1px dashed var(--line)"><dt>What you remembered just now</dt><dd>${nl(recalled || v.recalled_reasoning)}</dd></dl>` : ''}</section>
    <form class="card" id="rf" novalidate><h2>What happened?</h2>
      ${field('Review date', 'review_date', { type: 'date', req: true, value: v.review_date || localToday() })}
      ${field('What actually happened?', 'actual_outcome', { req: true, rows: 4, value: v.actual_outcome, hint: 'Describe what really happened, with facts.' })}
      <div class="fieldset" style="margin-bottom:1rem"><div style="font-weight:600">Was your prediction accurate? <span class="req">*</span></div>${radio('match', v.match, [['matched', 'Matched'], ['partial', 'Partly matched'], ['not_matched', 'Did not match']])}</div>
      ${field('What did you learn from this decision?', 'lessons', { req: true, rows: 3, value: v.lessons, hint: 'What would you do the same? What would you change?' })}
      <div class="fieldset" style="margin-bottom:1rem"><div style="font-weight:600">Were your original assumptions correct?</div>${radio('assumptions_correct', v.assumptions_correct, [['yes', 'Yes'], ['partly', 'Partly'], ['no', 'No']])}</div>
      ${field('Which assumptions were incorrect?', 'wrong_assumptions', { rows: 2, value: v.wrong_assumptions, hint: 'Optional. What did you treat as true that was not?' })}
      <div class="fieldset"><div style="font-weight:600">Did you experience any cognitive bias?</div><div class="hint muted small">Optional. Tick any that fit. These feed the Bias patterns chart in Analytics.</div><div class="biasgrid">${(P.biases || []).map((b) => html`<label class="biaschk"><input type="checkbox" name="bias" value="${b.key}" ${(v.biases || '').split(',').includes(b.key) ? raw('checked') : ''}><span><b>${b.title}</b><small>${b.hint}</small></span></label>`)}</div></div>
      ${scale('Judge the process, not the result: how good was your thinking at the time?', 'process_rating', v.process_rating, 'Weak', 'Strong', 'A good process can still have a bad outcome, and luck can hide a weak process.')}
      ${field('What factors did you overlook?', 'factors', { rows: 2, value: v.factors, hint: 'Optional. Things outside your view at the time.' })}${field('Other observations', 'observations', { rows: 2, value: v.observations, hint: 'Optional.' })}
      <p class="note small">${P.disclaimer}</p>${rprompts.map((p) => promptBox(p, rf(p.key)))}
      <div class="row end"><a class="btn ghost" href="#/decisions/${d.id}">Cancel</a><button class="btn primary" type="submit">${editReviewId ? 'Save changes' : 'Save review'}</button></div></form>`.__raw;
    const form = $('#rf');
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const g = (n) => form.elements[n].value.trim(); const sel = (n) => form.querySelector(`input[name="${n}"]:checked`)?.value || null; const pr = form.querySelector('input[name="process_rating"]:checked');
      const body = { review_date: g('review_date'), actual_outcome: g('actual_outcome'), match: sel('match'), lessons: g('lessons'), assumptions_correct: sel('assumptions_correct'), factors: g('factors'), observations: g('observations'),
        process_rating: pr ? +pr.value : null, wrong_assumptions: g('wrong_assumptions'), biases: $$('input[name="bias"]:checked', form).map((c) => c.value), reflections: $$('[name^="refl_"]', form).map((t) => ({ prompt_key: t.name.slice(5), answer: t.value.trim() })) };
      if (!editReviewId) body.recalled_reasoning = recalled;
      const fields = {}; if (!body.actual_outcome) fields.actual_outcome = 'Describe what happened.'; if (!body.match) fields.match = 'Choose how it compared.'; if (!body.lessons) fields.lessons = 'Write at least one lesson.';
      if (Object.keys(fields).length) { const m = $$('.fieldset', form)[0]; if (fields.match && m) { m.classList.add('invalid'); } return showErrors(form, { message: 'Please fill in the highlighted fields.', fields }); }
      await submitLock($('button[type=submit]', form), async () => { try { const r = editReviewId ? await api('PUT', '/reviews/' + editReviewId, body) : await api('POST', `/decisions/${id}/reviews`, body); toast(r.message); window.dispatchEvent(new Event('data-changed')); go('#/decisions/' + d.id); } catch (err) { showErrors(form, err); } });
    });
  }
  editReviewId ? full('') : blind();
}

/* ---------- six-month analysis ---------- */
export async function sixMonth(main) {
  const s = await api('GET', '/six-month');
  const card = (x) => html`<li class="item"><div style="flex:1;min-width:240px"><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta"><span class="chip">${x.category}</span><span class="muted small">Decided ${fdate(x.decision_date)}</span><span class="small muted">Confidence ${dots(x.confidence, 'Confidence')}</span></div></div></li>`;
  main.innerHTML = html`<div class="pagehead"><div><h1>Six-month review</h1><p class="muted">Decisions that have reached six months, and what happened to them. Today: ${fdate(s.today)}.</p></div></div>
  <p class="note">${s.note}</p>
  <div class="card"><h2>Ready for review (${s.needs_review.length})</h2>${s.needs_review.length ? html`<ul class="list">${s.needs_review.map((x) => html`<li class="item"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta"><span class="chip">${x.category}</span><span class="muted small">Six months reached ${fdate(x.six_month_date)}</span><span class="badge notdue">Outcome not recorded yet</span></div><p class="small muted" style="margin:.4rem 0 0">You expected: ${x.expected_outcome}</p></div><a class="btn primary" href="#/decisions/${x.id}/review">Record outcome</a></li>`)}</ul>` : html`<div class="empty"><h3>Nothing waiting</h3><p>Every decision that reached six months has an outcome.</p></div>`}</div>
  <div class="card"><h2>Analysed (${s.analyzed.length})</h2>${s.analyzed.length ? html`<ul class="list">${s.analyzed.map((x) => html`<li class="item" style="display:block"><div class="row between"><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="row">${matchBadge(x.match)}<span class="small">Confidence ${dots(x.confidence, 'Confidence')}</span></div></div>
    <div class="versus" style="margin:.7rem 0"><div class="then"><h4>You expected</h4>${nl(x.expected_outcome)}</div><div class="now"><h4>What happened</h4>${nl(x.actual_outcome)}</div></div><p class="small" style="margin:0"><b>Lesson:</b> ${x.lessons}</p></li>`)}</ul>` : html`<div class="empty"><h3>No analysed decisions yet</h3><p>Once you review a decision that has reached six months, it appears here.</p></div>`}</div>
  <div class="card"><h2>Coming up (${s.upcoming.length})</h2>${s.upcoming.length ? html`<ul class="list">${s.upcoming.slice(0, 12).map((x) => html`<li class="item"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta"><span class="muted small">Six-month mark ${fdate(x.six_month_date)}</span></div></div><span class="badge notdue">${x.days_left} days left</span></li>`)}</ul>` : html`<p class="muted">Nothing upcoming.</p>`}</div>
  <div class="card"><h2>Timeline</h2>${s.timeline.length ? html`<ol class="tl" style="padding-left:1.1rem">${s.timeline.map((x) => html`<li class="${({ 'Not Yet Due': 'notdue', Due: 'due', Overdue: 'overdue', Completed: 'done' })[x.status]}"><span class="small muted">${fdate(x.decision_date)}</span> &middot; <a href="#/decisions/${x.id}">${x.title}</a> ${statusBadge(x.status)} ${matchBadge(x.match)}</li>`)}</ol>` : html`<p class="muted">Your timeline appears here once you record decisions.</p>`}</div>`.__raw;
}

/* ---------- reports ---------- */
let charts = [];
export async function reports(main) {
  loadChart(); const r = await api('GET', '/reports'); charts.forEach((c) => c.destroy()); charts = [];
  const css = getComputedStyle(document.documentElement); const col = (v) => css.getPropertyValue(v).trim();
  const rd = r.risk_distribution || { low: 0, medium: 0, high: 0 }; const bp = r.bias_patterns || []; const cal = (r.calibration_pct || []).filter((c) => c.n);
  const chart = (id, title, sub, cls = '') => html`<section class="card ${cls}"><h2>${title}</h2>${sub ? html`<p class="small muted">${sub}</p>` : ''}<div class="chartbox"><canvas id="${id}" role="img" aria-label="${title}"></canvas></div></section>`;
  const empty = (title, msg) => html`<section class="card"><h2>${title}</h2><div class="empty" style="padding:2.5rem 1rem"><p class="small" style="margin:0">${msg}</p></div></section>`;
  main.innerHTML = html`<div class="pagehead"><div><h1>Analytics</h1><p class="muted">Patterns in how you decide, and how your predictions held up.</p></div><a class="btn" href="#/analysis">${icon('file')}Six-month report</a></div>
  <div class="grid g4" style="margin-bottom:1rem">${kpi('Decisions', r.total, 'layers', 'prim', `${r.pending} not reviewed yet`)}${kpi('Reviewed', r.reviewed, 'check', 'good', r.total ? `${Math.round((r.reviewed / r.total) * 100)}% of all decisions` : '')}
    ${kpi('Prediction accuracy', r.reviewed ? Math.round((r.outcomes.matched / r.reviewed) * 100) + '%' : '-', 'gauge', '', 'Outcomes that fully matched')}${kpi('Most common bias', bp[0]?.title || '-', 'alert', bp.length ? 'warn' : '', bp[0] ? `Noticed ${bp[0].count} time${bp[0].count === 1 ? '' : 's'}` : 'Tick biases when reviewing')}</div>
  <div class="card"><h2>What your data suggests</h2>${r.insights.length ? r.insights.map((i) => html`<div class="insight"><p><b>${i.text}</b></p><p class="small muted">${i.hint}</p></div>`) : html`<p class="muted">Insights appear after you have reviewed a few decisions (at least three in a group). Keep going.</p>`}
    <p class="note small">${r.note} These are simple counts, not AI predictions or a psychological assessment.</p></div>
  <div class="chartgrid">
    ${r.monthly.some((m) => m.avg_confidence_pct != null) ? chart('cTrend', 'Confidence trend', 'Your average confidence per month, when deciding.') : empty('Confidence trend', 'Set a confidence level on your decisions to see this.')}
    ${r.total ? chart('cCat', 'Decision distribution', 'All decisions by category.') : empty('Decision distribution', 'Record decisions to see this.')}
    ${cal.length ? chart('cCal', 'Confidence calibration', 'How sure you were vs. how often it actually matched. Well calibrated means the two bars are close.') : empty('Confidence calibration', 'Review decisions that have a confidence level to see this.')}
    ${r.reviewed ? chart('cOut', 'Decision outcomes', 'Expected vs actual: how your reviewed decisions turned out.') : empty('Decision outcomes', 'Complete a review to see this.')}
    ${rd.low + rd.medium + rd.high ? chart('cRisk', 'Risk distribution', 'How risky your decisions felt at the time.') : empty('Risk distribution', 'Set a risk level on your decisions to see this.')}
    ${bp.length ? chart('cBias', 'Bias patterns', 'Biases you noticed in yourself when reviewing.') : empty('Bias patterns', 'When you review a decision, tick any biases you noticed. They will be counted here.')}
    ${r.reviewed ? chart('cExp', 'Expected vs actual by category', 'Which areas your predictions hold up in.') : ''}
  </div>
  ${r.reviewed ? html`<div class="grid g2"><div class="card"><h2>Process vs. outcome</h2><p class="small muted">Decision quality is not the same as confidence or luck. You rate your process in each review.</p><div class="quad">
    <div><b>${r.quadrants.skill}</b>Strong process, good result</div><div><b>${r.quadrants.unlucky}</b>Strong process, disappointing result</div><div><b>${r.quadrants.lucky}</b>Weaker process, good result</div><div><b>${r.quadrants.learn}</b>Weaker process, disappointing result</div></div></div>
  <div class="card"><h2>Mood when deciding</h2>${r.moods.length ? html`<div class="tablewrap"><table><thead><tr><th>Mood</th><th>Reviewed</th><th>Matched</th></tr></thead><tbody>${r.moods.map((m) => html`<tr><td>${MOODS[m.mood]}</td><td>${m.n}</td><td>${m.match_rate}%</td></tr>`)}</tbody></table></div>` : html`<p class="muted">Add your mood when recording decisions to see this.</p>`}</div></div>` : ''}`.__raw;
  withChart(main, () => {
  Chart.defaults.color = col('--muted'); Chart.defaults.font.family = css.getPropertyValue('--font'); Chart.defaults.borderColor = col('--line');
  const C = { matched: col('--ok'), partial: col('--warn-solid'), not_matched: col('--info') };
  const PAL = [col('--primary'), col('--warn-solid'), col('--info'), col('--insight'), col('--danger'), col('--ok'), col('--notdue')];
  const mk = (id, cfg) => { const el = $('#' + id); if (el) charts.push(new Chart(el, { ...cfg, options: { maintainAspectRatio: false, responsive: true, ...cfg.options } })); };
  const pctAxis = { min: 0, max: 100, ticks: { callback: (v) => v + '%' } };
  const tm = r.monthly.filter((m) => m.avg_confidence_pct != null);
  mk('cTrend', { type: 'line', data: { labels: tm.map((m) => m.month), datasets: [{ label: 'Average confidence', data: tm.map((m) => m.avg_confidence_pct), borderColor: col('--primary'), backgroundColor: col('--primary-soft'), fill: true, tension: .35, pointRadius: 3 }] }, options: { scales: { y: pctAxis }, plugins: { legend: { display: false } } } });
  mk('cCat', { type: 'doughnut', data: { labels: r.by_category.map((c) => c.category), datasets: [{ data: r.by_category.map((c) => c.total), backgroundColor: PAL, borderWidth: 0 }] }, options: { cutout: '62%', plugins: { legend: { position: 'right' } } } });
  mk('cCal', { type: 'bar', data: { labels: cal.map((c) => `${c.label} (n=${c.n})`), datasets: [{ label: 'How sure you were', data: cal.map((c) => c.avg_confidence), backgroundColor: col('--primary') }, { label: 'How often it matched', data: cal.map((c) => c.match_rate), backgroundColor: col('--warn-solid') }] }, options: { scales: { y: pctAxis }, plugins: { legend: { position: 'bottom' } } } });
  mk('cOut', { type: 'doughnut', data: { labels: ['Successful (matched)', 'Partially successful', 'Unsuccessful (did not match)'], datasets: [{ data: [r.outcomes.matched, r.outcomes.partial, r.outcomes.not_matched], backgroundColor: [C.matched, C.partial, C.not_matched], borderWidth: 0 }] }, options: { cutout: '62%', plugins: { legend: { position: 'right' } } } });
  mk('cRisk', { type: 'bar', data: { labels: ['Low', 'Medium', 'High'], datasets: [{ label: 'Decisions', data: [rd.low, rd.medium, rd.high], backgroundColor: [col('--ok'), col('--warn-solid'), col('--danger')], borderRadius: 6, maxBarThickness: 56 }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { display: false } } } });
  mk('cBias', { type: 'bar', data: { labels: bp.map((b) => b.title), datasets: [{ label: 'Times noticed', data: bp.map((b) => b.count), backgroundColor: col('--insight'), borderRadius: 5, maxBarThickness: 22 }] }, options: { indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { display: false } } } });
  mk('cExp', { type: 'bar', data: { labels: r.by_category.map((c) => c.category), datasets: [['matched', 'Matched'], ['partial', 'Partly matched'], ['not_matched', 'Did not match']].map(([k, l]) => ({ label: l, data: r.by_category.map((c) => c[k]), backgroundColor: C[k] })) }, options: { scales: { x: { stacked: true }, y: { stacked: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } } });
  });
}

/* ---------- admin portal (own workspace: overview / users / activity) ---------- */
let adminCharts = [];
const ago = (t) => { if (!t) return 'Never'; const d = Math.floor((Date.now() - new Date(t.replace(' ', 'T') + 'Z')) / 86400000); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 30 ? `${d} days ago` : fdate(t.slice(0, 10)); };
const ini = (n) => n.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
export async function admin(main, section = 'overview') {
  if (state.user?.role !== 'admin') { main.innerHTML = html`<div class="card empty"><div class="ico">${icon('shield')}</div><h3>Admins only</h3><p>Your account does not have access to the admin portal.</p><a class="btn" href="#/">Go to my journal</a></div>`.__raw; return; }
  adminCharts.forEach((c) => c.destroy()); adminCharts = [];
  if (section === 'users') return adminUsers(main);
  loadChart(); const [s, ov] = await Promise.all([api('GET', '/admin/stats'), section === 'overview' ? api('GET', '/admin/users') : null]);
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const css = getComputedStyle(document.documentElement); const col = (v) => css.getPropertyValue(v).trim();
  const chartsOk = () => typeof Chart !== 'undefined' && (Chart.defaults.color = col('--muted'), Chart.defaults.font.family = css.getPropertyValue('--font'), true);
  const growth = (id) => chartsOk() && adminCharts.push(new Chart($('#' + id), { type: 'bar', data: { labels: s.months.map((m) => M[+m.slice(5) - 1]), datasets: [{ label: 'New users', data: s.signups, backgroundColor: col('--primary'), borderRadius: 4, maxBarThickness: 18 }, { label: 'Decisions', data: s.decisions_per_month, backgroundColor: col('--warn-solid'), borderRadius: 4, maxBarThickness: 18 }] },
    options: { maintainAspectRatio: false, responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: col('--line') } } } } }));

  if (section === 'activity') {
    main.innerHTML = html`<div class="pagehead"><div><div class="eyebrow">Admin</div><h1>Activity</h1><p class="muted">How the app is being used over time.</p></div></div>
    <div class="grid g4" style="margin-bottom:1rem">${kpi('New users (30 days)', s.new_users_30d, 'users', 'prim', `${s.users} accounts in total`)}${kpi('Active (30 days)', s.active_30d, 'clock', 'good', s.users ? `${Math.round((s.active_30d / s.users) * 100)}% of accounts` : '')}
      ${kpi('Review rate', s.decisions ? Math.round((s.reviews / s.decisions) * 100) + '%' : '-', 'check', '', 'Reviews per decision')}${kpi('Disabled accounts', s.disabled, 'alert', s.disabled ? 'warn' : '', `${s.admins} admin${s.admins === 1 ? '' : 's'}`)}</div>
    <div class="chartgrid"><section class="card"><h2>Growth</h2><p class="small muted">New users and decisions per month, last 12 months.</p><div class="chartbox"><canvas id="aGrowth" role="img" aria-label="Growth chart"></canvas></div></section>
      <section class="card"><h2>Decisions by category</h2><p class="small muted">Across all users. Sample data not counted.</p>${s.categories.length ? html`<div class="chartbox"><canvas id="aCat" role="img" aria-label="Decisions by category"></canvas></div>` : html`<div class="empty"><p class="small">No decisions yet.</p></div>`}</section></div>`.__raw;
    withChart(main, () => { growth('aGrowth');
    if (chartsOk() && $('#aCat')) adminCharts.push(new Chart($('#aCat'), { type: 'doughnut', data: { labels: s.categories.map((c) => c.category), datasets: [{ data: s.categories.map((c) => c.n), backgroundColor: [col('--primary'), col('--warn-solid'), col('--info'), col('--insight'), col('--danger'), col('--ok')], borderWidth: 0 }] }, options: { maintainAspectRatio: false, responsive: true, cutout: '62%', plugins: { legend: { position: 'right' } } } })); });
    return;
  }
  const { users } = ov;
  main.innerHTML = html`<div class="welcome"><div><div class="eyebrow" style="margin-bottom:.4rem">Admin portal</div><h1>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${state.user.name.split(' ')[0]}.</h1><p>An overview of accounts and usage across Decision Journal.</p></div><a class="btn primary" href="#/admin/users">${icon('users')}Manage users</a></div>
  <p class="note small privacy">${icon('shield')}<span>Privacy by design: you can see account details and counts, but never the text of anyone's decisions or reviews.</span></p>
  <div class="grid g4" style="margin-bottom:1rem">${kpi('Users', s.users, 'users', 'prim', `${s.new_users_30d} joined in the last 30 days`)}${kpi('Active users', s.active_30d, 'clock', 'good', 'Seen in the last 30 days')}
    ${kpi('Decisions', s.decisions, 'layers', '', 'Sample data not counted')}${kpi('Reviews', s.reviews, 'check', '', s.decisions ? `${Math.round((s.reviews / s.decisions) * 100)} per 100 decisions` : '')}</div>
  <div class="bento"><section class="card span-7"><div class="cardhead"><div><h2>Growth</h2><p class="muted small" style="margin:0">Last 12 months</p></div><a href="#/admin/activity">Activity</a></div><div class="chartbox sm"><canvas id="aGrowth" role="img" aria-label="Growth chart"></canvas></div></section>
    <section class="card span-5"><div class="cardhead"><h2>Newest accounts</h2><a href="#/admin/users">All users</a></div><ul class="list">${users.slice(0, 5).map((u) => html`<li class="item" style="padding:.6rem 0"><div class="row" style="flex-wrap:nowrap;gap:.6rem;min-width:0"><span class="avatar" style="width:30px;height:30px;font-size:.74rem">${ini(u.name)}</span><div style="min-width:0"><b style="font-weight:600;display:block">${u.name}</b><span class="muted small">${u.email}</span></div></div><div class="row" style="gap:.3rem">${u.role === 'admin' ? html`<span class="role admin">Admin</span>` : ''}${u.disabled ? html`<span class="role off">Disabled</span>` : ''}<span class="muted small">${ago(u.created_at)}</span></div></li>`)}</ul></section></div>`.__raw;
  withChart(main, () => growth('aGrowth'));
}

async function adminUsers(main) {
  let filter = 'all';
  main.innerHTML = html`<div class="pagehead"><div><div class="eyebrow">Admin</div><h1>Users</h1><p class="muted">Manage accounts: roles, access and removal.</p></div></div>
  <section class="card" style="padding:0;overflow:hidden"><div class="cardhead" style="padding:1rem 1.25rem .6rem;flex-wrap:wrap">
    <div class="seg" role="group" aria-label="Filter">${[['all', 'All'], ['admin', 'Admins'], ['active', 'Active'], ['disabled', 'Disabled']].map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${k === 'all'}">${l}</button>`)}</div>
    <label class="search" style="width:min(320px,100%)">${icon('search')}<input type="search" id="uq" placeholder="Search name or email" aria-label="Search users"></label></div>
    <p class="muted small" style="padding:0 1.25rem" id="ucount"></p>
    <div class="tablewrap"><table class="dt"><thead><tr><th>User</th><th>Role</th><th>Decisions</th><th>Reviews</th><th>Joined</th><th>Last active</th><th style="text-align:right">Actions</th></tr></thead><tbody id="ubody"></tbody></table></div></section>`.__raw;
  async function loadUsers() {
    let { users } = await api('GET', '/admin/users?q=' + encodeURIComponent($('#uq').value));
    users = users.filter((u) => filter === 'all' || (filter === 'admin' ? u.role === 'admin' : filter === 'disabled' ? u.disabled : !u.disabled));
    $('#ucount').textContent = `${users.length} account${users.length === 1 ? '' : 's'}`;
    $('#ubody').innerHTML = (users.length ? html`${users.map((u) => { const me = u.id === state.user.id; return html`<tr data-id="${u.id}" data-name="${u.name}">
      <td><div class="row" style="flex-wrap:nowrap;gap:.6rem"><span class="avatar" style="width:30px;height:30px;font-size:.74rem">${ini(u.name)}</span><div style="min-width:0"><b style="font-weight:600;display:block">${u.name}${me ? ' (you)' : ''}</b><span class="muted small">${u.email}</span></div></div></td>
      <td><div class="row" style="gap:.3rem"><span class="role ${u.role === 'admin' ? 'admin' : ''}">${u.role === 'admin' ? 'Admin' : 'User'}</span>${u.disabled ? html`<span class="role off">Disabled</span>` : ''}</div></td>
      <td>${u.decisions}<span class="ml"> decisions</span></td><td>${u.reviews}<span class="ml"> reviews</span></td><td class="muted"><span class="ml">Joined </span>${fdate(u.created_at.slice(0, 10))}</td><td class="muted"><span class="ml">Active </span>${ago(u.last_seen)}${u.sessions ? html`<div class="small" style="color:var(--ok)">${u.sessions} active session${u.sessions === 1 ? '' : 's'}</div>` : ''}</td>
      <td>${me ? html`<span class="muted small" style="display:block;text-align:right">-</span>` : html`<div class="acts">
        <button class="btn" data-act="role" data-val="${u.role === 'admin' ? 'user' : 'admin'}">${u.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>
        <button class="btn" data-act="disable" data-val="${u.disabled ? '0' : '1'}">${u.disabled ? 'Enable' : 'Disable'}</button>
        <button class="btn" data-act="logout" ${u.sessions ? '' : raw('disabled')}>Sign out</button>
        <button class="btn dangerline" data-act="delete">Delete</button></div>`}</td></tr>`; })}`
      : html`<tr><td colspan="7"><div class="empty" style="padding:1.5rem">No users match.</div></td></tr>`).__raw;
  }
  $('#ubody').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return; const tr = b.closest('tr'); const id = tr.dataset.id, name = tr.dataset.name;
    try {
      if (b.dataset.act === 'role') { if (!(await confirmDialog(b.dataset.val === 'admin' ? `Make ${name} an admin?` : `Remove admin rights from ${name}?`, b.dataset.val === 'admin' ? 'Admins can see all accounts and usage, and manage users.' : 'They will become a normal user.', 'Confirm'))) return; toast((await api('PATCH', '/admin/users/' + id, { role: b.dataset.val })).message); }
      if (b.dataset.act === 'disable') { if (b.dataset.val === '1' && !(await confirmDialog(`Disable ${name}?`, 'They will be signed out and cannot log in until you enable the account again. Their data is kept.', 'Disable'))) return; toast((await api('PATCH', '/admin/users/' + id, { disabled: b.dataset.val === '1' })).message); }
      if (b.dataset.act === 'logout') toast((await api('POST', `/admin/users/${id}/logout`)).message);
      if (b.dataset.act === 'delete') { if (!(await confirmDialog(`Delete ${name}'s account?`, 'This permanently deletes the account and all of their decisions and reviews. It cannot be undone.', 'Delete account'))) return; toast((await api('DELETE', '/admin/users/' + id)).message); }
      loadUsers();
    } catch (err) { toast(err.message, 'err'); }
  });
  $$('[data-f]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; $$('[data-f]').forEach((x) => x.setAttribute('aria-pressed', x === b)); loadUsers(); }));
  let t; $('#uq').value = state.pendingUserSearch || ''; state.pendingUserSearch = '';
  $('#uq').addEventListener('input', () => { clearTimeout(t); t = setTimeout(loadUsers, 250); });
  await loadUsers();
}

/* ---------- account ---------- */
export async function account(main) {
  main.innerHTML = html`<div class="pagehead"><div><h1>Account</h1><p class="muted">Your profile, your data, your privacy.</p></div></div>
  <form class="card" id="pf" novalidate><h2>Profile</h2>${field('Name', 'name', { req: true, value: state.user.name })}${field('Email', 'email', { type: 'email', req: true, value: state.user.email })}
    ${field('Current password', 'current_password', { type: 'password', hint: 'Only needed if you change your email.' })}<button class="btn primary" type="submit">Save profile</button></form>
  <div class="card"><h2>Your data</h2><p class="muted">Everything is stored in one file on this computer. Download a copy any time.</p><div class="row"><a class="btn" href="/api/export?format=json" download>Download everything (JSON)</a><a class="btn" href="/api/export?format=csv" download>Download decisions (CSV for Excel)</a></div></div>
  <div class="card"><h2>Sample data</h2><p class="muted">Load realistic example decisions to explore the app, then remove them when you are done.</p><div class="row"><button class="btn" id="ls">Load sample data</button><button class="btn dangerline" id="rs">Remove sample data</button></div></div>
  ${state.config.demo ? html`<div class="card"><h2>Demo tools</h2><p class="muted">Presentation only. Pretend time has passed to see reviews become due. Today in the app: <b id="appdate">${fdate(state.config.today)}</b></p><div class="row"><button class="btn" data-shift="30">+1 month</button><button class="btn" data-shift="183">+6 months</button><button class="btn" data-shift="-30">-1 month</button><button class="btn ghost" data-shift="0">Back to real date</button></div></div>` : ''}`.__raw;
  const f = $('#pf');
  f.addEventListener('submit', async (e) => { e.preventDefault(); await submitLock($('button', f), async () => { try { const r = await api('PUT', '/auth/profile', { name: f.elements.name.value, email: f.elements.email.value, current_password: f.elements.current_password.value }); state.user = r.user; toast(r.message); window.dispatchEvent(new Event('profile')); f.elements.current_password.value = ''; } catch (err) { showErrors(f, err); } }); });
  $('#ls').addEventListener('click', async () => { try { toast((await api('POST', '/sample')).message); } catch (e) { toast(e.message, 'err'); } });
  $('#rs').addEventListener('click', async () => { if (await confirmDialog('Remove sample data?', 'Only sample decisions are removed.', 'Remove')) toast((await api('DELETE', '/sample')).message); });
  $$('[data-shift]').forEach((b) => b.addEventListener('click', async () => { try { const n = +b.dataset.shift; const r = await api('POST', '/demo/shift', n === 0 ? { days: 0, reset: true } : { days: n }); state.config.today = r.today; $('#appdate').textContent = fdate(r.today); toast(r.message); } catch (e) { toast(e.message, 'err'); } }));
}
