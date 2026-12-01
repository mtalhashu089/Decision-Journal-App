// Edit / delete an existing review (FR-21). Ownership is checked through the parent decision.
const express = require('express');
const { AppError, parseBody, toId } = require('../util');
const { reviewSchema } = require('../logic');
const RCOLS = ['review_date', 'actual_outcome', 'match', 'lessons', 'assumptions_correct', 'factors', 'observations', 'recalled_reasoning', 'process_rating', 'wrong_assumptions', 'biases'];

module.exports = function reviewRoutes(db, getToday) {
  const r = express.Router();
  const find = (id, uid) => db.prepare('SELECT v.*, d.decision_date FROM reviews v JOIN decisions d ON d.id = v.decision_id WHERE v.id = ? AND d.user_id = ?').get(id, uid);

  r.get('/:id', (req, res) => {
    const v = find(toId(req.params.id), req.user.id);
    if (!v) throw new AppError(404, 'Review not found.');
    v.reflections = db.prepare('SELECT * FROM reflections WHERE review_id = ?').all(v.id);
    res.json({ review: v });
  });

  r.put('/:id', (req, res) => {
    const cur = find(toId(req.params.id), req.user.id);
    if (!cur) throw new AppError(404, 'Review not found.');
    const p = parseBody(reviewSchema.partial(), req.body);
    const next = { ...cur }; for (const c of RCOLS) if (c in (req.body || {})) next[c] = p[c] ?? null;
    if (next.review_date < cur.decision_date || next.review_date > getToday()) throw new AppError(400, 'Review date must be between the decision date and today.', { review_date: 'Invalid date.' });
    db.prepare(`UPDATE reviews SET ${RCOLS.map((c) => c + ' = ?').join(',')}, updated_at = datetime('now') WHERE id = ?`).run(...RCOLS.map((c) => next[c] ?? null), cur.id);
    if (p.reflections) {
      db.prepare('DELETE FROM reflections WHERE review_id = ?').run(cur.id);
      const ins = db.prepare("INSERT INTO reflections (decision_id, review_id, stage, prompt_key, answer) VALUES (?,?, 'review', ?, ?)");
      for (const x of p.reflections) if (x.answer) ins.run(cur.decision_id, cur.id, x.prompt_key, x.answer);
    }
    res.json({ message: 'Review updated.' });
  });

  r.delete('/:id', (req, res) => {
    const cur = find(toId(req.params.id), req.user.id);
    if (!cur) throw new AppError(404, 'Review not found.');
    db.prepare('DELETE FROM reviews WHERE id = ?').run(cur.id);
    res.json({ message: 'Review deleted.' });
  });
  return r;
};
