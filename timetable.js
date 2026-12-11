// 作息表页面：展示每节课的上课/下课时间与时长
(function () {
  const DATA_SOURCES = ['data.local.json', 'data.json'];
  const $root = document.getElementById('timetable');
  const $school = document.getElementById('school');
  const $count = document.getElementById('periodCount');

  function toMinutes(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
  }

  // 时间分组：上午 / 下午 / 晚上
  function sectionOf(startMin) {
    if (startMin < 12 * 60) return '上午';
    if (startMin < 18 * 60) return '下午';
    return '晚上';
  }

  function currentNode(periods) {
    var d = new Date();
    var now = d.getHours() * 60 + d.getMinutes();
    for (var i = 0; i < periods.length; i++) {
      var s = toMinutes(periods[i].startTime);
      var e = toMinutes(periods[i].endTime);
      if (!isNaN(s) && !isNaN(e) && now >= s && now <= e) return periods[i].node;
    }
    return -1;
  }

  function render(data) {
    var periods = (data.periods || []).slice().sort(function (a, b) { return a.node - b.node; });
    if (!periods.length) {
      $root.innerHTML = '<div class="empty-state"><p class="empty-title">暂无作息数据</p>' +
        '<p class="empty-sub">data.json 中没有 periods 字段</p></div>';
      return;
    }

    $school.textContent = data.school || '';
    $count.textContent = '共 ' + periods.length + ' 节';
    var active = currentNode(periods);

    var groups = { '上午': [], '下午': [], '晚上': [] };
    periods.forEach(function (p) {
      var sMin = toMinutes(p.startTime);
      groups[sectionOf(sMin)].push(p);
    });

    var html = '';
    ['上午', '下午', '晚上'].forEach(function (name) {
      var list = groups[name];
      if (!list.length) return;
      html += '<section class="tt-section">';
      html += '<div class="tt-section-head"><span class="tt-section-name">' + name + '</span>' +
              '<span class="tt-section-sub">' + list.length + ' 节</span></div>';
      html += '<div class="tt-grid">';
      list.forEach(function (p) {
        var s = toMinutes(p.startTime);
        var e = toMinutes(p.endTime);
        var dur = (!isNaN(s) && !isNaN(e)) ? (e - s) : 0;
        html +=
          '<div class="tt-card' + (p.node === active ? ' current' : '') + '">' +
            '<div class="tt-no">' + p.node + '</div>' +
            '<div class="tt-time">' +
              '<span class="tt-range">' + escapeHTML(p.startTime) + '<span class="tt-dash">–</span>' + escapeHTML(p.endTime) + '</span>' +
              '<span class="tt-dur">' + (dur > 0 ? dur + ' 分钟' : '') + '</span>' +
            '</div>' +
          '</div>';
      });
      html += '</div></section>';
    });

    $root.innerHTML = html;
  }

  function escapeHTML(str) {
    var div = document.createElement('div');
    div.textContent = '' + str;
    return div.innerHTML;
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

  fetchFirst(DATA_SOURCES)
    .then(render)
    .catch(function (err) {
      $root.innerHTML = '<div class="empty-state"><p class="empty-title">作息数据加载失败</p>' +
        '<p class="empty-sub">' + escapeHTML(err.message) + '</p></div>';
    });
})();
