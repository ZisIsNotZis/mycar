//
// 躺姿是怎么定位的：**脚端钉在床头板**，还是**头端钉在车尾**？
//
// 这不是措辞问题，是一个能用已提交的数据算清的问题，所以这里不造「措辞门」。
// 判法：床面长度 − 身体包络 = 余量，余量只能分给两端。
//   · 脚端定位 ⇒ 余量几乎全在**尾向（头那一端）**，脚端只剩脚长那一点；
//   · 头端定位 ⇒ 尾端余为 0，脚端拿到全部余量。
// 两种定位在同一份数据上相差约 500 mm，不可能同时成立。
//
// 为什么不需要浏览器：只读 assets/v34-exit-data.js 里已导出的身体包络与 bedFit，
// 不重跑布偶求解器。代价是它证明不了「布偶解出来的姿势就是这一份」——那要门禁的
// 重跑导出判据。它只证明「提交的这份姿势是哪一端定住的」，够判方向，不够判舒适。
//
// 退出码与仓库其余脚本一致：0 = 通过，1 = 判据失败，2 = 环境不可用。
// 用法：node scripts/check-pose-anchor.mjs [--data <文件>]（--data 指向改坏的副本做负控）
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const here = new URL('../', import.meta.url);
const argv = process.argv.slice(2);
const dataArg = argv.indexOf('--data');
const dataPath = dataArg >= 0 ? path.resolve(argv[dataArg + 1]) : new URL('assets/v34-exit-data.js', here);

const readData = async () => {
  const text = await fs.readFile(dataPath, 'utf8');
  return JSON.parse(text.replace(/^[\s\S]*?globalThis\.V34=/, '').replace(/;\s*$/u, ''));
};

try {
  const d = await readData();
  const R = Math.round;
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
  console.log(`床面 ${R(bed0)}–${R(bed1)}（${R(bedLen)}），身体 ${R(span)}；脚端余 ${R(foot)}、尾端余 ${R(tail)}`);
  console.log(`余量分配：脚端 ${R(foot / (foot + tail) * 100)}% / 尾端 ${R(tail / (foot + tail) * 100)}%`);
  assert.ok(footAnchor,
    `躺姿不是脚端定位的（余量落成脚端 ${R(foot)} / 尾端 ${R(tail)}，判定「${which}」）：` +
    `若真把基准换到头端，两端余量会互换，这一条就该红`);

  // 三、把「头端定位」当反事实算一遍，证明这条判据在两种定位之间分得开——否则它没有判别力。
  const altFoot = bedLen - span, altTail = 0;
  assert.ok(Math.abs(altFoot - foot) > 300,
    `头端定位与脚端定位算出来的脚端余只差 ${R(Math.abs(altFoot - foot))} mm，这条判据区分不开两种定位`);

  console.log(`判定：PASS —— 躺姿由脚端（床头板 ${R(bed0)}）定位；若改成头贴车尾，脚端余会变成 ${R(altFoot)}、尾端余 ${R(altTail)}，与提交数据差 ${R(Math.abs(altFoot - foot))} mm`);
  process.exit(0);
} catch (err) {
  const code = err && err.code === 'ENOENT' ? 2 : 1;
  console.error(code === 2 ? `ENV_UNAVAILABLE：${err.message}` : `判定：FAIL —— ${err.message}`);
  process.exit(code);
}
