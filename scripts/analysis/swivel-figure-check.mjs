#!/usr/bin/env node
/* 图的验收：图注必须跟着运行结果走，不能是写死的字。

   为什么要单独一个检查：这一轮我被抓到的第二个错就是**图注写死**——
   把门槛从 50 改到 55，模型的过线点从 434 变 440，图上还印着 434。
   图与数各说各话，与上一轮「读数说 325、画面里腿穿在一起」是同一类失败。

   检查三件事：
     A. 默认门槛下，SVG 里的边界/净距字串与 `swivel.mjs` 的输出一致；
     B. 把门槛改到 55，SVG 里的过线点必须跟着变（而且不能还留着旧数）；
     C. 图注里的数字必须在 SVG 里真的出现 —— 防止「算出来了但没画上去」。

用法：node scripts/analysis/swivel-figure-check.mjs
退出码：0 = 图注与运行结果一致；1 = 不一致（图不可信）。
*/
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
/* 临时目录建不出来是**环境**问题，不是判断结论：分开退出码。
   /tmp 满过（本机 tmpfs 到过 87%），那时 mkdtemp 抛错，整个门禁看起来像是「图注不一致」——
   一次环境故障伪装成了一次判据红，比漏检更坏。所以这里先退 2，并说清楚去哪里找空间。 */
let tmp;
try {
  tmp = mkdtempSync(path.join(tmpdir(), 'swivel-fig-'));
} catch (e) {
  console.error('ENV_UNAVAILABLE：建不了临时目录（' + tmpdir() + '）：' + String(e.message).split('\n')[0]);
  console.error('这**不是**图的结论。先确认磁盘有空间，或把 TMPDIR 指到别处再跑。');
  process.exit(2);
}
const run = args => execFileSync(process.execPath,
  [path.join(root, 'scripts/analysis/swivel-figure.mjs'), ...args],
  { cwd: root, encoding: 'utf8', maxBuffer: 1 << 24 });

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

/* --- A. 默认门槛 --- */
const f50 = path.join(tmp, 'k50.svg');
run([f50]);
const svg50 = readFileSync(f50, 'utf8');
const m50 = JSON.parse(execFileSync(process.execPath,
  [path.join(root, 'scripts/analysis/swivel.mjs'), '--json'],
  { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }));

const need = [`首个过线点 · ${m50.need.sep}`, `最后一个过不去的点 · ${m50.need.prevFailing.sep}`,
              `门槛 ${m50.knG}`, `净距 ${Math.round(m50.atDesign.gap * 100) / 100}`];
for (const s of need) check(svg50.includes(s), `A：默认门槛下 SVG 里找不到「${s}」`);

/* --- B. 门槛改到 55，过线点必须跟着变 --- */
const f55 = path.join(tmp, 'k55.svg');
run(['--knG=55', f55]);
const svg55 = readFileSync(f55, 'utf8');
const m55 = JSON.parse(execFileSync(process.execPath,
  [path.join(root, 'scripts/analysis/swivel.mjs'), '--knG=55', '--json'],
  { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }));

check(m55.need.sep !== m50.need.sep,
  `B：门槛改了但模型首个过线点没变（${m50.need.sep} vs ${m55.need.sep}），这个检查就证不出任何东西`);
check(svg55.includes(`首个过线点 · ${m55.need.sep}`),
  `B：门槛 55 的图里找不到「首个过线点 · ${m55.need.sep}」—— 图注可能写死了`);
check(!svg55.includes(`首个过线点 · ${m50.need.sep}`),
  `B：门槛 55 的图里仍印着旧过线点「${m50.need.sep}」`);

/* --- C. 图注数字必须在图里出现（读图用的同一份 summary，不另走一条路） --- */
const curves50 = JSON.parse(execFileSync(process.execPath,
  [path.join(root, 'scripts/analysis/swivel.mjs'), '--curves'],
  { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }));
for (const key of ['atDesign', 'firstPass', 'lastFail', 'liftFirstPass', 'slipFirstFail']) {
  const g = Math.round(curves50[key].summary.gap * 100) / 100;
  check(svg50.includes(String(g)), `C：${key} 的净距 ${g} 没出现在图里`);
}

if (problems.length) {
  console.error('图注与运行结果不一致：');
  for (const p of problems) console.error('  - ' + p);
  console.error(`临时文件留在 ${tmp} 供比对。`);
  process.exit(1);
}
console.log('图注 PASS：默认门槛 50 → 边界 ' +
  `${m50.need.prevFailing.sep}–${m50.need.sep}；门槛 55 → ${m55.need.prevFailing.sep}–${m55.need.sep}，` +
  'SVG 里的数字跟着变了；五个面板的净距都在图上。');
