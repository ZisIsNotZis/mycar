#!/usr/bin/env node
/* 大床状态：它到底有没有风险 —— 与「转身」对照，判断谁才是会改方案的约束。

只读 evidence/2026-11-29-4460/v21/pose.json（真实入口落定后导出），不开浏览器。

页面今天把大床标成「未纳入本轮验收」，所以零红不等于通过。这里问三件事：
  ① 床长够不够（C6：≥1750）—— 余量多大；
  ② 躺着的人头顶到**顶棚 y3** 还有多少（页面没有顶棚实心体，所以 C3·床面 测不到这一项）；
  ③ 45° 观影态（靠背抬起）头顶还剩多少 —— 这是大床真正的风险点。

注意：②③ 是**未建模**的量，不是页面判据的读数。本脚本把它们算出来，是为了说明
「要不要把顶棚加进碰撞」这件事有多值得做，而不是宣称页面已经验过。

用法：node scripts/analysis/bed.mjs [--json]
退出码：0 = 算完；2 = 证据缺失。
*/
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const poseFile = path.join(root, 'evidence/2026-11-29-4460/v21/pose.json');
if (!existsSync(poseFile)) { console.error('缺证据：' + poseFile); process.exit(2); }
const pose = JSON.parse(readFileSync(poseFile, 'utf8'));
const bed = pose.states['大床'];
const R = v => Math.round(v * 10) / 10;

/* 页面 CAPS 半径（与判据同一套） */
const rad = Object.fromEntries(bed.caps);
const SEG = { 大腿: ['髋', '膝'], 小腿: ['膝', '踝'], 足: ['踝', '趾'], 躯干: ['髋', '肩'], 头: ['头', '头'] };
const sleeper = bed.dolls.find(j => j.who === '床面');

/* ① 床长：直接读页面自己的床段（与 C6 同一个来源） */
const bedLen = R(bed.bedLen);
const minLen = 1750;

/* ②③ 包络顶：所有胶囊在 y 上的最高点（= 画出来的最高处），与顶棚 y3 的差 */
const tops = Object.entries(SEG).map(([nm, [a, b]]) => {
  const y = Math.max(sleeper.J[a][1], sleeper.J[b][1]) + rad[nm];
  return { nm, top: R(y) };
}).sort((p, q) => q.top - p.top);
const highest = tops[0];
const headroom = R(bed.y3 - highest.top);

const out = {
  page: pose.file, sha256: pose.sha256, status: bed.status,
  ceilingY3: R(bed.y3), bedSurfaceY2: R(bed.y2),
  bedLen, minLen, bedLenMargin: R(bedLen - minLen),
  highestPart: highest, headroomToCeiling: headroom,
  tops,
  note: '页面没有顶棚实心体：headroomToCeiling 是**未建模**的量，不是判据读数。',
};

if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else {
  console.log(`页面 ${pose.file}  sha ${pose.sha256.slice(0, 12)}  状态「${bed.status}」`);
  console.log(`① 床长 ${bedLen} mm vs 下限 ${minLen} → 余量 ${out.bedLenMargin} mm（这一项不是风险）`);
  console.log(`② 最高部位 ${highest.nm} 顶部 ${highest.top} mm，顶棚 ${out.ceilingY3} mm → 余量 ${headroom} mm`);
  console.log('   各部位顶部：' + tops.map(t => `${t.nm} ${t.top}`).join(' · '));
  console.log(`③ 45° 观影态：见 evidence 里 大床观影 的导出（本脚本只读 大床）。`);
  console.log(out.note);
}
process.exit(0);
