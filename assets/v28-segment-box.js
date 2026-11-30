// v28 概念路径几何。坐标和返回值均用毫米。
// 传入四个有限三元向量；盒的每轴 lo <= hi，允许零厚度。
// 供离线 HTML 内嵌：只需复制下列函数。胶囊净距由调用方减半径。
function segmentBoxDistance(a, b, lo, hi) {
  const cuts = [0, 1];
  const d = [0, 0, 0], near = [0, 0, 0], far = [0, 0, 0];
  const nearT = [0, 0, 0], farT = [0, 0, 0];
  let enter = 0, leave = 1;
  for (let i = 0; i < 3; i++) {
    d[i] = b[i] - a[i];
    if (d[i] === 0) {
      if (a[i] < lo[i] || a[i] > hi[i]) enter = Infinity;
      continue;
    }
    near[i] = d[i] > 0 ? lo[i] : hi[i];
    far[i] = d[i] > 0 ? hi[i] : lo[i];
    nearT[i] = (near[i] - a[i]) / d[i];
    farT[i] = (far[i] - a[i]) / d[i];
    enter = Math.max(enter, nearT[i]);
    leave = Math.min(leave, farT[i]);
    if (nearT[i] > 0 && nearT[i] < 1) cuts.push(nearT[i]);
    if (farT[i] > 0 && farT[i] < 1) cuts.push(farT[i]);
  }
  // 三轴的闭区间有公共点即相交（包括零宽区间的切触）。不放大盒子。
  if (enter <= leave) return 0;
  cuts.sort((x, y) => x - y);

  function offset(i, bound, t) {
    // 两端都用相对盒面的坐标，避免先加回大坐标再做消减。
    return t <= 0.5 ? (a[i] - bound) + t * d[i] : (b[i] - bound) - (1 - t) * d[i];
  }
  function gap(i, t) {
    return Math.max(0, -offset(i, lo[i], t), offset(i, hi[i], t));
  }
  const dist = t => Math.hypot(gap(0, t), gap(1, t), gap(2, t));
  let best = dist(0);
  for (let k = 1; k < cuts.length; k++) {
    const left = cuts[k - 1], right = cuts[k];
    if (left === right) continue;
    best = Math.min(best, dist(right));
    const mid = left + (right - left) / 2;
    let slope = 0, curvature = 0;
    // 事件之间每轴都固定为盒内或某一面的外侧；距离平方是个二次式。
    for (let i = 0; i < 3; i++) {
      if (d[i] === 0) continue;
      const bound = right <= nearT[i] ? near[i] : left >= farT[i] ? far[i] : null;
      if (bound === null) continue;
      slope += offset(i, bound, mid) * d[i];
      curvature += d[i] * d[i];
    }
    if (curvature === 0) continue;
    const t = mid - slope / curvature;
    if (t > left && t < right) best = Math.min(best, dist(t));
  }
  return best;
}

// 本文件不依赖 DOM、模块系统或第三方库。
// 自测：node segment-box-distance-v28.js --self-test
if (typeof process !== 'undefined' && process.argv?.includes('--self-test')) {
  const unitLo = [0, 0, 0], unitHi = [1, 1, 1];
  const tiny = 2 ** -35;
  const cases = [
    ['薄梁穿越（以 1/8 为步长采样会漏掉）', [0, 2.5, 0], [310, 2.5, 0], [97, 1, -1], [99, 4, 1], 0],
    ['掠过薄梁端外，轴距仍小于 1.5 mm 胶囊半径', [0, 5, 0], [310, 5, 0], [97, 1, -1], [99, 4, 1], 1],
    ['扫过棱线，最近点在段内且与两面等距', [-4, 0, 4], [0, -4, -4], [0, 0, -10], [2, 2, 10], Math.sqrt(8)],
    ['沿棱线平行扫过，净距为两轴间距的斜边', [-3, 4, 5], [4, 4, 5], unitLo, unitHi, 5],
    ['完全穿越（两端均在盒外）', [-2, 0.5, 0.5], [3, 0.5, 0.5], unitLo, unitHi, 0],
    ['非二进制分点仅擦过盒角', [-1, 1, 0], [2, -2, 0], unitLo, unitHi, 0],
    ['只在终点触到盒面', [-2, 0.5, 0.5], [0, 0.5, 0.5], unitLo, unitHi, 0],
    ['整段在盒内', [0.25, 0, 0.5], [0.75, 1, 0.5], unitLo, unitHi, 0],
    ['各轴分别入盒，但进出时段不重合', [0, 3, 0.5], [3, 0, 0.5], unitLo, unitHi, Math.SQRT1_2],
    ['轴向平移，最近点在盒面中部', [-3, 4, 0.5], [4, 4, 0.5], unitLo, unitHi, 3],
    ['轴向接近，最近点为端点', [3, 0.5, 0.5], [4, 0.5, 0.5], unitLo, unitHi, 2],
    ['极小但非零的毫米间距不等同切触', [-1, 1 + tiny, 0.5], [2, 1 + tiny, 0.5], unitLo, unitHi, tiny],
    ['退化为盒外一点，取三轴斜距', [4, 5, 13], [4, 5, 13], unitLo, unitHi, 13],
    ['退化为盒面上一点', [1, 0.5, 0.5], [1, 0.5, 0.5], unitLo, unitHi, 0],
    ['零厚盒被穿越', [-2, 0, 0], [4, 0, 0], [0, -2, -2], [0, 2, 2], 0],
    ['穿过零厚盒的平面，但不穿过盒', [-2, 5, 0], [4, 5, 0], [0, -2, -2], [0, 2, 2], 3],
    ['盒退化为点，投影在段内', [0, 0, 0], [4, 0, 0], [2, 3, 4], [2, 3, 4], 5],
  ];
  for (const [name, a, b, lo, hi, expected] of cases) {
    for (const [start, end] of [[a, b], [b, a]]) {
      const actual = segmentBoxDistance(start, end, lo, hi);
      const tolerance = expected === 0 ? 0 : 1e-12 * expected;
      if (!(Math.abs(actual - expected) <= tolerance)) {
        throw new Error(`${name}：期望 ${expected} mm，实际 ${actual} mm（${start} → ${end}）`);
      }
    }
    console.log(`通过：${name} = ${expected} mm（双向）`);
  }
  console.log(`共 ${cases.length} 例，正反两个方向全部通过。`);
}

// 同一函数供离线页面与 Node 几何探针使用。
globalThis.V28SegmentBoxDistance = segmentBoxDistance;
