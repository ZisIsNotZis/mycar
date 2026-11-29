//
// v24 证据 #4090：把件压成 0 长的输入 —— 它有自己状态、可恢复。
//
// 每一帧都走**普通入口**（布局按钮 + 预设按钮 + 输入框 #n_<key>），不开后门。
// 输出：
//   shots.json   每帧的状态栏、detail、红的是谁、页面字节 SHA-256、pageerror
//   *.png        同一批帧的截图（full page）：桌面看文案，手机看它是否被挤没
//
// usage: node scripts/evidence-degenerate-v24.mjs [页面=蓝图-v24.html] [输出目录=evidence/2026-11-29-4460/v24]
import path from 'node:path';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v24.html';
const OUT = path.resolve(ROOT, process.argv[3] || 'evidence/2026-11-29-4460/v24');

await runGuarded(async () => {
  const pagePath = path.join(ROOT, PAGE);
  const sha256 = createHash('sha256').update(fs.readFileSync(pagePath)).digest('hex');
  fs.mkdirSync(OUT, { recursive: true });
  const { browser: b } = await launchChromium();
  const shots = [];
  try {
    for (const vp of [{ name: 'desktop', width: 1600, height: 1150, deviceScaleFactor: 2 },
                      { name: 'phone', width: 390, height: 844, deviceScaleFactor: 2 }]) {
      const p = await b.newPage({ viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.deviceScaleFactor });
      const errs = []; p.on('pageerror', e => errs.push(String(e.message).split('\n')[0]));
      await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
      await p.goto(pathToFileURL(pagePath).href, { waitUntil: 'load' });
      const wait = async () => { await p.waitForFunction(() => !ANIM.active, null, { timeout: 20000 });
        await p.waitForTimeout(300); };
      const btn = n => p.getByRole('button', { name: n, exact: true });
      const type = async (k, v) => { const i = p.locator('#n_' + k);
        await i.fill(String(v)); await i.blur(); await p.waitForTimeout(340); };
      const read = () => p.evaluate(() => ({
        status: document.querySelector('#review b')?.textContent.trim(),
        detail: document.querySelector('#review p')?.textContent,
        reds: [...document.querySelectorAll('#chk > .bad')].map(e => e.textContent),
        greens: document.querySelectorAll('#chk > .ok').length,
        degenerate: MY.derive().degenerateSolids,
        x10: MY.P.x10, x15: MY.P.x15, bmR: MY.P.bmR,
      }));
      const shot = async (id, note) => {
        const r = await read();
        const file = `${vp.name}-degenerate-${id}.png`;
        await p.screenshot({ path: path.join(OUT, file), fullPage: true });
        shots.push({ viewport: vp.name, id, note, file, ...r, pageErrors: errs.slice() });
        return r;
      };

      await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();
      await btn('大床').click(); await wait();
      await shot('00-baseline', '紧凑 4460 · 大床：基线端点通过');
      await type('x10', 0);
      await shot('01-x10-zero', 'x10=0：有件长成 0（前备箱高段），不再说端点通过');
      await type('x10', 1240);
      await shot('02-recovered', '改回 1240：恢复端点通过');
      await type('x15', 0); await type('bmR', 890);
      await shot('03-quiet-red-free', 'x15=0 + bmR=890：没有一条红判据，但仍不是通过');
      await type('bmR', 1150); await type('x15', 500);
      await p.close();
    }
  } finally { await b.close(); }
  fs.writeFileSync(path.join(OUT, 'degenerate.json'),
    JSON.stringify({ page: PAGE, sha256, at: new Date().toISOString(), shots }, null, 1));
  console.log(`写好 ${OUT}/degenerate.json`);
  for (const s of shots) {
    console.log(`${s.viewport}/${s.id}  ${s.status}`);
    console.log(`   压没的件 ${s.degenerate.join(',') || '无'} · 红 ${s.reds.length} · 绿 ${s.greens}` +
      `${s.pageErrors.length ? ' · pageerror ' + s.pageErrors.join('|') : ''}`);
  }
  console.log('sha256', sha256);
});
