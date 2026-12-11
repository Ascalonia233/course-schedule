// ============================================
//  课程表 - 前端脚本
//  数据优先级：data.local.json（本地真实） -> data.json（公开）
//  支持按周查看：同一节次的多条记录（不同周次/教室）不会互相遮挡
// ============================================

(function () {
  const DAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const DATA_SOURCES = ['data.local.json', 'data.json'];

  const $wrapper = document.getElementById('scheduleWrapper');
  const $semester = document.getElementById('semester');
  const $updateTime = document.getElementById('updateTime');
  const $legend = document.getElementById('legend');
  const $others = document.getElementById('others');
  const $weekBar = document.getElementById('weekBar');
  const $refreshBtn = document.getElementById('btnRefresh');

  let activeGrid = null;
  let allCourses = [];
  let allPeriods = [];
  let allOthers = [];
  let selectedWeek = 'all';
  let currentWeek = null;
  let maxWeek = 18;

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
    var html = '<strong>' + escapeHTML(course.name) + '</strong>' +
      '教师：' + escapeHTML(course.teacher) + '<br>';
    if (course._entries && course._entries.length > 1) {
      // 总览模式下合并了多条记录，这里逐条列出周次与教室
      course._entries.forEach(function (e) {
        html += '· ' + escapeHTML(e.weeks) + '｜' + escapeHTML(e.location) + '<br>';
      });
    } else {
      html += '地点：' + escapeHTML(course.location) + '<br>' +
        '周次：' + escapeHTML(course.weeks) + '<br>';
    }
    html += '节次：第 ' + course.startPeriod + '–' + course.endPeriod + ' 节';
    tip.innerHTML = html;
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

  // ---- 周次解析：2-4周,7-10周(单),第13周 ----
  function parseWeeks(text) {
    var set = {};
    var s = String(text || '').replace(/\s/g, '');
    s.split(/[,，;；]/).forEach(function (part) {
      var m = part.match(/^第(\d+)周/);
      if (m) { set[+m[1]] = true; return; }
      m = part.match(/^(\d+)-(\d+)周(?:\((单|双)\))?/);
      if (m) {
        var a = +m[1], b = +m[2], parity = m[3];
        for (var w = a; w <= b; w++) {
          if (parity === '单' && w % 2 === 0) continue;
          if (parity === '双' && w % 2 === 1) continue;
          set[w] = true;
        }
        return;
      }
      m = part.match(/^(\d+)周/);
      if (m) set[+m[1]] = true;
    });
    return set;
  }
  function courseWeeks(c) {
    if (!c._weeks) c._weeks = parseWeeks(c.weeks);
    return c._weeks;
  }
  function isCourseVisible(c) {
    if (selectedWeek === 'all') return true;
    var w = courseWeeks(c);
    var keys = Object.keys(w);
    if (!keys.length) return true; // 周次无法识别时不过滤，避免漏课
    return !!w[selectedWeek];
  }
  function computeWeek(startStr) {
    if (!startStr) return null;
    var start = new Date(startStr + 'T00:00:00');
    if (isNaN(start.getTime())) return null;
    var now = new Date();
    var a = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    var b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var days = Math.floor((b - a) / 86400000);
    if (days < 0) return null;
    return Math.floor(days / 7) + 1;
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
        (info ? '<span class="p-time">' + escapeHTML(info.startTime) + '–' + escapeHTML(info.endTime) + '</span>' : '');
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

  // ---- Cards ----
  function createCards(grid, courses) {
    courses.forEach(function (c) {
      var card = document.createElement('div');
      card.className = 'course-card';
      card.dataset.id = '' + c.id;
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

  // 同一天内按时间区间分配“泳道”，同一时段的多条记录并排显示
  function layoutCards() {
    if (!activeGrid) return;
    var gr = activeGrid.getBoundingClientRect();
    var pad = 2;
    var gap = 3;
    var visible = [];

    activeGrid.querySelectorAll('.course-card').forEach(function (card) {
      if (card.style.display === 'none') return;
      visible.push(card);
    });

    var byDay = {};
    visible.forEach(function (card) {
      var d = card.dataset.day;
      (byDay[d] = byDay[d] || []).push(card);
    });

    Object.keys(byDay).forEach(function (day) {
      var list = byDay[day].sort(function (a, b) {
        return (+a.dataset.start - +b.dataset.start) || (+b.dataset.end - +a.dataset.end);
      });
      var laneEnds = [];
      list.forEach(function (card) {
        var s = +card.dataset.start, e = +card.dataset.end;
        var lane = -1;
        for (var i = 0; i < laneEnds.length; i++) {
          if (laneEnds[i] < s) { lane = i; break; }
        }
        if (lane < 0) { lane = laneEnds.length; laneEnds.push(e); }
        else laneEnds[lane] = e;
        card.dataset.lane = lane;
      });

      var laneCount = laneEnds.length;
      list.forEach(function (card) {
        var a = activeGrid.querySelector('.day-cell[data-day="' + day + '"][data-period="' + card.dataset.start + '"]');
        var b = activeGrid.querySelector('.day-cell[data-day="' + day + '"][data-period="' + card.dataset.end + '"]');
        if (!a || !b) return;
        var ar = a.getBoundingClientRect();
        var br = b.getBoundingClientRect();
        var laneW = (ar.width - pad * 2 - gap * (laneCount - 1)) / laneCount;
        var lane = +card.dataset.lane;
        card.style.left = (ar.left - gr.left + pad + lane * (laneW + gap)) + 'px';
        card.style.top = (ar.top - gr.top + pad) + 'px';
        card.style.width = laneW + 'px';
        card.style.height = (br.bottom - ar.top - pad * 2) + 'px';
        card.classList.toggle('dense', laneW < 62);
        card.classList.toggle('mini', br.bottom - ar.top < 46);
      });
    });
  }

  // ---- 周次选择 ----
  function renderWeekBar() {
    $weekBar.innerHTML = '';
    var frag = document.createDocumentFragment();

    function chip(value, label) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'week-chip' + (selectedWeek === value ? ' active' : '');
      btn.textContent = label;
      btn.addEventListener('click', function () {
        selectedWeek = value;
        applyFilter();
      });
      return btn;
    }

    var label = document.createElement('span');
    label.className = 'week-label';
    label.textContent = '周次';
    frag.appendChild(label);

    frag.appendChild(chip('all', '全部'));
    for (var w = 1; w <= maxWeek; w++) {
      var btn = chip(w, '' + w);
      if (w === currentWeek) btn.classList.add('now');
      if (w === currentWeek) btn.title = '本周';
      frag.appendChild(btn);
    }

    if (currentWeek) {
      var jump = document.createElement('button');
      jump.type = 'button';
      jump.className = 'week-now-btn';
      jump.textContent = '回到本周（第' + currentWeek + '周）';
      jump.addEventListener('click', function () { selectedWeek = currentWeek; applyFilter(); });
      frag.appendChild(jump);
    }

    $weekBar.appendChild(frag);
  }

  // 全部周次总览：把同一天、同一节次、同一门课的多个周次记录合并成一张卡片
  function mergeForOverview(courses) {
    var map = {};
    var list = [];
    courses.forEach(function (c) {
      var key = [c.dayOfWeek, c.startPeriod, c.endPeriod, c.name, c.teacher].join('|');
      if (!map[key]) {
        map[key] = {
          id: 'm' + list.length,
          name: c.name,
          teacher: c.teacher,
          color: c.color,
          dayOfWeek: c.dayOfWeek,
          startPeriod: c.startPeriod,
          endPeriod: c.endPeriod,
          _weeks: null,
          _entries: [],
          _locations: [],
          _weekTexts: []
        };
        list.push(map[key]);
      }
      var m = map[key];
      m._entries.push(c);
      if (m._locations.indexOf(c.location) < 0) m._locations.push(c.location);
      if (m._weekTexts.indexOf(c.weeks) < 0) m._weekTexts.push(c.weeks);
    });
    return list.map(function (m) {
      m.location = m._locations.join(' / ');
      m.weeks = m._weekTexts.join('；');
      return m;
    });
  }

  function applyFilter() {
    var list = selectedWeek === 'all'
      ? mergeForOverview(allCourses)
      : allCourses.filter(isCourseVisible);

    var grid = buildGrid(allPeriods);
    createCards(grid, list);
    $wrapper.innerHTML = '';
    $wrapper.appendChild(grid);
    activeGrid = grid;

    renderWeekBar();
    renderLegend(list);
    layoutCards();
    requestAnimationFrame(layoutCards);
  }

  function renderLegend(courses) {
    var seen = {};
    var unique = [];
    courses.forEach(function (c) {
      var k = c.name + '|' + c.color;
      if (!seen[k]) { seen[k] = true; unique.push(c); }
    });
    $legend.innerHTML = '';
    if (!unique.length) {
      $legend.innerHTML = '<span class="legend-empty">本周没有课程</span>';
      return;
    }
    unique.forEach(function (c) {
      var item = document.createElement('div');
      item.className = 'legend-item';
      item.innerHTML = '<span class="legend-dot" style="background:' + c.color + '"></span>' + escapeHTML(c.name);
      $legend.appendChild(item);
    });
  }

  function renderOthers(others) {
    if (!$others) return;
    if (!others || !others.length) { $others.innerHTML = ''; return; }
    $others.innerHTML =
      '<span class="others-label">其他课程（无固定节次）</span>' +
      others.map(function (o) {
        if (!o.name) return '<span class="others-item">' + escapeHTML(o.text) + '</span>';
        return '<span class="others-item">' + escapeHTML(o.name) +
          (o.teacher ? ' · ' + escapeHTML(o.teacher) : '') +
          (o.weeks ? ' · ' + escapeHTML(o.weeks) : '') + '</span>';
      }).join('');
  }

  function render(data) {
    $semester.textContent = data.semester || '';
    $updateTime.textContent = data.lastUpdated ? ('更新于 ' + data.lastUpdated) : '';

    allCourses = (data.courses || []).map(function (c) { c._weeks = null; return c; });
    maxWeek = 18;
    allCourses.forEach(function (c) {
      Object.keys(courseWeeks(c)).forEach(function (w) { maxWeek = Math.max(maxWeek, +w); });
    });
    currentWeek = computeWeek(data.semesterStart);
    allPeriods = data.periods || [];
    allOthers = data.others || [];

    // 支持 index.html?week=15 / ?week=all 直接定位，便于分享与截图
    var wanted = null;
    try { wanted = new URLSearchParams(window.location.search).get('week'); } catch (e) { wanted = null; }
    if (wanted === 'all') selectedWeek = 'all';
    else if (wanted && +wanted >= 1 && +wanted <= maxWeek) selectedWeek = +wanted;
    else selectedWeek = currentWeek ? currentWeek : 'all';
    renderOthers(allOthers);
    applyFilter();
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
    // 本地单文件版：数据已内嵌，无需网络请求
    if (window.__COURSE_DATA__) return Promise.resolve(window.__COURSE_DATA__);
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

  window.addEventListener('resize', function () { requestAnimationFrame(layoutCards); });

  $refreshBtn.addEventListener('click', function () { loadData(true); });
  loadData(false);
})();
