// Shared helpers: safe HTML templating, API client, toasts, formatting.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const raw = (s) => ({ __raw: s });
const fmtVal = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(fmtVal).join('') : typeof v === 'object' && '__raw' in v ? v.__raw : esc(v));
// html`...` escapes every ${value} automatically, so user text can never run as code (XSS protection).
export const html = (s, ...v) => raw(s.reduce((o, x, i) => o + x + (i < v.length ? fmtVal(v[i]) : ''), ''));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export class ApiError extends Error { constructor(msg, status, fields) { super(msg); this.status = status; this.fields = fields || {}; } }
export async function api(method, url, body) {
  let res;
  try {
    res = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'DecisionJournal' }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new ApiError('Cannot reach the app. Check that it is still running, then try again.', 0); }
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/auth/')) window.dispatchEvent(new CustomEvent('session-ended'));
    throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status, data.fields);
  }
  return data;
}
export function toast(msg, type = 'ok') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), type === 'err' ? 6000 : 3500);
}
export function confirmDialog(title, text, okLabel = 'Delete') {
  return new Promise((resolve) => {
    const d = document.createElement('dialog'); d.className = 'dialog';
    d.innerHTML = html`<h2>${title}</h2><p>${text}</p><div class="row end"><button class="btn" value="no">Keep it</button><button class="btn danger" value="yes">${okLabel}</button></div>`.__raw;
    d.addEventListener('click', (e) => { const v = e.target.value; if (v) { d.close(); resolve(v === 'yes'); } });
    d.addEventListener('cancel', () => resolve(false)); d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  });
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fdate = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d} ${MON[+m - 1]} ${y}`; };
export const pad = (n) => String(n).padStart(2, '0');
export function addMonths(s, n) {
  const [y, m, d] = s.split('-').map(Number); const t = new Date(y, m - 1 + n, 1);
  t.setDate(Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export const MATCH = { matched: 'Matched', partial: 'Partly matched', not_matched: 'Did not match' };
export const STATUS_CLASS = { 'Not Yet Due': 'notdue', Due: 'due', Overdue: 'overdue', Completed: 'done' };
export const statusBadge = (s) => html`<span class="badge ${STATUS_CLASS[s]}">${s}</span>`;
export const matchBadge = (m) => (m ? html`<span class="badge m-${m}">${MATCH[m]}</span>` : '');
export const dueText = (d) => d.status === 'Completed' ? 'Review completed' : d.days_to_review > 0 ? `Review in ${d.days_to_review} day${d.days_to_review === 1 ? '' : 's'}` : d.days_to_review === 0 ? 'Review is due today' : `Review overdue by ${-d.days_to_review} day${d.days_to_review === -1 ? '' : 's'}`;
export const dots = (n, label) => n ? html`<span class="dots" title="${label}: ${n} of 5" aria-label="${label}: ${n} of 5">${[1, 2, 3, 4, 5].map((i) => html`<i class="${i <= n ? 'on' : ''}"></i>`)}</span>` : html`<span class="muted">not rated</span>`;
export const CATEGORIES = ['Education', 'Career', 'Business', 'Finance', 'Personal', 'Other'];
export const MOODS = { calm: 'Calm', excited: 'Excited', stressed: 'Stressed', rushed: 'In a rush', tired: 'Tired', pressured: 'Under pressure' };
export const nl = (s) => html`<span class="pre">${s}</span>`;

// Lucide-style line icons (24px grid, 1.75 stroke). Inline so the app works offline.
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  list: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  hourglass: '<path d="M6 2h12M6 22h12M7 2v4l5 6-5 6v4M17 2v4l-5 6 5 6v4"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  gauge: '<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M8 7h8"/>',
};
export const icon = (n) => raw(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`);
// small horizontal level meter for 1-5 ratings (confidence / risk)
export const level = (n, label, kind = 'conf') => n ? html`<span class="lvl" title="${label}: ${n} of 5" aria-label="${label}: ${n} of 5"><i style="--w:${n * 20}%;--c:${kind === 'risk' ? (n >= 4 ? 'var(--danger)' : n === 3 ? 'var(--warn-solid)' : 'var(--primary)') : 'var(--primary)'}"></i>${n}/5</span>` : html`<span class="muted small">-</span>`;
export const confPct = (x) => (x.confidence_pct != null ? x.confidence_pct : x.confidence ? x.confidence * 20 : null);
export const pctLevel = (p) => p != null ? html`<span class="lvl" title="Confidence: ${p}%" aria-label="Confidence: ${p}%"><i style="--w:${p}%"></i>${p}%</span>` : html`<span class="muted small">-</span>`;
export const RISK = (n) => (!n ? '' : n <= 2 ? 'Low' : n === 3 ? 'Medium' : 'High');
