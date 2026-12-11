(function () {
  const TOTAL_PERIODS = 12;
  const DAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

  // ---- DOM refs ----
  const $wrapper = document.getElementById('scheduleWrapper');
  const $semester = document.getElementById('semester');
  const $updateTime = document.getElementById('updateTime');
  const $legend = document.getElementById('legend');
  const $refreshBtn = document.getElementById('btnRefresh');

  // ---- Tooltip ----
  let tooltipEl = null;
  function ensureTooltip() {
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'tooltip';
      document.body.appendChild(tooltipEl);
    }
    return tooltipEl;
  }

  function showTooltip(evt, course) {
    const tip = ensureTooltip();
    tip.innerHTML = `
      <strong>${course.name}</strong><br>
      教师：${course.teacher}<br>
      教室：${course.location}<br>
      周次：${course.weeks} 周
    `;
    tip.classList.add('show');
    moveTooltip(evt);
  }

  function moveTooltip(evt) {
    const tip = ensureTooltip();
    const x = evt.clientX + 14;
    const y = evt.clientY - 10;
    const maxX = window.innerWidth - tip.offsetWidth - 10;
    const maxY = window.innerHeight - tip.offsetHeight - 10;
    tip.style.left = Math.min(x, maxX) + 'px';
    tip.style.top = Math.min(y, maxY) + 'px';
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.remove('show');
  }

  // ---- Render ----
  function buildGrid() {
    const grid = document.createElement('div');
    grid.className = 'schedule-grid';

    // Corner cell
    const corner = document.createElement('div');
    corner.className = 'cell header-cell';
    corner.textContent = '节次';
    grid.appendChild(corner);

    // Day headers
    const today = new Date().getDay(); // 0=Sun
    const todayIndex = today === 0 ? 6 : today - 1; // Mon=0

    DAY_LABELS.forEach(function (label, idx) {
      const cell = document.createElement('div');
      cell.className = 'cell header-cell';
      if (idx === todayIndex) cell.classList.add('today-header');
      cell.textContent = label;
      grid.appendChild(cell);
    });

    // Period rows
    for (var p = 1; p <= TOTAL_PERIODS; p++) {
      // Period label
      const periodCell = document.createElement('div');
      periodCell.className = 'cell period-cell';
      periodCell.textContent = '第' + p + '节';
      grid.appendChild(periodCell);

      // 7 empty cells per period
      for (var d = 0; d < 7; d++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.day = d;
        cell.dataset.period = p;
        grid.appendChild(cell);
      }
    }

    return grid;
  }

  function placeCourses(grid, courses) {
    courses.forEach(function (course) {
      // Find the top-left cell for this course
      const startCell = grid.querySelector(
        '.cell[data-day="' + (course.dayOfWeek - 1) + '"][data-period="' + course.startPeriod + '"]'
      );
      if (!startCell) return;

      const span = course.endPeriod - course.startPeriod + 1;

      const card = document.createElement('div');
      card.className = 'course-card';
      card.style.background = course.color;
      card.style.gridColumn = (course.dayOfWeek + 1);
      card.style.gridRow = (course.startPeriod + 1) + ' / span ' + span;

      card.innerHTML =
        '<div class="course-name">' + escapeHTML(course.name) + '</div>' +
        '<div class="course-info">' + escapeHTML(course.teacher) + ' | ' + escapeHTML(course.location) + '</div>' +
        '<div class="course-weeks">' + escapeHTML(course.weeks) + ' 周</div>';

      card.addEventListener('mouseenter', function (e) { showTooltip(e, course); });
      card.addEventListener('mousemove', function (e) { moveTooltip(e); });
      card.addEventListener('mouseleave', hideTooltip);

      grid.appendChild(card);
    });
  }

  function renderLegend(courses) {
    // Deduplicate by name+color
    var seen = {};
    var unique = [];
    courses.forEach(function (c) {
      var key = c.name + '|' + c.color;
      if (!seen[key]) {
        seen[key] = true;
        unique.push(c);
      }
    });

    $legend.innerHTML = '';
    unique.forEach(function (c) {
      var item = document.createElement('div');
      item.className = 'legend-item';
      item.innerHTML =
        '<span class="legend-dot" style="background:' + c.color + '"></span>' +
        escapeHTML(c.name) + '（' + escapeHTML(c.teacher) + '）';
      $legend.appendChild(item);
    });
  }

  function escapeHTML(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function render(data) {
    $semester.textContent = data.semester;
    $updateTime.textContent = '更新于 ' + data.lastUpdated;

    var grid = buildGrid();
    placeCourses(grid, data.courses);

    $wrapper.innerHTML = '';
    $wrapper.appendChild(grid);

    renderLegend(data.courses);
  }

  // ---- Data loading ----
  function loadData(fromRemote) {
    if (fromRemote) {
      // Show loading state
      $wrapper.innerHTML = '<div style="text-align:center;padding:60px;color:#999;">正在拉取最新课表...</div>';
    }

    var url = fromRemote ? '/api/schedule' : 'data.json';

    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        render(data);
      })
      .catch(function (err) {
        if (!fromRemote) {
          $wrapper.innerHTML =
            '<div style="text-align:center;padding:60px;color:#E74C3C;">' +
            '课表数据加载失败：' + escapeHTML(err.message) + '<br>' +
            '<small>请确保 data.json 文件存在，或点击刷新按钮重试</small></div>';
        } else {
          $wrapper.innerHTML =
            '<div style="text-align:center;padding:60px;color:#E74C3C;">' +
            '远程课表拉取失败，请检查后端服务是否运行。<br>' +
            '<button onclick="location.reload()" style="margin-top:12px;padding:8px 20px;border:none;border-radius:6px;background:#4A90D9;color:#fff;cursor:pointer;">加载本地数据</button>' +
            '</div>';
        }
        console.error('课表加载失败:', err);
      });
  }

  // ---- Init ----
  $refreshBtn.addEventListener('click', function () {
    loadData(true);
  });

  loadData(false);
})();
