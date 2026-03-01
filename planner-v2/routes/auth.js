/**
 * routes/auth.js
 * POST /api/auth/register  — create account
 * POST /api/auth/login     — sign in, receive JWT
 * GET  /api/auth/me        — verify token, return user info
 */

const express  = require('express');
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const db       = require('../db/database');

const router = express.Router();
const JWT_SECRET  = process.env.JWT_SECRET || 'dev_secret_change_me';
const JWT_EXPIRES = '30d';  // token valid for 30 days

/* ── Helper: sign a JWT ── */
function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, username: user.username },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

/* ── POST /api/auth/register ── */
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Validate inputs
    if (!username || username.trim().length < 2)
      return res.status(400).json({ error: 'Username must be at least 2 characters.' });

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ error: 'Please provide a valid email address.' });

    if (!password || password.length < 6)
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });

    // Check duplicate email
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim());
    if (existing)
      return res.status(409).json({ error: 'An account with that email already exists.' });

    // Hash password (12 rounds is strong enough and fast)
    const hash = await bcrypt.hash(password, 12);

    // Insert user
    const stmt = db.prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)');
    const result = stmt.run(username.trim(), email.trim().toLowerCase(), hash);

    const user = { id: result.lastInsertRowid, username: username.trim(), email: email.trim().toLowerCase() };
    const token = signToken(user);

    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

/* ── POST /api/auth/login ── */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password)
      return res.status(400).json({ error: 'Email and password are required.' });

    // Find user
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (!user)
      return res.status(401).json({ error: 'No account found with that email.' });

    // Compare password
    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return res.status(401).json({ error: 'Incorrect password.' });

    const safeUser = { id: user.id, username: user.username, email: user.email };
    const token = signToken(safeUser);

    res.json({ token, user: safeUser });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

/* ── GET /api/auth/me ── */
router.get('/me', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer '))
    return res.status(401).json({ error: 'No token provided.' });

  try {
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    // Re-fetch from DB to make sure user still exists
    const user = db.prepare('SELECT id, username, email FROM users WHERE id = ?').get(decoded.id);
    if (!user) return res.status(401).json({ error: 'User not found.' });
    res.json({ user });
  } catch {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
});

module.exports = router;
