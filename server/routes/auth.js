// Authentication: register, login, logout, profile (FR-01..04, FR-23).
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { AppError, hash, parseBody } = require('../util');
const { registerSchema, z } = require('../logic');

const COOKIE = 'dj_sid';
const DAY = 86400000;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10); // keeps login timing similar for unknown emails

module.exports = function authRoutes(db) {
  const r = express.Router();

  function startSession(req, res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').run(hash(token), userId, Date.now() + 7 * DAY);
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 7 * DAY, path: '/' });
  }
  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role || 'user' });

  // Middleware used by every protected route.
  function requireAuth(req, res, next) {
    const token = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(COOKIE + '='));
    if (!token) return next(new AppError(401, 'Please log in to continue.'));
    const row = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
      .get(hash(decodeURIComponent(token.slice(COOKIE.length + 1))), Date.now());
    if (!row) return next(new AppError(401, 'Your session has ended. Please log in again.'));
    if (row.disabled) return next(new AppError(401, 'This account has been disabled. Contact the administrator.'));
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    if (!row.last_seen || row.last_seen < new Date(Date.now() - 5 * 60000).toISOString().slice(0, 19).replace('T', ' ')) db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now, row.id);
    req.user = row; req.sessionHash = hash(decodeURIComponent(token.slice(COOKIE.length + 1)));
    next();
  }

  r.post('/register', (req, res) => {
    const d = parseBody(registerSchema, req.body);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(d.email)) throw new AppError(409, 'This email is already registered. Try logging in.', { email: 'Already registered.' });
    const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)').run(d.name, d.email, bcrypt.hashSync(d.password, 12));
    startSession(req, res, info.lastInsertRowid);
    res.status(201).json({ user: { id: info.lastInsertRowid, name: d.name, email: d.email }, message: 'Account created. Welcome!' });
  });

  r.post('/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) throw new AppError(400, 'Enter your email and password.');
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const ok = bcrypt.compareSync(password, u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) throw new AppError(401, 'Email or password is incorrect.');
    if (u.disabled) throw new AppError(403, 'This account has been disabled. Contact the administrator.');
    startSession(req, res, u.id);
    res.json({ user: publicUser(u) });
  });

  r.post('/logout', requireAuth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionHash);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ message: 'You have been logged out.' });
  });

  r.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

  r.put('/profile', requireAuth, (req, res) => {
    const schema = z.object({ name: registerSchema.shape.name, email: registerSchema.shape.email, current_password: z.string().optional() });
    const d = parseBody(schema, req.body);
    if (d.email !== req.user.email) {
      if (!d.current_password || !bcrypt.compareSync(d.current_password, req.user.password_hash)) throw new AppError(400, 'Enter your current password to change your email.', { current_password: 'Required to change email.' });
      if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(d.email, req.user.id)) throw new AppError(409, 'That email is already used by another account.');
    }
    db.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').run(d.name, d.email, req.user.id);
    res.json({ user: { id: req.user.id, name: d.name, email: d.email, role: req.user.role || 'user' }, message: 'Profile updated.' });
  });

  return { router: r, requireAuth };
};
