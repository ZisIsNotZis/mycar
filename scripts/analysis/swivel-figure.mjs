#!/usr/bin/env node
/* 转身运动空间 · 图 —— 只渲染 `swivel.mjs --curves` 导出的逐度姿态，不自己算几何。

   三条纪律，每条都是被证伪过才加的：

   1. 图**不重算**任何几何。(x,y,z) 全部来自那一条命令。
      这一轮的全部麻烦都来自「数字与画面对不上」。
   2. 图**不写死**任何数字。标题里的「间隔 434」「50.44 mm」都从曲线自带的 summary 读。
      把门槛从 50 改成 55，首个过线点变 440，图必须跟着变 —— 否则图注就是第二份真值。
   3. 整身俯视图里 13 mm 不到 2 个像素，光看它分不出成败。
      所以每个面板下方有一条**按真比例**的「最紧那一对」距离条：半径 | 净距 | 半径，
      净距按门槛染色，门槛画成竖虚线。这才让人看出 63 过、48.87 不过差在哪。

用法：node scripts/analysis/swivel-figure.mjs [--knG=<n>] [<out.svg>]
默认输出 evidence/2026-11-29-4460/v21/swivel-figure.svg
退出码：0 = 画完；1 = 曲线里缺场景；2 = 取不到曲线。
*/
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const argv = process.argv.slice(2);
const knArg = argv.find(a => a.startsWith('--knG='));
const posArg = argv.find(a => !a.startsWith('--'));
const outFile = posArg ? path.resolve(posArg)
  : path.join(root, 'evidence/2026-11-29-4460/v21/swivel-figure.svg');

let curves;
try {
  curves = JSON.parse(execFileSync(process.execPath,
    [path.join(root, 'scripts/analysis/swivel.mjs'), '--curves', ...(knArg ? [knArg] : [])],
    { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }));
} catch (e) {
  console.error('取不到曲线：先单独跑 node scripts/analysis/swivel.mjs --curves 看原因。');
  console.error(String(e.stderr || e.message).slice(0, 800));
  process.exit(2);
}
const KEYS = ['atDesign', 'firstPass', 'lastFail', 'liftFirstPass', 'slipFirstFail'];
const missing = KEYS.filter(k => !curves[k]?.frames?.length || !curves[k].summary?.detail);
if (missing.length) { console.error('曲线里缺场景或缺 summary/detail：' + missing.join(', ')); process.exit(1); }

const K = curves.knG;
const R1 = v => Math.round(v * 100) / 100;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/* ---------- 面板定义：文字全部由 summary 生成 ---------- */
const PANEL = [
  { key: 'atDesign', tone: 'ok',
    title: () => `现状 · 间隔 ${curves.atDesign.sep}`,
    sub: () => `全程最小 ${R1(curves.atDesign.summary.gap)} mm ≥ ${K} —— 转身的全部富余只有 ${R1(curves.atDesign.summary.gap - K)} mm` },
  { key: 'firstPass', tone: 'ok',
    title: () => `首个过线点 · ${curves.firstPass.sep}`,
    sub: () => `全程最小 ${R1(curves.firstPass.summary.gap)} mm ≥ ${K}` },
  { key: 'lastFail', tone: 'bad',
    title: () => `最后一个过不去的点 · ${curves.lastFail.sep}`,
    sub: () => `全程最小 ${R1(curves.lastFail.summary.gap)} mm < ${K}` },
  { key: 'liftFirstPass', tone: 'probe',
    title: () => `收脚杠杆 · ${curves.liftFirstPass.sep}`,
    sub: () => `全程最小 ${R1(curves.liftFirstPass.summary.gap)} mm ≥ ${K}（探索，未纳入基线）` },
  { key: 'slipFirstFail', tone: 'bad',
    title: () => `人在座垫上内滑 ${curves.slipFirstFail.slipEach} mm`,
    sub: () => `偏 ${curves.slipFirstFail.summary.lastPassSlip} mm 仍过（${R1(curves.slipFirstFail.summary.lastPassGap)}），` +
               `偏 ${curves.slipFirstFail.slipEach} mm 跌破（${R1(curves.slipFirstFail.summary.gap)}）` },
];

/* ---------- 版式：每个面板 = 标题区 + 局部图区 + 距离条区 + 注脚，互不重叠 ---------- */
const PAD = 30;
const COL = 300;                       // 面板宽
const PANEL_W = COL - 16;
const TITLE_H = 40;                    // 标题 + 副标题
const PLOT_H = 150;                    // 俯视图
const BAR_H = 40;                      // 距离条 + 读数
const FOOT_H = 18;
const ROW = TITLE_H + PLOT_H + BAR_H + FOOT_H + 10;
const HEAD = 100;
const W = COL * 2 + 2 * PAD;
const COLS = 2, ROWS = Math.ceil(PANEL.length / COLS);
const H = HEAD + ROWS * ROW + 46;

/* 俯视图：所有面板共用同一比例，面板之间可以直接比 */
const pts = [];
for (const k of KEYS) {
  for (const f of curves[k].frames) for (const c of f.caps) pts.push(c.a, c.b);
  for (const c of curves[k].fixed) pts.push(c.a, c.b);
}
const xMin = Math.min(...pts.map(p => p[0])), xMax = Math.max(...pts.map(p => p[0]));
const zMin = Math.min(...pts.map(p => p[2])), zMax = Math.max(...pts.map(p => p[2]));
const INNER_X = PANEL_W - 24, INNER_Y = PLOT_H - 16;
const S = Math.min(INNER_X / Math.max(1, xMax - xMin), INNER_Y / Math.max(1, zMax - zMin));

const TONE = { ok: '#7fb489', bad: '#d4736b', probe: '#c9a25e' };
const LEG = [['大腿', '#8fb3cc'], ['小腿', '#a8c4d8'], ['足', '#d69a86'], ['躯干', '#b9a6cd'], ['头', '#e0c07a']];
const BAR_MAX = 200;                   // 距离条满量程：最紧一对都在 150 上下

const svg = [];
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="ui-sans-serif,system-ui,'Noto Sans CJK SC',sans-serif">`);
svg.push(`<rect width="${W}" height="${H}" fill="#12151a"/>`);
svg.push(`<text x="${PAD}" y="30" fill="#e8eaed" font-size="16" font-weight="600">坐着人转 180°：路径与失败对照（俯视 x–z）</text>`);
svg.push(`<text x="${PAD}" y="50" fill="#9aa2a9" font-size="11">门槛 ${K} mm · 边界落在 ${curves.boundary.lastFailSep}–${curves.boundary.firstPassSep} mm 之间（1 mm 间隔网格）` +
         ` · 对称布置时每席向内 ${curves.boundary.perSeatInward} mm、两侧合计 ${curves.boundary.totalInward} mm</text>`);
svg.push(`<text x="${PAD}" y="68" fill="#6f767d" font-size="10">人宽按同一份胶囊半径画成实心带；灰点 = 被转的人各关节每 15° 的位置。</text>`);
svg.push(`<text x="${PAD}" y="82" fill="#6f767d" font-size="10">每条只画「最紧那一对」：半径｜净距｜半径，真比例、按门槛染色 —— 整身图里 13 mm 不到 2 px，看它分不出成败。</text>`);

PANEL.forEach((p, i) => {
  const sc = curves[p.key], tone = TONE[p.tone], d = sc.summary.detail;
  const ox = PAD + (i % COLS) * COL, oy = HEAD + Math.floor(i / COLS) * ROW;
  const pw = PANEL_W, ph = ROW - 10;
  svg.push(`<g transform="translate(${ox},${oy})">`);
  svg.push(`<rect x="0" y="0" width="${pw}" height="${ph}" rx="7" fill="#171b21" stroke="${tone}" stroke-opacity="0.5"/>`);
  svg.push(`<text x="12" y="20" fill="#e8eaed" font-size="12" font-weight="600">${esc(p.title())}</text>`);
  svg.push(`<text x="12" y="34" fill="${tone}" font-size="9.6">${esc(p.sub())}</text>`);

  /* —— 局部图区：坐标原点在 (12, TITLE_H)，比例 S —— */
  const plotW = pw - 24;
  const px = x => 12 + (x - xMin) * S + (plotW - (xMax - xMin) * S) / 2;
  const py = z => TITLE_H + 6 + (zMax - z) * S + (INNER_Y - (zMax - zMin) * S) / 2;
  const clipId = `clip-${i}`;
  svg.push(`<clipPath id="${clipId}"><rect x="12" y="${TITLE_H}" width="${plotW}" height="${PLOT_H - 6}" rx="4"/></clipPath>`);
  svg.push(`<g clip-path="url(#${clipId})">`);
  const ax = px(sc.pivotX), ay = py(sc.axisZ);
  svg.push(`<line x1="${ax.toFixed(1)}" y1="${TITLE_H}" x2="${ax.toFixed(1)}" y2="${TITLE_H + PLOT_H - 6}" stroke="#4a5158" stroke-width="1" stroke-dasharray="3 3"/>`);
  svg.push(`<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.6" fill="#4a5158"/>`);
  const capsule = (c, alpha) => {
    const col = LEG.find(l => l[0] === c.nm)?.[1] || '#999';
    return `<line x1="${px(c.a[0]).toFixed(1)}" y1="${py(c.a[2]).toFixed(1)}"` +
           ` x2="${px(c.b[0]).toFixed(1)}" y2="${py(c.b[2]).toFixed(1)}" stroke="${col}"` +
           ` stroke-width="${Math.max(1, c.r * 2 * S).toFixed(1)}" stroke-linecap="round" opacity="${alpha}"/>`;
  };
  for (const c of sc.fixed) svg.push(capsule(c, 0.28));
  for (const c of sc.frames[180].caps) svg.push(capsule(c, 0.9));
  for (let deg = 0; deg <= 180; deg += 15) {
    for (const c of sc.frames[deg].caps) {
      for (const end of [c.a, c.b]) {
        svg.push(`<circle cx="${px(end[0]).toFixed(1)}" cy="${py(end[2]).toFixed(1)}" r="1.4" fill="#5b636b" opacity="0.8"/>`);
      }
    }
  }
  svg.push(`</g>`);

  /* —— 距离条区：半径 | 净距 | 半径，按真比例 —— */
  const barY = TITLE_H + PLOT_H + 14;
  const barW = pw - 24, bs = barW / BAR_MAX, gap = sc.summary.gap;
  const r1w = d.r1 * bs, r2w = d.r2 * bs, gw = Math.max(0, gap) * bs;
  let bx = 12;
  svg.push(`<rect x="${bx}" y="${barY - 5}" width="${r1w.toFixed(1)}" height="10" fill="#8fb3cc" opacity="0.7"/>`);
  svg.push(`<text x="${(bx + r1w / 2).toFixed(1)}" y="${barY + 16}" fill="#8fb3cc" font-size="7.6" text-anchor="middle">${d.r1}</text>`);
  bx += r1w;
  const pass = gap >= K;
  svg.push(`<rect x="${bx.toFixed(1)}" y="${barY - 5}" width="${Math.max(1, gw).toFixed(1)}" height="10"` +
           ` fill="${pass ? 'rgba(127,180,137,0.3)' : 'rgba(212,115,107,0.3)'}"` +
           ` stroke="${pass ? '#7fb489' : '#d4736b'}" stroke-width="0.9"/>`);
  bx += gw;
  svg.push(`<rect x="${bx.toFixed(1)}" y="${barY - 5}" width="${r2w.toFixed(1)}" height="10" fill="#b9a6cd" opacity="0.7"/>`);
  svg.push(`<text x="${(bx + r2w / 2).toFixed(1)}" y="${barY + 16}" fill="#b9a6cd" font-size="7.6" text-anchor="middle">${d.r2}</text>`);
  const thrX = 12 + (d.r1 + K) * bs;
  svg.push(`<line x1="${thrX.toFixed(1)}" y1="${barY - 9}" x2="${thrX.toFixed(1)}" y2="${barY + 6}" stroke="#e8d174" stroke-width="1" stroke-dasharray="2 2"/>`);
  svg.push(`<text x="${thrX.toFixed(1)}" y="${barY - 12}" fill="#e8d174" font-size="7.4" text-anchor="middle">门槛 ${K}</text>`);

  /* —— 注脚：读数一行，不与条重叠 —— */
  svg.push(`<text x="12" y="${barY + 32}" fill="#9aa2a9" font-size="8.6">` +
           `${esc(sc.summary.pair)} · 净距 ${R1(gap)} mm · 最紧在 ${sc.summary.deg}°</text>`);
  svg.push(`</g>`);
});

/* 图例（底栏，独占一行） */
const ly = HEAD + ROWS * ROW + 18;
svg.push(`<g transform="translate(${PAD},${ly})">`);
LEG.forEach(([nm, col], i) => {
  const x = i * 78;
  svg.push(`<line x1="${x}" y1="0" x2="${x + 18}" y2="0" stroke="${col}" stroke-width="7" stroke-linecap="round"/>`);
  svg.push(`<text x="${x + 23}" y="4" fill="#a7aeb5" font-size="9.6">${nm}</text>`);
});
svg.push(`<text x="${LEG.length * 78 + 8}" y="4" fill="#6b7278" font-size="9.6">实心 = 180° · 淡 = 二排 · 虚线 = 转轴</text>`);
svg.push(`</g></svg>`);

writeFileSync(outFile, svg.join('\n'));
console.log(`画好了：${outFile}`);
console.log(`门槛 ${K} · 边界 ${curves.boundary.lastFailSep}–${curves.boundary.firstPassSep} mm · 图比例 ${S.toFixed(3)} px/mm · 条比例 ${(1 / BAR_MAX).toFixed(4)} px/mm`);
for (const p of PANEL) console.log(`  ${p.title()} — ${p.sub()}`);
