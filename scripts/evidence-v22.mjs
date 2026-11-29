#!/usr/bin/env node
/* 大床 v22 的证据图：三个端点态 + 两张负控对照，全部走**普通入口的按钮与输入框**。
 *
 * 为什么它必须随仓库交付：证据图是「页面改之前长这样」的唯一凭据。页面字节一变，
 * 图就过期；而如果重新生成图的脚本只活在某个临时目录里，读者就只能猜。
 * 这个脚本原本在 .scratch/ 里 —— 独立复核指出「公开复跑不该依赖只在工作机上有的东西」，
 * 所以搬进来，与 export-pose.mjs 并列。
 *
 * 用法：node scripts/evidence-v22.mjs [页面=蓝图-v22.html] [输出目录=evidence/2026-11-29-4460/v22]
 * 退出码：0 = 图与 shots.json 都写了；1 = 页面报错或读数缺失；2 = 环境起不来。
 */
import path from 'node:path';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v22.html';
const OUT = path.resolve(ROOT, process.argv[3] || 'evidence/2026-11-29-4460/v22');

await runGuarded(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { browser: b } = await launchChromium();
  const p = await b.newPage({ viewport: { width: 1600, height: 1150 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.goto(pathToFileURL(path.resolve(ROOT, PAGE)).href);

  const btn = n => p.getByRole('button', { name: n, exact: true });
  const wait = async () => { await p.waitForFunction(() => !ANIM.active); await p.waitForTimeout(250); };
  const status = () => p.evaluate(() => document.querySelector('#review b').textContent.trim());
  const reds = () => p.evaluate(() => MY.checks(MY.derive()).filter(c => c.lv === 'hard' && !c.ok).map(c => c.id));

  await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click();
  await wait();

  const states = {};
  for (const name of ['大床', '大床观影', '小床']) {
    await btn(name).click(); await wait();
    await p.locator('#sv').screenshot({ path: path.join(OUT, `draw-${name}.png`) });
    await p.locator('.panel').first().screenshot({ path: path.join(OUT, `page-${name}.png`) });
    states[name] = await status();
    await btn('常规').click(); await wait();
  }

  /* 负控一：顶棚压到 1080（低于躯干顶 + 门槛） → C3·躺姿 红 */
  await btn('大床').click(); await wait();
  await p.locator('#n_y3').fill('1080'); await p.locator('#n_y3').press('Tab'); await wait();
  await p.locator('#sv').screenshot({ path: path.join(OUT, 'negative-roof-low.png') });
  const negRoof = { status: await status(), reds: await reds() };
  await p.locator('#n_y3').fill('1900'); await p.locator('#n_y3').press('Tab'); await wait();

  /* 负控二：床面压到 1260（x10/x11 拨到界面上限） → C6 红 */
  await p.locator('#n_x10').fill('2000'); await p.locator('#n_x10').press('Tab'); await wait();
  await p.locator('#n_x11').fill('1200'); await p.locator('#n_x11').press('Tab'); await wait();
  await p.locator('#sv').screenshot({ path: path.join(OUT, 'negative-short-bed.png') });
  const negShort = { status: await status(), reds: await reds(),
    bedLen: Math.round(await p.evaluate(() => MY.derive().bed.len)) };

  /* shots.json 里记下页面指纹：图与页面字节绑定，否则「证据」只是几张旧图。 */
  const sha256 = createHash('sha256').update(fs.readFileSync(path.resolve(ROOT, PAGE))).digest('hex');
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify({
    file: PAGE, sha256, viewport: { width: 1600, height: 1150 }, deviceScaleFactor: 2,
    states, negativeRoofLow: negRoof, negativeShortBed: negShort, errs,
  }, null, 1) + '\n');

  await b.close();
  console.log(JSON.stringify({ sha256: sha256.slice(0, 12), states, negRoof, negShort, errs }, null, 1));
  if (errs.length) process.exit(1);
});
