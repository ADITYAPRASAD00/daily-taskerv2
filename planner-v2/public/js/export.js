/**
 * export.js — PDF Export Feature
 * Uses jsPDF to generate task reports by date range
 */

const Exporter = (() => {
  let getUserTasks = null;  // injected fn: () => all tasks obj

  function init(tasksFn) {
    getUserTasks = tasksFn;
    setupUI();
  }

  /* ── UI Setup ── */
  function setupUI() {
    const startEl = document.getElementById('exportStart');
    const endEl   = document.getElementById('exportEnd');

    // Default range: current month
    const now = new Date();
    const clamp = (d) => {
      if (d < '2026-01-01') return '2026-01-01';
      if (d > '2028-12-31') return '2028-12-31';
      return d;
    };
    const y = now.getFullYear() < 2026 ? 2026 : now.getFullYear() > 2028 ? 2028 : now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const startDefault = clamp(`${y}-${m}-01`);
    const endDefault   = clamp(`${y}-${m}-${String(new Date(y, now.getMonth()+1, 0).getDate()).padStart(2,'0')}`);

    if (startEl) {
      startEl.value = startDefault;
      startEl.min = '2026-01-01';
      startEl.max = '2028-12-31';
    }
    if (endEl) {
      endEl.value = endDefault;
      endEl.min = '2026-01-01';
      endEl.max = '2028-12-31';
    }

    startEl?.addEventListener('change', updatePreview);
    endEl?.addEventListener('change', updatePreview);
    document.getElementById('exportBtn')?.addEventListener('click', exportPDF);

    updatePreview();
  }

  /* ── Get tasks in range ── */
  function getTasksInRange(startStr, endStr) {
    if (!getUserTasks) return {};
    const all = getUserTasks();
    const result = {};
    Object.keys(all).sort().forEach(dateStr => {
      if (dateStr >= startStr && dateStr <= endStr && all[dateStr].length > 0) {
        result[dateStr] = all[dateStr];
      }
    });
    return result;
  }

  function formatDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m-1, d).toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    });
  }

  /* ── Preview ── */
  function updatePreview() {
    const start = document.getElementById('exportStart')?.value;
    const end   = document.getElementById('exportEnd')?.value;
    const preview = document.getElementById('exportPreview');
    if (!preview || !start || !end || start > end) {
      if (preview) preview.innerHTML = '<span style="color:var(--text-3)">Select a valid date range to preview.</span>';
      return;
    }

    const tasks = getTasksInRange(start, end);
    const dates = Object.keys(tasks);

    if (dates.length === 0) {
      preview.innerHTML = '<span style="color:var(--text-3)">No tasks found in this date range.</span>';
      return;
    }

    let html = '';
    dates.forEach(dateStr => {
      const dayTasks = tasks[dateStr];
      const totalDone = dayTasks.filter(t => t.completed).length;
      html += `<div class="preview-day">
        <h4>${formatDate(dateStr)} <span style="font-weight:400;color:var(--text-3)">${totalDone}/${dayTasks.length} done</span></h4>
        ${dayTasks.map(t => `
          <div class="preview-task ${t.completed ? 'done' : ''}">
            <div class="dot" style="background:${t.completed ? 'var(--green)' : 'var(--accent)'}"></div>
            <span>${escHtml(t.title)}</span>
            ${t.description ? `<span style="color:var(--text-3);margin-left:4px">— ${escHtml(t.description)}</span>` : ''}
          </div>`).join('')}
      </div>`;
    });
    preview.innerHTML = html;

    // Update count label
    const totalTasks = Object.values(tasks).reduce((a, arr) => a + arr.length, 0);
    const el = document.getElementById('exportCount');
    if (el) el.textContent = `${dates.length} day${dates.length !== 1 ? 's' : ''} • ${totalTasks} task${totalTasks !== 1 ? 's' : ''}`;
  }

  /* ── PDF Generation ── */
  async function exportPDF() {
    const start = document.getElementById('exportStart')?.value;
    const end   = document.getElementById('exportEnd')?.value;

    if (!start || !end || start > end) {
      showToast('Please select a valid date range.', 'error');
      return;
    }

    const tasks = getTasksInRange(start, end);
    const dates = Object.keys(tasks);

    if (dates.length === 0) {
      showToast('No tasks to export in this range.', '');
      return;
    }

    // Check if jsPDF is available
    if (typeof window.jspdf === 'undefined' && typeof jsPDF === 'undefined') {
      showToast('PDF library loading, please try again...', '');
      return;
    }

    const { jsPDF: JPDF } = window.jspdf || { jsPDF };
    const doc = new JPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const pageW = 210;
    const marginX = 18;
    const contentW = pageW - marginX * 2;
    let y = 20;

    const addPageIfNeeded = (needed = 12) => {
      if (y + needed > 280) {
        doc.addPage();
        y = 20;
      }
    };

    /* Header */
    doc.setFillColor(13, 17, 23);
    doc.rect(0, 0, 210, 297, 'F');

    // Title bar
    doc.setFillColor(240, 167, 66);
    doc.roundedRect(marginX, y, contentW, 16, 3, 3, 'F');
    doc.setTextColor(13, 17, 23);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('📅 Daily Planner — Task Report', marginX + 5, y + 10.5);
    y += 22;

    // Subtitle
    doc.setTextColor(139, 148, 158);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const startFmt = formatDate(start);
    const endFmt   = formatDate(end);
    doc.text(`Period: ${startFmt} → ${endFmt}`, marginX, y);
    const totalTasks = Object.values(tasks).reduce((a, arr) => a + arr.length, 0);
    const doneTasks  = Object.values(tasks).reduce((a, arr) => a + arr.filter(t => t.completed).length, 0);
    doc.text(`Generated: ${new Date().toLocaleString()} • ${dates.length} days • ${totalTasks} tasks (${doneTasks} completed)`, marginX, y + 5);
    y += 14;

    /* Days */
    dates.forEach((dateStr, di) => {
      addPageIfNeeded(20);

      // Day header
      doc.setFillColor(30, 37, 48);
      doc.roundedRect(marginX, y, contentW, 10, 2, 2, 'F');
      doc.setTextColor(240, 167, 66);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      const dayTasks = tasks[dateStr];
      const dayDone = dayTasks.filter(t => t.completed).length;
      doc.text(formatDate(dateStr), marginX + 4, y + 6.8);
      doc.setTextColor(139, 148, 158);
      doc.setFont('helvetica', 'normal');
      doc.text(`${dayDone}/${dayTasks.length} done`, pageW - marginX - 4, y + 6.8, { align: 'right' });
      y += 13;

      // Tasks
      dayTasks.forEach(task => {
        addPageIfNeeded(10);

        // Status indicator
        if (task.completed) {
          doc.setFillColor(46, 160, 67);
        } else {
          doc.setFillColor(240, 167, 66);
        }
        doc.circle(marginX + 3, y + 2.5, 1.5, 'F');

        // Title
        doc.setTextColor(task.completed ? 139 : 230, task.completed ? 148 : 237, task.completed ? 158 : 243);
        doc.setFontSize(9);
        doc.setFont('helvetica', task.completed ? 'normal' : 'bold');

        const titleLines = doc.splitTextToSize(task.title, contentW - 10);
        doc.text(titleLines, marginX + 8, y + 4);

        if (task.completed) {
          // Strikethrough
          const titleW = Math.min(doc.getTextWidth(task.title), contentW - 10);
          doc.setDrawColor(139, 148, 158);
          doc.setLineWidth(0.3);
          doc.line(marginX + 8, y + 3.2, marginX + 8 + titleW, y + 3.2);
        }
        y += titleLines.length * 5 + 1;

        // Description
        if (task.description) {
          addPageIfNeeded(8);
          doc.setTextColor(88, 103, 122);
          doc.setFontSize(8);
          doc.setFont('helvetica', 'normal');
          const descLines = doc.splitTextToSize(task.description, contentW - 12);
          doc.text(descLines, marginX + 8, y + 2);
          y += descLines.length * 4 + 2;
        }

        // Timestamp
        if (task.createdAt) {
          doc.setTextColor(58, 67, 82);
          doc.setFontSize(7);
          const ts = new Date(task.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
          doc.text(`Added: ${ts}`, marginX + 8, y + 2);
          y += 5;
        }
        y += 3;
      });

      y += 4;
    });

    /* Footer on last page */
    doc.setTextColor(58, 67, 82);
    doc.setFontSize(8);
    doc.text('Generated by Daily Planner App', pageW / 2, 290, { align: 'center' });

    // Add page numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setTextColor(58, 67, 82);
      doc.setFontSize(7);
      doc.text(`Page ${i} of ${totalPages}`, pageW - marginX, 290, { align: 'right' });
    }

    const filename = `planner-tasks-${start}-to-${end}.pdf`;
    doc.save(filename);
    showToast(`PDF exported! 📄`, 'success');
  }

  function escHtml(s) {
    return String(s).replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  return { init, updatePreview };
})();
