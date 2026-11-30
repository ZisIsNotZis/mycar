// 无头渲染 + 几何测量：把蓝图 HTML 渲染成 PNG，并把 SVG 里每个图元的包围盒反算回"世界毫米"。
// 用法: node scripts/render.mjs <file.html> [outdir]；省略时新建仓内 .tmp/render-*
//
// 依赖不写死：Playwright / Chromium 由 ./lib/playwright.mjs 发现。
//   PLAYWRIGHT_MODULE=/abs/path/node_modules/playwright   CHROME=/abs/path/chrome
//   什么都不给则依次找本仓库 node_modules、Playwright 自带下载、常见缓存目录、PATH。
// 退出码：0 = 全部断言通过，1 = 判据/断言失败或页面报错，2 = 环境不可用（浏览器起不来）。
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChromium, runGuarded, EXIT } from './lib/browser.mjs';
import { renderEndpoints } from './render-endpoints.mjs';
import { renderBunkPath } from './render-bunk-path.mjs';
import { renderBunkEntry } from './render-bunk-entry.mjs';
import { renderFloorPath } from './render-floor-path.mjs';
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve(process.argv[2] || '蓝图-v21.html');
if (!fs.existsSync(file)) {
  console.error(`找不到文件：${file}\n用法: node scripts/render.mjs <file.html> [outdir]`);
  process.exit(EXIT.fail);
}
const outdir = process.argv[3] || (() => {
  const scratch = fileURLToPath(new URL('../.tmp/', import.meta.url));
  fs.mkdirSync(scratch, { recursive: true });
  return fs.mkdtempSync(path.join(scratch, 'render-'));
})();
fs.mkdirSync(outdir, { recursive: true });
if (!process.argv[3]) console.log('渲染产物：', outdir);

// v11：DOM 按钮选择器；v12：直接给 MY.set 的参数/状态补丁
const MODES = [
  ['default',       [],                            {}],
  ['rear-bed',      ['#m_rlay'],                   { P: { fold: 1, pAng: 0 } }],
  ['poptop',        ['#m_rlay', '#m_top'],         { P: { fold: 1, pAng: 0 }, M: { pop: 'stand' } }],
  ['front-rotated', ['#m_fbwd'],                   { M: { fbwd: true } }],
];

await runGuarded(async () => {
  const { browser: b, chrome } = await launchChromium();
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
    const errors = [];
    p.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
    // 离线：只允许 file:，任何出网请求直接掐断（也顺便证明页面不偷偷联网）。
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await p.goto(pathToFileURL(file).href);

    if (path.basename(file) === '上铺通路-v28.html') {
      await renderBunkPath(p, file, outdir, errors);
      return;
    }

    if (path.basename(file) === '上铺通路-v29.html') {
      await renderBunkEntry(p, file, outdir, errors);
      return;
    }

    if (path.basename(file) === '上铺通路-v30.html') {
      await renderFloorPath(p, file, outdir, errors);
      return;
    }

    const engine = await p.evaluate(() =>
      typeof window.MY?.derive === 'function' ? 'layers'
      : typeof window.MY?.set === 'function' ? 'params' : 'legacy');

    if (engine === 'layers') {
      // v18+ 的层链引擎：走普通入口（按钮），断言都写在 render-endpoints.mjs 里。
      await renderEndpoints(p, file, outdir, errors);
    } else {
      const isV12 = engine === 'params';
      const snaps = [];
      for (const [name, clicks, patch] of MODES) {
        if (isV12) { await p.evaluate(pt => window.MY.set(pt || {}), patch); await p.waitForTimeout(250); }
        else { for (const sel of clicks) await p.click(sel); await p.waitForTimeout(250); }
        await p.locator('.panel').first().screenshot({ path: path.join(outdir, name + '.png') });
        snaps.push(await p.evaluate((mode) => {
          if (window.MY) {                       // v12 剖面引擎
            const B = window.MY.build(window.MY.P, window.MY.M);
            return { mode, engine: 'v12', params: { ...window.MY.P }, flags: { ...window.MY.M },
              derived: Object.fromEntries(Object.entries(B.d).filter(([k, v]) => typeof v === 'number')),
              checks: window.MY.checks(window.MY.P, window.MY.M, B).map(c => ({ id: c.id, ok: c.ok, lv: c.lv, t: c.t })),
              elementCount: B.prims.length };
          }
          const has = typeof chain === 'function';
          if (!has) return { mode, error: 'no chain() and no window.MY' };
          const c = chain();
          const scale = Math.min(980 / P.L, 560 / (P.H + (M.top ? P.pr : 0)));
          const wx = sx => (sx - 70) / scale, wy = sy => (600 - sy) / scale;
          const elements = [];
          for (const e of document.getElementById('root').children) {
            let bb; try { bb = e.getBBox(); } catch { continue; }
            if (!bb.width && !bb.height) continue;
            elements.push({ tag: e.tagName, text: (e.textContent || '').slice(0, 20),
              worldX: [Math.round(wx(bb.x)), Math.round(wx(bb.x + bb.width))],
              worldY: [Math.round(wy(bb.y + bb.height)), Math.round(wy(bb.y))] });
          }
          return { mode, params: { ...P }, flags: { ...M }, world: c, elements };
        }, name));
        if (!isV12 && clicks.length) for (const sel of clicks) await p.click(sel);
      }
      fs.writeFileSync(path.join(outdir, 'measurements.json'), JSON.stringify(snaps, null, 1));
      console.log('rendered:', MODES.map(m => m[0]).join(', '));
      console.log('outdir  :', outdir);
    }

    console.log('browser :', chrome || '(Playwright 默认)');
    console.log('errors  :', errors.length ? errors.join('\n') : 'none');
    if (errors.length) process.exitCode = EXIT.fail;
  } finally {
    await b.close();
  }
});
