// Decision management: create, read, update, delete, search/filter (FR-06..12, FR-20).
const express = require('express');
const { AppError, parseBody, toId } = require('../util');
const { decisionSchema, pctToFive, addMonths, reviewStatus, daysBetween, isRealDate } = require('../logic');

const COLS = ['title', 'description', 'category', 'decision_date', 'selected_option', 'reasons', 'expected_outcome', 'alternatives',
  'evidence', 'assumptions', 'confidence', 'risk', 'mood', 'premortem', 'notes', 'review_date', 'confidence_pct', 'rejected_reasons', 'timeframe'];

module.exports = function decisionRoutes(db, getToday) {
  const r = express.Router();

  // Every lookup includes user_id => other users' records simply do not exist for you (FR-04).
  const own = (id, uid) => db.prepare('SELECT * FROM decisions WHERE id = ? AND user_id = ?').get(id, uid);
  const decorate = (d, count, latest) => {
    const t = getToday();
    return { ...d, status: reviewStatus(d.review_date, count, t), review_count: count, latest_match: latest || null,
      six_month_date: addMonths(d.decision_date, 6), days_to_review: daysBetween(t, d.review_date) };
  };
  function saveReflections(decisionId, reviewId, stage, list) {
    if (!list) return;
    const del = reviewId ? db.prepare('DELETE FROM reflections WHERE review_id = ?') : db.prepare("DELETE FROM reflections WHERE decision_id = ? AND stage = 'decision'");
    del.run(reviewId || decisionId);
    const ins = db.prepare('INSERT INTO reflections (decision_id, review_id, stage, prompt_key, answer) VALUES (?,?,?,?,?)');
    for (const x of list) if (x.answer) ins.run(decisionId, reviewId || null, stage, x.prompt_key, x.answer);
  }

  r.get('/', (req, res) => {
    const { q, category, status, outcome, from, to, sort } = req.query;
    const rows = db.prepare(`SELECT d.*, (SELECT COUNT(*) FROM reviews r WHERE r.decision_id = d.id) AS rc,
      (SELECT match FROM reviews r WHERE r.decision_id = d.id ORDER BY review_date DESC, id DESC LIMIT 1) AS lm
      FROM decisions d WHERE d.user_id = ?`).all(req.user.id);
    let list = rows.map((d) => decorate(d, d.rc, d.lm));
    if (q) { const s = String(q).toLowerCase(); list = list.filter((d) => d.title.toLowerCase().includes(s)); }
    if (category) list = list.filter((d) => d.category === category);
    if (status) list = list.filter((d) => d.status === status);
    if (outcome) list = list.filter((d) => (outcome === 'none' ? !d.latest_match : d.latest_match === outcome));
    if (from && isRealDate(from)) list = list.filter((d) => d.decision_date >= from);
    if (to && isRealDate(to)) list = list.filter((d) => d.decision_date <= to);
    const key = { review: 'review_date', title: 'title' }[sort] || 'decision_date';
    list.sort((a, b) => (key === 'title' ? a.title.localeCompare(b.title) : key === 'review_date' ? a.review_date.localeCompare(b.review_date) : b.decision_date.localeCompare(a.decision_date)));
    const total = list.length, limit = Math.min(Number(req.query.limit) || 100, 500), offset = Number(req.query.offset) || 0;
    res.json({ total, decisions: list.slice(offset, offset + limit) });
  });

  r.post('/', (req, res) => {
    const d = parseBody(decisionSchema, req.body);
    if (d.confidence_pct != null) d.confidence = pctToFive(d.confidence_pct);
    const reviewDate = d.review_date || addMonths(d.decision_date, 6);
    if (reviewDate < d.decision_date) throw new AppError(400, 'Review date cannot be earlier than the decision date.', { review_date: 'Must not be before the decision date.' });
    const info = db.prepare(`INSERT INTO decisions (user_id, ${COLS.join(',')}) VALUES (?, ${COLS.map(() => '?').join(',')})`)
      .run(req.user.id, ...COLS.map((c) => (c === 'review_date' ? reviewDate : d[c] ?? null)));
    saveReflections(info.lastInsertRowid, null, 'decision', d.reflections);
    res.status(201).json({ id: info.lastInsertRowid, message: 'Decision saved.' });
  });

  r.get('/:id', (req, res) => {
    const d = own(toId(req.params.id), req.user.id);
    if (!d) throw new AppError(404, 'Decision not found.');
    const reviews = db.prepare('SELECT * FROM reviews WHERE decision_id = ? ORDER BY review_date ASC, id ASC').all(d.id);
    const refl = db.prepare('SELECT * FROM reflections WHERE decision_id = ?').all(d.id);
    const full = decorate(d, reviews.length, reviews.length ? reviews[reviews.length - 1].match : null);
    full.reflections = refl.filter((x) => x.stage === 'decision');
    full.reviews = reviews.map((v) => ({ ...v, reflections: refl.filter((x) => x.review_id === v.id) }));
    res.json({ decision: full });
  });

  r.put('/:id', (req, res) => {
    const cur = own(toId(req.params.id), req.user.id);
    if (!cur) throw new AppError(404, 'Decision not found.');
    const parsed = parseBody(decisionSchema.partial(), req.body);
    const sent = COLS.filter((c) => c in (req.body || {}));          // only change what was actually sent
    const next = { ...cur }; for (const c of sent) next[c] = parsed[c] ?? null;
    if (sent.includes('confidence_pct')) next.confidence = pctToFive(next.confidence_pct);
    else if (sent.includes('confidence')) next.confidence_pct = null;
    if (next.review_date < next.decision_date) throw new AppError(400, 'Review date cannot be earlier than the decision date.', { review_date: 'Must not be before the decision date.' });
    for (const c of ['title', 'description', 'selected_option', 'reasons', 'expected_outcome']) if (!next[c]) throw new AppError(400, `${c.replace('_', ' ')} is required.`);
    db.prepare(`UPDATE decisions SET ${COLS.map((c) => c + ' = ?').join(',')}, updated_at = datetime('now') WHERE id = ? AND user_id = ?`)
      .run(...COLS.map((c) => next[c] ?? null), cur.id, req.user.id);
    saveReflections(cur.id, null, 'decision', parsed.reflections);
    res.json({ message: 'Decision updated.' });
  });

  r.delete('/:id', (req, res) => {
    const info = db.prepare('DELETE FROM decisions WHERE id = ? AND user_id = ?').run(toId(req.params.id), req.user.id);
    if (!info.changes) throw new AppError(404, 'Decision not found.');
    res.json({ message: 'Decision deleted.' });
  });

  // Reviews (FR-15, FR-16, FR-21). Original decision text is never touched by review edits.
  const { reviewSchema } = require('../logic');
  const RCOLS = ['review_date', 'actual_outcome', 'match', 'lessons', 'assumptions_correct', 'factors', 'observations', 'recalled_reasoning', 'process_rating', 'wrong_assumptions', 'biases'];
  r.post('/:id/reviews', (req, res) => {
    const d = own(toId(req.params.id), req.user.id);
    if (!d) throw new AppError(404, 'Decision not found.');
    const v = parseBody(reviewSchema, req.body);
    v.review_date = v.review_date || getToday();
    if (v.review_date < d.decision_date) throw new AppError(400, 'Review date cannot be before the decision date.', { review_date: 'Too early.' });
    if (v.review_date > getToday()) throw new AppError(400, 'Review date cannot be in the future.', { review_date: 'Cannot be in the future.' });
    const info = db.prepare(`INSERT INTO reviews (decision_id, ${RCOLS.join(',')}) VALUES (?, ${RCOLS.map(() => '?').join(',')})`).run(d.id, ...RCOLS.map((c) => v[c] ?? null));
    saveReflections(d.id, info.lastInsertRowid, 'review', v.reflections);
    res.status(201).json({ id: info.lastInsertRowid, message: 'Review saved.' });
  });
  return r;
};
