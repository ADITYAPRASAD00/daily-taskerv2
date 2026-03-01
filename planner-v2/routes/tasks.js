/**
 * routes/tasks.js
 * All task endpoints are protected — require a valid JWT.
 *
 * GET    /api/tasks           → all tasks for the logged-in user
 * POST   /api/tasks           → create a new task
 * PUT    /api/tasks/:id       → update a task (title, desc, completed)
 * DELETE /api/tasks/:id       → delete a task
 */

const express = require('express');
const jwt     = require('jsonwebtoken');
const db      = require('../db/database');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

/* ── Auth middleware ── */
function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer '))
    return res.status(401).json({ error: 'Authentication required.' });
  try {
    req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

/* ── GET /api/tasks ── */
router.get('/', auth, (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM tasks WHERE user_id = ? ORDER BY date ASC, id ASC'
  ).all(req.user.id);

  // Group by date: { 'YYYY-MM-DD': [...tasks] }
  const grouped = {};
  rows.forEach(t => {
    if (!grouped[t.date]) grouped[t.date] = [];
    grouped[t.date].push(formatTask(t));
  });

  res.json({ tasks: grouped });
});

/* ── POST /api/tasks ── */
router.post('/', auth, (req, res) => {
  const { date, title, description = '' } = req.body;

  if (!date || !title || !title.trim())
    return res.status(400).json({ error: 'date and title are required.' });

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    return res.status(400).json({ error: 'date must be YYYY-MM-DD.' });

  const stmt = db.prepare(
    'INSERT INTO tasks (user_id, date, title, description) VALUES (?, ?, ?, ?)'
  );
  const result = stmt.run(req.user.id, date, title.trim(), description.trim());

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ task: formatTask(task) });
});

/* ── PUT /api/tasks/:id ── */
router.put('/:id', auth, (req, res) => {
  const { id } = req.params;
  const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });

  const title       = req.body.title       !== undefined ? req.body.title.trim()       : task.title;
  const description = req.body.description !== undefined ? req.body.description.trim() : task.description;
  const completed   = req.body.completed   !== undefined ? (req.body.completed ? 1 : 0) : task.completed;

  db.prepare(
    'UPDATE tasks SET title=?, description=?, completed=?, updated_at=strftime(\'%s\',\'now\') WHERE id=?'
  ).run(title, description, completed, id);

  const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  res.json({ task: formatTask(updated) });
});

/* ── DELETE /api/tasks/:id ── */
router.delete('/:id', auth, (req, res) => {
  const { id } = req.params;
  const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });

  db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  res.json({ ok: true });
});

/* ── Format a DB row into a clean object ── */
function formatTask(t) {
  return {
    id:          t.id,
    date:        t.date,
    title:       t.title,
    description: t.description,
    completed:   t.completed === 1,
    createdAt:   t.created_at * 1000,   // convert to ms
    updatedAt:   t.updated_at * 1000,
  };
}

module.exports = router;
