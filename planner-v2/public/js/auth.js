/**
 * auth.js — Authentication via REST API
 * All user data lives on the backend (SQLite).
 * JWT is stored in localStorage for session persistence.
 */

/* ── API base URL ────────────────────────────────────────
   In production (served from Express), this is just ''.
   If you host the frontend separately, set the full URL:
   e.g. 'https://your-app.onrender.com'
────────────────────────────────────────────────────────── */
const API_BASE = window.API_BASE || '';

const Auth = (() => {
  const TOKEN_KEY = 'dp_jwt';
  const USER_KEY  = 'dp_user';

  /* ── HTTP helper ── */
  async function apiFetch(path, options = {}) {
    const token = getToken();
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(API_BASE + path, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  /* ── Token helpers ── */
  function getToken()  { return localStorage.getItem(TOKEN_KEY); }
  function setToken(t) { localStorage.setItem(TOKEN_KEY, t); }
  function clearToken(){ localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); }

  function getCurrentUser() {
    const u = localStorage.getItem(USER_KEY);
    return u ? JSON.parse(u) : null;
  }
  function saveUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  /* ── Register ── */
  async function register({ username, email, password }) {
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, password })
      });
      setToken(data.token);
      saveUser(data.user);
      return { ok: true, user: data.user };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /* ── Login ── */
  async function login({ email, password }) {
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setToken(data.token);
      saveUser(data.user);
      return { ok: true, user: data.user };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /* ── Logout ── */
  function logout() {
    clearToken();
    window.location.href = 'login.html';
  }

  /* ── Verify session (called on dashboard load) ── */
  async function verifySession() {
    const token = getToken();
    if (!token) return null;
    try {
      const data = await apiFetch('/api/auth/me');
      saveUser(data.user);
      return data.user;
    } catch {
      clearToken();
      return null;
    }
  }

  /* ── Require auth (async) ── */
  async function requireAuth() {
    const user = await verifySession();
    if (!user) {
      window.location.href = 'login.html';
      return null;
    }
    return user;
  }

  /* ── Redirect if already logged in ── */
  async function redirectIfAuthed() {
    const user = await verifySession();
    if (user) window.location.href = 'index.html';
  }

  /* ── Make apiFetch available to other modules ── */
  function fetch_(path, opts) { return apiFetch(path, opts); }

  return { register, login, logout, getCurrentUser, requireAuth, redirectIfAuthed, fetch: fetch_ };
})();

/* ── Form Helpers ───────────────────────────────────────── */
function showError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
}
function clearAllErrors() {
  document.querySelectorAll('.form-error, .global-error').forEach(e => {
    e.textContent = '';
    e.classList.remove('show');
  });
}
function setGlobalError(msg) {
  const el = document.getElementById('globalError');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
}

/* ── Register Page ──────────────────────────────────────── */
async function initRegisterPage() {
  // Show a loading state while verifying session
  await Auth.redirectIfAuthed();

  const form = document.getElementById('registerForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAllErrors();

    const username = document.getElementById('username').value.trim();
    const email    = document.getElementById('email').value.trim();
    const pwd      = document.getElementById('password').value;
    const cpwd     = document.getElementById('confirmPassword').value;

    let valid = true;
    if (username.length < 2)  { showError('usernameError', 'Username must be at least 2 characters.'); valid = false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError('emailError', 'Please enter a valid email address.'); valid = false; }
    if (pwd.length < 6)       { showError('passwordError', 'Password must be at least 6 characters.'); valid = false; }
    if (pwd !== cpwd)         { showError('confirmPasswordError', 'Passwords do not match.'); valid = false; }
    if (!valid) return;

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Creating account…';

    const result = await Auth.register({ username, email, password: pwd });
    btn.disabled = false;
    btn.textContent = 'Create Account →';

    if (!result.ok) { setGlobalError(result.error); return; }
    window.location.href = 'index.html';
  });
}

/* ── Login Page ─────────────────────────────────────────── */
async function initLoginPage() {
  await Auth.redirectIfAuthed();

  const form = document.getElementById('loginForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAllErrors();

    const email = document.getElementById('email').value.trim();
    const pwd   = document.getElementById('password').value;

    let valid = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError('emailError', 'Please enter a valid email.'); valid = false; }
    if (!pwd) { showError('passwordError', 'Please enter your password.'); valid = false; }
    if (!valid) return;

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Signing in…';

    const result = await Auth.login({ email, password: pwd });
    btn.disabled = false;
    btn.textContent = 'Sign In →';

    if (!result.ok) {
      setGlobalError(result.error);
      form.classList.add('shake');
      setTimeout(() => form.classList.remove('shake'), 400);
      return;
    }
    window.location.href = 'index.html';
  });
}
