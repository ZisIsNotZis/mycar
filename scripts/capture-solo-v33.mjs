// 从真实 v27 控件停稳后取一组数，供「一个人过夜」页面绘制。
// 页面不另算几何；门禁重跑本脚本并与已提交的数据逐项比较。
import fs from 'node:fs/promises';
import { launchChromium } from './lib/browser.mjs';

const root = new URL('../', import.meta.url);
const target = new URL('assets/v33-solo-data.js', root);
const write = process.argv.includes('--write');

// 门禁一次只开一个浏览器：可传入已启动的实例，省共享线程池。
export async function capture(existing) {
  const { browser } = existing ?? await launchChromium();
  let page = null;
  try {
    page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    // 默认 30 s 会把「机器忙」报成「控件不见了」；但无限等也会让门禁挂死。60 s 折中。
    await page.goto(new URL('蓝图-v27.html', root).href, { timeout: 60000 });
    const settle = { timeout: 60000 };
    const click = async name => {
      await page.getByRole('button', { name, exact: true }).click({ timeout: 120000 });
      await page.waitForFunction(() => globalThis.MY && !MY.ANIM.active, null, settle);
    };
    await click('紧凑 4460');
    const read = () => page.evaluate(() => {
      const { derive, caps3 } = MY, d = derive(), span = v => v ? [v.x0, v.x1] : null;
      const keep = ['前排靠背', '腿托', '可翻件', '前座垫', '二排座垫', '二排靠背', '顶横梁', '顶棚', '上铺板'];
      return {
        L: d.L, floor: d.floor, seat: d.seatF,
        // 当前这一帧真正压在头顶的棚面：升顶后用 y4，否则是 y3。pop 只是参数，不能当状态。
        top: MY.P.popUp > 0.5 ? d.pop : d.ceil, pop: d.pop, standClear: d.standClear,
        hull: d.shell.poly, opening: span(d.C.opening), frontWell: span(d.B.footF), rearWell: span(d.B.footR),
        bed: span(d.bed), leg: span(d.legRest),
        // 本帧真正存在的棚面段：升顶后开口内没有棚，顶棚只剩开口前后两段。
        roofSpans: d.solids.filter(s => s.nm === '顶棚' && s.poly).map(s => [Math.min(...s.poly.map(q => q[0])), Math.max(...s.poly.map(q => q[0]))]),
        fit: d.bedFit ? { x: [d.bedFit.env.lo, d.bedFit.env.hi], used: d.bedFit.used,
          headroom: d.bedFit.headroom, foot: d.bedFit.footMargin, tail: d.bedFit.headMargin,
          top: d.bedFit.ceiling } : null,
        solids: d.solids.filter(s => keep.includes(s.nm) && s.poly).map(s => ({ nm: s.nm, poly: s.poly })),
        pose: d.dolls.map(j => ({ who: j.who, caps: caps3(j), rope: j.rope ? { ax: j.rope.ax, ay: j.rope.ay, L: j.rope.L } : null })),
        standRef: d.standRef ? { ok: d.standRef.ok, open: d.standRef.open, support: d.standRef.support,
          headClear: d.standRef.headClear, hit: d.standRef.hit, demoFootClear: d.standRef.demoFootClear } : null,
      };
    });
    const states = {};
    for (const name of ['大床', '小床']) { await click(name); states[name] = await read(); }
    await click('小床');
    await page.locator('#t_popUp').click({ timeout: 120000 });
    await page.waitForFunction(() => globalThis.MY && !MY.ANIM.active, null, { timeout: 120000 });
    const raised = await read();
    const round = n => Math.round(n * 100) / 100;
    const clean = v => typeof v === 'number' ? round(v) : Array.isArray(v) ? v.map(clean)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v;
    return clean({ version: 'v33-2', ...states, raised, viewBox: { x0: 0, x1: 4460, y0: 160, y1: 1960 } });
  } finally {
    // 共用浏览器时也必须关掉 v27 那一页：它带着 PBD 仿真，留着会在下一张页的导航阶段把内存吃光。
    if (page) await page.close().catch(() => {});
    if (!existing) await browser.close();
  }
}

// 被 check 脚本 import 时不要自己跑一遍、更不要打印整张大表。
const asCli = process.argv[1] && process.argv[1].endsWith('capture-solo-v33.mjs') && !write;
if (write) {
  const data = await capture();
  await fs.writeFile(target, `// 由 scripts/capture-solo-v33.mjs --write 从 v27 停稳状态生成；不要手改。\nglobalThis.V33=${JSON.stringify(data)};\n`);
  console.log('已写入', target.pathname);
} else if (asCli) {
  console.log(JSON.stringify(await capture()));
}
