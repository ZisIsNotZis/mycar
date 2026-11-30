#!/usr/bin/env node
//
// DEMO-GATE · 「概念演示与验证状态」这一页自己的门禁
//
// 一句话：**给陌生读者的这一页，不能有第二个真值。**
//
// 零浏览器、零 node_modules：只读已提交的证据 JSON、两份 README 与这一页本身，
// 外加三条同样零浏览器的分析脚本（swivel / bed / exit-passage）—— 它们只读证据与页面字节。
//
// ① README 首屏（前 12 行）有一条叫得出名字的链接，点开就是 docs/plan/概念演示.md。
// ② 这页每张图、每条证据链接都指向**随仓库交付**的文件（不是 .scratch/、不是只在本机）。
// ③ 这页写下的每个读数都等于一份证据文件里的数（共几处、每处在哪一行都打出来）。
// ④ 每个场景行有且只有一个状态标记（✅ / ⚠️ / ❌）；⚠️ 行必须写清缺什么，❌ 行必须出现「没验」。
// ⑤ 两个阈值现算（swivel.mjs / exit-passage.mjs）并与页面对照 —— 不许手抄。
// ⑥ 页内自报的「共几行：✅ a、⚠️ b、❌ c」等于表的实际行数 —— 加减一行就会红。
//
// 匹配口径：③⑤ 在**去掉 ** 强调标记**的正文上比对，所以「**1830 mm**」与「1830 mm」
// 是同一个串 —— 强调方式可以改，数不行。（上一版把 `**` 写进正则，改一次排版就全红。）
//
// 退出码：0 = 全过；1 = 有断言不满足；2 = 页面或证据读不到（环境不可用 ≠ 判据红）。
//
// 用法：node scripts/check-demo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(decodeURIComponent(new URL(import.meta.url).pathname)), '..');
const PAGE = 'docs/plan/概念演示.md';
const pageAbs = path.join(ROOT, PAGE);
if (!fs.existsSync(pageAbs)) { console.error(`ENV_UNAVAILABLE：找不到 ${PAGE}`); process.exit(2); }
const src = fs.readFileSync(pageAbs, 'utf8');
const flat = src.replace(/\*\*/g, '');          // 只看字面，不看强调
const lines = src.split('\n');

const fails = [];
const ok = (m) => console.log(`  ok    ${m}`);
const bad = (m) => { fails.push(m); console.log(`  FAIL  ${m}`); };

const readJSON = (rel) => {
  const f = path.join(ROOT, rel);
  if (!fs.existsSync(f)) { console.error(`ENV_UNAVAILABLE：读不到证据 ${rel}`); process.exit(2); }
  return JSON.parse(fs.readFileSync(f, 'utf8'));
};
const R = (v) => String(Math.round(v));
const R1 = (v) => String(Math.round(v * 10) / 10);

/* ── ① README 首屏 ─────────────────────────────────────────────────────── */
console.log('① 两份 README 的首屏都能到这一页');
for (const rel of ['README.md', 'README.zh-CN.md']) {
  const f = path.join(ROOT, rel);
  if (!fs.existsSync(f)) { bad(`${rel} 不存在`); continue; }
  const head = fs.readFileSync(f, 'utf8').split('\n').slice(0, 12).join('\n');
  const m = head.match(/\[([^\]]+)\]\((docs\/plan\/概念演示\.md)\)/);
  if (!m) { bad(`${rel} 前 12 行里没有指向 ${PAGE} 的链接`); continue; }
  const label = m[1].replace(/[`*]/g, '').trim();
  if (label.length < 6) bad(`${rel} 的链接文字太泛：「${m[1]}」—— 陌生读者要能凭它知道点进去是什么`);
  else ok(`${rel}（前 12 行内）：链接文字「${label}」`);
}

/* ── ② 图与证据都随仓库交付 ────────────────────────────────────────────── */
console.log('② 图与证据随仓库交付');
const IMG = /\.(jpg|jpeg|png|svg|webp)$/i;
const DOC = /\.(json|md|html)$/i;
// 「文件存在」不够：截断的 PNG 照样存在，读者打开是一片空白或半张图。
// 所以每一张都**真的解一次尺寸**：PNG 读 IHDR、JPEG 扫 SOF 段。不引第三方库（干净检出没有 node_modules），
// 但读不全就算坏 —— 这正是读者会撞上的那种坏。
function imageSize(file, bytes) {
  if (/^\x89PNG\r\n\x1a\n/.test(bytes.toString('latin1', 0, 8))) {
    const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20);
    const tail = bytes.subarray(-12).toString('latin1');
    if (!tail.startsWith('\x00\x00\x00\x00IEND')) return { err: 'PNG 没有 IEND 结尾（被截断）' };
    return { w, h };
  }
  if (bytes[0] === 0xFF && bytes[1] === 0xD8) {
    let i = 2;
    while (i < bytes.length - 9) {
      if (bytes[i] !== 0xFF) { i++; continue; }
      const mk = bytes[i + 1];
      if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) {
        const h = bytes.readUInt16BE(i + 5), w = bytes.readUInt16BE(i + 7);
        if (w > 0 && h > 0) return { w, h };
        return { err: 'JPEG SOF 里的尺寸是 0' };
      }
      if (mk === 0xD9) return { err: 'JPEG 在 SOF 之前就结束了（被截断）' };
      i += 2 + bytes.readUInt16BE(i + 2);
    }
    return { err: 'JPEG 找不到 SOF 段（被截断）' };
  }
  if (/^<svg|<\?xml/.test(bytes.toString('utf8', 0, 60))) return { w: null, h: null };
  return { err: '既不是 PNG / JPEG / SVG' };
}

let figs = 0, docs = 0;
const tooSmall = [];
for (const m of src.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)) {
  const p = path.resolve(path.dirname(pageAbs), m[2]);
  figs++;
  if (!fs.existsSync(p)) { bad(`图不存在：${m[2]}`); continue; }
  if (p.includes(`${path.sep}.scratch${path.sep}`)) { bad(`图在 .scratch/ 里：${m[2]} —— 历史工作记录不当对外证据`); continue; }
  if (!m[1].trim()) bad(`图 ${m[2]} 没有替代文字`);
  const sz = imageSize(p, fs.readFileSync(p));
  if (sz.err) { bad(`图 ${m[2]} 解不开：${sz.err}`); continue; }
  // 这一页的图是给人看的演示；小到读不出标注就等于没有
  if (sz.w && sz.w < 400) tooSmall.push(`${m[2]}（${sz.w}×${sz.h}）`);
}
if (tooSmall.length) bad(`图太小、标注读不出：${tooSmall.join('、')}`);
// 只数 json/md/html 这类「点进去能读的证据」；图已经在上面数过，不重复计数。
const seen = new Set();
for (const m of src.matchAll(/\]\(([^)\s]+)\)/g)) {
  const t = m[1];
  if (/^(https?:|mailto:|#)/.test(t)) continue;
  if (!DOC.test(t)) continue;
  const rel = path.relative(path.dirname(pageAbs), path.resolve(path.dirname(pageAbs), decodeURIComponent(t)));
  if (seen.has(rel)) continue;                  // 同一份证据在表里出现多次只算一条
  seen.add(rel);
  docs++;
  if (!fs.existsSync(path.resolve(path.dirname(pageAbs), decodeURIComponent(t)))) bad(`证据链接不存在：${t}`);
}
if (figs < 8) bad(`页面上只有 ${figs} 张图（应 ≥ 8：五个停稳状态 + 三段「停车以后」）`);
if (docs < 8) bad(`只找到 ${docs} 份不同的证据文件（应 ≥ 8：每一行 ✅ 都要点到证据）`);
if (figs >= 8 && docs >= 8) ok(`${figs} 张图、${docs} 份去重后的证据文件全部存在，没有一条藏在 .scratch/ 里`);

/* ── ③ 读数 = 证据 ─────────────────────────────────────────────────────── */
console.log('③ 这一页的每个读数都等于证据里的数');

const v18 = readJSON('evidence/2026-11-29-4460/v18/measurements.json');
const v21 = readJSON('evidence/2026-11-29-4460/v21/measurements.json');
const pose = readJSON('evidence/2026-11-29-4460/v22/pose.json');
const v27 = readJSON('evidence/2026-11-29-4460/v27/measurements.json');
const v31 = readJSON('evidence/2026-11-29-4460/v31/measurements.json');
const v33 = readJSON('evidence/2026-11-29-4460/v33/05-复跑读数.json');
const v34 = readJSON('evidence/2026-11-29-4460/v34/measurements.json');

const stand = v21.states.stand, face = v21.states.face, sameZ = v21.states.sameZ, regular = v21.states.regular;
const standClear = stand.detail.match(/站立净空 (\d+) mm/)[1];
const standHead = stand.detail.match(/头顶余量 (\d+) mm/)[1];
const knee = v18.modes.find((m) => m.layout === '紧凑 4460' && m.preset === '常规').knee['二排'].gap;
const big = pose.states['大床'].bedFit, mov = pose.states['大床观影'].bedFit;
const faceL = pose.states['对坐'].faceL, knG = pose.states['对坐'].knG;
const small = v33.data['小床'], bigBed = v33.data['大床'];
const smallLen = R(small.bed[1] - small.bed[0]);
const bigLen = R(bigBed.bed[1] - bigBed.bed[0]);
const TAIL_WALL = 80;                                   // 计划页写明：尾壁 80 是**假设**，不来自证据 JSON
const headToTail = R(small.L - TAIL_WALL - small.fit.x[1]);
const upper = v27.adult['1750'];
const fold0 = v31.samples.find((s) => s.height === 1750 && s.id === 'fold' && s.shift === 0);
const foldM35 = v31.samples.find((s) => s.height === 1750 && s.id === 'fold' && s.shift === -35);

// 每条：[flat 正文里的正则（捕获组 = 要比的数）, [期望], 人话, 期望从哪来]
const CHECKS = [
  [/(\d+) mm 两种用法都是这个车长/, [4460], '车长两态一致',
    `v21 regular.layout=「${regular.layout}」；v33 小床/大床 L=${small.L}/${bigBed.L}`],
  [/二排膝前 (\d+(?:\.\d+)?) mm（模型下限 50）/, [R1(knee)], '常规二排膝前',
    `v18 紧凑 4460 常规 knee·二排 gap=${knee}`],
  [/靠背到尾仓余量是 (\d+(?:\.\d+)?) mm —— 刚好贴着/, [regular.detail.match(/余量 (\d+) mm/)[1]], '常规零余量',
    `v21 regular.detail：${regular.detail}`],
  [/床面到顶棚 (\d+(?:\.\d+)?) mm（要求 ≥ 1810/, [standClear], '升顶站立净高', 'v21 stand.detail「站立净空」'],
  [/直立参考头顶余 (\d+(?:\.\d+)?) mm 是另一个姿势/, [standHead], '脚落床面参考头余', 'v21 stand.detail「头顶余量」'],
  [/各自离开座舱中线 (\d+(?:\.\d+)?) mm/, [String(faceL)], '对坐每人横位', 'v22 pose 对坐 faceL'],
  [/三维净距 (\d+(?:\.\d+)?) mm（大腿×大腿）/, [R(face.people.gap)], '对坐三维净距', `v21 face.people.gap=${face.people.gap}`],
  [/切「同一中线」→ 净距归零（实测 (-?\d+(?:\.\d+)?) mm）/, [R1(sameZ.people.gap)], '同中线净距',
    `v21 sameZ.people.gap=${sameZ.people.gap}，reds=${JSON.stringify(sameZ.reds)}`],
  [/三维净距 (\d+(?:\.\d+)?) mm（大腿×大腿），门槛 (\d+(?:\.\d+)?) mm/, [R(face.people.gap), String(knG)], '对坐净距与门槛', 'v21 face / v22 pose knG'],
  [/床面 (\d+(?:\.\d+)?) mm，一具躺姿用掉 (\d+(?:\.\d+)?) mm，头顶到顶棚 (\d+(?:\.\d+)?) mm/,
    [bigLen, R(big.used), R(big.headroom)], '大床 床面/用掉/头顶余',
    `v33 大床 bed=${bigBed.bed}；v22 大床 used=${big.used}、headroom=${big.headroom}`],
  [/头顶到顶棚掉到 (\d+(?:\.\d+)?) mm/, [R(mov.headroom)], '观影态头顶余', `v22 大床观影 headroom=${mov.headroom}`],
  [/升顶顶棚升起 (\d+(?:\.\d+)?) mm/, [R(v34.data.pop - v34.data.ceil)], '升顶升起高度', `v34 pop=${v34.data.pop} − ceil=${v34.data.ceil}`],
  [/头端到尾内衬 (\d+) mm 用的是假设的 (\d+) mm 尾壁/, [R(headToTail), String(TAIL_WALL)],
    '尾壁厚度与头到尾内衬',
    `尾壁 80 是计划页写明的假设；L − 80 − fit.x[1] = ${small.L} − ${TAIL_WALL} − ${small.fit.x[1]} = ${headToTail}`],
  [/升顶开口长 (\d+(?:\.\d+)?) mm/, [R(upper.access.roofLen)], '升顶开口长', 'v27 1750 access.roofLen'],
  [/通口是 (\d+(?:\.\d+)?) mm/, [0], '铺面高度通口', 'v27 1750 access.route 原文「通口为 0 mm」'],
  [/地板到铺面抬升 (\d+(?:\.\d+)?) mm/, [R(upper.access.rise)], '地板到铺面', 'v27 1750 access.rise'],
  [/参考人体包络 (\d+(?:\.\d+)?) mm，到升顶顶棚余 (\d+(?:\.\d+)?) mm/,
    [R(upper.fit.env.span), R(upper.upper.clear)], '上铺包络与头顶余', `v27 1750 span=${upper.fit.env.span}、clear=${upper.upper.clear}`],
  [/小床床面 (\d+(?:\.\d+)?)、大床 (\d+(?:\.\d+)?)/, [smallLen, bigLen], '小床/大床床面', `v33 小床 bed=${small.bed}、大床 bed=${bigBed.bed}`],
  [/首踏离小腿 (\d+(?:\.\d+)?) mm，向侧放鞋的边余在站位前挪 35 mm 时从 \+(\d+(?:\.\d+)?) 掉到 (-?\d+(?:\.\d+)?) mm/,
    [R(fold0.score.shin.mm), R(fold0.score.step.mm), R(foldM35.score.step.mm)], '折踏首踏与两级鞋余',
    `v31 1750 fold shift0：shin=${fold0.score.shin.mm}、step=${fold0.score.step.mm}；shift−35：step=${foldM35.score.step.mm}`],
  [/的可用段里放 300 长的包，剩下 (\d+(?:\.\d+)?) mm/, [headToTail - 300], '床尾放包余额',
    `${headToTail} − 300 = ${headToTail - 300}（纯相减）`],
];

const counted = CHECKS.filter((c) => c[1].length);
let pass = 0;
for (const [re, want, what, from] of counted) {
  const m = flat.match(re);
  if (!m) { bad(`正文里找不到读数字串「${what}」：${re} —— 标签被改写，这条检查就形同不存在`); continue; }
  const got = m.slice(1, 1 + want.length);
  if (got.length === want.length && got.every((g, i) => String(g) === String(want[i]))) pass++;
  else bad(`「${what}」页面上写 ${JSON.stringify(got)}，证据是 ${JSON.stringify(want)}（${from}）`);
}
ok(`${pass}/${counted.length} 处读数与证据一致（每处都指出了它是从哪个字段来的）`);

/* ── ④ 状态标记 ────────────────────────────────────────────────────────── */
console.log('④ 每个场景行都有且只有一个状态标记');
const rows = lines.filter((l) => /^\|.*\|$/.test(l) && !/^\|\s*---/.test(l));
const scene = rows.filter((l) => /\| *(✅|⚠️|❌)/.test(l));
let green = 0, amber = 0, grey = 0;
const problems = [];
for (const l of scene) {
  const marks = (l.match(/(✅|⚠️|❌)/g) || []).length;
  if (marks !== 1) problems.push(`一行有 ${marks} 个状态标记：${l.slice(0, 70)}`);
  if (l.includes('✅')) green++;
  if (l.includes('⚠️')) {
    amber++;
    if (!/假设|缺|只是读数|未知/.test(l)) problems.push(`⚠️ 行没写缺什么/为什么只是读数：${l.slice(0, 70)}`);
  }
  if (l.includes('❌')) {
    grey++;
    if (!/没验|未验/.test(l)) problems.push(`❌ 行没写「没验」：${l.slice(0, 70)}`);
  }
}
for (const p of problems) bad(p);
if (!problems.length) ok(`${scene.length} 个场景行：✅ ${green} · ⚠️ ${amber} · ❌ ${grey}，每行恰好一个标记`);

/* ── ⑤ 阈值现算 ────────────────────────────────────────────────────────── */
console.log('⑤ 阈值不是手抄的：现算两条');
let swivel, passage;
try {
  swivel = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'scripts/analysis/swivel.mjs'), '--json'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }));
  passage = execFileSync(process.execPath, [path.join(ROOT, 'scripts/analysis/exit-passage.mjs')],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
} catch (e) {
  console.error('ENV_UNAVAILABLE：零浏览器的分析脚本跑不起来。');
  console.error(String(e.stderr || e.message).slice(0, 600));
  process.exit(2);
}
const SW = [
  [swivel.atDesign.gap, /全程最小净距 (\d+(?:\.\d+)?) mm/, '转身全程最小净距', 'swivel atDesign.gap'],
  [swivel.atDesign.gap - swivel.knG, /只剩 (\d+(?:\.\d+)?) mm/, '转身剩余', `atDesign.gap − knG = ${swivel.atDesign.gap} − ${swivel.knG}`],
  [swivel.need.prevFailing.sep, /网格上 (\d+(?:\.\d+)?) mm 过不去/, '转身边界（过不去的那一格）', 'swivel need.prevFailing.sep'],
  [swivel.need.sep, /(\d+(?:\.\d+)?) mm 首个过线/, '转身边界（首个过线的那一格）', 'swivel need.sep'],
];
for (const [val, re, what, from] of SW) {
  const m = flat.match(re);
  if (!m) { bad(`找不到「${what}」的读数字串`); continue; }
  if (R(Number(m[1])) !== R(val)) bad(`「${what}」页面写 ${m[1]}，${from} 现算是 ${val} → ${R(val)}`);
  else ok(`${what} = ${R(val)}（${from} 现算）`);
}
for (const [n, re, what] of [[1100, /床居中：床宽超过 (\d+) 就有一条边过不去/, '床居中的床宽上限'],
                             [1450, /床靠一侧：可到 (\d+)/, '床靠一侧的床宽上限']]) {
  if (!passage.includes(`${n} mm`)) { bad(`exit-passage.mjs 的输出里没有 ${n} mm —— 阈值变了，这一页必须跟着改`); continue; }
  const m = flat.match(re);
  if (!m) { bad(`这一页没写「${what}」${n}`); continue; }
  if (Number(m[1]) !== n) { bad(`「${what}」页面写 ${m[1]}，exit-passage.mjs 现算是 ${n}`); continue; }
  ok(`${what} = ${n}（exit-passage.mjs 现算，页面已写）`);
}

/* ── ⑥ 自报行数 ────────────────────────────────────────────────────────── */
console.log('⑥ 页内自报的计数 = 表的实际行数');
const claim = flat.match(/这张表共 (\d+) 行：✅ (\d+)、⚠️ (\d+)、❌ (\d+)/);
if (!claim) bad('缺「这张表共 N 行：✅ a、⚠️ b、❌ c」这句 —— 加减行就会没人发现');
else {
  const [n, a, b, c] = claim.slice(1).map(Number);
  if (n !== scene.length || a !== green || b !== amber || c !== grey)
    bad(`页面自报 共${n}/✅${a}/⚠️${b}/❌${c}，实际 共${scene.length}/✅${green}/⚠️${amber}/❌${grey}`);
  else ok(`共 ${n} 行：✅ ${a} · ⚠️ ${b} · ❌ ${c}，与表一致`);
}

/* ── 结论 ──────────────────────────────────────────────────────────────── */
if (fails.length) {
  console.error(`\n判定：FAIL —— ${fails.length} 处不满足`);
  process.exit(1);
}
console.log('\n判定：PASS —— 首屏入口、图与证据、读数、状态标记、现算阈值、自报计数全部成立');
