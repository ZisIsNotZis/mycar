#!/usr/bin/env node
/* 坐着人转 180° 的运动空间 —— 本轮「哪个约束最会改方案」的定案脚本。

只读 evidence/2026-11-29-4460/v21/pose.json（由真实入口落定后导出），不开浏览器。

模型与页面 C3·人人 完全相同：每人 5 条三维胶囊（粒子 = x/y/z），两人之间取
最小「线段最近距离 − 两个半径」。转身 = 把被转那人的胶囊端点绕**他自己座垫中线**
的竖直轴在 (x,z) 平面里转，y 不变（靠背绕竖轴，不绕横轴）。

参数化只有一个：横向布置两人座垫中线各到 ±L（L=225 即现布置 450 = 一人一座 450）。
页面的横位是**布置输入**，不是碰撞推出来的；所以这里扫的就是「布置改成多少还过得去」。

四道防线，都在出结论之前（D 守的是 ⑤b 内滑分支，A/B/C 对它完全盲）：

  A. θ=0 必须逐位复现页面已发布的 325.27 mm / 大腿×大腿。
  B. θ=180° 的净距必须等于**用闭式镜像坐标独立算出**的净距
     （x' = 2·pivotX − x，z' = 2·z0 − z，y 不变）。
     防线 A 只证明「没转的时候算得对」，对旋转本身是盲的 —— B 才看得见旋转。
  C. 不变量：每个 L 都要真的把两人放到 ±L、旋转轴跟着自己、间隔 = 2L。

为什么要有 C：上一版把两人**一起**平移、轴留在 −225，于是 L 怎么变间隔都是 450 mm
（L=0 仍隔 450），「420 / 270」整条需求曲线是从一个不存在的输入里读出来的。
A 只管 ±225 那一点，管不到这个。`.review-motion` 只把轴改成跟随座位、座位平移照旧，
间隔仍恒为 450，于是报出 440 —— 同一类错误的残留。

`--self-test` 会把这些防线**自己**打一遍（故意注入已知错误，要求每一条都被抓住），
用来证明防线可达红，而不是只会绿。

输出：
  ① 四道防线
  ② 现布置（间隔 450）全程最小净距
  ③ 干净转身所需的最小间隔 + 间隔曲线
  ④ 杠杆：转身时收脚（脚离地，只有膝/小腿参与扫掠）
  ⑤ 间隔是不是唯一变量（同样间隔、不同分法）
  ⑥ 负控：两人同一中线（结构上不可能对坐）—— 必须报负值

用法：node scripts/analysis/swivel.mjs [--json] [--self-test]
退出码：0 = 四道防线都过（--self-test 时：每种注入错误都被抓住）；1 = 没过；2 = 证据缺失。
*/
import { readFileSync, existsSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
/* --pose=<path> 只用于**负控**：喂一份被动过的证据，自校验必须因此退出 1。
   正常复跑不许带它 —— 默认永远是随仓库交付的那一份。 */
const poseArg = process.argv.find(a => a.startsWith('--pose='));
const poseFile = poseArg ? path.resolve(poseArg.slice(7))
                         : path.join(root, 'evidence/2026-11-29-4460/v21/pose.json');
if (!existsSync(poseFile)) { console.error('缺证据：' + poseFile); process.exit(2); }
const pose = JSON.parse(readFileSync(poseFile, 'utf8'));
const face = pose.states['对坐'];
/* --knG=<n> 只给验收对照用（把门槛改高，看结论与图是否跟着变）。
   正常复跑不许带它：门槛必须来自证据。 */
const knArg = process.argv.find(a => a.startsWith('--knG='));
if (knArg) face.knG = Number(knArg.slice(6));
const R = v => Math.round(v * 100) / 100;

/* ---- 页面常量：LANE_SLIP 不从证据里取，而是从页面字节读，再与证据里的 faceL 互校。
   证据只导出了 faceL、没导 laneSlip；把 80 写死在脚本里就成了第二个真值源。 ---- */
const pageFile = path.join(root, face.file ?? '蓝图-v21.html');
if (!existsSync(pageFile)) { console.error('缺页面：' + pageFile); process.exit(2); }
const pageSrc = readFileSync(pageFile, 'utf8');
const grab = (nm, re) => {
  const m = pageSrc.match(re);
  if (!m) { console.error(`页面里找不到 ${nm}，不能靠假设往下算。`); process.exit(2); }
  return Number(m[1]);
};
const pageConst = grab('LANE_SLIP', /const LANE_SLIP = ([0-9.]+)/);
const pageSeatW = grab('SEAT_W', /const SEAT_W = ([0-9.]+)/);
const pageFaceLatDiv = grab('FACE_LAT 除数', /const FACE_LAT = SEAT_W\/([0-9.]+)/);
const pageFaceL2 = pageSeatW / pageFaceLatDiv;
const pageConstCheck = { laneSlip: pageConst, faceL: pageFaceL2, evidenceFaceL: face.faceL,
  pageSha256: createHash('sha256').update(pageSrc).digest('hex'),
  ok: Math.abs(pageFaceL2 - face.faceL) < 1e-9 };
if (!pageConstCheck.ok) {
  console.error(`页面 FACE_LAT=${pageFaceL2} 与证据 faceL=${face.faceL} 不一致：证据已过期，先重新导出。`);
  process.exit(1);
}
if (pageConstCheck.pageSha256 !== pose.sha256) {
  console.error(`页面 sha ${pageConstCheck.pageSha256.slice(0, 12)} 与证据记录的 ${pose.sha256.slice(0, 12)} 不一致：证据不是这份页面导出的。`);
  process.exit(1);
}

/* ---- 三维线段最近距离（与页面 segNearest3 同一算法） ---- */
function segDist3(a0, a1, b0, b1) {
  const d1 = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]];
  const d2 = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]];
  const r = [a0[0] - b0[0], a0[1] - b0[1], a0[2] - b0[2]];
  const A = Math.max(1e-9, d1[0] ** 2 + d1[1] ** 2 + d1[2] ** 2);
  const E = Math.max(1e-9, d2[0] ** 2 + d2[1] ** 2 + d2[2] ** 2);
  const F = d2[0] * r[0] + d2[1] * r[1] + d2[2] * r[2];
  const C = d1[0] * r[0] + d1[1] * r[1] + d1[2] * r[2];
  const B = d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2];
  const den = A * E - B * B;
  let s = den > 1e-9 ? (B * F - C * E) / den : 0; s = Math.max(0, Math.min(1, s));
  let t = (B * s + F) / E;
  if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -C / A)); }
  else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (B - C) / A)); }
  if (!isFinite(s)) s = 0; if (!isFinite(t)) t = 0;
  const pa = [0, 1, 2].map(i => a0[i] + d1[i] * s), pb = [0, 1, 2].map(i => b0[i] + d2[i] * t);
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
}

const F = face.dolls.find(j => j.who === '前排');
const Bk = face.dolls.find(j => j.who === '二排');
const cush = face.solids.find(s => s.nm === '前座垫').poly;
const pivotX = (Math.min(...cush.map(q => q[0])) + Math.max(...cush.map(q => q[0]))) / 2;

/* 胶囊：名 → [起点关节, 终点关节]（与页面 CAPS 一一对应） */
const SEG = { 大腿: ['髋', '膝'], 小腿: ['膝', '踝'], 足: ['踝', '趾'], 躯干: ['髋', '肩'], 头: ['头', '头'] };
const capsOf = j => face.caps.map(([nm, r]) => {
  const [na, nb] = SEG[nm];
  const A = j.J[na], B = j.J[nb];
  return { nm, r, a: [A[0], A[1], j.zc[na]], b: [B[0], B[1], j.zc[nb]] };
});
const shiftZ = (caps, dz) => caps.map(c => ({ ...c, a: [c.a[0], c.a[1], c.a[2] + dz], b: [c.b[0], c.b[1], c.b[2] + dz] }));
const hipZ = caps => caps.find(c => c.nm === '躯干').a[2];   // 躯干起点 = 髋

/* 最紧的那一对的细节：谁的半径、中心线距离多少。
   整身俯视图里 13 mm 不到 2 个像素，读者看不出成败；只有把这一对单独画成
   「r1 + 净距 + r2」的距离条，50 mm 门槛才真的看得见。 */
const nearestDetail = (ra, rb) => {
  let best = null;
  for (const ca of ra) for (const cb of rb) {
    const g = segDist3(ca.a, ca.b, cb.a, cb.b) - ca.r - cb.r;
    if (!best || g < best.gap) {
      best = { gap: g, pair: ca.nm + '×' + cb.nm, r1: ca.r, r2: cb.r,
               centre: segDist3(ca.a, ca.b, cb.a, cb.b) };
    }
  }
  return best;
};

const gapOf = (ra, rb) => {
  let best = Infinity, pair = null;
  for (const ca of ra) for (const cb of rb) {
    const g = segDist3(ca.a, ca.b, cb.a, cb.b) - ca.r - cb.r;
    if (g < best) { best = g; pair = ca.nm + '×' + cb.nm; }
  }
  return { gap: best, pair };
};

/* ---- 布置：两人座垫中线各到 ±L。被转那人（前排）的轴 = 他自己中线 z = −L。 ----
   zFront/zBack 允许单独覆盖某人横位，只用于 ⑤「间隔是否唯一变量」。 */
function layout(L, opts = {}) {
  const zF = opts.zFront ?? -L, zB = opts.zBack ?? L;
  return { mov: shiftZ(capsOf(F), zF - F.zc['髋']),
           fix: shiftZ(capsOf(Bk), zB - Bk.zc['髋']),
           zF, zB, axisZ: zF };
}
const invariantOf = (L, lo) => ({
  L,
  frontHipZ: R(hipZ(lo.mov)), backHipZ: R(hipZ(lo.fix)), axisZ: R(lo.axisZ),
  sep: R(hipZ(lo.fix) - hipZ(lo.mov)),
  ok: Math.abs(hipZ(lo.mov) - lo.zF) < 0.01
   && Math.abs(hipZ(lo.fix) - lo.zB) < 0.01
   && Math.abs(lo.axisZ - lo.zF) < 0.01,
});

/* 旋转。model 只给 --self-test 用：往里面注射已知错误，看防线抓不抓得住。 */
function rotFn(model, axisZ) {
  const ax = model === 'axisPinned' ? -face.faceL : axisZ;
  return (p, deg) => {
    if (model === 'noZrot') return [p[0], p[1], p[2]];                 // 丢了 z 方向的旋转
    let th = model === 'degAsRad' ? deg : deg * Math.PI / 180;         // 度当弧度
    if (model === 'reverse') th = -th;                                 // 转向反了
    const c = Math.cos(th), s = Math.sin(th);
    const dx = p[0] - pivotX, dz = p[2] - ax;
    return [pivotX + dx * c - dz * s, p[1], ax + dx * s + dz * c];
  };
}

/* 转身 0–180°：绕 (pivotX, axisZ) 的竖直轴扫前排 */
/* sign = +1 是**朝舱内**那一侧（页面 C25 的 `sweep(+1)`），−1 是朝外那一侧。
   默认保持 +1，既有输出与所有防线逐位不变。
   为什么要这个参数：本脚本早先只扫 +1，于是读者复跑时只看到「63 mm」——
   而另一侧在同一帧上是 325 mm。一个方向不能回答「这个布置行不行」。 */
function sweepFixedAxis(L, { liftFeet = false, step = 1, model = 'ok', sign = +1, ...opts } = {}) {
  const lo = layout(L, opts);
  const rot = rotFn(model, lo.axisZ);
  const mv = lo.mov.filter(c => !(liftFeet && c.nm === '足'));
  let worst = { gap: Infinity };
  const curve = [];
  for (let k = 0; k <= 180; k += step) {
    const deg = sign * k;
    const posed = mv.map(c => ({ ...c, a: rot(c.a, deg), b: rot(c.b, deg) }));
    const q = gapOf(posed, lo.fix);
    curve.push({ deg, gap: R(q.gap), pair: q.pair });
    if (q.gap < worst.gap) {
      const d = nearestDetail(posed, lo.fix);
      /* deg 报**绝对转角**（0–180），不报带符号值：读者问的是「转到多少度最紧」，
         方向由 sweep 的 sign 决定，已写在 summary 里。 */
      worst = { gap: R(q.gap), pair: q.pair, deg: k,
                detail: { r1: d.r1, r2: d.r2, centre: R(d.centre) } };
    }
  }
  return { ...worst, curve, invariant: invariantOf(L, lo) };
}

/* 防线 B 的独立算法：不调用 rotFn、也不调 cos/sin，只用两个闭式值比对**端点坐标**。
   180°：(dx,dz) → (−dx,−dz)；90°：(dx,dz) → (−dz,+dx)。
   比坐标而不只比净距，因为净距在 180° 上对「转向反了」是瞎的（镜像两侧对称）。 */
function closedForm(L, deg, { liftFeet = false, ...opts } = {}) {
  const lo = layout(L, opts);
  const caps = lo.mov.filter(k => !(liftFeet && k.nm === '足'));
  const go = p => {
    const dx = p[0] - pivotX, dz = p[2] - lo.axisZ;
    return deg === 0   ? [p[0], p[1], p[2]]
         : deg === 180 ? [pivotX - dx, p[1], lo.axisZ - dz]
         : deg === 90  ? [pivotX - dz, p[1], lo.axisZ + dx]
         : null;
  };
  return { caps, go, lo };
}

/* ---- 防线 A/B/C（扫描路径） ---- */
function defences(L, model = 'ok') {
  const at0 = sweepFixedAxis(L, { step: 2, model }).curve.find(c => c.deg === 0);
  const selfCheck = { computed: at0, published: face.people,
    ok: Math.abs(at0.gap - face.people.gap) < 0.01 && at0.pair === face.people.pair };
  /* B：在 90° 与 180° 上逐点比对端点坐标。这两个角度的闭式值可以手算，不经三角函数。 */
  const rot = rotFn(model, layout(L).axisZ);
  let maxAbsErr = 0, at = null;
  for (const deg of [90, 180]) {
    const cf = closedForm(L, deg);
    for (const cap of cf.caps) for (const end of ['a', 'b']) {
      const got = rot(cap[end], deg), want = cf.go(cap[end]);
      const err = Math.max(...[0, 1, 2].map(i => Math.abs(got[i] - want[i])));
      if (err > maxAbsErr) { maxAbsErr = err; at = `θ=${deg}° ` + cap.nm + '.' + end; }
    }
  }
  const closure = { maxAbsErr: Number(maxAbsErr.toExponential(2)), at, ok: maxAbsErr < 1e-9 };
  const invs = [225, 220, 217, 215, 210, 195, 180, 120, 60, 0].map(l => invariantOf(l, layout(l)));
  const bad = invs.filter(v => !v.ok);
  return { selfCheck, closure, invariants: invs, invariantOk: bad.length === 0, badL: bad.map(v => v.L),
           ok: selfCheck.ok && closure.ok && bad.length === 0 };
}

/* 扫 **1 mm 间隔**网格（L 步长 0.5，因为间隔 = 2L），所以返回的是**首个过线点**，不是精确边界。
   必须同时报「最后一个过不去的 L」—— 两者一起才说明真实边界落在哪一格。
   为什么步长是 0.5：早先写成 `L += 1`，间隔就是 2 mm 一档，奇数间隔（433）从来没被算过；
   文字却一直说「1 mm 网格」。`.review-final` 的 p9 用 STEP=1 复现过真值（433 落入 433.5 与
   434 之间）。要么改字，要么改步长 —— 这里改步长，让口径与代码一致：全跑一遍 0.23 s，很便宜。 */
const needL = (opts = {}) => {
  let prev = null;
  for (let L = 60; L <= 260; L += 0.5) {
    const q = sweepFixedAxis(L, { step: 1, ...opts });
    if (q.gap >= face.knG) return { L, ...q, prev };
    prev = { L, gap: q.gap, deg: q.deg, pair: q.pair, sep: 2 * L, detail: q.detail };
  }
  return null;
};

/* ⑤b 页面允许每人离开自己的座垫中线横移 LANE_SLIP（±80）—— 这是**人手自己的自由度**，
   不是布置。人在座垫上偏了 s，座垫没动，所以**转轴仍在座垫中线**（z = ∓FACE_L），
   只有身体偏了 s。这一点必须分清：把轴跟着人一起挪，等于偷偷把布置改窄了。 */
const slipMax = pageConst;
const sweepWithBodyOffset = (s, step, model = 'ok') => {
  const zF = -face.faceL + s, zB = face.faceL - s;   // 身体位置（人自己在座垫上偏）
  const mv = shiftZ(capsOf(F), zF - F.zc['髋']);
  const fx = shiftZ(capsOf(Bk), zB - Bk.zc['髋']);
  /* 轴 = 座垫中线，不跟人走。`slipAxisFollows` 只给 --self-test 用：把轴跟着身体挪，
     就是把「人在座垫上偏了」偷换成「座垫变窄了」，正是我这一轮犯过的那个错。 */
  const axisZ = model === 'slipAxisFollows' ? zF : -face.faceL;
  const rot = rotFn('ok', axisZ);
  let worst = { gap: Infinity };
  for (let deg = 0; deg <= 180; deg += step) {
    const posed = mv.map(k => ({ ...k, a: rot(k.a, deg), b: rot(k.b, deg) }));
    const q = gapOf(posed, fx);
    if (q.gap < worst.gap) {
      const d = nearestDetail(posed, fx);
      worst = { gap: R(q.gap), pair: q.pair, deg, detail: { r1: d.r1, r2: d.r2, centre: R(d.centre) } };
    }
  }
  return { ...worst, bodySep: R(zB - zF), axisZ };
};

/* ⑤b 自己的防线（D）：内滑那一支也要有不变量 —— 轴不随人动，身体间隔 = 450 − 2s。
   为什么要单独一条：A/B/C 三道防线只走 sweepFixedAxis，对内滑分支是盲的。
   `.review-final` 把这里的轴改成跟着人走，`--self-test` 与正常跑都 exit 0，结论从
   「每人 16 mm」变成「每人 8 mm」—— 又一次「绿着但算不上」的事。 */
function slipDefence(model = 'ok') {
  const rows = [0, 16, pageConst].map(s => {
    const q = sweepWithBodyOffset(s, 180, model);   // 只看端点，足够暴露轴错
    const wantAxis = -face.faceL;
    return { s, axisZ: R(q.axisZ), bodySep: q.bodySep, wantSep: R(2 * face.faceL - 2 * s),
             ok: Math.abs(q.axisZ - wantAxis) < 1e-9
              && Math.abs(q.bodySep - (2 * face.faceL - 2 * s)) < 0.01 };
  });
  return { rows, ok: rows.every(r => r.ok) };
}
const slipD = slipDefence();

/* ---- --self-test：往模型里注射已知错误，要求每一次都被抓住 ---- */
if (process.argv.includes('--self-test')) {
  /* 每个注入都在它真正露馅的 L 上验：轴钉在 −225 在 L=225 上根本看不出
     （那时两轴重合），必须用 L=210 才暴露 —— 这正是上一版能躲过自校验的原因。 */
  const cases = [
    { nm: '轴钉在 −225（上一版的真 bug）', model: 'axisPinned', L: 210 },
    { nm: '丢了 z 方向的旋转',              model: 'noZrot',     L: 225 },
    { nm: '度当成弧度',                     model: 'degAsRad',   L: 225 },
    { nm: '转向反了',                       model: 'reverse',    L: 225 },
  ];
  let allCaught = true;
  console.log('自伤测试：每种注入错误都必须被至少一道防线抓住');
  for (const c of cases) {
    const d = defences(c.L, c.model);
    const caughtBy = [!d.closure.ok && 'B 闭式坐标比对', !d.invariantOk && 'C 不变量'].filter(Boolean);
    const caught = caughtBy.length > 0;
    if (!caught) allCaught = false;
    console.log(`  ${caught ? '抓住' : '漏过'}  ${c.nm.padEnd(24)} L=${c.L} → ${caughtBy.join(' + ') || '（无防线报红）'}` +
                `  ［最大坐标偏差 ${d.closure.maxAbsErr} @ ${d.closure.at}］`);
  }
  /* 证据侧：篡改已发布读数，防线 A 必须红 */
  const saved = face.people;
  face.people = { gap: saved.gap + 1, pair: saved.pair };
  const aTampered = defences(face.faceL).selfCheck.ok;
  face.people = saved;
  if (aTampered) allCaught = false;
  console.log(`  ${aTampered ? '漏过' : '抓住'}  证据里已发布读数被改 1 mm      → ${aTampered ? '（无防线报红）' : 'A 自校验'}`);
  /* 内滑分支（⑤b）单独一道防线 D：上面的 A/B/C 只走 sweepFixedAxis，对它完全盲。 */
  const slipBad = slipDefence('slipAxisFollows');
  const slipCaught = !slipBad.ok;
  if (!slipCaught) allCaught = false;
  console.log(`  ${slipCaught ? '抓住' : '漏过'}  内滑时轴跟着身体走（同类坐标错） → D 内滑不变量` +
              ` ［${slipBad.rows.map(r => `s=${r.s}:轴 ${r.axisZ}/间隔 ${r.bodySep}`).join('，')}］`);
  /* 并确认正常输入下四道防线全绿，否则「抓住」没有意义 */
  const d = defences(face.faceL);
  console.log(`  对照：未注入时 A ${d.selfCheck.ok ? '绿' : '红'} / B ${d.closure.ok ? '绿' : '红'}` +
              ` / C ${d.invariantOk ? '绿' : '红'} / D ${slipDefence().ok ? '绿' : '红'}`);
  if (!d.ok || !slipDefence().ok) allCaught = false;
  console.log(allCaught ? '自伤测试 PASS：注入的错误全部被抓住，未注入时全绿。'
                        : '自伤测试 FAIL：有防线抓不住对应的错误，或未注入时就是红的。');
  process.exit(allCaught ? 0 : 1);
}

/* ---- 正常路径 ---- */
const D = defences(face.faceL);
const out = { page: pose.file, sha256: pose.sha256, knG: face.knG, faceL: face.faceL,
              pivotX: R(pivotX), selfCheck: D.selfCheck, closure: D.closure, invariants: D.invariants };
if (!D.ok) {
  out.fatal = !D.selfCheck.ok ? '防线 A 自校验失败'
            : !D.closure.ok ? '防线 B θ=180° 闭式比对失败' : '防线 C 不变量失败';
  console.log(JSON.stringify(out, null, 1));
  if (!D.selfCheck.ok) console.error('防线 A：本模型复现不出页面已发布的读数，后面的结论不算证据。');
  if (!D.closure.ok) console.error('防线 B：θ=180° 与闭式镜像坐标不一致，旋转本身算错了。');
  if (!D.invariantOk) console.error('防线 C：这些输入没有真的把两人放到 ±L 或轴没跟着自己：' +
    JSON.stringify(D.badL) + '。间隔没变就等于没扫，结论不能出。');
  process.exit(1);
}

const q0 = sweepFixedAxis(face.faceL, { step: 1 }); delete q0.curve;
out.atDesign = { L: face.faceL, sep: 2 * face.faceL, ...q0 };
const need = needL();
out.need = need ? { L: need.L, sep: 2 * need.L, gap: need.gap, deg: need.deg, pair: need.pair,
                       detail: need.detail, prevFailing: need.prev } : null;
/* 一席与两席的区别必须显式：对称布置下「间隔 450→434」= 两人各向内 8 mm，不是各 16。 */
if (need) {
  const perSeat = (2 * face.faceL - 2 * need.L) / 2;
  out.need.perSeatInward = R(perSeat);
  out.need.totalInward = R(2 * face.faceL - 2 * need.L);
  out.need.exactBoundary = '1 mm 间隔网格：真实边界在 ' +
    (need.prev ? `${need.prev.sep}（${need.prev.gap}，过不去）` : '—') +
    ` 与 ${2 * need.L}（${need.gap}，过）之间`;
}
out.demandCurve = [225, 220, 215, 210, 195, 180, 160, 120].map(L => {
  const q = sweepFixedAxis(L, { step: 1 });
  return { L, sep: 2 * L, sweepGap: q.gap, deg: q.deg, pair: q.pair };
});
/* 只留一个杠杆：转身时收脚。
   早先还试过「先前滑 S mm」，但那版把脚也跟着座椅整体平移了 —— 真实里脚踩在地板上、
   不会随滑轨走，于是它算出的「前滑反而更差」是模型伪像，不作数，已删。
   要算滑轨必须先有「脚落在哪里」的模型，那是另一轮的事。 */
const lift = needL({ liftFeet: true });
out.levers = { liftFeet: lift ? { L: lift.L, sep: 2 * lift.L, gap: lift.gap, deg: lift.deg, pair: lift.pair, detail: lift.detail,
                                 prevFailing: lift.prev,
                                 exactBoundary: '1 mm 间隔网格：真实边界在 ' +
                                   (lift.prev ? `${lift.prev.sep}（${lift.prev.gap}）` : '—') + ` 与 ${2 * lift.L}（${lift.gap}）之间` } : null };

/* ⑤ 间隔是不是唯一变量：同样 435 的间隔，三种分法应该给出同一个答案。
   若不等，说明「各偏 ±L」这个对称假设悄悄进了结论。 */
const splitGap = 435;
out.splitCheck = [
  { how: '各偏 ±217.5', zFront: -splitGap / 2, zBack: splitGap / 2 },
  { how: '只有前排内移（后排不动）', zFront: -(splitGap - face.faceL), zBack: face.faceL },
  { how: '只有后排内移（前排不动）', zFront: -face.faceL, zBack: splitGap - face.faceL },
].map(c => {
  const q = sweepFixedAxis(0, { step: 1, zFront: c.zFront, zBack: c.zBack });
  return { how: c.how, zFront: R(c.zFront), zBack: R(c.zBack), sep: R(c.zBack - c.zFront),
           gap: q.gap, deg: q.deg, pair: q.pair };
});
out.splitIsOnlyVariable = out.splitCheck.every(s => Math.abs(s.gap - out.splitCheck[0].gap) < 0.01);

out.slip = { pageAllows: slipMax, defence: slipD, maxSlipEach: null, curve: [] };
if (!slipD.ok) {
  console.error('防线 D：内滑分支的轴或身体间隔不变量失败 —— 内滑容差不能出。');
  console.error(JSON.stringify(slipD.rows));
  process.exit(1);
}
for (const s of [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 40, 80]) {
  if (s > slipMax) continue;
  const q = sweepWithBodyOffset(s, 1);
  out.slip.curve.push({ slipEach: s, bodySep: q.bodySep, gap: q.gap, deg: q.deg, pair: q.pair });
}
/* 可内滑量的边界：与布置那边同一纪律，报「最后一个过不去的」、「首个过不去的」两侧。 */
let lastPass = null;
for (let s = 0; s <= slipMax; s += 1) {
  const q = sweepWithBodyOffset(s, 1);
  if (q.gap < face.knG) { out.slip.maxSlipEach = { lastPass,
    firstFail: { slip: s, gap: q.gap, bodySep: q.bodySep, deg: q.deg, pair: q.pair, detail: q.detail } }; break; }
  lastPass = { slip: s, gap: q.gap, bodySep: q.bodySep };
}

/* ⑥ 负控：两人同一中线（L=0）。这不是「窄」，是结构上不可能对坐 —— 必须报负值。 */
out.negativeControl = { L0: { gap: sweepFixedAxis(0, { step: 1 }).gap,
                              static: R(gapOf(layout(0).mov, layout(0).fix).gap) } };

/* ---- --curves：把逐度姿态导出来，供绘图脚本**只渲染、不重算**。
   图与数字必须同源：如果图自己再算一遍几何，它就会和证据各说各话。 ---- */
if (process.argv.includes('--curves')) {
  const scenario = (L, opts = {}) => {
    const lo = layout(L, opts);
    const rot = rotFn('ok', lo.axisZ);
    const mv = lo.mov.filter(c => !(opts.liftFeet && c.nm === '足'));
    return {
      L, sep: 2 * L, axisZ: lo.axisZ, pivotX,
      fixed: lo.fix.map(c => ({ nm: c.nm, r: c.r, a: c.a, b: c.b })),
      frames: Array.from({ length: 181 }, (_, deg) => ({
        deg,
        caps: mv.map(k => ({ nm: k.nm, r: k.r, a: rot(k.a, deg), b: rot(k.b, deg) })),
      })),
    };
  };
  /* 每个场景带上它**自己这一轮跑出来的**读数。图只贴这些字，不许自己写一个数：
     把门槛从 50 改到 55，首个过线点就会变，图必须跟着变，否则又是一次「图与数各说各话」。 */
  const WITH = (sc, summary, label) => ({ ...sc, summary, label });
  const curves = {
    page: pose.file, sha256: pose.sha256, knG: face.knG, faceL: face.faceL,
    boundary: { firstPassSep: out.need.sep, lastFailSep: need.prev.sep,
                perSeatInward: out.need.perSeatInward, totalInward: out.need.totalInward },
    atDesign: WITH(scenario(face.faceL),
      { gap: out.atDesign.gap, deg: out.atDesign.deg, pair: out.atDesign.pair, detail: out.atDesign.detail }, '现状'),
    firstPass: WITH(scenario(out.need.L),
      { gap: out.need.gap, deg: out.need.deg, pair: out.need.pair, detail: out.need.detail }, '首个过线点'),
    lastFail: WITH(scenario(need.prev.L),
      { gap: need.prev.gap, deg: need.prev.deg, pair: need.prev.pair, detail: need.prev.detail }, '最后一个过不去的点'),
    liftFirstPass: WITH(scenario(out.levers.liftFeet.L, { liftFeet: true }),
      { gap: out.levers.liftFeet.gap, deg: out.levers.liftFeet.deg, pair: out.levers.liftFeet.pair, detail: out.levers.liftFeet.detail }, '收脚杠杆'),
    /* 内滑：身体偏、轴不动 —— 与「收窄」不是同一个量，图里要分开。 */
    slipFirstFail: (() => {
      const s = out.slip.maxSlipEach.firstFail.slip;
      const ff = out.slip.maxSlipEach.firstFail, lp = out.slip.maxSlipEach.lastPass;
      const zF = -face.faceL + s, zB = face.faceL - s;
      const rot = rotFn('ok', -face.faceL);
      const mv = shiftZ(capsOf(F), zF - F.zc['髋']);
      return { L: 0, sep: zB - zF, axisZ: -face.faceL, pivotX, slipEach: s,
        fixed: shiftZ(capsOf(Bk), zB - Bk.zc['髋']).map(c => ({ nm: c.nm, r: c.r, a: c.a, b: c.b })),
        frames: Array.from({ length: 181 }, (_, deg) => ({ deg,
          caps: mv.map(k => ({ nm: k.nm, r: k.r, a: rot(k.a, deg), b: rot(k.b, deg) })) })),
        summary: { gap: ff.gap, lastPassSlip: lp.slip, lastPassGap: lp.gap, detail: ff.detail, deg: ff.deg,
                   pair: ff.pair },
        label: '人在座垫上内滑' };
    })(),
  };
  /* 不能 process.exit()：大输出在管道上是异步的，会截断。用 writeSync 保证写满。 */
  writeSync(1, JSON.stringify(curves) + '\n');
  process.exit(0);
}

if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else {
  const sep = 2 * face.faceL;
  console.log(`页面 ${pose.file}  sha ${pose.sha256.slice(0, 12)}`);
  console.log(`① 防线 A θ=0 复现已发布读数：${D.selfCheck.computed.gap}（${D.selfCheck.computed.pair}）` +
              ` vs ${face.people.gap}（${face.people.pair}）→ 逐位一致`);
  console.log(`   防线 B θ=90°/180° 坐标级闭式比对：最大坐标偏差 ${D.closure.maxAbsErr}（${D.closure.at}）→ 逐位一致`);
  console.log('   防线 C 不变量（每个输入都要真的动到间隔、轴跟着自己）：');
  for (const v of D.invariants)
    console.log(`     L=${String(v.L).padStart(3)}  前排髋 ${String(v.frontHipZ).padStart(6)} / 二排髋 ${String(v.backHipZ).padStart(6)}` +
                `  轴 ${String(v.axisZ).padStart(6)}  间隔 ${String(v.sep).padStart(4)}  ${v.ok ? 'ok' : '不变量失败'}`);
  console.log(`② 现状（间隔 ${sep}）坐着转 180°：全程最小 ${out.atDesign.gap} mm @ ${out.atDesign.deg}°（${out.atDesign.pair}），门槛 ${face.knG}`);
  console.log(`   余量 ${R(out.atDesign.gap - face.knG)} mm —— 这就是「转身」的全部富余。`);
  /* 复核（2026-11-29）：只报一侧会把「一侧过不去」读成「转身过不去」。
     朝另一侧转是另一条路径，必须同框报出 —— 页面 C25 也已按两侧量。 */
  {
    const other = sweepFixedAxis(face.faceL, { sign: -1 });
    console.log(`   朝另一侧转（同轴反向）：全程最小 ${other.gap} mm @ ${other.deg}°（${other.pair}）` +
      ` —— 两侧差 ${R(other.gap - out.atDesign.gap)} mm。`);
    console.log('   两侧都要 ≥ 门槛才算这一次「能转」；只报一侧会让结论偏乐观或偏悲观。');
  }
  if (need) {
    console.log(`③ 干净转身：首个过线点 ${out.need.sep} mm 间隔（每人 ±${out.need.L}，全程最小 ${out.need.gap} ≥ ${face.knG}）`);
    console.log(`   最后一个过不去的点：${need.prev.sep} mm（全程最小 ${need.prev.gap} < ${face.knG}）`);
    console.log(`   → 真实边界落在 ${need.prev.sep}–${out.need.sep} 这一格里（1 mm 间隔网格），不是「434 已跌破」，也不是精确值。`);
    console.log(`   → 相对现布置 ${sep}：两侧合计只容许收窄 ${out.need.totalInward} mm；` +
                `对称布置时**每席向内 ${out.need.perSeatInward} mm**。`);
  } else console.log('③ 干净转身所需最小间隔：本范围内无解');
  for (const r of out.demandCurve)
    console.log(`   间隔 ${String(r.sep).padStart(3)}：转发全程最小 ${String(r.sweepGap).padStart(7)} @ ${String(r.deg).padStart(3)}°（${r.pair}）`);
  const near = out.demandCurve.filter(r => r.sep <= 450 && r.sep >= 390);
  if (near.length > 1) {
    const hi = near[0], lo2 = near[near.length - 1];
    console.log(`   斜率（${hi.sep}→${lo2.sep} 这一段，最贴近门槛）：每缩 10 mm，净距掉 ` +
                `${R((hi.sweepGap - lo2.sweepGap) / ((hi.sep - lo2.sep) / 10))} mm`);
  }
  console.log('④ 杠杆（唯一一个能建模的：转身时收脚）：');
  console.log(`   收脚 → 首个过线点间隔 ${out.levers.liftFeet ? `${out.levers.liftFeet.sep}（全程最小 ${out.levers.liftFeet.gap}）` : '无解'}`);
  console.log(`   脚跟着转 → 首个过线点间隔 ${out.need.sep}（全程最小 ${out.need.gap}）`);
  console.log(`   → 收脚换回 ${R(out.need.sep - out.levers.liftFeet.sep)} mm 横向空间。`);
  console.log(`⑤ 间隔是不是唯一变量（同为 ${splitGap} mm，不同分法）：${out.splitIsOnlyVariable ? '是，三种分法同解' : '不是，对称假设进了结论'}`);
  for (const s of out.splitCheck) console.log(`   ${s.how.padEnd(26)} 前排 ${String(s.zFront).padStart(6)} / 二排 ${String(s.zBack).padStart(5)}` +
                                              `  间隔 ${s.sep}：${String(s.gap).padStart(8)} @ ${s.deg}°（${s.pair}）`);
  console.log(`⑤b 页面允许每人离开座垫中线横移 ±${slipMax} mm（LANE_SLIP，读自页面字节）；转轴仍在座垫中线：` +
              (out.slip.maxSlipEach
                ? `每人偏 ${out.slip.maxSlipEach.lastPass.slip} mm 仍过（${out.slip.maxSlipEach.lastPass.gap}），偏 ${out.slip.maxSlipEach.firstFail.slip} mm 就跌破（${out.slip.maxSlipEach.firstFail.gap}）。`
                : `每人在 ±${slipMax} 范围内都仍过门槛。`));
  console.log(`   分清两条不同的量：`);
  console.log(`     · **座席收窄**（布置）：两侧合计 ${out.need.totalInward} mm，对称时每席 ${out.need.perSeatInward} mm。`);
  console.log(`     · **人在座垫上内滑**（自由度，座垫与转轴不动）：每人 ${out.slip.maxSlipEach?.lastPass.slip ?? 0} mm，两侧合计 ${2 * (out.slip.maxSlipEach?.lastPass.slip ?? 0)} mm。`);
  console.log(`   两者不同是因为轴的位置不同：收窄时轴随座垫一起动，内滑时轴不动、身体偏。`);
  for (const s of out.slip.curve)
    console.log(`     各内滑 ${String(s.slipEach).padStart(2)}（身体间隔 ${String(s.bodySep).padStart(3)}）：${String(s.gap).padStart(8)} @ ${s.deg}°（${s.pair}）`);
  console.log(`⑥ 负控 L=0（同中线）：转身 ${out.negativeControl.L0.gap} · 静态 ${out.negativeControl.L0.static}` +
              `（须为负，否则模型不会报坏消息）`);
}
process.exit(0);
