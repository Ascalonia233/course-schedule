// ============================================
//  课程表 - 前端脚本
// ============================================

(function () {
  const TOTAL_PERIODS = 12;
  const DAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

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
    var tip = ensureTooltip();
    tip.innerHTML = '<strong>' + escapeHTML(course.name) + '</strong>' +
      '👨‍🏫 ' + escapeHTML(course.teacher) + '<br>' +
      '📍 ' + escapeHTML(course.location) + '<br>' +
      '📅 ' + escapeHTML(course.weeks) + ' 周';
    tip.classList.add('show');
    moveTooltip(evt);
  }

  function moveTooltip(evt) {
    var tip = ensureTooltip();
    var x = evt.clientX + 14;
    var y = evt.clientY - 10;
    var mx = window.innerWidth - tip.offsetWidth - 10;
    var my = window.innerHeight - tip.offsetHeight - 10;
    tip.style.left = Math.min(x, mx) + 'px';
    tip.style.top = Math.min(y, my) + 'px';
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.remove('show');
  }

  // ---- Grid ----
  function buildGrid() {
    var grid = document.createElement('div');
    grid.className = 'schedule-grid';

    // 左上角
    var corner = document.createElement('div');
    corner.className = 'cell header-cell';
    corner.textContent = '节次';
    grid.appendChild(corner);

    // 星期标题
    var today = new Date().getDay();
    var todayIdx = today === 0 ? 6 : today - 1;

    DAY_LABELS.forEach(function (label, idx) {
      var cell = document.createElement('div');
      cell.className = 'cell header-cell';
      if (idx === todayIdx) cell.classList.add('today-header');
      cell.textContent = label;
      grid.appendChild(cell);
    });

    // 12 节课 × 7 天
    for (var p = 1; p <= TOTAL_PERIODS; p++) {
      var pCell = document.createElement('div');
      pCell.className = 'cell period-cell';
      pCell.textContent = '' + p;
      grid.appendChild(pCell);

      for (var d = 0; d < 7; d++) {
        var cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.day = '' + d;
        cell.dataset.period = '' + p;
        grid.appendChild(cell);
      }
    }

    return grid;
  }

  function placeCourses(grid, courses) {
    courses.forEach(function (c) {
      var selector = '.cell[data-day="' + (c.dayOfWeek - 1) + '"][data-period="' + c.startPeriod + '"]';
      var startCell = grid.querySelector(selector);
      if (!startCell) return;

      var span = c.endPeriod - c.startPeriod + 1;
      var card = document.createElement('div');
      card.className = 'course-card';
      card.style.background = 'linear-gradient(135deg, ' + c.color + ', ' + lightenColor(c.color, 20) + ')';
      card.style.gridColumn = '' + (c.dayOfWeek + 1);
      card.style.gridRow = (c.startPeriod + 1) + ' / span ' + span;
      card.style.animationDelay = (Math.random() * 0.3).toFixed(2) + 's';

      card.innerHTML =
        '<div class="course-name">' + escapeHTML(c.name) + '</div>' +
        '<div class="course-info">' + escapeHTML(c.teacher) + ' · ' + escapeHTML(c.location) + '</div>' +
        '<div class="course-weeks">' + escapeHTML(c.weeks) + ' 周</div>';

      card.addEventListener('mouseenter', function (e) { showTooltip(e, c); });
      card.addEventListener('mousemove', moveTooltip);
      card.addEventListener('mouseleave', hideTooltip);

      grid.appendChild(card);
    });
  }

  function renderLegend(courses) {
    var seen = {};
    var unique = [];
    courses.forEach(function (c) {
      var k = c.name + '|' + c.color;
      if (!seen[k]) { seen[k] = true; unique.push(c); }
    });

    $legend.innerHTML = '';
    unique.forEach(function (c) {
      var item = document.createElement('div');
      item.className = 'legend-item';
      item.innerHTML =
        '<span class="legend-dot" style="background:' + c.color + '"></span>' +
        escapeHTML(c.name);
      $legend.appendChild(item);
    });
  }

  function render(data) {
    $semester.textContent = data.semester || '';
    $updateTime.textContent = '更新于 ' + (data.lastUpdated || '');

    var grid = buildGrid();
    placeCourses(grid, data.courses);

    $wrapper.innerHTML = '';
    $wrapper.appendChild(grid);

    renderLegend(data.courses);
  }

  // ---- Helpers ----
  function escapeHTML(str) {
    var div = document.createElement('div');
    div.textContent = '' + str;
    return div.innerHTML;
  }

  function lightenColor(hex, percent) {
    var num = parseInt(hex.replace('#', ''), 16);
    var r = Math.min(255, (num >> 16) + percent);
    var g = Math.min(255, ((num >> 8) & 0x00FF) + percent);
    var b = Math.min(255, (num & 0x0000FF) + percent);
    return '#' + (0x1000000 + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // ---- Data loading ----
  function loadData(fromRemote) {
    if (fromRemote) {
      $wrapper.innerHTML = '<div class="loading-hint">正在从教务系统同步课表...</div>';
    }

    var url = fromRemote ? '/api/schedule' : 'data.json';

    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(render)
      .catch(function (err) {
        $wrapper.innerHTML =
          '<div style="text-align:center;padding:80px 20px;color:#e17055;">' +
          '<p style="font-size:18px;margin-bottom:8px;">😞 课表加载失败</p>' +
          '<p style="font-size:13px;color:#999;">' + escapeHTML(err.message) + '</p>' +
          '<p style="font-size:12px;color:#bbb;margin-top:6px;">请确认 data.json 存在，或点击同步按钮</p></div>';
        console.error(err);
      });
  }

  // ---- Init ----
  $refreshBtn.addEventListener('click', function () { loadData(true); });
  loadData(false);
})();
