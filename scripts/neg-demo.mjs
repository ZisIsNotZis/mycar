#!/usr/bin/env node
//
// 负控：把「概念演示与验证状态」这一页和它的门禁**故意弄坏**，要求每一种都退 1。
//
// 为什么需要它：一条只会绿的检查等于没有检查。上一轮手里出过「判据恒绿」的事
// （C23 的 gap 用了常量 225，怎么改参数都不红），所以新加的门禁必须自己先被弄坏一遍。
//
// 做法：把门禁要读的东西复制到系统临时目录里跑（不改工作树），每次只注入**一处**破坏，
// 跑 `node scripts/check-demo.mjs`，要求：
//   · 退出码必须是 1（判据红），不是 0（没抓住）、也不是 2（环境自己挂了）；
//   · 输出里必须点名被抓的那一条（否则是「碰巧红了」）。
// 反向对照：不动任何东西跑一次，必须是 0 —— 不然「红了」可能只是这份拷贝本来就坏。
//
// 退出码：0 = 七条负控全被抓 + 对照组绿；1 = 有负控没被抓或抓错了；2 = 拷不出干净的副本。
//
// 用法：node scripts/neg-demo.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(path.dirname(decodeURIComponent(new URL(import.meta.url).pathname)), '..');
const PAGE = 'docs/plan/概念演示.md';

// 副本只需要「门禁读的东西」：这一页、两份 README、它链接到的计划页与页面、scripts/（含 analysis）与证据。
// 别把整个仓库拷进去：这台机的挂载盘上几万个文件会拖到几分钟。
// 链接目标漏一个，这里的对照组就会因为「证据不存在」先红 —— 那样负控测的就不是门禁了。
// （第一次跑就是这样漏了：docs/plan/*.md、docs/project-status.md、蓝图-v21.html、夜里出口-v34.html。）
const NEED = [
  'README.md', 'README.zh-CN.md',
  'scripts', 'evidence/2026-11-29-4460',
  'docs/plan', 'docs/project-status.md',
  '蓝图-v21.html', '蓝图-v27.html', '夜里出口-v34.html', 'assets',
];

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-neg-'));
const copyInto = (dest) => {
  fs.mkdirSync(dest, { recursive: true });
  for (const rel of NEED) fs.cpSync(path.join(ROOT, rel), path.join(dest, rel), { recursive: true });
};

// 负控要读的全部文件的指纹：注入前后必须不同，否则「没抓住」可能只是「根本没改」。
const snapshot = (cwd) => {
  const out = {};
  const walk = (rel) => {
    const p = path.join(cwd, rel);
    if (fs.statSync(p).isDirectory()) for (const e of fs.readdirSync(p)) walk(path.join(rel, e));
    // 用内容哈希，**不用大小或长度**：这一轮的注入（325→999、28→27、1100→1200）全是等长替换，
    // 上一版指纹把「等长改动」看成「没改动」，三条本来是有效的负控被误判成 BROKEN。
    else if (/\.(md|mjs|json|html|png|jpg|jpeg|svg)$/.test(rel)) out[rel] = createHash('sha256').update(fs.readFileSync(p, 'utf8')).digest('hex').slice(0, 16);
  };
  for (const rel of NEED) walk(rel);
  return JSON.stringify(out);
};

const run = (cwd) => spawnSync(process.execPath, ['scripts/check-demo.mjs'], { cwd, encoding: 'utf8', maxBuffer: 1 << 24 });
const edit = (cwd, rel, fn) => {
  const f = path.join(cwd, rel);
  fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8')));
};

const CASES = [
  ['NC1 · 首屏链接被挪走', '把两份 README 里指向这一页的链接删掉（读者在第一屏看不到入口）',
    (cwd) => { for (const rel of ['README.md', 'README.zh-CN.md']) edit(cwd, rel, (s) => s.replace(/\[[^\]]*\]\(docs\/plan\/概念演示\.md\)/g, '『链接已挪走』')); },
    '前 12 行里没有指向'],
  ['NC2 · 图指向不存在', '把一张图的路径改错（读者点开是 404）',
    (cwd) => edit(cwd, PAGE, (s) => s.replace('../../evidence/2026-11-29-4460/v21/regular.jpg', '../../evidence/2026-11-29-4460/v21/nope.jpg')),
    '图不存在'],
  ['NC3 · 读数改一个数', '把两处对坐净距 325 都改成 999（文档与证据分家）',
    (cwd) => edit(cwd, PAGE, (s) => s.replaceAll('三维净距 **325 mm**（大腿×大腿）', '三维净距 **999 mm**（大腿×大腿）')),
    '对坐三维净距'],
  ['NC4 · 拿掉状态标记', '删掉一行的状态标记，让一个场景无标记地挂着',
    (cwd) => edit(cwd, PAGE, (s) => s.replace('| 承载 · 踩上去受不受得住 | ❌ 没验', '| 承载 · 踩上去受不受得住 | 也还行')),
    '状态标记'],
  ['NC5 · 自报计数对不上', '把「共 28 行」改成 27（加减行没人发现的典型）',
    (cwd) => edit(cwd, PAGE, (s) => s.replace('这张表共 28 行', '这张表共 27 行')),
    '页面自报'],
  ['NC6 · 假设行只贴黄标', '把一条 ⚠️ 行的「假设」与「缺」都换成不着边的词，看是否还认得出它缺什么',
    (cwd) => edit(cwd, PAGE, (s) => s.replace('| 侧门 · 门槛离地高度 | ⚠️ 假设 | 同上，**缺**同一份草图里的地板到门槛下沿 |',
      '| 侧门 · 门槛离地高度 | ⚠️ 差不多 | 同上，**看情况**同一份草图里的地板到门槛下沿 |')),
    '⚠️ 行没写缺什么'],
  ['NC7 · 阈值改一个数', '把「床宽超过 1100」改成 1200（阈值手抄与现算分家）',
    (cwd) => edit(cwd, PAGE, (s) => s.replace('床宽超过 **1100** 就有一条边过不去', '床宽超过 **1200** 就有一条边过不去')),
    '床居中的床宽上限'],
  // 这一条测的不是文档，是图本身：文件存在、但内容被截断 —— 读者打开是半张图或空白。
  // 只查 existsSync 的门禁抓不到这种；必须真的解一次尺寸才会红。
  ['NC8 · 图被截断', '把一张已提交的 PNG 砍掉最后 8 KB（文件还在，内容不全）',
    (cwd) => {
      const f = path.join(cwd, 'evidence/2026-11-29-4460/v22/draw-大床.png');
      const b = fs.readFileSync(f);
      fs.writeFileSync(f, b.subarray(0, b.length - 8192));
    },
    '解不开'],
];

const base = path.join(TMP, 'base');
copyInto(base);
const control = run(base);
if (control.status !== 0) {
  console.error(`ENV_UNAVAILABLE：未动任何东西的对照组就不是 0（rc=${control.status}）—— 副本有问题，负控无意义。`);
  console.error((control.stdout + control.stderr).slice(-1200));
  process.exit(2);
}
console.log('对照  未动任何东西 → rc=0（对照组是绿的）');

let caught = 0;
for (const [id, what, apply, expect] of CASES) {
  const dir = path.join(TMP, id.replace(/[^\w]+/g, '-').toLowerCase());
  copyInto(dir);
  const before = snapshot(dir);
  apply(dir);
  const after = snapshot(dir);
  // 注入本身必须真的改动了这一页 —— 否则这一条负控测的是「什么都没变」，绿了也是假的。
  // 第一次跑时 NC3/NC6/NC7 就是这样：replace 的串和页面上的字差一点（比如漏了 **），
  // 注入静默无效，三条负控看起来「没抓住」，其实是根本没注入。
  if (after === before) {
    console.log(`  BROKEN  ${id}：注入没有改动任何被读的文件 —— 这条负控本身是无效的（字符串没对上）`);
    continue;
  }
  const r = run(dir);
  const out = (r.stdout || '') + (r.stderr || '');
  if (r.status !== 1) {
    console.log(`  MISS  ${id}：rc=${r.status}（要求 1）—— ${what}`);
    console.log('        ' + out.split('\n').filter((l) => l.includes('FAIL') || l.includes('判定')).slice(0, 4).join('\n        '));
    continue;
  }
  if (!out.includes(expect)) {
    console.log(`  MISS  ${id}：退了 1，但没有点名「${expect}」—— 可能只是碰巧红了。`);
    console.log('        ' + out.split('\n').filter((l) => l.includes('FAIL')).slice(0, 4).join('\n        '));
    continue;
  }
  caught++;
  const line = out.split('\n').find((l) => l.includes(expect)) || '';
  console.log(`  ok    ${id}：rc=1 且点名「${expect}」 —— ${line.trim().slice(0, 100)}`);
}

fs.rmSync(TMP, { recursive: true, force: true });

if (caught !== CASES.length) {
  console.error(`\n判定：FAIL —— ${caught}/${CASES.length} 条负控被抓`);
  process.exit(1);
}
console.log(`\n判定：PASS —— 对照组绿、${caught}/${CASES.length} 条负控全部退 1 且点名`);
