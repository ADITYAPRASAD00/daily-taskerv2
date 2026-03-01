/**
 * timer.js — Reverse Countdown Focus Timer
 * Features: custom time, presets, start/pause/reset, audio alert, ring animation
 */

const Timer = (() => {
  let totalSeconds  = 0;    // original total for ring calc
  let remaining     = 0;    // seconds left
  let intervalId    = null;
  let isRunning     = false;
  let audioCtx      = null;

  /* ── DOM refs ── */
  const $ = id => document.getElementById(id);

  /* ── Init ── */
  function init() {
    bindPresets();
    bindControls();
    bindInputs();
    updateDisplay();
  }

  /* ── Presets ── */
  function bindPresets() {
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const mins = parseInt(btn.dataset.mins, 10);
        setTime(0, mins, 0);
        if (isRunning) resetTimer();
      });
    });
  }

  function setTime(h, m, s) {
    $('timerH').value = String(h).padStart(2, '0');
    $('timerM').value = String(m).padStart(2, '0');
    $('timerS').value = String(s).padStart(2, '0');
  }

  function bindInputs() {
    ['timerH','timerM','timerS'].forEach(id => {
      $$(id)?.addEventListener('input', () => {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      });
    });
  }

  // Safe $$ that doesn't throw
  function $$(id) { return document.getElementById(id); }

  /* ── Controls ── */
  function bindControls() {
    $('startBtn')?.addEventListener('click', () => {
      if (!isRunning) startTimer();
    });
    $('pauseBtn')?.addEventListener('click', pauseTimer);
    $('resetBtn')?.addEventListener('click', resetTimer);
  }

  function getInputSeconds() {
    const h = parseInt($('timerH')?.value || '0', 10) || 0;
    const m = parseInt($('timerM')?.value || '0', 10) || 0;
    const s = parseInt($('timerS')?.value || '0', 10) || 0;
    return h * 3600 + m * 60 + s;
  }

  function startTimer() {
    if (!isRunning && remaining === 0) {
      // Fresh start
      const secs = getInputSeconds();
      if (secs <= 0) {
        // shake inputs
        const inp = $('timerM');
        inp?.classList.add('shake');
        setTimeout(() => inp?.classList.remove('shake'), 400);
        return;
      }
      totalSeconds = secs;
      remaining = secs;
    }
    isRunning = true;
    updateDisplay();
    setStatus('Running…');
    updateBtnState();

    // Animate ring
    $('timerRing')?.classList.add('running');

    intervalId = setInterval(() => {
      remaining--;
      if (remaining <= 0) {
        remaining = 0;
        clearInterval(intervalId);
        isRunning = false;
        updateDisplay();
        setStatus('Done! 🎉');
        updateBtnState();
        $('timerRing')?.classList.remove('running');
        playAlert();
        flashComplete();
      } else {
        updateDisplay();
      }
    }, 1000);
  }

  function pauseTimer() {
    if (!isRunning) return;
    clearInterval(intervalId);
    isRunning = false;
    setStatus('Paused');
    updateBtnState();
    $('timerRing')?.classList.remove('running');
  }

  function resetTimer() {
    clearInterval(intervalId);
    isRunning = false;
    remaining = 0;
    totalSeconds = 0;
    updateDisplay();
    setStatus('Set your time');
    updateBtnState();
    $('timerRing')?.classList.remove('running');
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
    setTime(0, 25, 0);
  }

  /* ── Display ── */
  function updateDisplay() {
    const h = Math.floor(remaining / 3600);
    const m = Math.floor((remaining % 3600) / 60);
    const s = remaining % 60;
    const str = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

    const timeEl = $('timerTime');
    if (timeEl) {
      timeEl.textContent = str;
      // Warning when < 10% or < 30s
      const warn = totalSeconds > 0 && (remaining <= 30 || remaining / totalSeconds < 0.1);
      timeEl.classList.toggle('warning', warn && remaining > 0);
    }

    // Update ring progress
    const ring = $('ringProgress');
    if (ring) {
      const circumference = 628.3;
      const progress = totalSeconds > 0 ? remaining / totalSeconds : 1;
      const offset = circumference * (1 - progress);
      ring.style.strokeDashoffset = offset;
      const warn = totalSeconds > 0 && remaining > 0 && remaining / totalSeconds < 0.15;
      ring.classList.toggle('warning', warn);
    }
  }

  function setStatus(msg) {
    const el = $('timerStatus');
    if (el) el.textContent = msg;
  }

  function updateBtnState() {
    const startBtn = $('startBtn');
    const pauseBtn = $('pauseBtn');
    if (!startBtn || !pauseBtn) return;
    startBtn.style.display = isRunning ? 'none' : 'flex';
    pauseBtn.style.display = isRunning ? 'flex' : 'none';
  }

  /* ── Audio Alert (Web Audio API) ── */
  function playAlert() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const ctx = audioCtx;
      // Three pleasant beeps
      [0, 0.3, 0.6].forEach(delay => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime + delay);
        osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + delay + 0.2);
        gain.gain.setValueAtTime(0.4, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.3);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.35);
      });
    } catch(e) {
      console.warn('Audio not available:', e);
    }
  }

  /* ── Flash animation on completion ── */
  function flashComplete() {
    const card = $('timerCard');
    if (!card) return;
    card.style.transition = 'box-shadow 0.4s';
    let count = 0;
    const interval = setInterval(() => {
      card.style.boxShadow = count % 2 === 0
        ? '0 0 40px rgba(240,167,66,0.5), 0 8px 48px rgba(0,0,0,0.6)'
        : '0 8px 48px rgba(0,0,0,0.6)';
      count++;
      if (count >= 6) {
        clearInterval(interval);
        card.style.boxShadow = '';
      }
    }, 300);
  }

  return { init };
})();
