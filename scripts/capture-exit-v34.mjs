// 从 v27 停稳状态导出「夜里出口」这一片要用的**全部 v27 真值**。
//
// 为什么单独一个脚本：v34 的新东西是两条横向包络（侧向、尾向），它们用到的每一条
// 实测线都必须能回到 v27 的同一个 derive()，而不是在这一页里手抄。门禁会重跑本脚本
// 并与已提交数据逐项比较；改页面不能改数据。
//
// 刻意**不导出**的东西：侧门/尾门的开口宽、门槛高、铰链与开启扫掠。v27 里没有它们
// （尾门只是 x=L 的一条车壳边），页面上所有门尺寸都是标着「假设」的输入。
import fs from 'node:fs/promises';
import { launchChromium } from './lib/browser.mjs';

const root = new URL('../', import.meta.url);
const target = new URL('assets/v34-exit-data.js', root);
const write = process.argv.includes('--write');

const round = n => Math.round(n * 100) / 100;
const clean = v => typeof v === 'number' ? round(v) : Array.isArray(v) ? v.map(clean)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v;

export async function capture(existing) {
  const { browser } = existing ?? await launchChromium();
  let page = null;
  try {
    page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await page.goto(new URL('蓝图-v27.html', root).href, { timeout: 60000 });
    const settle = { timeout: 60000 };
    const click = async name => {
      await page.getByRole('button', { name, exact: true }).click({ timeout: 120000 });
      await page.waitForFunction(() => globalThis.MY && !MY.ANIM.active, null, settle);
    };
    // 小床：单人停好车、前排仍朝前的那一帧 —— 这一片所有结论都挂在它上面。
    await click('紧凑 4460');
    await click('小床');
    const state = await page.evaluate(() => {
      const { derive, caps3, AN, SEAT, P } = MY, d = derive();
      const span = v => v ? [v.x0, v.x1] : null;
      const box = nm => {
        const s = d.solids.find(x => x.nm === nm && x.poly);
        if (!s) return null;
        const xs = s.poly.map(q => q[0]), ys = s.poly.map(q => q[1]);
        return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
      };
      const lying = d.dolls.find(j => j.who === '床面') ?? d.dolls.find(j => j.who !== '前排');
      const front = d.dolls.find(j => j.who === '前排');
      return {
        L: d.L, W: P.W, y0: P.y0, floor: d.floor, seat: d.seatF, ceil: d.ceil, pop: d.pop, bckT: P.bckT,
        // 刻意不导出 seatW / FACE_LAT：那是「两人各坐一座」的布置量，这一片只问一个人
        // 夜里怎么出去，把它带进来会让读者以为这里在算两座之间的过道。
        hull: d.shell.poly, truncTop: d.A.trunk.x0, shellTop: d.shell && d.shell.roof0,
        frontWell: span(d.B.footF), rearWell: span(d.B.footR),
        seatF: span(d.B.seatF), seatR: span(d.B.seatR), bed: span(d.bed), leg: span(d.legRest),
        backZone: span(d.backZone), deck: span(d.deck),
        solids: ['靠背前排', '前排靠背', '腿托', '可翻件', '二排靠背', '尾仓低段', '尾仓高段', '前座垫', '二排座垫']
          .map(nm => { const b = box(nm); return b && { nm, ...b }; }).filter(Boolean),
        deckT: SEAT.deckT,
        // 床面那一帧躺姿（这一片唯一的身体真值）：踝/膝/髋/头心的 x、y 与胶囊半径。
        lying: lying ? { who: lying.who, caps: caps3(lying) } : null,
        front: front ? { who: front.who, caps: caps3(front) } : null,
        bedFit: d.bedFit ? { x: [d.bedFit.env.lo, d.bedFit.env.hi], used: d.bedFit.used,
          foot: d.bedFit.footMargin, tail: d.bedFit.headMargin } : null,
        // 人体分段尺寸（只作页面上的「人体来自 v27」脚注，不参与门尺寸）。
        an: { ...AN },
      };
    });
    return clean({ version: 'v34-1', frame: '紧凑 4460 · 小床', ...state });
  } finally {
    if (page) await page.close().catch(() => {});
    if (!existing) await browser.close();
  }
}

const asCli = process.argv[1] && process.argv[1].endsWith('capture-exit-v34.mjs') && !write;
if (write) {
  const data = await capture();
  await fs.writeFile(target, `// 由 scripts/capture-exit-v34.mjs --write 从 v27「紧凑 4460 · 小床」导出；不要手改。\nglobalThis.V34=${JSON.stringify(data)};\n`);
  console.log('已写入', target.pathname);
} else if (asCli) {
  console.log(JSON.stringify(await capture(), null, 1));
}
