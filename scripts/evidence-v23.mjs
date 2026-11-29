#!/usr/bin/env node
/* 大床 v23 的证据：**切换途中**读者看到什么。
 *
 * 这一轮没有新判据，加的是「切换时能看懂什么」。所以证据必须是过程中那一帧：
 *   1) 常规 → 大床：途中那一帧的面板截图（谁离开 / 谁就位 / 哪些判据收起）
 *   2) 落定后的面板（端点名 + 「从……切换而来」）
 *   3) 大床 → 大床观影：同乘员的一帧（应说「姿势在变」，并点名可翻件 → 45°）
 *   4) C16 绿帧的文字（复核 #4072 r2 的必修项：曾打印「越出 -969 mm」）
 *
 * 用法：node scripts/evidence-v23.mjs [页面=蓝图-v23.html] [输出目录=evidence/2026-11-29-4460/v23]
 * 退出码：0 = 图与 shots.json 都写了；1 = 页面报错或读数缺失；2 = 环境起不来。
 */
import path from 'node:path';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v23.html';
const OUT = path.resolve(ROOT, process.argv[3] || 'evidence/2026-11-29-4460/v23');

await runGuarded(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { browser: b } = await launchChromium();
  const p = await b.newPage({ viewport: { width: 1600, height: 1150 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await p.goto(pathToFileURL(path.resolve(ROOT, PAGE)).href);

  const click = n => p.evaluate(x => {
    const bt = [...document.querySelectorAll('#modes button')].find(y => y.textContent === x);
    if (!bt) throw new Error('没有预设按钮：' + x);
    bt.click();
  }, n);
  const wait = async () => { await p.waitForFunction(() => !ANIM.active); await p.waitForTimeout(250); };
  const panel = () => p.evaluate(() => ({
    title: document.querySelector('#review b').textContent.trim(),
    detail: (document.querySelector('#review p')?.textContent || '').trim(),
  }));
  const shot = async name => { await p.locator('.panel').first().screenshot({ path: path.join(OUT, name) }); };

  await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();
  await click('常规'); await wait();

  const out = { file: path.basename(PAGE), viewport: { width: 1600, height: 1150 },
    sha256: createHash('sha256').update(fs.readFileSync(path.resolve(ROOT, PAGE))).digest('hex'), frames: {} };

  /* ① 途中那一帧。动画 760 ms；把它暂停在 t≈45% 再截图，否则截到的是已落定的画面。 */
  await click('大床');
  await p.waitForFunction(() => ANIM.active, null, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(220);
  out.frames.mid = await panel();
  await shot('mid-switch-regular-to-bed.png');
  await wait();
  out.frames.settledBed = await panel();
  await shot('settled-bed.png');

  /* ② 同乘员切换：大床 → 大床观影 */
  await click('大床观影');
  await p.waitForFunction(() => ANIM.active, null, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(220);
  out.frames.midSameCrew = await panel();
  await shot('mid-switch-bed-to-cinema.png');
  await wait();
  out.frames.settledCinema = await panel();

  /* ③ C16 绿帧的文字：必须先确认它是绿的，再确认文字里没有负的「越出」 */
  out.frames.c16 = await p.evaluate(() => {
    const el = document.querySelector('#chk [data-check="C16"]');
    const hard = MY.checks(MY.derive()).filter(c => c.lv === 'hard' && c.id === 'C16')[0];
    return { ok: hard.ok, cls: el.className, text: el.textContent };
  });
  out.frames.c16GreenHasNegative = /越出[^0-9\-]*-\d/.test(out.frames.c16.text) && out.frames.c16.ok;

  /* ④ 名单：切换前后各是谁（供读者与上面两帧对照） */
  out.roster = {
    常规: await p.evaluate(() => MY.rosterOf(MY.PRESETS.find(x => x[0] === '常规')[1])),
    大床: await p.evaluate(() => MY.rosterOf(MY.PRESETS.find(x => x[0] === '大床')[1])),
  };

  out.pageErrors = errs;
  fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(`写了 ${path.relative(ROOT, OUT)}/frames.json` +
    `（途中：「${out.frames.mid.title}」）；C16 ${out.frames.c16.ok ? '绿' : '红'}帧` +
    `${out.frames.c16GreenHasNegative ? ' 仍含负越出 ✗' : ' 无负越出 ✓'}`);
  if (out.frames.c16GreenHasNegative) { console.error('判定：FAIL —— C16 绿帧仍打印负的「越出」。'); process.exitCode = 1; }
  if (errs.length) { console.error('判定：FAIL —— 页面报错：' + errs.join('; ')); process.exitCode = 1; }
});
