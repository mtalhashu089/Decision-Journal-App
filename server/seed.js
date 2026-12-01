// Demo data:  npm run seed          -> two demo users + sample decisions
//             npm run seed:perf     -> also creates a user with 1,000 decisions (performance test, NFR-18)
const path = require('path');
const bcrypt = require('bcryptjs');
const { openDb } = require('./db');
const { insertSamples } = require('./sample');
const { today, addDays, addMonths, CATEGORIES, MOODS } = require('./logic');

const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'decision-journal.db');
const db = openDb(file);
const pw = bcrypt.hashSync('Demo@12345', 10);
function user(name, email) {
  const e = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  return e ? e.id : db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)').run(name, email, pw).lastInsertRowid;
}
const demo = user('Ayesha Khan', 'demo@example.com'), other = user('Bilal Ahmed', 'other@example.com');
for (const id of [demo, other]) {
  if (!db.prepare('SELECT 1 FROM decisions WHERE user_id = ?').get(id)) insertSamples(db, id, today());
}
if (process.argv.includes('--perf')) {
  const id = user('Perf Tester', 'perf@example.com');
  if (db.prepare('SELECT COUNT(*) c FROM decisions WHERE user_id = ?').get(id).c < 1000) {
    const ins = db.prepare(`INSERT INTO decisions (user_id,title,description,category,decision_date,selected_option,reasons,expected_outcome,confidence,risk,mood,review_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
    const rev = db.prepare('INSERT INTO reviews (decision_id,review_date,actual_outcome,match,lessons,process_rating) VALUES (?,?,?,?,?,?)');
    db.transaction(() => { for (let i = 0; i < 1000; i++) {
      const date = addDays(today(), -Math.floor(Math.random() * 400)), r = (n) => 1 + Math.floor(Math.random() * n);
      const d = ins.run(id, `Perf decision ${i}`, 'Generated', CATEGORIES[r(6) - 1], date, 'Option A', 'Reasons', 'Expected', r(5), r(5), MOODS[r(6) - 1], addMonths(date, 6)).lastInsertRowid;
      if (Math.random() < 0.6) rev.run(d, date, 'Actual', ['matched', 'partial', 'not_matched'][r(3) - 1], 'Lesson', r(5));
    } })();
  }
  console.log('Performance user ready: perf@example.com');
}
console.log('Seed complete.\n  Login: demo@example.com / Demo@12345\n  Second user (privacy test): other@example.com / Demo@12345');
db.close();
