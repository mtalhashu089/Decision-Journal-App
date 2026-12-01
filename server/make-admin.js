// Give (or remove) admin rights from the command line:
//   npm run make-admin -- someone@example.com
//   npm run make-admin -- someone@example.com --remove
const path = require('path');
const { openDb } = require('./db');
const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'decision-journal.db');
const email = (process.argv[2] || '').trim().toLowerCase();
if (!email || email.startsWith('--')) { console.log('Usage: npm run make-admin -- someone@example.com [--remove]'); process.exit(1); }
const db = openDb(file);
const role = process.argv.includes('--remove') ? 'user' : 'admin';
const info = db.prepare('UPDATE users SET role = ? WHERE email = ?').run(role, email);
console.log(info.changes ? `${email} is now ${role === 'admin' ? 'an admin' : 'a normal user'}. They may need to log out and in again.` : `No account found for ${email}.`);
db.close();
