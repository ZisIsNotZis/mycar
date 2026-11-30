//
// 让 v27 的**那一份脚本**在 node 里跑起来，不启动浏览器。
//
// 为什么值得单独一个模块：`蓝图-v27.html` 的布局/物理/判据全在那一个 <script> 里，
// 它本身不碰网络、不碰随机数、不读时钟（`Math.random` / `Date.now` 全页零处，已 grep），
// 顶层只在外面的几行做 DOM 绑定。于是「把同一段脚本放进 node:vm，再给一个哑 DOM」就能
// 拿到**页面自己算出来的** d.bedFit / 胶囊，而不是在门禁里另写一遍几何。
//
// 这正是本仓库反复付过代价的一条：两份数学必然对不上（见 scripts/analysis/bed.mjs 的头注）。
// 这里不重算任何东西 —— `derive()` 与 `caps3()` 都是页面导出的同一个函数。
//
// 代价与边界（写清楚，免得被当成「重跑整轮」）：
//   · 它只证明「页面脚本现在会算出这四个数」；不打开页面、不截图、不比较任何 DOM/图。
//   · 它同样证明不了布偶在浏览器里的表现（canvas/SVG、rAF、设备像素）。那些归 check-exit-v34。
//   · 用了哑 DOM：任何**依赖布局度量**的读数（getBoundingClientRect）在这里都是假的。
//     derive()/caps3() 不读那些，所以这一条不影响本模块；将来若有人让 derive() 读屏幕尺寸，
//     这里会立刻变成一个说谎的入口 —— 到时该红，不该悄悄绿。
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

/* 一个只记住「谁是谁」的假元素：够页面脚本在顶层把 UI 建完，不实现任何布局。 */
class StubEl {
  constructor(tag = 'div') {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.textContent = '';
    this.value = '';
    this.open = false;
    this.disabled = false;
    this._attrs = {};
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  replaceChildren() { this.children = []; }
  appendChild(c) { this.children.push(c); return c; }
  append(...c) { this.children.push(...c); }
  addEventListener() {}
  removeEventListener() {}
  setAttribute(k, v) { this._attrs[k] = String(v); }
  getAttribute(k) { return this._attrs[k] ?? null; }
  removeAttribute(k) { delete this._attrs[k]; }
  querySelector() { return new StubEl(); }
  querySelectorAll() { return []; }
  closest() { return new StubEl(); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600 }; }
  dispatchEvent() {}
  focus() {}
  setPointerCapture() {}
  get firstChild() { return this.children[0] ?? null; }
  get childNodes() { return this.children; }
}

/* 把 HTML 里的 <script> 取出并执行，返回页面自己挂出来的 window.MY。
   只取第一个不带 src 的内联脚本 —— v27 只有这一个。 */
export async function loadEngine(htmlPath) {
  const html = await fs.readFile(htmlPath, 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) { const e = new Error(`在 ${htmlPath} 里找不到内联 <script>`); e.code = 'NO_SCRIPT'; throw e; }

  const byId = new Map();
  const document = {
    activeElement: null,
    createElement: t => new StubEl(t),
    createElementNS: (_ns, t) => new StubEl(t),
    getElementById: id => { if (!byId.has(id)) byId.set(id, new StubEl(id)); return byId.get(id); },
    querySelector: () => new StubEl(),
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const window = { document };
  const ctx = vm.createContext({
    window, document,
    // 页面顶层只用到 console 的报错与日志；matchMedia/rAF/performance 只在动画里，
    // 而下面我们从不调用 animateTo，所以这几个是实现给「万一顶层碰到」的兜底。
    console,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    performance: { now: () => 0 },
  });
  try {
    vm.runInContext(m[1], ctx, { filename: `${htmlPath}#script` });
  } catch (err) {
    /* 语法错或顶层抛异常 = 页面根本没跑起来，不是「页面与数据不一致」。
       带上行号，免得读者只看到一句 Unexpected end of input、以为这是判据红。 */
    const at = /\((\S+):(\d+):\d+\)/.exec(String(err.stack || ''));
    const e = new Error(`${path.basename(htmlPath)} 的脚本没能执行${at ? `（第 ${at[2]} 行附近）` : ''}：${err.message}`);
    e.code = 'NO_RUN';
    throw e;
  }
  const MY = window.MY;
  if (!MY) { const e = new Error('页面脚本跑完了，但没挂上 window.MY'); e.code = 'NO_MY'; throw e; }
  return MY;
}

/* 把「夜里出口」这一片挂靠的那一帧拨出来：先套「紧凑」布局，再点「小床」预设。
   这两步与 scripts/capture-exit-v34.mjs 里的两次点击必须是同一对，否则比的不是同一帧。
   注意顺序：布局只动参数、预设只动机构状态，两者不重叠 —— 但顺序仍写死，防止将来改了
   LAYOUTS 里某一项的语义后悄悄换成另一帧。 */
export function gotoExitFrame(MY) {
  const compact = MY.LAYOUTS.find(([name]) => name === '紧凑');
  const smallBed = MY.PRESETS.find(([name]) => name === '小床');
  if (!compact) throw new Error('v27 的 LAYOUTS 里没有「紧凑」这一项');
  if (!smallBed) throw new Error('v27 的 PRESETS 里没有「小床」这一项');
  Object.assign(MY.P, compact[1]);
  Object.assign(MY.P, smallBed[1]);
  MY.SIM.sig = null;                 // 让 buildSim 重建布偶，而不是复用上一帧的落定
  return MY.derive();
}

/* 与 scripts/capture-exit-v34.mjs 的 clean() 同一个约定：数值一律圆到小数点后两位。
   浏览器门禁用 deepEqual 比的就是这组圆过的数，所以这里也圆 —— 否则会拿全精度浮点
   去和两位小数比，永远不等。 */
export const round2 = n => Math.round(n * 100) / 100;
export const clean = v => typeof v === 'number' ? round2(v)
  : Array.isArray(v) ? v.map(clean)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]))
  : v;
