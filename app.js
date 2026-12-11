// ============================================
//  课程表 - 前端脚本
//  数据优先级：data.local.json（本地真实） -> data.json（演示）
//  卡片按网格锚点计算像素定位，宽度严格贴合所在格子
// ============================================

(function () {
  const DAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const DATA_SOURCES = ['data.local.json', 'data.json'];

  const $wrapper = document.getElementById('scheduleWrapper');
  const $semester = document.getElementById('semester');
  const $updateTime = document.getElementById('updateTime');
  const $legend = document.getElementById('legend');
  const $refreshBtn = document.getElementById('btnRefresh');

  let activeGrid = null;
  let activeCourses = [];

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
    tip.innerHTML =
      '<strong>' + escapeHTML(course.name) + '</strong>' +
      '教师：' + escapeHTML(course.teacher) + '<br>' +
      '地点：' + escapeHTML(course.location) + '<br>' +
      '周次：' + escapeHTML(course.weeks);
    tip.classList.add('show');
    moveTooltip(evt);
  }
  function moveTooltip(evt) {
    var tip = ensureTooltip();
    var mx = window.innerWidth - tip.offsetWidth - 10;
    var my = window.innerHeight - tip.offsetHeight - 10;
    tip.style.left = Math.min(evt.clientX + 14, mx) + 'px';
    tip.style.top = Math.min(evt.clientY - 10, my) + 'px';
  }
  function hideTooltip() { if (tooltipEl) tooltipEl.classList.remove('show'); }

  // ---- Time helpers ----
  function toMinutes(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
  }
  function currentPeriodNode(periods) {
    if (!periods || !periods.length) return -1;
    var d = new Date();
    var n = d.getHours() * 60 + d.getMinutes();
    for (var i = 0; i < periods.length; i++) {
      var s = toMinutes(periods[i].startTime);
      var e = toMinutes(periods[i].endTime);
      if (!isNaN(s) && !isNaN(e) && n >= s && n <= e) return periods[i].node;
    }
    return -1;
  }

  // ---- Grid ----
  function buildGrid(periods) {
    var periodMap = {};
    (periods || []).forEach(function (p) { periodMap[p.node] = p; });
    var total = periods && periods.length ? periods.length : 12;
    var activeNode = currentPeriodNode(periods);

    var grid = document.createElement('div');
    grid.className = 'schedule-grid';
    grid.style.gridTemplateRows = '42px repeat(' + total + ', 52px)';

    var corner = document.createElement('div');
    corner.className = 'cell header-cell';
    corner.textContent = '节次 / 时间';
    grid.appendChild(corner);

    var today = new Date().getDay();
    var todayIdx = today === 0 ? 6 : today - 1;
    DAY_LABELS.forEach(function (label, idx) {
      var cell = document.createElement('div');
      cell.className = 'cell header-cell';
      if (idx === todayIdx) cell.classList.add('today-header');
      cell.textContent = label;
      grid.appendChild(cell);
    });

    for (var p = 1; p <= total; p++) {
      var info = periodMap[p];
      var pCell = document.createElement('div');
      pCell.className = 'cell period-cell';
      if (p === activeNode) pCell.classList.add('current');
      pCell.innerHTML =
        '<span class="p-num">' + p + '</span>' +
        (info ? '<span class="p-time">' + escapeHTML(info.startTime) + '<br>' + escapeHTML(info.endTime) + '</span>' : '');
      grid.appendChild(pCell);

      for (var d = 0; d < 7; d++) {
        var cell = document.createElement('div');
        cell.className = 'cell day-cell';
        if (d === todayIdx) cell.classList.add('today-col');
        cell.dataset.day = '' + d;
        cell.dataset.period = '' + p;
        grid.appendChild(cell);
      }
    }
    return grid;
  }

  // ---- Cards (created once, positioned by measured anchor cells) ----
  function createCards(grid, courses) {
    courses.forEach(function (c) {
      var card = document.createElement('div');
      card.className = 'course-card';
      card.dataset.day = '' + (c.dayOfWeek - 1);
      card.dataset.start = '' + c.startPeriod;
      card.dataset.end = '' + c.endPeriod;
      card.style.background = 'linear-gradient(135deg, ' + c.color + ', ' + lightenColor(c.color, 22) + ')';
      card.style.animationDelay = (Math.random() * 0.2).toFixed(2) + 's';
      card.innerHTML =
        '<div class="course-name">' + escapeHTML(c.name) + '</div>' +
        '<div class="course-info">' + escapeHTML(c.teacher) +
          (c.location && c.location !== '待补充' ? ' · ' + escapeHTML(c.location) : '') + '</div>' +
        '<div class="course-weeks">' + escapeHTML(c.weeks) + '</div>';
      card.addEventListener('mouseenter', function (e) { showTooltip(e, c); });
      card.addEventListener('mousemove', moveTooltip);
      card.addEventListener('mouseleave', hideTooltip);
      grid.appendChild(card);
    });
  }

  function layoutCards() {
    if (!activeGrid) return;
    var gr = activeGrid.getBoundingClientRect();
    var pad = 2;
    activeGrid.querySelectorAll('.course-card').forEach(function (card) {
      var day = card.dataset.day, start = card.dataset.start, end = card.dataset.end;
      var a = activeGrid.querySelector('.day-cell[data-day="' + day + '"][data-period="' + start + '"]');
      var b = activeGrid.querySelector('.day-cell[data-day="' + day + '"][data-period="' + end + '"]');
      if (!a || !b) return;
      var ar = a.getBoundingClientRect();
      var br = b.getBoundingClientRect();
      card.style.left = (ar.left - gr.left + pad) + 'px';
      card.style.top = (ar.top - gr.top + pad) + 'px';
      card.style.width = (ar.width - pad * 2) + 'px';
      card.style.height = (br.bottom - ar.top - pad * 2) + 'px';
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
      item.innerHTML = '<span class="legend-dot" style="background:' + c.color + '"></span>' + escapeHTML(c.name);
      $legend.appendChild(item);
    });
  }

  function render(data) {
    $semester.textContent = data.semester || '';
    $updateTime.textContent = data.lastUpdated ? ('更新于 ' + data.lastUpdated) : '';

    var grid = buildGrid(data.periods);
    createCards(grid, data.courses || []);

    $wrapper.innerHTML = '';
    $wrapper.appendChild(grid);
    activeGrid = grid;
    activeCourses = data.courses || [];

    // 先按布局排一次，再在下一帧校准
    layoutCards();
    requestAnimationFrame(layoutCards);
    renderLegend(activeCourses);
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
  function fetchFirst(urls) {
    if (!urls.length) return Promise.reject(new Error('没有可用的数据文件'));
    return fetch(urls[0], { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).catch(function () {
      return fetchFirst(urls.slice(1));
    });
  }

  function loadData(showLoading) {
    if (showLoading) $wrapper.innerHTML = '<div class="loading-hint">正在加载课表...</div>';
    fetchFirst(DATA_SOURCES)
      .then(render)
      .catch(function (err) {
        $wrapper.innerHTML =
          '<div class="empty-state"><p class="empty-title">课表数据加载失败</p>' +
          '<p class="empty-sub">' + escapeHTML(err.message) + '</p></div>';
        console.error(err);
      });
  }

  // 窗口尺寸变化时重新贴合
  window.addEventListener('resize', function () { requestAnimationFrame(layoutCards); });

  $refreshBtn.addEventListener('click', function () { loadData(true); });
  loadData(false);
})();
