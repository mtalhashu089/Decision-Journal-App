// Start the server:  node server/index.js [--demo]
const path = require('path');
const fs = require('fs');
const { openDb } = require('./db');
const { createApp } = require('./app');

const envFile = path.join(__dirname, '..', '.env');            // optional simple .env reader (no extra dependency)
if (fs.existsSync(envFile)) for (const l of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]; }

const WANTED_PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'decision-journal.db');
const demo = process.argv.includes('--demo') || process.env.DEMO_MODE === 'true';

const db = openDb(DB_FILE);
const app = createApp({ db, demo });
let server;

// If the port is busy (usually an old copy still running), try the next ports automatically.
function start(port, triesLeft) {
  const s = app.listen(port);
  s.once('listening', () => {
    server = s;
    console.log(`\n  Decision Journal is running ->  http://localhost:${port}${demo ? '   (DEMO MODE)' : ''}\n  Data file: ${DB_FILE}\n  Press Ctrl+C to stop.\n`);
    if (process.env.OPEN_BROWSER) {                       // used by Start-Demo.bat: open the browser automatically
      const { spawn } = require('child_process'); const url = `http://localhost:${port}`;
      const c = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
      try { spawn(c[0], c[1], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {}
    }
    if (port !== WANTED_PORT) console.log(`  (Port ${WANTED_PORT} was busy, so port ${port} is used. Open the link above.)\n`);
  });
  s.once('error', (e) => {
    if (e.code === 'EADDRINUSE' && triesLeft > 0) { console.log(`Port ${port} is busy (an old copy may still be running). Trying ${port + 1}...`); start(port + 1, triesLeft - 1); }
    else { console.error(e.code === 'EADDRINUSE' ? 'No free port found between 3000 and 3010. Close old terminals and try again.' : e); process.exit(1); }
  });
}
start(WANTED_PORT, 10);
const stop = () => { (server ? server.close.bind(server) : (cb) => cb())(() => { db.close(); process.exit(0); }); };   // graceful shutdown keeps the database safe
process.on('SIGINT', stop); process.on('SIGTERM', stop);
process.on('unhandledRejection', (e) => console.error('Unhandled error:', e));
