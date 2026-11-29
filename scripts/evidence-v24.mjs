// v24 证据：坐姿转身（C25）—— 端点绿、真实输入可达红、独立判别力。
//
// 每一帧都走**普通入口**（布局按钮 + 预设按钮 + 输入框 #n_<key>），不开后门。
// 输出：
//   shots.json   每帧的状态栏、读数、红的是谁、页面字节 SHA-256
//   *.png        同一批帧的截图（full page）
//
// usage: node scripts/evidence-v24.mjs [页面=蓝图-v24.html] [输出目录=evidence/2026-11-29-4460/v24]
// 退出码：0 = 写完；1 = 页面报错或读数缺失；2 = 环境起不来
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
      const errs = []; p.on('pageerror', e => errs.push(e.message));
      const net = []; p.on('request', r => { if (!r.url().startsWith('file:')) net.push(r.url()); });
      await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
      await p.goto(pathToFileURL(pagePath).href, { waitUntil: 'load' });
      const wait = async () => { await p.waitForFunction(() => !ANIM.active, null, { timeout: 20000 });
        await p.waitForTimeout(300); };
      const btn = n => p.getByRole('button', { name: n, exact: true });
      const read = () => p.evaluate(() => {
        const d = MY.derive(), R = v => Math.round(v * 100) / 100;
        const all = MY.checks(d), hard = all.filter(c => c.lv === 'hard');
        const c25 = all.find(c => c.id === 'C25·转身');
        return {
          title: document.title,
          h1: document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim(),
          status: document.querySelector('#review b')?.textContent.trim(),
          detail: document.querySelector('#review p')?.textContent,
          hard: hard.length, reds: hard.filter(c => !c.ok).map(c => c.id),
          c25: c25 ? { ok: c25.ok, t: c25.t } : null,
          swivel: d.swivel ? { min: R(d.swivel.min), pair: d.swivel.pair, deg: d.swivel.deg,
            still: R(d.swivel.still), need: R(d.swivel.need) } : null,
          peopleGap: d.people ? R(d.people.gap) : null,
          L: Math.round(d.L),
          /* 普通读者第一屏能看到什么：标题、引导里有没有“大床” */
          guideMentionsBed: /大床/.test(document.querySelector('.guide')?.textContent || ''),
          presets: [...document.querySelectorAll('[data-preset]')].map(e => e.textContent),
        };
      });
      const shot = async (id, note) => {
        const r = await read();
        const file = `${vp.name}-${id}.png`;
        await p.screenshot({ path: path.join(OUT, file), fullPage: true });
        shots.push({ viewport: vp.name, id, note, file, ...r, pageErrors: errs.slice(), external: net.slice() });
        return r;
      };

      await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();
      await btn('对坐').click(); await wait();
      await shot('01-endpoint', '紧凑 4460 · 对坐：C25 绿 63 mm');
      const x13 = p.locator('#n_x13');
      await x13.fill('380'); await x13.press('Tab'); await wait();
      await shot('02-turn-red', 'x13=380：静态仍绿 321，转身红');
      await x13.fill('410'); await x13.press('Tab'); await wait();
      await p.locator('#lays button').nth(2).click(); await wait();
      await shot('03-independent', '实验 4350 · 对坐：只剩 C25 红');
      if (vp.name === 'desktop') {
        await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();
        await btn('大床').click(); await wait();
        await shot('04-bed', '大床：v24 头部标题与引导已对齐');
      }
      await p.close();
    }
  } finally { await b.close(); }
  fs.writeFileSync(path.join(OUT, 'shots.json'),
    JSON.stringify({ page: PAGE, sha256, at: new Date().toISOString(), shots }, null, 1));
  console.log(`写好 ${OUT}`);
  for (const s of shots) {
    console.log(`${s.viewport}/${s.id}  ${s.status}`);
    console.log(`   C25 ${s.c25 ? (s.c25.ok ? '绿' : '红') + ' ' + s.swivel.min + 'mm' : '不适用'}` +
      ` · 静态 ${s.peopleGap ?? '—'} · 红 ${s.reds.join(',') || '无'}`);
  }
  console.log('sha256', sha256);
});
