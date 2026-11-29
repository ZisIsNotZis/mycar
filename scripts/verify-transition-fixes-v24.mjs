//
// v24 门禁：复核 #4078 的两条「面板说 X、实际 Y」，在 v24 上必须为假。
//
//   必修一 中途改主意：常规 → 大床，120ms 内再点升顶。面板必须说**当前这一帧
//          到目的地**的差集（实测应为「上铺的乘客 就位」），不许停在上一句。
//          历史坏帧：「前排乘客、二排乘客 离开；躺在床上的乘客 就位」——三个名字全错。
//   必修二 布局切换：点「紧凑 4460」时车长在变，面板不许说「机构没变」。
//          历史坏帧：「切换中 · 机构没变（这一帧已经是目的地）」+ detail 以「。」开头。
//
// 只走普通入口（按钮）。退出码：0 = PASS；1 = 判据失败；2 = 环境不可用。
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PAGE = process.argv[2] || '蓝图-v24.html';

await runGuarded(async () => {
  assert.ok(fs.existsSync(path.resolve(ROOT, PAGE)), `${PAGE} 不存在`);
  const { browser: b } = await launchChromium();
  let fails = 0;
  const check = (n, fn) => {
    try { fn(); console.log(`  ✓ ${n}`); }
    catch (e) { fails++; console.error(`  ✗ ${n}\n      ${e.message}`); }
  };
  try {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await p.goto(pathToFileURL(path.resolve(ROOT, PAGE)).href, { waitUntil: 'load' });
    const wait = async () => { await p.waitForFunction(() => !ANIM.active, null, { timeout: 20000 });
      await p.waitForTimeout(240); };
    const btn = n => p.getByRole('button', { name: n, exact: true });
    const mid = () => p.evaluate(() => ({
      title: document.querySelector('#review b')?.textContent.trim(),
      detail: document.querySelector('#review p')?.textContent || '',
      to: MY.rosterOf(MY.ANIM.to), active: MY.ANIM.active,
    }));

    // ---------- 必修二：布局切换 ----------
    console.log('1) 点「紧凑 4460」：车长在变，面板必须说车长');
    await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click();
    await p.waitForTimeout(140);
    const lay = await mid();
    check('布局切换时面板说「车长 … → …」，不说「机构没变」', () => {
      assert.ok(!/机构没变/.test(lay.title || ''),
        '布局切换期间仍说机构没变：「' + lay.title + '」');
      assert.match(lay.title || '', /车长\s*\d+\s*→\s*\d+/,
        '没有说车长在变：「' + lay.title + '」');
    });
    check('detail 不以「。」开头', () =>
      assert.ok(!/^。/.test(lay.detail || ''), 'detail 以句号开头：' + lay.detail.slice(0, 40)));
    await wait();

    // ---------- 必修一：中途改主意 ----------
    console.log('2) 常规 → 大床，120ms 内再点升顶：面板必须对应当前帧 → 目的地');
    await btn('常规').click(); await wait();
    await btn('大床').click();
    await p.waitForTimeout(120);
    await btn('升顶').click();
    await p.waitForTimeout(120);
    const intr = await mid();
    check('中途改主意后面板仍在说「切换中」', () =>
      assert.ok(/^切换中/.test(intr.title || ''), '面板不是切换中：「' + intr.title + '」'));
    check('面板不再说前排/二排「离开」（目的地名单里他们还在）', () => {
      assert.ok(!/前排乘客\s*离开/.test(intr.title || ''), '仍说前排离开：「' + intr.title + '」');
      assert.ok(!/二排乘客\s*离开/.test(intr.title || ''), '仍说二排离开：「' + intr.title + '」');
    });
    check('面板不再说「躺在床上的乘客 就位」（目的地里没有床面）', () =>
      assert.ok(!/躺在床上的乘客/.test(intr.title || ''), '仍说床上有人：「' + intr.title + '」'));
    check('面板说「上铺的乘客 就位」（这才是真正的差集）', () =>
      assert.match(intr.title || '', /上铺的乘客\s*就位/));
    check('detail 里有「正在动」而不再以「。」开头', () => {
      assert.ok(/正在动/.test(intr.detail || ''), 'detail 没有「正在动」：' + intr.detail.slice(0, 60));
      assert.ok(!/^。/.test(intr.detail || ''), 'detail 以句号开头：' + intr.detail.slice(0, 40));
    });
    await wait();

    check('页面无 pageerror', () => assert.deepEqual(errs, []));
    await p.close();
  } finally { await b.close(); }

  if (fails > 0) { console.error(`判定：FAIL（${fails} 条）`); process.exit(1); }
  console.log('判定：PASS —— 中途改主意与布局切换时，途中面板都说的当前帧的真话。');
});
