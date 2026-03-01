/**
 * calendar.js — Calendar + Task Management (API-backed)
 * All tasks stored on the backend via REST API.
 */

const Calendar = (() => {
  const MONTH_NAMES = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December'
  ];

  let currentYear  = 2026;
  let currentMonth = 0;
  let selectedDate = null;
  let currentUser  = null;
  let allTasks     = {};      // local cache: { 'YYYY-MM-DD': [...tasks] }
  let loading      = false;

  /* ── Init ── */
  async function init(user) {
    currentUser = user;
    const now = new Date();
    const clamped = new Date(Math.min(Math.max(now, new Date(2026,0,1)), new Date(2028,11,31)));
    currentYear  = clamped.getFullYear();
    currentMonth = clamped.getMonth();
    selectedDate = todayStr();
    if (selectedDate < '2026-01-01') selectedDate = '2026-01-01';
    if (selectedDate > '2028-12-31') selectedDate = '2028-12-31';

    await fetchAllTasks();
    renderCalendar();
    renderTaskPanel();
    renderStats();
    setupEventListeners();
  }

  /* ── API calls ── */
  async function fetchAllTasks() {
    try {
      const data = await Auth.fetch('/api/tasks');
      allTasks = data.tasks || {};
    } catch (err) {
      console.error('Failed to load tasks:', err);
    }
  }

  async function apiCreateTask(date, title, description) {
    const data = await Auth.fetch('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ date, title, description })
    });
    return data.task;
  }

  async function apiUpdateTask(id, fields) {
    const data = await Auth.fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(fields)
    });
    return data.task;
  }

  async function apiDeleteTask(id) {
    await Auth.fetch(`/api/tasks/${id}`, { method: 'DELETE' });
  }

  /* ── Date helpers ── */
  function todayStr() {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
  }
  function getTasksForDate(date) { return allTasks[date] || []; }

  /* ── Calendar Render ── */
  function renderCalendar() {
    const grid  = document.getElementById('calGrid');
    const title = document.getElementById('calTitle');
    const prevBtn = document.getElementById('calPrev');
    const nextBtn = document.getElementById('calNext');
    if (!grid) return;

    title.textContent = `${MONTH_NAMES[currentMonth]} ${currentYear}`;
    prevBtn.disabled = (currentYear === 2026 && currentMonth === 0);
    nextBtn.disabled = (currentYear === 2028 && currentMonth === 11);

    const firstDay    = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const today       = todayStr();
    grid.innerHTML    = '';

    for (let i = 0; i < firstDay; i++) {
      const e = document.createElement('div');
      e.className = 'cal-day empty';
      grid.appendChild(e);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(currentMonth + 1).padStart(2,'0');
      const dd = String(d).padStart(2,'0');
      const dateStr    = `${currentYear}-${m}-${dd}`;
      const isToday    = dateStr === today;
      const isSelected = dateStr === selectedDate;
      const outOfRange = dateStr < '2026-01-01' || dateStr > '2028-12-31';
      const dayTasks   = getTasksForDate(dateStr);

      const el = document.createElement('div');
      el.className = 'cal-day' +
        (isToday    ? ' today' : '') +
        (isSelected ? ' selected' : '') +
        (outOfRange ? ' out-of-range' : '');
      el.dataset.date = dateStr;

      const numEl = document.createElement('span');
      numEl.className = 'day-num';
      numEl.textContent = d;
      el.appendChild(numEl);

      if (dayTasks.length > 0) {
        const dots = document.createElement('div');
        dots.className = 'task-dots';
        const shown = Math.min(dayTasks.length, 3);
        for (let k = 0; k < shown; k++) {
          const dot = document.createElement('div');
          dot.className = 'task-dot' + (dayTasks[k].completed ? ' completed' : '');
          dots.appendChild(dot);
        }
        el.appendChild(dots);
      }

      if (!outOfRange) {
        el.addEventListener('click', () => {
          selectedDate = dateStr;
          renderCalendar();
          renderTaskPanel();
        });
      }
      grid.appendChild(el);
    }
  }

  /* ── Task Panel ── */
  function renderTaskPanel() {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const label = new Date(y, m-1, d).toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });
    document.getElementById('taskPanelDate').textContent = label;

    const tasks = getTasksForDate(selectedDate);
    const list  = document.getElementById('taskList');
    list.innerHTML = '';

    if (tasks.length === 0) {
      list.innerHTML = `<div class="empty-tasks"><div class="icon">📋</div><div>No tasks for this day.<br>Add one below!</div></div>`;
    } else {
      tasks.forEach(task => list.appendChild(createTaskEl(task)));
    }
  }

  function createTaskEl(task) {
    const el = document.createElement('div');
    el.className = 'task-item' + (task.completed ? ' completed' : '');
    el.dataset.taskId = task.id;

    const timeStr = task.createdAt
      ? new Date(task.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';

    el.innerHTML = `
      <div class="task-checkbox ${task.completed ? 'checked' : ''}" data-action="toggle"></div>
      <div class="task-body">
        <div class="task-title">${escHtml(task.title)}</div>
        ${task.description ? `<div class="task-desc">${escHtml(task.description)}</div>` : ''}
        ${timeStr ? `<div class="task-time">Added ${timeStr}</div>` : ''}
      </div>
      <div class="task-actions">
        <button class="task-action-btn" data-action="edit" title="Edit">✏️</button>
        <button class="task-action-btn delete" data-action="delete" title="Delete">🗑️</button>
      </div>`;

    el.addEventListener('click', async (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (!action || loading) return;
      if (action === 'toggle') await toggleTask(task.id);
      if (action === 'edit')   openEditModal(task.id);
      if (action === 'delete') await deleteTask(task.id);
    });
    return el;
  }

  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  /* ── CRUD ── */
  async function addTask(title, description) {
    if (!title.trim()) return false;
    loading = true;
    try {
      const task = await apiCreateTask(selectedDate, title, description);
      if (!allTasks[selectedDate]) allTasks[selectedDate] = [];
      allTasks[selectedDate].push(task);
      renderCalendar();
      renderTaskPanel();
      renderStats();
      showToast('Task added! ✨', 'success');
      return true;
    } catch (err) {
      showToast(err.message || 'Failed to add task', 'error');
      return false;
    } finally { loading = false; }
  }

  async function toggleTask(id) {
    const tasks = getTasksForDate(selectedDate);
    const task  = tasks.find(t => t.id === id);
    if (!task) return;
    loading = true;
    try {
      const updated = await apiUpdateTask(id, { completed: !task.completed });
      Object.assign(task, updated);
      renderCalendar();
      renderTaskPanel();
      renderStats();
    } catch (err) { showToast(err.message, 'error'); }
    finally { loading = false; }
  }

  async function deleteTask(id) {
    loading = true;
    try {
      await apiDeleteTask(id);
      allTasks[selectedDate] = getTasksForDate(selectedDate).filter(t => t.id !== id);
      renderCalendar();
      renderTaskPanel();
      renderStats();
      showToast('Task deleted.', '');
    } catch (err) { showToast(err.message, 'error'); }
    finally { loading = false; }
  }

  async function updateTask(id, title, description) {
    loading = true;
    try {
      const updated = await apiUpdateTask(id, { title, description });
      const tasks = getTasksForDate(selectedDate);
      const task  = tasks.find(t => t.id === id);
      if (task) Object.assign(task, updated);
      renderCalendar();
      renderTaskPanel();
      showToast('Task updated.', 'success');
    } catch (err) { showToast(err.message, 'error'); }
    finally { loading = false; }
  }

  /* ── Edit Modal ── */
  let editingId = null;
  function openEditModal(id) {
    const task = getTasksForDate(selectedDate).find(t => t.id === id);
    if (!task) return;
    editingId = id;
    document.getElementById('editTitle').value = task.title;
    document.getElementById('editDesc').value   = task.description || '';
    document.getElementById('editModal').classList.add('open');
  }
  function closeEditModal() {
    document.getElementById('editModal').classList.remove('open');
    editingId = null;
  }

  /* ── Stats ── */
  function renderStats() {
    let total = 0, done = 0;
    Object.values(allTasks).forEach(arr => {
      total += arr.length;
      done  += arr.filter(t => t.completed).length;
    });
    const todayCount = getTasksForDate(todayStr()).length;
    setText('statTotal', total);
    setText('statDone',  done);
    setText('statToday', todayCount);
  }
  function setText(id, v) { const el = document.getElementById(id); if (el) el.textContent = v; }

  /* ── Event Listeners ── */
  function setupEventListeners() {
    document.getElementById('calPrev')?.addEventListener('click', () => {
      if (currentMonth === 0) { currentMonth = 11; currentYear--; } else currentMonth--;
      renderCalendar();
    });
    document.getElementById('calNext')?.addEventListener('click', () => {
      if (currentMonth === 11) { currentMonth = 0; currentYear++; } else currentMonth++;
      renderCalendar();
    });
    document.getElementById('calToday')?.addEventListener('click', () => {
      const now = new Date();
      if (now >= new Date(2026,0,1) && now <= new Date(2028,11,31)) {
        currentYear = now.getFullYear(); currentMonth = now.getMonth();
        selectedDate = todayStr();
      } else {
        currentYear = 2026; currentMonth = 0; selectedDate = '2026-01-01';
      }
      renderCalendar(); renderTaskPanel();
    });

    document.getElementById('addTaskBtn')?.addEventListener('click', async () => {
      const title = document.getElementById('newTaskTitle').value;
      const desc  = document.getElementById('newTaskDesc').value;
      if (await addTask(title, desc)) {
        document.getElementById('newTaskTitle').value = '';
        document.getElementById('newTaskDesc').value  = '';
      } else {
        const inp = document.getElementById('newTaskTitle');
        inp?.classList.add('shake');
        setTimeout(() => inp?.classList.remove('shake'), 400);
      }
    });

    document.getElementById('newTaskTitle')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('addTaskBtn').click();
    });

    document.getElementById('editSaveBtn')?.addEventListener('click', async () => {
      const title = document.getElementById('editTitle').value;
      const desc  = document.getElementById('editDesc').value;
      if (title.trim() && editingId !== null) {
        await updateTask(editingId, title, desc);
        closeEditModal();
      }
    });
    document.getElementById('editCancelBtn')?.addEventListener('click', closeEditModal);
    document.getElementById('editModal')?.addEventListener('click', e => {
      if (e.target === document.getElementById('editModal')) closeEditModal();
    });
  }

  /* ── Public API ── */
  function getAllTasksForUser() { return allTasks; }

  return { init, getAllTasksForUser };
})();

/* ── Toast Notification ─────────────────────────────────── */
function showToast(msg, type = '') {
  let toast = document.getElementById('mainToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'mainToast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.className = `toast ${type}`;
  toast.innerHTML = (type === 'success' ? '✅ ' : type === 'error' ? '❌ ' : '') + msg;
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 3000);
}
