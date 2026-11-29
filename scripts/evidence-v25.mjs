// v25 证据：两层露营 —— 普通入口能走通的那条短路径，以及它的边界。
//
// 每一帧都走**普通入口**（布局按钮 + 预设按钮 + 数字框），不开后门、不直接改 P。
// 输出：
//   shots.json   每帧的状态栏、板下净高、最紧余量、红的是谁、页面字节 SHA-256
//   *.png        同一批帧的截图（full page），桌面 + 手机两种视口
//
// usage: node scripts/evidence-v25.mjs [页面=蓝图-v25.html] [输出目录=evidence/2026-11-29-4460/v25]
// 退出码：0 = 写完；1 = 页面报错或读数缺失；2 = 环境起不来
import path from 'node:path';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v25.html';
const OUT = path.resolve(ROOT, process.argv[3] || 'evidence/2026-11-29-4460/v25');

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
        await p.waitForTimeout(320); };
      const btn = n => p.getByRole('button', { name: n, exact: true });
      const read = () => p.evaluate(() => {
        const d = MY.derive(), R = v => Math.round(v * 100) / 100;
        const all = MY.checks(d), hard = all.filter(c => c.lv === 'hard');
        const c26 = all.find(c => c.id === 'C26·两层');
        const i6 = all.find(c => c.id === 'I6');
        return {
          title: document.title,
          status: document.querySelector('#review b')?.textContent.trim(),
          detail: document.querySelector('#review p')?.textContent,
          hard: hard.length, reds: hard.filter(c => !c.ok).map(c => c.id),
          c26: c26 ? { ok: c26.ok, t: c26.t } : null,
          i6: i6 ? i6.t : null,
          roster: MY.rosterOf(MY.P),
          deck: d.deckFit ? { under: R(d.deckFit.under), lowest: R(d.deckFit.lowest),
            clear: R(d.deckFit.under - MY.P.y2),
            rows: d.deckFit.rows.map(r => ({ who: r.who, top: R(r.top), clear: R(r.clear) })) } : null,
          guideMentionsDecks: /两层|上铺/.test(document.querySelector('.guide')?.textContent || ''),
          svgTexts: [...document.querySelectorAll('#sv text')].map(e => e.textContent).filter(t => /板下|板底|上铺/.test(t)),
          L: Math.round(d.L),
        };
      });
      const shot = async (id, note) => {
        const r = await read();
        const file = `${vp.name}-${id}.png`;
        await p.screenshot({ path: path.join(OUT, file), fullPage: true });
        shots.push({ viewport: vp.name, id, note, file, ...r, pageErrors: errs.slice(), external: net.slice() });
        return r;
      };
      const setNum = async (id, v) => {
        const el = p.locator('#' + id); await el.fill(String(v)); await el.press('Enter'); await wait();
      };

      await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();
      await btn('对坐').click(); await wait();
      await shot('01-facing', '紧凑 4460 · 对坐：没有升顶，就没有上铺板，判据表里也没有 C26');

      // 普通入口拼出「两层」：对坐 → 升顶
      await p.locator('#t_popUp').click(); await wait();
      await shot('02-two-decks', '对坐 + 升顶：上铺躺着 1 人、板下坐着 2 人；板下净高 1050，站不起来');

      await setNum('n_y3', 1840);
      await shot('03-red-clearance', 'y3=1840：板底 1800，头顶 1786（没被顶穿），只有 C26 红');

      await setNum('n_y3', 1740);
      await shot('04-red-through', 'y3=1740：头被推到板上面 270 mm，C3 仍绿 —— 这就是 C26 存在的理由');

      await setNum('n_y3', 1900);
      await btn('升顶站立').click(); await wait();
      await shot('05-standing', '升顶站立：板收起、上铺没人；I6 现在说「没有上铺板」而不是「净空 740」');
      await p.close();
    }
  } finally { await b.close(); }
  fs.writeFileSync(path.join(OUT, 'shots.json'),
    JSON.stringify({ page: PAGE, sha256, at: new Date().toISOString(), shots }, null, 1));
  console.log(`写好 ${OUT}`);
  for (const s of shots) {
    console.log(`${s.viewport}/${s.id}  ${s.status}`);
    console.log(`   名单 ${s.roster.join('/')} · 板下净高 ${s.deck ? s.deck.clear : '—'} · ` +
      `最紧余量 ${s.deck ? s.deck.lowest : '—'} · 红 ${s.reds.join(',') || '无'}`);
  }
  console.log('sha256', sha256);
});
