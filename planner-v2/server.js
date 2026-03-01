/**
 * server.js — Daily Planner Backend
 * Node.js + Express + SQLite + JWT
 * Serves the frontend as static files too.
 */

require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

/* ── Middleware ─────────────────────────────────────────── */
app.use(cors({
  origin: '*',     // allow all origins (for dev & cross-domain frontend)
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/* ── API Routes ─────────────────────────────────────────── */
app.use('/api/auth',  require('./routes/auth'));
app.use('/api/tasks', require('./routes/tasks'));

/* ── Health check ───────────────────────────────────────── */
app.get('/api/health', (_, res) => res.json({ status: 'ok', ts: Date.now() }));

/* ── Serve Frontend (static files from /public) ─────────── */
app.use(express.static(path.join(__dirname, 'public')));

// For any non-API route, serve index.html (SPA fallback)
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/* ── Start ──────────────────────────────────────────────── */
app.listen(PORT, () => {
  console.log(`🚀 Daily Planner server running at http://localhost:${PORT}`);
  console.log(`   ENV: ${process.env.NODE_ENV || 'development'}`);
});
