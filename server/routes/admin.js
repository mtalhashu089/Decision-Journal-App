// Admin portal API. Only users with role = 'admin' can reach it.
// Privacy by design: admins see account data and counts, never the text of anyone's decisions or reviews.
const express = require('express');
const { AppError, toId } = require('../util');

module.exports = function adminRoutes(db) {
  const r = express.Router();
  r.use((req, res, next) => (req.user?.role === 'admin' ? next() : next(new AppError(403, 'Only administrators can open this page.'))));

  const month = (offset) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - offset); return d.toISOString().slice(0, 7); };
  const one = (sql, ...a) => Object.values(db.prepare(sql).get(...a))[0];

  r.get('/stats', (req, res) => {
    const since30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 19).replace('T', ' ');
    const months = Array.from({ length: 12 }, (_, i) => month(11 - i));
    const per = (sql) => { const rows = db.prepare(sql).all(); return months.map((m) => rows.find((x) => x.m === m)?.n || 0); };
    res.json({
      users: one('SELECT COUNT(*) FROM users'),
      admins: one("SELECT COUNT(*) FROM users WHERE role = 'admin'"),
      disabled: one('SELECT COUNT(*) FROM users WHERE disabled = 1'),
      new_users_30d: one('SELECT COUNT(*) FROM users WHERE created_at >= ?', since30),
      active_30d: one('SELECT COUNT(*) FROM users WHERE last_seen >= ?', since30),
      decisions: one('SELECT COUNT(*) FROM decisions WHERE is_sample = 0'),
      reviews: one('SELECT COUNT(*) FROM reviews v JOIN decisions d ON d.id = v.decision_id WHERE d.is_sample = 0'),
      months,
      signups: per("SELECT substr(created_at,1,7) m, COUNT(*) n FROM users GROUP BY m"),
      decisions_per_month: per("SELECT substr(created_at,1,7) m, COUNT(*) n FROM decisions WHERE is_sample = 0 GROUP BY m"),
      categories: db.prepare('SELECT category, COUNT(*) n FROM decisions WHERE is_sample = 0 GROUP BY category ORDER BY n DESC').all(),
    });
  });

  r.get('/users', (req, res) => {
    const q = `%${String(req.query.q || '').trim().toLowerCase()}%`;
    const users = db.prepare(`SELECT u.id, u.name, u.email, u.role, u.disabled, u.created_at, u.last_seen,
        (SELECT COUNT(*) FROM decisions d WHERE d.user_id = u.id AND d.is_sample = 0) AS decisions,
        (SELECT COUNT(*) FROM reviews v JOIN decisions d ON d.id = v.decision_id WHERE d.user_id = u.id AND d.is_sample = 0) AS reviews,
        (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS sessions
      FROM users u WHERE lower(u.name) LIKE ? OR lower(u.email) LIKE ? ORDER BY u.created_at DESC, u.id DESC`).all(Date.now(), q, q);
    res.json({ users });
  });

  const target = (req) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(toId(req.params.id));
    if (!u) throw new AppError(404, 'User not found.');
    if (u.id === req.user.id) throw new AppError(400, 'You cannot change or remove your own admin account here.');
    return u;
  };

  r.patch('/users/:id', (req, res) => {
    const u = target(req); const b = req.body || {};
    if ('role' in b) {
      if (!['user', 'admin'].includes(b.role)) throw new AppError(400, 'Role must be "user" or "admin".');
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(b.role, u.id);
    }
    if ('disabled' in b) {
      db.prepare('UPDATE users SET disabled = ? WHERE id = ?').run(b.disabled ? 1 : 0, u.id);
      if (b.disabled) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    }
    res.json({ message: `${u.name} updated.` });
  });

  r.post('/users/:id/logout', (req, res) => {
    const u = target(req);
    const n = db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id).changes;
    res.json({ message: `${u.name} was signed out of ${n} device${n === 1 ? '' : 's'}.` });
  });

  r.delete('/users/:id', (req, res) => {
    const u = target(req);
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id);           // cascades to sessions, decisions, reviews
    res.json({ message: `${u.name}'s account and all their data were deleted.` });
  });
  return r;
};
