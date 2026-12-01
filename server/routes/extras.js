// Sample data helpers and demo-only time travel (for presentations).
const express = require('express');
const { AppError, parseBody } = require('../util');
const { insertSamples } = require('../sample');
const { z } = require('../logic');

module.exports = function extraRoutes(db, getToday, demo) {
  const r = express.Router();
  r.post('/sample', (req, res) => {
    if (db.prepare('SELECT 1 FROM decisions WHERE user_id = ? AND is_sample = 1').get(req.user.id)) throw new AppError(409, 'Sample data is already loaded.');
    const n = insertSamples(db, req.user.id, getToday());
    res.status(201).json({ message: `${n} sample decisions added. You can remove them any time.` });
  });
  r.delete('/sample', (req, res) => {
    const i = db.prepare('DELETE FROM decisions WHERE user_id = ? AND is_sample = 1').run(req.user.id);
    res.json({ message: `Removed ${i.changes} sample decisions.` });
  });
  r.post('/demo/shift', (req, res) => {
    if (!demo) throw new AppError(403, 'Demo tools are switched off.');
    const { days } = parseBody(z.object({ days: z.number().int().min(-3650).max(3650) }), req.body);
    const cur = Number(db.prepare("SELECT value FROM settings WHERE key = 'offset'").get()?.value || 0);
    const next = req.body.reset ? 0 : cur + days;
    db.prepare("INSERT INTO settings (key, value) VALUES ('offset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(next));
    res.json({ today: getToday(), message: next === 0 ? 'Back to the real date.' : `Pretending today is ${getToday()}.` });
  });
  return r;
};
