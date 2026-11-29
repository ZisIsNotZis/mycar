#!/usr/bin/env node
/* 大床：躺姿到底用了哪些空间、最先卡住的是哪一项。
 *
 * 只读 evidence/2026-11-29-4460/v22/pose.json（由普通入口点进「大床」「大床观影」后导出），
 * 不开浏览器、不重算几何 —— 这里打印的就是页面 C3·躺姿 / I13 / 画面上那几行字的同一份数
 * （pose.json 的 bedFit 段，源自页面 d.bedFit）。
 *
 * 为什么要专门说这一句：本脚本的上一版自己从 pose.json 的关节重新量了一遍头顶，
 * 而那批关节是**页面种子**、不是落定结果 —— 于是脚本报 860，页面那时候连顶棚实体都没有。
 * 两份数学，必然对不上。现在只读一份。
 *
 * 用法：node scripts/analysis/bed.mjs [--json]
 * 退出码：0 = 读到了；1 = 证据缺 bedFit（旧版 pose.json）；2 = 证据文件不存在。
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const poseFile = path.join(root, 'evidence/2026-11-29-4460/v22/pose.json');
if (!existsSync(poseFile)) {
  console.error('缺证据：' + poseFile + '\n先跑：node scripts/analysis/export-pose.mjs 蓝图-v22.html ' + path.relative(root, poseFile));
  process.exit(2);
}
const pose = JSON.parse(readFileSync(poseFile, 'utf8'));
const R = v => Math.round(v * 10) / 10;

const states = ['大床', '大床观影'];
const missing = states.filter(s => !pose.states[s]?.bedFit);
if (missing.length) {
  console.error('证据里缺床位账（bedFit）：' + missing.join('、') +
    '\n这份 pose.json 是旧版导出的，重跑 export-pose.mjs。');
  process.exit(1);
}

const out = {
  page: pose.file, sha256: pose.sha256, states: {},
};
for (const st of states) {
  const s = pose.states[st], b = s.bedFit;
  out.states[st] = {
    status: s.status,
    bedLen: s.bedLen,
    bedSurfaceToCeiling: R(b.ceiling - s.y2),
    body: { span: R(b.env.span), from: R(b.env.lo), to: R(b.env.hi), tallest: b.topNm, top: R(b.env.top) },
    headroom: R(b.headroom), roofUnder: b.roofUnder,
    footMargin: R(b.footMargin), headMargin: R(b.headMargin),
    used: R(b.used), spare: R(b.spare), usedPct: R(b.used / s.bedLen * 100),
    segments: b.seg.map(x => ({ nm: x.nm, len: R(x.len), used: R(x.used) })),
    jam: b.jam,
  };
}
out.note = '全部数字来自页面 d.bedFit（C3·躺姿 / I13 与画面读同一份）。未建模量见状态文档「仍未证明」。';

if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else {
  console.log(`页面 ${pose.file}  sha ${pose.sha256.slice(0, 12)}`);
  for (const [st, o] of Object.entries(out.states)) {
    console.log(`\n「${st}」 ${o.status}`);
    console.log(`  床面 ${R(o.bedLen)} · 床面到顶棚 ${R(o.bedSurfaceToCeiling)} mm`);
    console.log(`  躺姿身体 ${o.body.span} mm（${o.body.from} → ${o.body.to}），最高部位 ${o.body.tallest} 顶部 ${o.body.top}`);
    console.log(`  头顶到顶棚 ${o.headroom} mm${o.roofUnder ? '' : '（！身体上方没有顶棚实体）'}`);
    console.log(`  床面用掉 ${o.used} mm（${o.usedPct}%），空 ${o.spare} mm；脚端余 ${o.footMargin} / 枕端余 ${o.headMargin}`);
    console.log(`  最先卡住：${o.jam.what} ${R(o.jam.mm)} mm（要求 ≥${R(o.jam.need)}，余 ${R(o.jam.slack)}，部位 ${o.jam.part}）`);
    console.log('  各段被身体压住：' + o.segments.map(x => `${x.nm} ${x.used}/${x.len}`).join(' · '));
  }
  console.log('\n' + out.note);
}
process.exit(0);
