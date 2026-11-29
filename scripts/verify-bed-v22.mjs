// v22 判定：大床是端点，且它读的每一条硬判据都能因反例报红。
//
//   1) 普通入口走到大床：状态栏必须说「本路径端点：大床」，硬判据必须含 C3·躺姿
//   2) C3·躺姿 可达红：把顶棚（y3）压到躺姿头顶之下 → 必须红，并点名余量
//   3) C6（床面 ≥1750）可达红：把前脚空间加到界面允许的上限，床面被压短 → 必须红
//   4) **C24 不许是硬判据**：它没有独立判别力 —— 上半截 `env.hi > bed.x1` 而 `bed.x1 ≡ L`，
//      是 C16 的严格子集；下半截被「脚抵床头板」的种子钉住。**它从不先红**，不是从不红
//      （界面输入 `#n_x02`=1160 就能让它为 false，那时床面 1780、身体 1786.2）。
//      恒绿或永不先红的下界都不是判据（v19 的 C23）。它必须是信息项；改回硬判据这里退 1。
//   5) 已发布三端点（常规 / 升顶站立 / 对坐）逐位不变
//
// usage: node scripts/verify-bed-v22.mjs
// 退出码：0 = PASS；1 = 判据/产品失败；2 = 环境不可用
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launchChromium, runGuarded, isBrowserFatal, isNavTimeout } from './lib/browser.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const ROOT = path.resolve(import.meta.dirname, '..');
// 允许传入一个替身页面：负控测试要把页面弄坏，再要求本脚本 exit 1（见 scripts/neg-bed-v22.mjs）。
// 注意：本脚本退出码只表达「判据」，调用方必须分清 1（判据红/异常）与 2（环境不可用），
// 更不能把被信号杀死的子进程当成 1 —— 见 scripts/neg-runner-selftest.mjs。
const PAGE = process.argv[2] || '蓝图-v22.html';
const BASE = { file: '蓝图-v21.html' };

await runGuarded(async () => {
  const pagePath = path.isAbsolute(PAGE) ? PAGE : path.join(ROOT, PAGE);
  for (const f of [pagePath, path.join(ROOT, BASE.file)]) {
    assert.ok(fs.existsSync(f), `${f} 不存在。`);
  }

  const { browser: b } = await launchChromium();
  const retryable = e => isNavTimeout(e) || isBrowserFatal(e);

  async function open(file) {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    for (let i = 0; i < 3; i++) {
      try { await p.goto(pathToFileURL(path.isAbsolute(file) ? file : path.join(ROOT, file)).href, { waitUntil: 'load', timeout: 30000 }); break; }
      catch (e) { if (!retryable(e) || i === 2) throw e; await p.waitForTimeout(800 * (i + 1)); }
    }
    const wait = async () => { await p.waitForFunction(() => !ANIM.active, null, { timeout: 15000 }); await p.waitForTimeout(200); };
    const btn = n => p.getByRole('button', { name: n, exact: true });
    const read = () => p.evaluate(() => {
      const d = MY.derive(), R = v => Math.round(v * 100) / 100;
      const hard = MY.checks(d).filter(c => c.lv === 'hard');
      const all = MY.checks(d);
      return {
        status: document.querySelector('#review b').textContent.trim(),
        ids: hard.map(c => c.id), reds: hard.filter(c => !c.ok).map(c => c.id),
        hasInfo24: all.some(c => c.id === 'C24' && c.lv === 'info'),
        hasInfo13: all.some(c => c.id === 'I13' && c.lv === 'info'),
        bed: d.bedFit ? { headroom: R(d.bedFit.headroom), span: R(d.bedFit.env.span),
          footMargin: R(d.bedFit.footMargin), headMargin: R(d.bedFit.headMargin),
          jam: { what: d.bedFit.jam.what, mm: R(d.bedFit.jam.mm), slack: R(d.bedFit.jam.slack),
                 need: R(d.bedFit.jam.need) } } : null,
        people: d.people ? { gap: R(d.people.gap), pair: d.people.pair } : null,
        dolls: d.dolls.map(j => ({ who: j.who, hip: j.hip.map(R) })),
        bedLen: d.bed ? R(d.bed.len) : null,
      };
    });
    return { p, wait, btn, read, errs };
  }

  const fails = [];
  const check = (msg, fn) => { try { fn(); } catch (e) { fails.push(msg + '：' + e.message); } };

  // ---- 1) 普通入口：紧凑 4460 → 大床 ----
  const A = await open(PAGE);
  await A.p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await A.wait();
  await A.btn('大床').click(); await A.wait();
  const big = await A.read();
  check('大床必须是端点（状态栏）', () => assert.match(big.status, /本路径端点：大床/));
  check('大床硬判据含 C3·躺姿', () => {
    assert.ok(big.ids.includes('C3·躺姿'), '缺 C3·躺姿（硬判据：' + big.ids.join('、') + '）');
  });
  check('C24 不是硬判据（恒绿 → 只能是信息项）', () => {
    assert.ok(!big.ids.includes('C24'),
      'C24 又变回硬判据了。它没有独立判别力：上半截 ⊆ C16（bed.x1 ≡ L），下半截被种子钉住，' +
      '于是**从不先红**。注意它并非「不能红」—— #n_x02=1160 时床面 1780 < 身体 1786.2。' +
      '永不先红的判据不改变任何结论 —— 见 docs/design/结构决策.md D70。');
  });
  check('床长读数与头顶余量', () => {
    assert.equal(big.bedLen, 2770);
    // 躺姿落在软面（座垫/可翻件）上，收敛末位逐次有亚毫米差 —— 所以契约是 ±3 mm，
    // 不是字节相等。这个容差要小于门槛（50）一个量级，才不至于把红当成绿的抖动。
    assert.ok(Math.abs(big.bed.span - 1786) < 3, '身体包络应 ≈1786，实得 ' + big.bed.span);
    assert.ok(Math.abs(big.bed.headroom - 860) < 0.5, '头顶余量应 ≈860，实得 ' + big.bed.headroom);
  });
  check('大床无红', () => assert.deepEqual(big.reds, []));
  check('页面无脚本错误', () => assert.deepEqual(A.errs, []));

  // ---- 2) C3·躺姿 的可达红（走真实输入框） ----
  await A.p.locator('#n_y3').fill('1080'); await A.p.locator('#n_y3').press('Tab'); await A.wait();
  const lowRoof = await A.read();
  check('顶棚压到 1080 → C3·躺姿 必须红', () => {
    assert.ok(lowRoof.reds.includes('C3·躺姿'),
      'C3·躺姿 仍绿 —— 这条判据读不到顶棚。reds=' + lowRoof.reds.join('、'));
    assert.equal(lowRoof.bed.headroom, 40);
  });
  await A.p.locator('#n_y3').fill('1900'); await A.p.locator('#n_y3').press('Tab'); await A.wait();
  const restored = await A.read();
  check('顶棚调回 1900 → 恢复无红', () => assert.deepEqual(restored.reds, []));

  // ---- 3) C6 的可达红：前脚空间加长 → 床面前界后移 → 床面短于 1750 ----
  // 床面前界 = x10 + x11（层 B 的 upper + footF）。两个都拨到界面允许的上限，床面才短于 1750。
  await A.p.locator('#n_x10').fill('2000'); await A.p.locator('#n_x10').press('Tab'); await A.wait();
  await A.p.locator('#n_x11').fill('1200'); await A.p.locator('#n_x11').press('Tab'); await A.wait();
  const shortBed = await A.read();
  check('床面压到 1260 < 1750 → C6 必须红', () => {
    assert.ok(shortBed.bedLen < 1750, '床面应短于 1750，实得 ' + shortBed.bedLen);
    assert.ok(shortBed.reds.includes('C6'), 'C6 仍绿。reds=' + shortBed.reds.join('、'));
  });
  await A.p.close();

  // ---- 3b) 端点资格不许比判据活得久（复核 #4068 找到的洞） ----
  // 二排放平 + 升顶时页面建的是**站立**假人，bedFit 为 null，C3·躺姿/C11/C12 整组不存在。
  // 彼时状态栏却说「本路径端点：大床 · 侧剖几何检查通过」—— 端点名只看 fold，不看有没有判据。
  // 这条断言的作用：任何「端点名存在而它依赖的判据不在」的帧，都必须退 1。
  {
    const V = await open(PAGE);
    await V.p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await V.wait();
    await V.btn('大床').click(); await V.wait();
    const bedFrame = await V.read();
    await V.p.locator('#t_popUp').click(); await V.wait();
    const standFrame = await V.read();
    /* 只看**床专属**的两条：C3·躺姿 与 C11（脚端在床面内）。
       C12 不能算：站立帧里它仍在场，但内容是「吊绳定位假人，不适用躺姿判据」——
       一条宣布自己不适用的判据，不能当成「床正在被判」的证据。 */
    const lieChecks = ids => ids.filter(id => id === 'C3·躺姿' || id === 'C11');
    check('大床帧里躺姿判据必须在场（基准）', () => {
      assert.ok(lieChecks(bedFrame.ids).length >= 2, '大床帧缺躺姿判据：' + bedFrame.ids.join('、'));
    });
    check('二排放平 + 升顶：躺姿判据不在场，端点名也不许在', () => {
      assert.equal(lieChecks(standFrame.ids).length, 0,
        '这一帧竟然还有躺姿判据：' + lieChecks(standFrame.ids).join('、'));
      assert.ok(!/端点/.test(standFrame.status),
        '躺姿判据已不存在，状态栏却仍宣称端点：「' + standFrame.status + '」');
    });
    await V.p.close();
  }

  // ---- 4) 已发布三端点逐位不变 ----
  const grab = async (file, preset) => {
    const V = await open(file);
    await V.p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await V.wait();
    if (preset !== '常规') { await V.btn(preset).click(); await V.wait(); }
    const r = await V.read();
    await V.p.close();
    return r;
  };
  /* v24 有意给**对坐**加了一条 `C25·转身`（页面首次判一段运动）。
     所以「与 v21 集合完全相同」不再成立 —— 但不能因噎废食把这条断言删掉：
     换成两边都得查的「集合关系」：
       · 一条都不许少（丢了判据 = 端点靠少检查变绿）
       · 多出来的只允许是 C25·转身（多出别的 = 有人静默改了这个端点） */
  const ALLOWED_EXTRA = ['C25·转身'];
  for (const preset of ['常规', '升顶站立', '对坐']) {
    /* grab() 返回的是整个读取对象；集合要从 .ids 取，状态栏要从 .status 取 ——
       早先直接把对象当数组用，报 `before.filter is not a function`。 */
    const B = await grab(BASE.file, preset);
    const A = await grab(PAGE, preset);
    const before = B.ids, after = A.ids;
    check(`${preset} 的硬判据一条不少`, () =>
      assert.deepEqual(before.filter(x => !after.includes(x)), [], `${preset} 丢了判据`));
    check(`${preset} 多出来的判据仅限已声明的增量`, () =>
      assert.deepEqual(after.filter(x => !before.includes(x)).filter(x => !ALLOWED_EXTRA.includes(x)), [],
        `${preset} 多出了未声明的判据`));
    check(`${preset} 的关节逐位不变`, () => assert.deepEqual(A.dolls, B.dolls));
    check(`${preset} 的两人读数不变`, () => assert.deepEqual(A.people, B.people));
    /* 状态栏在 v24 变了：① 对坐多了转身读数；② 去掉了写死的端点数。
       所以不再逐字相等，改成比「端点名 + 结论」这两件本轮没有改进的事。 */
    const head = s => String(s || '').split(/车长/)[0].replace(/\s+/g, ' ').trim();
    check(`${preset} 状态栏仍宣告同一端点与同一结论`, () =>
      assert.equal(head(A.status), head(B.status), `实际：「${A.status}」 基线：「${B.status}」`));
    check(`${preset} 状态栏不再数端点`, () =>
      assert.ok(!/三个端点|两个端点/.test(A.status)));
  }

  await b.close();

  if (fails.length) {
    console.error('判定：FAIL（' + fails.length + ' 条）\n  - ' + fails.join('\n  - '));
    process.exit(1);
  }
  console.log('判定：PASS —— 大床是端点；C3·躺姿 与 C6 都能因反例报红；C24 仍是信息项；' +
    '已发布三端点逐位不变。');
});
