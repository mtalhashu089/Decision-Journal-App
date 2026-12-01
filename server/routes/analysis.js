// Dashboard, six-month analysis, reports, insights, export (FR-05, FR-16, FR-18, FR-19).
const express = require('express');
const { addMonths, reviewStatus, daysBetween, CATEGORIES } = require('../logic');
const { prompts, disclaimer, biases } = require('../prompts');
const confPct = (d) => (d.confidence_pct != null ? d.confidence_pct : d.confidence ? d.confidence * 20 : null);

const RATE_NOTE = 'These figures describe what you recorded. They do not prove that confidence, mood or any other factor caused an outcome.';

module.exports = function analysisRoutes(db, getToday) {
  const r = express.Router();

  function load(uid) {
    const t = getToday();
    return db.prepare(`SELECT d.*, (SELECT COUNT(*) FROM reviews x WHERE x.decision_id = d.id) AS rc,
        v.match, v.process_rating, v.assumptions_correct, v.review_date AS reviewed_on, v.actual_outcome, v.lessons, v.recalled_reasoning
      FROM decisions d LEFT JOIN reviews v ON v.id = (SELECT id FROM reviews WHERE decision_id = d.id ORDER BY review_date DESC, id DESC LIMIT 1)
      WHERE d.user_id = ?`).all(uid).map((d) => ({ ...d, status: reviewStatus(d.review_date, d.rc, t), six_month_date: addMonths(d.decision_date, 6) }));
  }
  const brief = (d) => ({ id: d.id, title: d.title, category: d.category, decision_date: d.decision_date, review_date: d.review_date, status: d.status,
    six_month_date: d.six_month_date, confidence: d.confidence, confidence_pct: confPct(d), risk: d.risk, match: d.match || null });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);

  r.get('/dashboard', (req, res) => {
    const t = getToday(), all = load(req.user.id);
    const outcomes = { matched: 0, partial: 0, not_matched: 0 };
    all.forEach((d) => { if (d.match) outcomes[d.match]++; });
    const attention = all.filter((d) => d.status === 'Due' || d.status === 'Overdue').sort((a, b) => a.review_date.localeCompare(b.review_date)).slice(0, 5)
      .map((d) => ({ ...brief(d), days_overdue: daysBetween(d.review_date, t) }));
    res.json({
      today: t, total: all.length,
      pending: all.filter((d) => d.status !== 'Completed').length,
      completed: all.filter((d) => d.status === 'Completed').length,
      due_now: all.filter((d) => d.status === 'Due' || d.status === 'Overdue').length,
      awaiting_six_month: all.filter((d) => d.six_month_date <= t && d.rc === 0).length,
      outcomes, attention,
      recent: [...all].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id).slice(0, 5).map(brief),
      has_sample: all.some((d) => d.is_sample),
      avg_confidence: (() => { const c = all.filter((d) => d.confidence); return c.length ? Math.round((c.reduce((a, d) => a + d.confidence, 0) / c.length) * 10) / 10 : null; })(),
      avg_confidence_pct: (() => { const c = all.map(confPct).filter((x) => x != null); return c.length ? Math.round(c.reduce((a, b) => a + b, 0) / c.length) : null; })(),
      upcoming: all.filter((d) => d.status === 'Not Yet Due').sort((a, b) => a.review_date.localeCompare(b.review_date)).slice(0, 5)
        .map((d) => ({ ...brief(d), days_left: daysBetween(t, d.review_date) })),
      activity: (() => { const out = []; const [y, m] = t.split('-').map(Number);
        for (let i = 11; i >= 0; i--) { const dt = new Date(y, m - 1 - i, 1); const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; out.push({ month: k, count: all.filter((d) => d.decision_date.startsWith(k)).length }); }
        return out; })(),
    });
  });

  r.get('/six-month', (req, res) => {
    const t = getToday(), all = load(req.user.id);
    const reached = all.filter((d) => d.six_month_date <= t);
    const item = (d) => ({ ...brief(d), selected_option: d.selected_option, reasons: d.reasons, expected_outcome: d.expected_outcome,
      outcome_recorded: d.rc > 0, actual_outcome: d.actual_outcome, lessons: d.lessons, reviewed_on: d.reviewed_on, process_rating: d.process_rating });
    res.json({
      today: t,
      needs_review: reached.filter((d) => d.rc === 0).sort((a, b) => a.six_month_date.localeCompare(b.six_month_date)).map(item),
      analyzed: reached.filter((d) => d.rc > 0).sort((a, b) => b.six_month_date.localeCompare(a.six_month_date)).map(item),
      upcoming: all.filter((d) => d.six_month_date > t).sort((a, b) => a.six_month_date.localeCompare(b.six_month_date))
        .map((d) => ({ ...brief(d), days_left: daysBetween(t, d.six_month_date) })),
      timeline: [...all].sort((a, b) => a.decision_date.localeCompare(b.decision_date)).map(brief),
      note: 'Missing outcomes are shown as "not recorded yet". The app never guesses or predicts results.',
    });
  });

  r.get('/reports', (req, res) => {
    const all = load(req.user.id), reviewed = all.filter((d) => d.match);
    const count = (list) => ({ n: list.length, matched: list.filter((d) => d.match === 'matched').length,
      partial: list.filter((d) => d.match === 'partial').length, not_matched: list.filter((d) => d.match === 'not_matched').length });
    const rate = (c) => pct(c.matched, c.n);
    const by_category = CATEGORIES.map((c) => ({ category: c, total: all.filter((d) => d.category === c).length, ...count(reviewed.filter((d) => d.category === c)) })).filter((x) => x.total);
    const calibration = [1, 2, 3, 4, 5].map((k) => { const c = count(reviewed.filter((d) => d.confidence === k)); return { confidence: k, ...c, match_rate: rate(c) }; });
    const months = {};
    all.forEach((d) => { const m = d.decision_date.slice(0, 7); (months[m] ||= { month: m, count: 0, conf: [] }).count++; if (confPct(d) != null) months[m].conf.push(confPct(d)); });
    const monthly = Object.values(months).sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({ month: m.month, count: m.count, avg_confidence_pct: m.conf.length ? Math.round(m.conf.reduce((a, b) => a + b, 0) / m.conf.length) : null }));
    // confidence calibration on the 0-100% scale: how sure you were vs how often it matched
    const calibration_pct = [[0, 40, 'Under 40%'], [41, 60, '41-60%'], [61, 80, '61-80%'], [81, 100, 'Over 80%']].map(([lo, hi, label]) => {
      const l = reviewed.filter((d) => { const p = confPct(d); return p != null && p >= lo && p <= hi; }); const c = count(l);
      return { label, n: c.n, avg_confidence: c.n ? Math.round(l.reduce((a, d) => a + confPct(d), 0) / c.n) : null, match_rate: rate(c) }; });
    const risk_distribution = { low: all.filter((d) => d.risk && d.risk <= 2).length, medium: all.filter((d) => d.risk === 3).length, high: all.filter((d) => d.risk >= 4).length, unrated: all.filter((d) => !d.risk).length };
    const ids = all.map((d) => d.id);
    const brows = ids.length ? db.prepare(`SELECT biases FROM reviews WHERE decision_id IN (${ids.map(() => '?').join(',')}) AND biases != ''`).all(...ids) : [];
    const bias_patterns = biases.map((b) => ({ key: b.key, title: b.title, count: brows.filter((x) => x.biases.split(',').includes(b.key)).length })).filter((b) => b.count).sort((a, b) => b.count - a.count);
    const high_risk = count(reviewed.filter((d) => d.risk >= 4));
    const rated = reviewed.filter((d) => d.process_rating);
    const quadrants = { skill: 0, unlucky: 0, lucky: 0, learn: 0 };   // self-rated process vs. outcome
    rated.forEach((d) => { const goodP = d.process_rating >= 4, goodO = d.match === 'matched'; quadrants[goodP ? (goodO ? 'skill' : 'unlucky') : (goodO ? 'lucky' : 'learn')]++; });
    const mood = {};
    reviewed.filter((d) => d.mood).forEach((d) => { (mood[d.mood] ||= []).push(d); });
    const moods = Object.entries(mood).map(([m, l]) => ({ mood: m, ...count(l), match_rate: rate(count(l)) }));

    // Transparent rule-based insights (no AI, no prediction). Each needs enough data to be shown.
    const insights = [];
    const hi = count(reviewed.filter((d) => d.confidence >= 4)), lo = count(reviewed.filter((d) => d.confidence && d.confidence <= 3));
    if (hi.n >= 3 && lo.n >= 3) {
      const a = rate(hi), b = rate(lo);
      insights.push({ type: 'calibration', text: `Decisions you rated high confidence (4-5) matched expectations ${a}% of the time (${hi.n} reviewed), compared with ${b}% for confidence 1-3 (${lo.n} reviewed).`,
        hint: a < b ? 'Your high-confidence calls did not do better than your cautious ones. Next time, ask "what would change my mind?" before rating 4 or 5.' : 'Your confidence tracked results reasonably well in this data.' });
    }
    const cats = by_category.filter((c) => c.n >= 3).map((c) => ({ ...c, r: rate(c) })).sort((a, b) => b.r - a.r);
    if (cats.length >= 2) insights.push({ type: 'category', text: `Your recorded outcomes matched expectations most often in ${cats[0].category} (${cats[0].r}%) and least often in ${cats[cats.length - 1].category} (${cats[cats.length - 1].r}%).`, hint: 'Small samples can mislead. Keep recording before drawing conclusions.' });
    const hurried = moods.filter((m) => ['stressed', 'rushed', 'pressured', 'tired'].includes(m.mood)).reduce((s, m) => ({ n: s.n + m.n, matched: s.matched + m.matched }), { n: 0, matched: 0 });
    const calm = moods.filter((m) => ['calm', 'excited'].includes(m.mood)).reduce((s, m) => ({ n: s.n + m.n, matched: s.matched + m.matched }), { n: 0, matched: 0 });
    if (hurried.n >= 3 && calm.n >= 3) insights.push({ type: 'mood', text: `When you decided while stressed, rushed, tired or pressured, ${pct(hurried.matched, hurried.n)}% matched expectations (${hurried.n} decisions), versus ${pct(calm.matched, calm.n)}% when calm or excited (${calm.n}).`, hint: 'If the first number is lower, consider sleeping on important decisions.' });
    if (quadrants.unlucky + quadrants.skill >= 3) insights.push({ type: 'process', text: `${quadrants.unlucky} decision(s) had a strong process but a disappointing result, and ${quadrants.lucky} had a weak process but a good result.`, hint: 'A bad outcome does not always mean a bad decision. Judge the process, not only the result.' });
    const ac = reviewed.filter((d) => d.assumptions_correct);
    if (ac.length >= 3) insights.push({ type: 'assumptions', text: `Your original assumptions were fully correct in ${pct(ac.filter((d) => d.assumptions_correct === 'yes').length, ac.length)}% of reviewed decisions (${ac.length} answered).`, hint: 'Write assumptions down clearly; they are the easiest thing to test later.' });
    if (bias_patterns.length && bias_patterns[0].count >= 2) insights.push({ type: 'bias', text: `The bias you noticed most often in your reviews is ${bias_patterns[0].title.toLowerCase()} (${bias_patterns[0].count} time${bias_patterns[0].count === 1 ? '' : 's'}).`, hint: 'Next time you decide, ask the bias-reflection questions with this one in mind.' });
    if (high_risk.n >= 3 && rate(high_risk) < 50) insights.push({ type: 'risk', text: `High-risk decisions matched expectations only ${rate(high_risk)}% of the time (${high_risk.n} reviewed).`, hint: 'You may be underestimating risks. Spend more time on the pre-mortem for these.' });
    const overdue = all.filter((d) => d.status === 'Overdue').length;
    if (overdue) insights.push({ type: 'habit', text: `${overdue} decision(s) are overdue for review.`, hint: 'Reviews are where the learning happens. Even a 5-minute review helps.' });

    res.json({ total: all.length, reviewed: reviewed.length, pending: all.length - reviewed.length, outcomes: count(reviewed), by_category, calibration, calibration_pct, risk_distribution, bias_patterns, monthly, quadrants, moods, insights, note: RATE_NOTE });
  });

  r.get('/prompts', (req, res) => res.json({ disclaimer, prompts, biases }));

  r.get('/export', (req, res) => {
    const decisions = db.prepare('SELECT * FROM decisions WHERE user_id = ? ORDER BY decision_date').all(req.user.id);
    const ids = decisions.map((d) => d.id);
    const reviews = ids.length ? db.prepare(`SELECT * FROM reviews WHERE decision_id IN (${ids.map(() => '?').join(',')}) ORDER BY review_date`).all(...ids) : [];
    const stamp = getToday();
    if (req.query.format === 'csv') {
      const esc = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }; // blocks spreadsheet formula injection
      const head = ['id', 'title', 'category', 'decision_date', 'selected_option', 'reasons', 'expected_outcome', 'confidence', 'risk', 'review_date', 'latest_outcome_match', 'actual_outcome', 'lessons'];
      const rows = decisions.map((d) => { const last = reviews.filter((v) => v.decision_id === d.id).pop() || {};
        return [d.id, d.title, d.category, d.decision_date, d.selected_option, d.reasons, d.expected_outcome, d.confidence, d.risk, d.review_date, last.match, last.actual_outcome, last.lessons].map(esc).join(','); });
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="decision-journal-${stamp}.csv"` });
      return res.send('\ufeff' + [head.join(','), ...rows].join('\r\n'));
    }
    res.set('Content-Disposition', `attachment; filename="decision-journal-${stamp}.json"`);
    res.json({ exported_on: stamp, user: { name: req.user.name, email: req.user.email }, decisions, reviews });
  });
  return r;
};
