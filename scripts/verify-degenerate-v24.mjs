//
// v24 门禁：#4090 —— 界面允许的数字输入把一件东西压成 0 长时，这一帧必须有自己的状态。
//
// 冻结交付 78d1d8e 上的真实缺陷（复核实测，本门禁逐条钉住）：
//   紧凑 4460 · 大床，用数字框把 x10 改成允许的 0 →
//     · 参数变 0、浏览器抛 `Cannot read properties of null (reading '0')`；
//     · 屏幕顶部仍显示上一帧的「本路径端点：大床 · 侧剖几何检查通过」。
//   根因不是「x10 特殊」：x10=0 让「前备箱高段」变成零宽矩形，零宽矩形在 inflate 里
//   逐边除以边长 0 得到 NaN 角点，pushOutPoint 再把它变成 null 位移交给物理。
//   x15=0（尾仓高段）是同一个洞，所以这里两个都验，并且扫一遍整个参数域。
//
// 要证明的事（每条都能被负控推翻）：
//   1) 真实输入框把 x10 改成 0：无 pageerror，屏幕不再说「本路径端点」，点名被压没的件。
//   2) 改回合法值：恢复到端点通过状态（可恢复，不是把页面弄死）。
//   3) x15=0 同样有自己的状态。
//   4) **判别力**：x15=0 且把 bmR 调到 890 —— 17 条硬判据全绿、没有一条红；
//      若只靠「有没有红判据」说话，这一帧会被当成通过。新状态必须自己拦住它。
//   5) 整类：每个参数分别推到 min/max，都不许抛异常，也都不许被说成端点通过。
//   6) 零面积的件一个也不进碰撞内核（面积 0 → 不 inflate，不留 NaN 角点）。
//
// 退出码：0 = PASS；1 = 判据失败；2 = 环境不可用。
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v24.html';

await runGuarded(async () => {
  assert.ok(fs.existsSync(path.resolve(ROOT, PAGE)), `${PAGE} 不存在`);
  const { browser: b } = await launchChromium();
  let fails = 0;
  const check = (n, fn) => {
    try { fn(); console.log(`  ✓ ${n}`); }
    catch (e) { fails++; console.error(`  ✗ ${n}\n      ${e.message.split('\n').join('\n      ')}`); }
  };
  const title = p => p.evaluate(() => document.querySelector('#review b')?.textContent.trim() || '');
  const panel = p => p.evaluate(() => ({
    title: document.querySelector('#review b')?.textContent.trim() || '',
    detail: document.querySelector('#review p')?.textContent || '',
    reds: [...document.querySelectorAll('#chk > .bad')].map(e => e.textContent),
    greens: document.querySelectorAll('#chk > .ok').length,
    rows: document.querySelectorAll('#chk > *').length,
  }));
  try {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    const errs = [];
    p.on('pageerror', e => errs.push(String(e.message).split('\n')[0]));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await p.goto(pathToFileURL(path.resolve(ROOT, PAGE)).href, { waitUntil: 'load' });
    const wait = async () => { await p.waitForFunction(() => !ANIM.active, null, { timeout: 20000 });
      await p.waitForTimeout(240); };
    /* 走真实数字框：fill + blur 触发 change（与复核的复现路径一致）。 */
    const type = async (key, v) => {
      const i = p.locator('#n_' + key);
      await i.fill(String(v)); await i.blur(); await p.waitForTimeout(360);
    };

    console.log('1) 真实入口：紧凑 4460 → 大床');
    await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();
    await p.getByRole('button', { name: '大床', exact: true }).click(); await wait();
    const base = await panel(p);
    check('基线是端点通过（否则后面的对照没有意义）', () =>
      assert.match(base.title, /^本路径端点：大床/));

    console.log('2) x10 → 0（界面允许）');
    await type('x10', 0);
    const z10 = await panel(p);
    check('没有 pageerror（冻结版在这里抛 null 位移）', () =>
      assert.deepEqual(errs, [], '页面报错：' + errs.join(' | ')));
    {
      const x10 = await p.evaluate(() => MY.P.x10);
      check('参数确实变成了 0（不是输入被悄悄忽略）', () => assert.equal(x10, 0));
    }
    check('屏幕不再说「本路径端点」', () =>
      assert.ok(!/^本路径端点/.test(z10.title), '仍是端点通过：「' + z10.title + '」'));
    check('标题点名被压成 0 的件（前备箱高段）', () =>
      assert.match(z10.title, /前备箱高段/));
    check('标题说清这一帧不能当通过', () =>
      assert.match(z10.title, /不能当通过/));
    check('detail 说明这些件不参与碰撞/侵占/躺姿', () => {
      assert.match(z10.detail, /长度为 0/);
      assert.match(z10.detail, /不参与碰撞/);
    });
    check('判据列表仍在（不是整块被清空）', () =>
      assert.ok(z10.rows >= 20, '判据行数只有 ' + z10.rows));
    check('C17 在红的时候点名「长得为 0 的件不存在」', () => {
      const c17 = z10.reds.find(t => /C17/.test(t));
      assert.ok(c17, 'C17 没有红：' + JSON.stringify(z10.reds));
      assert.match(c17, /长为 0|长度 0|长得为 0/);
    });

    console.log('3) 改回 1240：必须回到端点通过');
    await type('x10', 1240);
    const back = await panel(p);
    check('恢复后是「本路径端点：大床」', () => assert.match(back.title, /^本路径端点：大床/));
    check('恢复后没有残留红条', () => assert.deepEqual(back.reds, []));
    check('恢复过程中也没有新的 pageerror', () => assert.deepEqual(errs, []));

    console.log('4) x15 → 0：同一个洞，另一个件');
    await type('x15', 0);
    const z15 = await panel(p);
    check('x15=0 也点名「尾仓高段」', () => assert.match(z15.title, /尾仓高段/));
    check('x15=0 不说端点通过', () => assert.ok(!/^本路径端点/.test(z15.title), z15.title));

    console.log('5) 判别力：x15=0 + bmR=890，全部硬判据都绿');
    await type('bmR', 890);
    const quiet = await panel(p);
    check('这一帧确实没有红判据（若只靠红条说话就会漏）', () =>
      assert.deepEqual(quiet.reds, [], JSON.stringify(quiet.reds)));
    check('这一帧仍有绿判据在跑（不是判据整体消失）', () =>
      assert.ok(quiet.greens >= 10, '绿判据只有 ' + quiet.greens));
    check('**它仍然不是端点通过**（新状态自己拦住它）', () =>
      assert.ok(!/^本路径端点/.test(quiet.title), '被当成了端点：「' + quiet.title + '」'));
    check('它说的是「有件长成 0」而不是某条判据红', () => {
      assert.match(quiet.title, /有件长成 0/);
      assert.match(quiet.title, /尾仓高段/);
    });
    await type('bmR', 1150); await type('x15', 500);
    {
      const t = await title(p);
      check('清理后既不是端点也不是红', () => assert.match(t, /几何已改/));
    }

    console.log('6) 整类：每个参数推到 min / max 都不许抛、不许被说成通过');
    const sweep = await p.evaluate(() => {
      const base = { ...MY.P };
      const threw = [], wronglyPass = [];
      const keys = Object.keys(MY.DEF);
      for (const key of keys) {
        for (const v of [MY.DEF[key].min, MY.DEF[key].max]) {
          if (v === base[key]) continue;
          MY.P[key] = v;
          try {
            MY.render();                 // 与输入框的 upd() 同一条路：derive → draw → report
          } catch (e) {
            threw.push({ key, v, err: String(e.message).split('\n')[0] });
            continue;
          }
          const said = document.querySelector('#review b')?.textContent.trim() || '';
          if (/^本路径端点/.test(said)) wronglyPass.push({ key, v, said });
        }
        MY.P[key] = base[key];
      }
      /* 不许 `MY.P = base` —— 页面把 P 作为值导出，重新绑定只会换掉探针手里的变量，
         页面里的 P 仍是那一堆极值。必须逐键写回，再断言写回真的生效了。 */
      Object.assign(MY.P, base); MY.render();
      const restored = Object.keys(base).every(k => MY.P[k] === base[k]);
      return { keys: keys.length, threw, wronglyPass, restored };
    });
    check(`扫了 ${sweep.keys} 个参数的 min/max：一个也不抛`, () =>
      assert.deepEqual(sweep.threw, [], '抛了：' + JSON.stringify(sweep.threw)));
    check('没有一个极端值被说成「本路径端点」', () =>
      assert.deepEqual(sweep.wronglyPass, [], '被当成端点：' + JSON.stringify(sweep.wronglyPass)));
    check('扫描期间没有 pageerror', () => assert.deepEqual(errs, [], errs.join(' | ')));
    /* 防“空转”：若写回没生效，后面的对照分支会拿着错的 P 读出“对”的结论。 */
    check('扫完后参数确实逐键写回了（探针没有空转）', () =>
      assert.equal(sweep.restored, true, '参数没写回去：后面的对照都不可信'));

    console.log('7) 零面积的件一个也不进碰撞内核');
    const kernel = await p.evaluate(() => {
      const save = { ...MY.P };
      const out = [];
      for (const [key, v] of [['x10', 0], ['x15', 0], ['x10', 1240], ['x15', 500]]) {
        /* 上一轮第 6 段把每个参数都推过一遍，这里必须**先把这对键复位**再改一个，
           否则读到的是「x10=0 且 x15=0」（两个洞同时存在，但它们各自仍应被点名）。 */
        MY.P.x10 = 1240; MY.P.x15 = 500;
        MY.P[key] = v;
        const d = MY.derive();
        const zero = d.solids.filter(s => Math.abs(MY.polyArea2(s.poly)) <= 1e-6).map(s => s.nm);
        const nan = [];
        for (const s of d.solids) for (const r of [5, 40, 65, 115]) {
          const q = MY.inflate(s.poly, r);
          if (!q.every(pt => Number.isFinite(pt[0]) && Number.isFinite(pt[1]))) nan.push(s.nm + '@' + r);
        }
        out.push({ key, v, zero, nan, deg: d.degenerateSolids });
      }
      Object.assign(MY.P, save); MY.render();
      /* 返回普通对象：数组多挂的自定义属性在结构化克隆里会丢，read 回来是 undefined，#
         而 undefined 不等于 true 时就会被当成“探针空转”——上一版就踩了这个。（
      */
      return { rows: out, restored: Object.keys(save).every(k => MY.P[k] === save[k]) };
    });
    check('碰撞内核里没有零面积的多边形', () =>
      assert.deepEqual(kernel.rows.filter(k => k.zero.length), [],
        JSON.stringify(kernel.rows.filter(k => k.zero.length))));
    check('没有实心体 inflate 出非有限角点', () =>
      assert.deepEqual(kernel.rows.filter(k => k.nan.length), [],
        JSON.stringify(kernel.rows.filter(k => k.nan.length))));
    check('第 7 段的写回也生效了（否则读到的是上一段的残留）', () =>
      assert.equal(kernel.restored, true));
    check('x10=0 时「前备箱高段」被如实登记为不存在', () => {
      const r = kernel.rows.find(k => k.key === 'x10' && k.v === 0);
      assert.ok(r.deg.includes('前备箱高段'), JSON.stringify(r.deg));
    });
    check('x15=0 时「尾仓高段」被如实登记为不存在', () => {
      const r = kernel.rows.find(k => k.key === 'x15' && k.v === 0);
      assert.ok(r.deg.includes('尾仓高段'), JSON.stringify(r.deg));
    });
    /* 前两条断言的是「退化帧必须登记」；这一条反过来断言「合法帧一件也不许少」——
       否则把什么都登记成不存在，前两条也照样绿（那就是恒绿判据）。 */
    check('合法帧里没有件被登记成不存在（不是“总是少一件”）', () => {
      const legal = kernel.rows.filter(k => (k.key === 'x10' ? k.v === 1240 : k.v === 500));
      assert.equal(legal.length, 2, '合法帧样本缺失：' + JSON.stringify(kernel.rows));
      assert.deepEqual(legal.filter(k => k.deg.length), [], JSON.stringify(legal));
    });

    check('全流程结束时页面无 pageerror', () => assert.deepEqual(errs, []));
    await p.close();
  } finally { await b.close(); }

  if (fails > 0) { console.error(`判定：FAIL（${fails} 条）`); process.exit(1); }
  console.log('判定：PASS —— 把件压成 0 长的输入有自己的失败状态、可恢复，' +
    '整类参数极值都不抛也不冒充端点，零面积件一个也不进碰撞内核。');
});
