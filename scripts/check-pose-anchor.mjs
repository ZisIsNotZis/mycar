//
// 躺姿是怎么定位的：**脚端钉在床头板**，还是**头端钉在车尾**？以及：页面现在还算出同一份数吗？
//
// 这不是措辞问题，是一个能用已提交的数据算清的问题，所以这里不造「措辞门」。
// 判法：床面长度 − 身体包络 = 余量，余量只能分给两端。
//   · 脚端定位 ⇒ 余量几乎全在**尾向（头那一端）**，脚端只剩脚长那一点；
//   · 头端定位 ⇒ 尾端余为 0，脚端拿到全部余量。
// 两种定位在同一份数据上相差约 500 mm，不可能同时成立。
//
// ── 两段判据，各管一件事 ────────────────────────────────────────────────
// A 数据自洽 + 方向：只读 assets/v34-exit-data.js。回答「提交的这份姿势是哪一端定住的」。
//   它证明不了「布偶解出来的姿势就是这一份」—— 那要重跑导出（check-exit-v34.mjs 的 deepEqual）。
// B 页面 ↔ 数据：把 蓝图-v27.html 的脚本原样放进 node:vm（哑 DOM，不开浏览器），
//   当场算一遍躺姿，与提交数据逐个比。回答「这份数据还是这一页算出来的吗」。
//   它证明不了「页面显示得对」—— 那归 check-exit-v34.mjs（它开浏览器读 DOM/图）。
//
// 为什么 B 值得存在：A 与 check-exit-v34 合起来仍有一个洞 ——
//   check-exit-v34 的 deepEqual 只在**你跑它的时候**成立；两张网都不跑，读者就分不清
//   「数据没重导出」和「数据就是对的」。B 把这件事变成任何一次改动后都能零浏览器复核。
//
// 为什么 B 不直接调 seedLie()：种子只是**初始猜测**（蓝图-v27.html:487「seed = 关节（只当初始猜测）」），
//   提交的胶囊是 PBD 落定后的姿势。实测种子算出来脚端余 = −40 mm（趾端贴床头板、半径 40 探出去），
//   落定后才是 +14.02。拿种子比，比的是另一具姿势 —— 那正是本仓库付过代价的「两份数学」。
//   所以 B 调的是 derive()：页面自己算的那一份。
//
// 退出码与仓库其余脚本一致：0 = 通过，1 = 判据失败，2 = 环境不可用。
// 用法：
//   node scripts/check-pose-anchor.mjs [--data <文件>] [--html <文件>]
//     --data 指向改坏的数据副本 → 只影响 A（做「方向」负控）
//     --html 指向改坏的页面副本 → 只影响 B（做「数据过期」负控）
//   两个负控互不串味：A 读 --data 指的那份，B 读 --html 指的那份；默认两者都是仓库里的真文件。
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine, gotoExitFrame, clean } from './lib/v27-engine.mjs';

const here = new URL('../', import.meta.url);
const argv = process.argv.slice(2);
const argOf = name => { const i = argv.indexOf(name); return i >= 0 ? path.resolve(argv[i + 1]) : null; };
/* 一律先落到真实文件路径：中文文件名在 URL 里会被百分号编码，直接 String(url) 会拼出打不开的路径。 */
const asPath = v => (v instanceof URL ? fileURLToPath(v) : v);
const dataPath = asPath(argOf('--data') ?? new URL('assets/v34-exit-data.js', here));
const htmlPath = asPath(argOf('--html') ?? new URL('蓝图-v27.html', here));

const readData = async () => {
  const text = await fs.readFile(dataPath, 'utf8');
  return JSON.parse(text.replace(/^[\s\S]*?globalThis\.V34=/, '').replace(/;\s*$/u, ''));
};

const R = Math.round;
/* 三档退出码里，2 = 「什么都没证明」。页面跑不起来（文件缺、没脚本、没挂 MY、语法错）
   都属于这一类：它不是「页面与数据不一致」这个判据红了，而是连算都没算成。
   混淆这两者的代价仓库里付过 —— neg-runner-selftest 就是为了钉住「未捕获异常也退 1」。 */
const envCode = err => (err && (err.code === 'ENOENT' || err.code === 'NO_SCRIPT' || err.code === 'NO_MY'
  || err.name === 'SyntaxError' || err.code === 'NO_RUN')) ? 2 : 1;
const fail = (err) => {
  const code = envCode(err);
  console.error(code === 2
    ? `ENV_UNAVAILABLE：${err.message} —— 这不是判据红，什么都没证明`
    : `判定：FAIL —— ${err.message}`);
  process.exit(code);
};

/* ── A：数据自洽 + 方向 ─────────────────────────────────────────────── */
try {
  const d = await readData();
  const [bed0, bed1] = d.bed;
  const bedLen = bed1 - bed0;
  const [envLo, envHi] = d.bedFit.x;
  const span = envHi - envLo;
  const foot = envLo - bed0;      // 脚端余：身体包络前端到床头板
  const tail = bed1 - envHi;      // 尾端余：身体包络后端到车尾（头那一侧）

  // 一、提交的数据本身要自洽。
  assert.equal(R(span), R(d.bedFit.used), `身体包络 ${R(span)} 与 bedFit.used ${R(d.bedFit.used)} 不一致`);
  assert.equal(R(foot), R(d.bedFit.foot), `脚端余 ${R(foot)} 与 bedFit.foot ${R(d.bedFit.foot)} 不一致`);
  assert.equal(R(tail), R(d.bedFit.tail), `尾端余 ${R(tail)} 与 bedFit.tail ${R(d.bedFit.tail)} 不一致`);
  assert.ok(Math.abs((foot + tail + span) - bedLen) < 0.05,
    `两端余量加身体 ${R(foot)}+${R(tail)}+${R(span)} 不等于床面 ${R(bedLen)}`);

  // 二、余量的分配决定了是哪一端定住的。
  //     脚端定位下 foot ≈ 脚长量级；头端定位下 tail 恒为 0（头贴尾壁）。
  const HEADR = d.an.headR, FOOTW = d.an.footW;
  const footAnchor = foot <= FOOTW && tail >= span * 0.15;
  const headAnchor = tail <= HEADR / 2 && foot >= span * 0.15;
  const which = footAnchor ? '脚端（床头板）' : headAnchor ? '头端（车尾）' : '都不像';
  console.log(`A 数据（${path.basename(dataPath)}）`);
  console.log(`  床面 ${R(bed0)}–${R(bed1)}（${R(bedLen)}），身体 ${R(span)}；脚端余 ${R(foot)}、尾端余 ${R(tail)}`);
  console.log(`  余量分配：脚端 ${R(foot / (foot + tail) * 100)}% / 尾端 ${R(tail / (foot + tail) * 100)}%`);
  assert.ok(footAnchor,
    `躺姿不是脚端定位的（余量落成脚端 ${R(foot)} / 尾端 ${R(tail)}，判定「${which}」）：` +
    `若真把基准换到头端，两端余量会互换，这一条就该红`);

  // 三、把「头端定位」当反事实算一遍，证明这条判据在两种定位之间分得开——否则它没有判别力。
  const altFoot = bedLen - span, altTail = 0;
  assert.ok(Math.abs(altFoot - foot) > 300,
    `头端定位与脚端定位算出来的脚端余只差 ${R(Math.abs(altFoot - foot))} mm，这条判据区分不开两种定位`);

  console.log(`  判定：PASS —— 躺姿由脚端（床头板 ${R(bed0)}）定位；若改成头贴车尾，脚端余会变成 ${R(altFoot)}、尾端余 ${R(altTail)}，与提交数据差 ${R(Math.abs(altFoot - foot))} mm`);
} catch (err) {
  fail(err);
}

/* ── B：页面 ↔ 数据 ─────────────────────────────────────────────────── */
try {
  const committed = await readData();
  const MY = await loadEngine(htmlPath);
  const d = gotoExitFrame(MY);                 // 同一帧：紧凑 4460 · 小床
  if (!d.bedFit) throw new Error('页面在这一帧没有 bedFit（不是床模式？）');
  const live = clean({
    bed: [d.bed.x0, d.bed.x1],
    x: [d.bedFit.env.lo, d.bedFit.env.hi],
    used: d.bedFit.used,
    foot: d.bedFit.footMargin,
    tail: d.bedFit.headMargin,
  });

  /* 逐个比的理由与「谁是独立的」：
       · foot / tail  两个端点余量 —— 独立信息（方向就是它们定的）
       · x  = [床面 x0 + foot, 床面 x1 − tail] —— 由上面三者决定，但它额外钉住**绝对位置**：
             床头板位置一改（例如 bckT 变了），foot 可以纹丝不动而 x 整段平移，这一行就是那时唯一红的。
       · used = x[1] − x[0] —— 完全由 x 决定，是唯一的纯重复项。
     所以「四条全绿」不是四次独立确认，只有三份信息：两端余量 + 绝对位置。 */
  const rows = [
    ['bed [x0, x1]', JSON.stringify(committed.bed), JSON.stringify(live.bed), committed.bed, live.bed],
    ['x   [lo, hi]', JSON.stringify(committed.bedFit.x), JSON.stringify(live.x), committed.bedFit.x, live.x],
    ['used', String(committed.bedFit.used), String(live.used), committed.bedFit.used, live.used],
    ['foot', String(committed.bedFit.foot), String(live.foot), committed.bedFit.foot, live.foot],
    ['tail', String(committed.bedFit.tail), String(live.tail), committed.bedFit.tail, live.tail],
  ];
  const bad = [];
  console.log(`\nB 页面 ↔ 数据（${path.basename(htmlPath)} 现算 vs ${path.basename(dataPath)} 冻结）`);
  console.log('  字段            数据里                 页面现算               相等');
  for (const [label, a, b, av, lv] of rows) {
    const same = JSON.stringify(av) === JSON.stringify(lv);
    if (!same) bad.push(label);
    console.log(`  ${label.padEnd(14)} ${String(a).padEnd(22)} ${String(b).padEnd(22)} ${same ? '是' : '否'}`);
  }
  assert.deepEqual(bad, [],
    `页面算出的 bedFit 与已提交数据不一致：${bad.join('、')}。` +
    `页面改过而数据没重导出，或数据是别的帧（跑 scripts/capture-exit-v34.mjs --write 并复核六张图）`);

  console.log(`  判定：PASS —— 五项与页面现算逐项相等（独立信息只有三份：两端余量 + 绝对位置；used 是 x 的重复项）`);
} catch (err) {
  fail(err);
}

console.log('\n判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。');
process.exit(0);
