#!/usr/bin/env node
/* 侧门这条到底被什么卡住：把「772 mm」拆成「脚旁」与「人旁」，再用页面自己的滑块域回答「会不会翻」，
 * 最后给出一条**不需要本车数据就能定**的阈值：床要多窄，侧边才留得下人。
 *
 * 为什么值得单独一个脚本：v34 页面把侧门写成「足外缘到壁只剩 772 mm 单向净空」，读起来像很紧。
 * 但 772 用的是**踝宽 58**（足中线到足外缘），而要从侧门走出去的是**身体**，v27 给的
 * 最宽半径是躯干 115（`AN.torsoW/2`，`蓝图-v27.html:116`）。同一套假设下那是 715，不是 772。
 * 这两个数差 57 mm，不是舍入；页面上没有第二个数能让人看出这一点。
 *
 * 四件事都在这里算，几何全部取页面自己的数（不另写一套）：
 *   ① 同一个 wallIn 下，脚旁 / 膝旁 / 肩旁各剩多少；
 *   ② 把侧围厚与踝宽扫过页面上那两个滑块的**整个取值域**，看「肩」那条能不能追上「脚」那条；
 *   ③ 真正决定能不能过去的是「人有多宽 + 净空门槛」，而不是「壁边还剩多少」；
 *   ④ 由此得出的**决定性阈值**：床（或任何占住侧边的家具）在 z 向最多多宽，侧边才留得下一条过道。
 * ④ 是本脚本唯一一条不依赖任何本车新数据的结论 —— 它只需要 v27 的内宽、v27 的人体半径、
 * 仓库自己的净空门槛 knG。缺的是「床有多宽」，而那是一个设计输入，不是测量值。
 *
 * 同时暴露一个结构性事实：v27 的 solids 只有 x/y 两个区间，没有任何 z 向范围
 * （本脚本会当场断言这一点）。所以「床旁剩多宽的过道」在 v27 里**没有数据** ——
 * 这正是侧门这条要记成「未知」的真正原因，而不是「门尺寸没量」。
 *
 * 公开对照（(a)）只用于说明「772 处在什么位置」，不是这辆车的规格：见 PUBLIC 表。
 * 每条都标了取到它的那一页与取法（一手页面正文 / 搜索摘要）。
 *
 * 用法：node scripts/analysis/exit-passage.mjs [--json]
 * 退出码：0 = 结论成立；1 = 结论不再成立（模型或输入改了）；2 = 环境不可用（文件缺/页面跑不起来）。
 * 这个脚本不开浏览器、不写文件，只读两个页面文件。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadEngine } from '../lib/v27-engine.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const R = v => Math.round(v * 10) / 10;

const envFail = err => {
  console.error(`ENV_UNAVAILABLE：${err.message} —— 这不是判据红，什么都没证明`);
  process.exit(2);
};

/* ── (a) 别家的公开规格：只用来判断 772 处在什么位置，不是这辆车 ────────
   取法分两档，标清楚：`page` = 我在本机抓到了那一页正文并读到这句；`snippet` = 只读到
   搜索结果摘要。两档都不改变「这是别家的数」这一性质。 */
const PUBLIC = [
  { 车: 'Fiat Ducato (L1)', 侧门洞宽: 1075, 侧门洞高: 1755, 装载高度: 535,
    来源: 'vanreviewer.co.uk/fiat-ducato-dimensions', 取法: 'page' },
  { 车: 'Fiat Ducato (L2–L4)', 侧门洞宽: 1250, 侧门洞高: 1755, 装载高度: 550,
    来源: 'vanreviewer.co.uk/fiat-ducato-dimensions', 取法: 'page' },
  { 车: 'VW Transporter T6.1', 侧门洞宽: 1030, 侧门洞高: 1301, 装载高度: null,
    来源: 'carwow.co.uk/volkswagen/transporter-lcv/specifications', 取法: 'page' },
  { 车: 'Ford Transit SWB 低顶', 侧门洞宽: 1300, 侧门洞高: 1608, 装载高度: null,
    来源: 'swissvans.com/1-ton-ford-transit-van-dimensions', 取法: 'page' },
];

/* ── 取页面自己的数 ─────────────────────────────────────────────────── */
let MY, M, V;
try {
  MY = await loadEngine(path.join(root, '蓝图-v27.html'));
} catch (err) { envFail(err); }

try {
  const ctx = vm.createContext({ console, document: { querySelectorAll: () => [] } });
  for (const f of ['assets/v34-exit-data.js', 'assets/v34-exit-model.js']) {
    vm.runInContext(await fs.readFile(path.join(root, f), 'utf8'), ctx, { filename: f });
  }
  V = ctx.V34; M = ctx.V34M;
} catch (err) { envFail(err); }
if (!V || !M) envFail(new Error('v34 的两个页面文件没能挂出 V34 / V34M'));

/* ── ① 同一壁面，脚 / 膝 / 肩各剩多少 ──────────────────────────────── */
const p = M.DEFAULTS;
const wallIn = V.W / 2 - p.sideSkin;
const radius = {
  足外缘: p.ankleLat,                    // 页面自己用的那个（假设）
  小腿: MY.AN.shinW / 2,                 // v27 真值
  膝: MY.AN.legW / 2,                    // v27 真值
  躯干: MY.AN.torsoW / 2,                // v27 真值（肩这一层最宽）
};
const gaps = Object.fromEntries(Object.entries(radius).map(([k, r]) => [k, wallIn - r]));

/* ── ② 扫页面滑块的整个取值域 ──────────────────────────────────────── */
/* 滑块的 min/max 写死在页面 HTML 里，脚本不重复抄：从页面里读。 */
const html = await fs.readFile(path.join(root, '夜里出口-v34.html'), 'utf8');
const sliderRange = name => {
  const m = html.match(new RegExp(`data-param="${name}"[^>]*min="([\\d.]+)"[^>]*max="([\\d.]+)"`));
  if (!m) throw new Error(`页面上没有 ${name} 这个滑块`);
  return [Number(m[1]), Number(m[2])];
};
const [skinMin, skinMax] = sliderRange('sideSkin');
const [ankleMin, ankleMax] = sliderRange('ankleLat');
/* 滑块的**初值**必须等于模型里的 DEFAULTS：页面上那个数是人看的，模型那个数是算的。
   两者一旦不一致，「页面说你调的是 70」与「实际算的是别的」就分不开了。
   本脚本用的是 DEFAULTS（算的那一份），所以这条断言它必须自己先过。 */
const sliderDefault = name => {
  const m = html.match(new RegExp(`data-param="${name}"[^>]*value="([\\d.]+)"`));
  if (!m) throw new Error(`页面上没有 ${name} 这个滑块的初值`);
  return Number(m[1]);
};

/* 比较必须**同一条壁**上做：侧围一变，脚与肩两条同时缩同样多，差值不变。
   所以扫的只是侧围；踝宽用页面自己的默认值。上一版把脚与肩各取全局最大值再比，
   结果两个负控都不会红（比的是两个不同滑块位置上的数）。 */
const sweep = [];
for (let s = skinMin; s <= skinMax; s += 5) {
  sweep.push({ sideSkin: s, foot: V.W / 2 - s - p.ankleLat, shoulder: V.W / 2 - s - MY.AN.torsoW / 2 });
}
const narrowest = sweep.reduce((x, y) => (y.shoulder - y.foot > x.shoulder - x.foot ? y : x));
const footMinusShoulder = p.ankleLat < 0 ? 0 : MY.AN.torsoW / 2 - p.ankleLat;
/* 诚实的边界：踝宽超过躯干半径时，「壁边剩得更多」的是肩那条，不是脚那条。
   页面上踝宽的滑块上限是 120 > 115，所以这个翻转在页面里是**可达到的**。 */
const flipsAt = MY.AN.torsoW / 2;

/* ── ③ 真正要过的是「人 + 净空」 ────────────────────────────────────
   判据是一段**会被执行的源码**，不是一句供人阅读的说明：下面几个字符串既被 vm 求值、
   又由同一个字符串打印。想改判据只能改字符串，改不动「印出来的那句话」与「算出来的数」
   之间的对应 —— 因为印出来的正是拿去算的那一串（上一版就是两处各写一遍，于是分家了）。 */
const CRIT = {
  need: '人宽 + knG',                                      // 过道净宽门槛
  aisle: 'W / 2 - 侧围 - 床宽 / 2',                        // 床居中：两侧各留一条
  aisleOneSide: 'W - 侧围 - 床宽',                         // 床靠一侧：只留一边过人
  bedMax: 'W - 2 * 侧围 - 2 * (人宽 + knG)',               // 上式 ≥ 门槛 对 床宽 的解
  bedMaxOneSide: 'W - 侧围 - (人宽 + knG)',                // 靠一侧那条的解
};
/* 一个字符都不换：打印出来的必须就是拿去求值的那串。
   为了好看把 - 改成 −、* 改成 ×，等于又把「印出来的」和「算的」分成两串 ——
   读者复制下来根本求不了值（U+2212 不是减号，vm 会直接抛）。 */
const display = s => s;
/* 判据里只要出现一个排版用的符号（U+2212 之类），vm 会抛；抛就是判据红、rc=1，
   不是「算不出来就跳过」。这里把 SyntaxError 直接记成一条判据失败。 */
const CRIT_SYNTAX = [];
const ev = (src, scope) => {
  try { return vm.runInNewContext(src, scope); }
  catch (e) {
    CRIT_SYNTAX.push(`${src} —— ${e.message}`);
    return NaN;
  }
};
const plug = (src, vars) => src.replace(/[A-Za-z_\u4e00-\u9fff]+/g, t => (t in vars ? String(vars[t]) : t));

const bodyW = MY.AN.torsoW;                 // v27 真值
const clearance = MY.P.knG;                 // v27 真值：仓库统一的净空门槛
const sym = (W = V.W, 侧围 = p.sideSkin) => ({ W, 侧围, 人宽: bodyW, knG: clearance });
const needPassage = ev(CRIT.need, sym());

/* ── ④ 决定性阈值：床多宽，侧边才留得下人 ────────────────────────────
   两种摆法，差 350 mm，结论完全不同 —— 写文档时必须说清是哪一种。
   下面四个函数全部由 CRIT 里的字符串求值得到；不再另手抄一遍代数。 */
const aisleFor = (bedW, skin = p.sideSkin) => ev(CRIT.aisle, { ...sym(V.W, skin), 床宽: bedW });
const aisleOneSide = (bedW, skin = p.sideSkin) => ev(CRIT.aisleOneSide, { ...sym(V.W, skin), 床宽: bedW });
const bedMax = (W = V.W, skin = p.sideSkin) => ev(CRIT.bedMax, sym(W, skin));
const bedMaxOneSide = (W = V.W, skin = p.sideSkin) => ev(CRIT.bedMaxOneSide, sym(W, skin));
const bedMaxDefault = bedMax(V.W, p.sideSkin);

/* 判据的逆解：直接在 aisleFor / aisleOneSide 上二分，不经过代数解。
   它和 bedMax() 必须落在同一点上，否则「印出来的代数式」不是「这段判据的解」。 */
const solveMax = (f, lo = 0, hi = V.W) => {
  let a = lo, b = hi;
  for (let i = 0; i < 200; i++) {
    const m = (a + b) / 2;
    if (f(m) >= needPassage) a = m; else b = m;
  }
  return (a + b) / 2;
};

/* ── 结构性事实：solid 有没有 z 向范围 ─────────────────────────────── */
const solidsNoZ = V.solids.every(s => !('z' in s) && !('z0' in s));
const zKeys = [...new Set(V.solids.flatMap(s => Object.keys(s)))];

const out = {
  页面: '蓝图-v27.html', 数据: 'assets/v34-exit-data.js', 假设: { ...p },
  壁内: R(wallIn),
  各层到壁: Object.fromEntries(Object.entries(gaps).map(([k, v]) => [k, R(v)])),
  扫滑块: {
    侧围: [skinMin, skinMax], 踝宽: [ankleMin, ankleMax],
    默认踝宽时: { 脚: R(gaps['足外缘']), 肩: R(gaps['躯干']), 差: R(footMinusShoulder) },
    翻转点: { 踝宽: R(flipsAt), 说明: '踝宽超过这个值，壁边剩得更多的是肩那条；页面上限 ' + ankleMax },
    侧围全域: sweep.map(x => ({ sideSkin: x.sideSkin, foot: R(x.foot), shoulder: R(x.shoulder) })),
    最窄一格: narrowest,
  },
  通道: { 人体宽: bodyW, 净空门槛: clearance, 需要通道宽: needPassage,
    说明: `过道净宽 ≥ ${CRIT.need} 才通得过；这与「壁边还剩多少」是不同的量` },
  床宽上限: {
    /* 公式一律从 CRIT 取：这是给别的脚本读的那份，抄一遍就又多一处会分家的地方。 */
    居中: { mm: R(bedMaxDefault), 公式: CRIT.bedMax },
    靠一侧: { mm: R(bedMaxOneSide(V.W, p.sideSkin)), 公式: CRIT.bedMaxOneSide },
  },
  公开对照: PUBLIC,
  solids: { 只有这些键: zKeys, 无z向范围: solidsNoZ },
};

const problems = [];
/* 判据串在派生出 needPassage / bedMaxDefault 时就求过值了。若其中有排版符号，
   那些值会是 NaN，而 NaN 参与的比较**全都是 false** —— 会静默变绿。先在这里一次说清。 */
for (const s of new Set(CRIT_SYNTAX)) {
  problems.push(`判据串不能求值（运算符写成了排版符号）：${s}`);
}
for (const k of Object.keys(M.DEFAULTS)) {
  if (!html.includes(`data-param="${k}"`)) continue;   // 有些默认值（如 w/h）属于放物那张表
  if (sliderDefault(k) !== M.DEFAULTS[k]) {
    problems.push(`滑块 ${k} 的初值 ${sliderDefault(k)} 与模型 DEFAULTS ${M.DEFAULTS[k]} 不一致`);
  }
}
/* 本脚本的几何半径取自页面（MY.AN，v27 真值），不是导出副本（V.an）：
   两者若分叉，应以页面为准 —— 这份数据里保留了 V.an 只是为了图与表能独立渲染。 */
for (const [k, v] of Object.entries({ torsoW: MY.AN.torsoW, legW: MY.AN.legW, shinW: MY.AN.shinW })) {
  if (V.an[k] !== undefined && V.an[k] !== v) {
    problems.push(`页面 AN.${k}=${v} 与导出 V.an.${k}=${V.an[k]} 不一致`);
  }
}
if (!(gaps['躯干'] < gaps['足外缘'])) {
  problems.push(`躯干半径 ${radius['躯干']} 不比踝宽 ${radius['足外缘']} 大 —— 这一页的 772 就不再偏低`);
}
if (!(footMinusShoulder > 0)) {
  problems.push(`踝宽 ${p.ankleLat} 不小于躯干半径 ${R(flipsAt)} —— 「772 用的是比身体窄的量」这句话不成立`);
}
if (!solidsNoZ) {
  problems.push('v34 的 solids 现在有 z 向范围了 ——「过道宽在 v27 里没有数据」这句话要撤回');
}
if (needPassage >= gaps['足外缘']) {
  problems.push(`需要通道 ${needPassage} ≥ 脚旁 ${R(gaps['足外缘'])} —— 那 772 反而成了紧的数`);
}
if (!PUBLIC.every(v => v.侧门洞宽 >= needPassage)) {
  problems.push('有公开样本的侧门洞宽小于需要通道 ——「门不是瓶颈」这句话要收回');
}
if (!(bedMaxDefault < V.W && bedMaxDefault > 0)) {
  problems.push(`床宽上限 ${R(bedMaxDefault)} 不在 (0, ${V.W}) 内 —— 阈值公式与当前假设不符`);
}
/* 自证一：把解出来的床宽上限代回，过道必须正好等于需要通道。少了这一条，
   这个公式写错一个 2 也不会有人发现（第一版就错成了 1330 —— 那时过道只剩 165）。 */
if (Math.abs(aisleFor(bedMaxDefault) - needPassage) > 0.5) {
  problems.push(`床宽上限 ${R(bedMaxDefault)} 代回过道 ${R(aisleFor(bedMaxDefault))}，与需要通道 ${needPassage} 不等 —— 阈值公式写错了`);
}
const oneSideDefault = bedMaxOneSide(V.W, p.sideSkin);
if (Math.abs(aisleOneSide(oneSideDefault) - needPassage) > 0.5) {
  problems.push(`靠一侧摆法的床宽上限 ${R(oneSideDefault)} 代回过道 ${R(aisleOneSide(oneSideDefault))}，与需要通道 ${needPassage} 不等`);
}

/* 自证二：把**印出来的那串**（CRIT 原文里把符号换成数）单独求值，必须等于实际用的那个数。
   这一条绑的是「读者看到的代数式」与「代码算的值」；上一版这两样是各写一遍的。 */
const plugEq = (src, vars, got, what) => {
  const text = plug(src, vars);
  const before = CRIT_SYNTAX.length;
  const v = ev(text, {});
  if (CRIT_SYNTAX.length > before) {
    /* 算不出来必须红，不能当成「不等于」或「NaN 不大于 0.5」混过去：
       U+2212（−）不是减号，一旦被写进 CRIT，这一条原本会静默放行。 */
    const e = CRIT_SYNTAX.at(-1);
    problems.push(`${what}：印出来的「${text}」根本不能求值（${e.split(' —— ').at(-1)}）—— 判据里的运算符必须是真的 - * /，不是全角或排版用的符号`);
    return;
  }
  if (!Number.isFinite(v) || Math.abs(v - got) > 0.5) {
    problems.push(`${what}：把「${text}」代进去算得 ${Number.isFinite(v) ? R(v) : String(v)}，与实际用的 ${R(got)} 不等 —— 印出来的式子不是算的那条`);
  }
};
plugEq(CRIT.need, sym(), needPassage, '过道门槛');
plugEq(CRIT.aisle, { ...sym(), 床宽: bedMaxDefault }, aisleFor(bedMaxDefault), '过道式子');
plugEq(CRIT.aisleOneSide, { ...sym(), 床宽: oneSideDefault }, aisleOneSide(oneSideDefault), '靠一侧过道式子');
plugEq(CRIT.bedMax, sym(), bedMaxDefault, '床宽上限式子');
plugEq(CRIT.bedMaxOneSide, sym(), oneSideDefault, '靠一侧床宽上限式子');

/* 自证三：不走代数解，直接在判据上二分，必须落在同一个上限上。
   这一条绑的是「印出来的代数式」与「它声称要解的那条不等式」；
   第一版少一个 2 时，代数式 1330 与二分 1100 会在这里分开（那时判据实际用的是 165）。 */
const solvedCenter = solveMax(aisleFor);
if (Math.abs(solvedCenter - bedMaxDefault) > 0.5) {
  problems.push(`判据「${CRIT.aisle} ≥ ${CRIT.need}」二分出的上限 ${R(solvedCenter)} ≠ 印出来的代数解 ${R(bedMaxDefault)} —— 代数式不是这条判据的解`);
}
const solvedOneSide = solveMax(aisleOneSide);
if (Math.abs(solvedOneSide - oneSideDefault) > 0.5) {
  problems.push(`靠一侧判据「${CRIT.aisleOneSide} ≥ ${CRIT.need}」二分出的上限 ${R(solvedOneSide)} ≠ 印出来的代数解 ${R(oneSideDefault)}`);
}

/* 自证四：结构门 —— 打印判据的那一行不许自己写死判据。
   上一版的缺陷正是「印出来的一句」与「算的一句」各写一遍然后分家；
   这条门读本文件自己的源码，凡是在 console.log 里出现判据字样、却没有走 CRIT/fmt 的行，一律点名。 */
const selfPath = fileURLToPath(import.meta.url);
const selfSrc = await fs.readFile(selfPath, 'utf8');
/* 逐行扫：既认 LF 也认 CRLF，否则这份门在别人机器上会静默变成「一行都没扫到」。 */
const lines = selfSrc.split(/\r?\n/);
const handWritten = lines
  .map((line, i) => [i + 1, line])
  .filter(([, line]) => line.includes('console.log')
    && (line.includes('要求') || line.includes('人宽'))
    && !line.includes('display(CRIT'));
for (const [n, line] of handWritten) {
  problems.push(`第 ${n} 行把判据写死在打印里（应改用 display(CRIT.x)）：${line.trim().slice(0, 80)}`);
}


if (process.argv.includes('--json')) console.log(JSON.stringify({ ...out, problems }, null, 1));
else {
  console.log(`侧门：同一面壁（内宽 ${V.W} − 侧围 ${p.sideSkin} = ${R(wallIn)}），不同部位剩多少`);
  for (const [k, v] of Object.entries(gaps)) {
    console.log(`  ${k.padEnd(4)} 半径 ${String(radius[k]).padStart(5)} → 到壁 ${String(R(v)).padStart(6)} mm` +
      (k === '足外缘' ? '   ← 页面上那个 772 就是这一行（用的是踝宽，假设）' : ''));
  }

  console.log(`\n侧围扫过页面上那个滑块的整个取值域（${skinMin}–${skinMax}），踝宽取页面默认 ${p.ankleLat}：`);
  console.log(`  脚与肩两条同时减、差值恒为 ${R(footMinusShoulder)} mm（躯干半径 ${R(flipsAt)} − 踝宽 ${p.ankleLat}）。`);
  console.log(`  侧围 ${skinMin} → 脚 ${R(sweep[0].foot)} / 肩 ${R(sweep[0].shoulder)}；侧围 ${skinMax} → 脚 ${R(sweep.at(-1).foot)} / 肩 ${R(sweep.at(-1).shoulder)}`);
  console.log(`  ⇒ 侧围怎么拉都改不了这个差；它只由「用踝宽还是用躯干半径」决定。`);
  console.log(`  诚实边界：踝宽的滑块上限是 ${ankleMax}，超过 ${R(flipsAt)} 之后壁边剩得更多的是肩；` +
    `所以「772 偏窄」成立的范围是踝宽 < ${R(flipsAt)}（页面默认 ${p.ankleLat} 在范围内）。`);

  console.log(`\n真正要过的是「人 + 净空」：${bodyW}（躯干直径，v27 真值）+ ${clearance}（knG）= ${needPassage} mm 的过道。`);
  console.log(`  它与 ${R(gaps['足外缘'])} 不是同一个量：前者是「人要通过的宽度」，后者是「壁边还剩多少」。`);

  console.log('\n(a) 别家的公开规格（不是这辆车）：');
  for (const v of PUBLIC) {
    console.log(`  ${v.车.padEnd(22)} 侧门洞 ${String(v.侧门洞宽).padStart(4)}×${String(v.侧门洞高).padStart(4)}` +
      `  装载高度 ${v.装载高度 === null ? '  未读到' : String(v.装载高度).padStart(3) + ' mm'}`);
    console.log(`  ${''.padEnd(22)} 来源 ${v.来源}（${v.取法 === 'page' ? '本机抓到该页正文' : '只读到搜索摘要'}）`);
  }
  const minDoor = Math.min(...PUBLIC.map(v => v.侧门洞宽));
  console.log(`  ⇒ 最小的一个侧门洞宽 ${minDoor}，是这里需要通道 ${needPassage} 的 ${R(minDoor / needPassage)} 倍。`);
  console.log(`     所以「侧门够不够宽」不是这一页该问的问题；772 与侧门洞宽根本不是同一个量。`);

  console.log(`
(c) 不依赖本车新数据就能定的阈值：`);
  /* 下面每一行印的式子都是 CRIT 里的原字串（只把 - 换成 −、* 换成 ×），
     与上面拿去求值的是同一串；读者看到的代数式不可能是另写的一句。 */
  console.log(`  过道（一侧）= ${display(CRIT.aisle)}，要求 ≥ ${display(CRIT.need)}。`);
  console.log(`  解出：床宽 ≤ ${plug(display(CRIT.bedMax), sym())} = ${R(bedMaxDefault)} mm。`);
  console.log(`  代入核对：床宽 ${R(bedMaxDefault)} 时单侧过道 ${R(aisleFor(bedMaxDefault))} = 需要通道 ${needPassage}。`);
  console.log(`  若改成床靠一侧、只留另一边过人：床宽 ≤ ${plug(display(CRIT.bedMaxOneSide), sym())} = ${R(oneSideDefault)} mm`);
  console.log(`    两者差 ${R(oneSideDefault - bedMaxDefault)} mm —— 写结论必须说清是哪一种摆法。`);
  for (const bw of [1100, 1200, 1380, 1400, 1450, 1500, 1800]) {
    console.log(`    床宽 ${String(bw).padStart(4)} → 居中单侧 ${String(R(aisleFor(bw))).padStart(6)}（${aisleFor(bw) >= needPassage ? '够' : '不够'}` +
      `）· 靠一侧 ${String(R(aisleOneSide(bw))).padStart(6)}（${aisleOneSide(bw) >= needPassage ? '够' : '不够'}）`);
  }

  console.log(`\nv27 的 solid 键只有 ${zKeys.join('/')} ⇒ 家具在 z 向占多宽**没有数据**。`);
  console.log('  所以「床旁剩多宽的过道」在 v27 里不可判定 —— 那才是侧门这条记为未知的真正原因。');

  if (problems.length) {
    console.log('\n判定：FAIL —— 上面某条结论不再成立：');
    for (const x of problems) console.log('  · ' + x);
  } else {
    console.log('\n判定：PASS —— 四条都成立（772 用踝宽、滑块全域追不平、过道宽是别一个量、床宽有上限）。');
  }
}
process.exit(problems.length ? 1 : 0);
