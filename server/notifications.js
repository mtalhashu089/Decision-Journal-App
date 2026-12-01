// Live review reminders over Server-Sent Events (SSE).
// The browser keeps one connection open at /api/notifications/stream. The server pushes the list of
// due / overdue reviews as soon as it changes: when the user saves, edits or deletes something, and
// when a review date arrives (checked every minute). No extra packages needed.
const { daysBetween } = require('./logic');

module.exports = function notifications(db, getToday) {
  const clients = new Map();            // userId -> Set of open responses
  const last = new Map();               // userId -> last payload sent (to skip duplicates)

  function snapshot(userId) {
    const t = getToday();
    const rows = db.prepare(`SELECT id, title, review_date FROM decisions d
      WHERE user_id = ? AND review_date <= ? AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.decision_id = d.id)
      ORDER BY review_date ASC LIMIT 20`).all(userId, t);
    return rows.map((d) => ({ id: d.id, title: d.title, review_date: d.review_date, status: d.review_date < t ? 'Overdue' : 'Due', days_overdue: daysBetween(d.review_date, t) }));
  }
  function push(userId, force = false) {
    const set = clients.get(userId); if (!set || !set.size) return;
    const items = snapshot(userId); const body = JSON.stringify({ count: items.length, items });
    if (!force && last.get(userId) === body) return;
    last.set(userId, body);
    for (const res of set) res.write(`event: reviews\ndata: ${body}\n\n`);
  }

  // GET /api/notifications/stream (behind requireAuth)
  function stream(req, res) {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders?.();
    res.write('retry: 10000\n\n');
    const uid = req.user.id;
    if (!clients.has(uid)) clients.set(uid, new Set());
    clients.get(uid).add(res);
    push(uid, true);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);      // keeps proxies from closing the connection
    req.on('close', () => { clearInterval(ping); const s = clients.get(uid); s?.delete(res); if (s && !s.size) { clients.delete(uid); last.delete(uid); } });
  }

  // After any change to decisions/reviews, tell that user's open tabs straight away.
  function afterChange(req, res, next) {
    if (req.method !== 'GET') res.on('finish', () => { if (req.user && res.statusCode < 400) push(req.user.id); });
    next();
  }

  const timer = setInterval(() => { for (const uid of clients.keys()) push(uid); }, 60000);
  timer.unref?.();
  return { stream, afterChange, push, count: () => [...clients.values()].reduce((a, s) => a + s.size, 0) };
};
