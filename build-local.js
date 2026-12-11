// 生成本地离线版：把 CSS、JS 和课表数据全部内嵌进单个 HTML
// 用法：node build-local.js
// 输出：../课程表-本地版/index.html、timetable.html、data.json、启动课表.bat、使用说明.txt

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT_DIR = path.resolve(ROOT, '..', '课程表-本地版');

function read(name) {
  return fs.readFileSync(path.join(ROOT, name), 'utf-8');
}

// 优先使用本地真实数据
const dataPath = path.join(ROOT, 'data.local.json');
const data = JSON.parse(fs.readFileSync(fs.existsSync(dataPath) ? dataPath : path.join(ROOT, 'data.json'), 'utf-8'));
const css = read('style.css');

// 防止数据中出现 </script> 或行分隔符破坏内联脚本
function safeJSON(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const DATA_SCRIPT = '<script>window.__COURSE_DATA__ = ' + safeJSON(data) + ';</script>';

function inline(htmlName, jsName) {
  let html = read(htmlName);
  html = html.replace(/<link rel="stylesheet"[^>]*>/, '<style>\n' + css + '\n</style>');
  const js = read(jsName);
  html = html.replace(
    new RegExp('<script src="' + jsName.replace('.', '\\.') + '[^"]*"></script>'),
    DATA_SCRIPT + '\n<script>\n' + js + '\n</script>'
  );
  html = html.replace('<head>', '<head>\n<!-- 本地离线版：数据已内嵌，不联网、不上传 -->');
  return html;
}

const GUIDE = [
  '我的课程表（本地离线版）',
  '========================',
  '',
  '打开方式',
  '  双击「启动课表.bat」，或直接双击 index.html。',
  '',
  '特点',
  '  · 课程数据内嵌在页面里，不联网、不上传、不需要启动服务器。',
  '  · 顶部可按周次切换（1–18 周），默认定位到本周。',
  '  · 「作息表」页面可查看每节课的开始与结束时间。',
  '  · 与 GitHub 上的展示版完全独立。',
  '',
  '更新课表',
  '  1. 从教务系统导出课表 PDF，放进 course-crawler/课表PDF/',
  '  2. 在 course-crawler/parser 目录运行：',
  '       node extract.js "..\\课表PDF\\你的课表.pdf"',
  '  3. 在 course-schedule 目录运行：',
  '       node build-local.js',
  '     本文件夹会被重新生成。',
  '',
  '隐私提醒',
  '  data.json 含完整课表（教师、教室、周次），请勿随意上传或分享。',
  ''
].join('\r\n');

const BAT = [
  '@echo off',
  'start "" "%~dp0index.html"',
  ''
].join('\r\n');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), inline('index.html', 'app.js'), 'utf-8');
fs.writeFileSync(path.join(OUT_DIR, 'timetable.html'), inline('timetable.html', 'timetable.js'), 'utf-8');
fs.writeFileSync(path.join(OUT_DIR, 'data.json'), JSON.stringify(data, null, 2), 'utf-8');
fs.writeFileSync(path.join(OUT_DIR, '启动课表.bat'), BAT, 'utf-8');
fs.writeFileSync(path.join(OUT_DIR, '使用说明.txt'), GUIDE, 'utf-8');

console.log('[OK] 已生成本地离线版：' + OUT_DIR);
console.log('     课程记录：' + data.courses.length + ' 条');
