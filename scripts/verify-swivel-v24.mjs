//
// v24 判定：坐姿转身（C25）作为一个**会改方案**的判据，而不是又一条恒绿装饰。
//
//   1) 紧凑 4460 · 对坐：C25·转身 是硬判据、绿，读数 63 mm —— 必须与离线
//      scripts/analysis/swivel.mjs 的 63 一致（两条独立实现互相校验）。
//   2) 可达红，且走**真实输入**：x13（后脚坑）410→380（界面 min=200）→ C25 红；
//      同一帧 C3·人人 仍绿（321 mm）→ 证明它量的是转身途中，不是静态距离。
//      状态栏必须点名 C25·转身（旧版这一帧说「本布局（4460）未纳入」—— 车长没变，那是假话）。
//   3) 独立判别力：经验实验布局（4350）· 对坐 —— 除 C25 外**其余硬判据全绿**、C25 红。
//      这一条是「它值得存在」的核心证据：没有它，这一帧会被当成通过。
//   4) 不误伤：非对坐帧不许出现 C25；已发布端点（常规/升顶站立/大床/大床观影/小床/小床观影）不许因它报红。
//   5) 已发布端点逐位不变：对坐的硬判据集合 = v21 基线 + C25·转身（只许多这一条）。
//   6) 状态栏不许再写死端点数（「三个端点」是没被门禁覆盖的第二份真值）。
//
// usage: node scripts/verify-swivel-v24.mjs [页面=蓝图-v24.html]
// 退出码：0 = PASS；1 = 判据/产品失败；2 = 环境不可用
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchChromium, runGuarded, isBrowserFatal, isNavTimeout } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v24.html';
const BASE = { file: '蓝图-v21.html' };

await runGuarded(async () => {
  const pagePath = path.isAbsolute(PAGE) ? PAGE : path.join(ROOT, PAGE);
  assert.ok(fs.existsSync(pagePath), `${pagePath} 不存在。`);
  assert.ok(fs.existsSync(path.join(ROOT, BASE.file)), `基线 ${BASE.file} 不存在。`);

  const { browser: b } = await launchChromium();
  const retryable = e => isNavTimeout(e) || isBrowserFatal(e);
  let fails = 0;
  const check = (name, fn) => {
    try { fn(); console.log(`  ✓ ${name}`); }
    catch (e) { fails++; console.error(`  ✗ ${name}\n      ${e.message}`); }
  };

  async function open(file) {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    for (let i = 0; i < 3; i++) {
      try { await p.goto(pathToFileURL(path.isAbsolute(file) ? file : path.join(ROOT, file)).href, { waitUntil: 'load', timeout: 30000 }); break; }
      catch (e) { if (!retryable(e) || i === 2) throw e; await p.waitForTimeout(800 * (i + 1)); }
    }
    const wait = async () => { await p.waitForFunction(() => !ANIM.active, null, { timeout: 15000 }); await p.waitForTimeout(220); };
    const btn = n => p.getByRole('button', { name: n, exact: true });
    const layout = t => p.locator('#lays button').filter({ hasText: t }).click();
    const read = () => p.evaluate(() => {
      const d = MY.derive(), R = v => Math.round(v * 100) / 100;
      const all = MY.checks(d), hard = all.filter(c => c.lv === 'hard');
      const c25 = all.find(c => c.id === 'C25·转身');
      return {
        status: document.querySelector('#review b').textContent.trim(),
        detail: document.querySelector('#review p').textContent,
        ids: hard.map(c => c.id),
        reds: hard.filter(c => !c.ok).map(c => c.id),
        c25: c25 ? { lv: c25.lv, ok: c25.ok, t: c25.t } : null,
        /* 页面报的加宽量，用**页面自己的** spreadAt 复核（不是门禁另算）。 */
        widen: d.swivel ? {
          need: d.swivel.widenNeed === null ? null : R(d.swivel.widenNeed),
          seatW: R(d.swivel.seatW), seatClear: R(d.swivel.seatClear),
          atNeed: d.swivel.widenNeed === null ? null : R(d.swivel.spreadAt(d.swivel.widenNeed)),
          justUnder: d.swivel.widenNeed === null ? null : R(d.swivel.spreadAt(d.swivel.widenNeed - 1.5)),
          knG: R(d.swivel.need),
        } : null,
        swivel: d.swivel ? { min: R(d.swivel.min), pair: d.swivel.pair, deg: d.swivel.deg,
          still: R(d.swivel.still), need: R(d.swivel.need), ok: d.swivel.ok,
          inner: R(d.swivel.inner), innerPair: d.swivel.innerPair, innerDeg: d.swivel.innerDeg,
          innerSide: d.swivel.innerSide,
          outer: R(d.swivel.outer), outerPair: d.swivel.outerPair, outerDeg: d.swivel.outerDeg,
          judged: R(d.swivel.judged), outerOnly: d.swivel.outerOnly, judgeWhich: d.swivel.judgeWhich,
          hitInner: d.swivel.hitInner, hitOuter: d.swivel.hitOuter,
          seatClear: R(d.swivel.seatClear), gapShort: R(d.swivel.gapShort) } : null,
        peopleGap: d.people ? R(d.people.gap) : null,
        L: Math.round(d.L),
      };
    });
    return { p, wait, btn, layout, read, errs };
  }

  const setNum = async (V, key, v) => {
    const el = V.p.locator('#n_' + key);
    await el.fill(String(v)); await el.press('Tab'); await V.wait();
  };

  // ---------- 1) 端点：C25 存在、绿、且与离线分析一致 ----------
  console.log('1) 紧凑 4460 · 对坐');
  const V = await open(PAGE);
  await V.layout('紧凑 4460'); await V.wait();
  await V.btn('对坐').click(); await V.wait();
  const base = await V.read();
  check('C25·转身 是硬判据（不是信息项）', () =>
    assert.ok(base.c25 && base.c25.lv === 'hard', 'C25 缺失或被降级：' + JSON.stringify(base.c25)));
  /* 判据缺失时不能下去读 c25.ok —— 那会抛异常，脚本退 2（环境错），
     看起来像「环境不可用」而不是「判据丢了」。负控 drop 实测就退过 2。 */
  check('C25 在验收端点上绿', () => {
    assert.ok(base.c25, 'C25 不在判据列表里');
    assert.ok(base.c25.ok, '端点被新判据弄红了：' + base.c25.t);
  });
  check('C25 读数 63 mm（与 swivel.mjs 同一份轴/胶囊/门槛）', () =>
    assert.equal(base.swivel.min, 63, '读数与离线分析不一致：' + JSON.stringify(base.swivel)));
  check('端点状态栏仍是「本路径端点：对坐」', () =>
    assert.match(base.status, /^本路径端点：对坐/));
  check('状态栏不再写死端点数（「三个端点」是第二份真值）', () =>
    assert.ok(!/三个端点|两个端点/.test(base.status + base.detail), '状态栏仍在数端点'));

  // ---------- 2) 可达红：真实输入 x13 ----------
  console.log('2) 真实输入 x13=380（界面可达；偏离验收布局仅 30 mm）');
  await setNum(V, 'x13', 380);
  const red = await V.read();
  check('C25 红', () => {
    assert.ok(red.c25, 'C25 不在判据列表里（判据被删了？）');
    assert.ok(!red.c25.ok, 'x13=380 没能让转身红');
  });
  check('同一帧 C3·人人 仍绿（说明量的是转身途中，不是静态距离）', () =>
    assert.ok(red.peopleGap >= 50, 'C3·人人 也红了，这一帧就证明不了转身的独立性：' + red.peopleGap));
  check('状态栏点名 C25·转身', () =>
    assert.match(red.status, /C25·转身/, '状态栏没有点名。实际：「' + red.status + '」'));
  check('状态栏不再说「本布局（4460）未纳入」这种自相矛盾的话', () =>
    assert.ok(!/本布局（4460）未纳入/.test(red.status), '车长没变却说本布局未纳入：' + red.status));
  check('判据文字自己说出「停着坐够、卡的是转身」', () => {
    assert.ok(red.c25, 'C25 不在判据列表里');
    assert.match(red.c25.t, /停着坐是够的|转身的那一步/);
  });
  /* 复核（2026-11-29）指出的真缺陷：只量一侧就把「一侧过不去」说成了「转身过不去」。
     同一轴朝另一侧转，4350 上量到 300 mm 而不是 7.13。这条断言盯着「两个方向都在」。 */
  check('C25 同时报了朝内与朝外两侧的读数', () => {
    assert.ok(red.swivel, '没有转身读数');
    assert.ok(red.swivel.inner !== null && red.swivel.outer !== null,
      '只报了一侧：' + JSON.stringify(red.swivel));
    assert.ok(red.swivel.inner < red.swivel.outer,
      `应把较小的一侧标为「朝内」：inner=${red.swivel.inner} outer=${red.swivel.outer}`);
  });
  check('判据文字同时点名两侧（不许只说「转身过不去」）', () => {
    assert.ok(red.c25, 'C25 不在判据列表里');
    assert.match(red.c25.t, /朝舱内/);
    assert.match(red.c25.t, /朝外/);
    assert.match(red.c25.t, /两侧都要/);
  });
  /* 说方向要用读者能懂的话：「朝舱内那一侧」。「+侧 / −侧」对读者没有意义 ——
     那是内部符号，写进界面就是让人猜。 */
  check('红的时候说清是哪一侧、先蹭到哪一对', () => {
    assert.ok(red.c25, 'C25 不在判据列表里');
    /* 两种语序都可以：「朝舱内那侧过不去」或「过不去的是朝舱内那一侧」。
       要求的是**同一句里同时出现「过不去」与「朝舱内」**，而不是固定句式。 */
    assert.match(red.c25.t, /(朝舱内[^。]*过不去)|(过不去[^。]*朝舱内)/);
    assert.ok(red.c25.t.includes(red.swivel.innerPair), '没点名部位：' + red.c25.t);
    assert.ok(!/[+\-]侧过不去/.test(red.c25.t), '界面在说内部符号：' + red.c25.t);
  });
  /* 界面是纯文本，不是 Markdown。实测撞过：判据文字里漏了 `**朝舱内**`，
     读者会看到两个星号。 */
  check('界面文字里没有 Markdown 星号', () => {
    assert.ok(red.c25, 'C25 不在判据列表里');
    assert.ok(!/\*\*/.test(red.c25.t), '判据文字里有 ** ：' + red.c25.t);
    assert.ok(!/\*\*/.test(red.detail), '状态栏里有 ** ：' + red.detail);
  });
  /* 复核（2026-11-29）实测的错：页面把「缺口 42.87」当作「要改多少」，
     而真实要 48.33；只加 43 时全程最小 45.18，仍不过。
     现在页面报的是实测二分值，门禁必须验证它真的够 —— 同时验证小一点就不够，
     否则这个数可能只是「很大但没道理」。 */
  check('报的加宽量真的够（用页面自己的 spreadAt 复核）', () => {
    assert.ok(red.widen, '没有加宽读数');
    if (red.widen.need === null) return;              // 不可行的情况另有断言
    assert.ok(red.widen.atNeed >= red.widen.knG,
      `页面说加宽 ${red.widen.need} 就够，实测只有 ${red.widen.atNeed}（门槛 ${red.widen.knG}）`);
  });
  check('报的加宽量是**紧**的（少 1.5 mm 就不够）', () => {
    assert.ok(red.widen && red.widen.need !== null, '没有加宽读数');
    assert.ok(red.widen.justUnder < red.widen.knG,
      `加宽小 1.5 mm 竟然还够（${red.widen.justUnder}），说明报的量偏大、不是边界`);
  });

  check('可让量按**座宽 450** 算（不是座垫纵向长）', () => {
    assert.ok(red.widen, '没有加宽读数');
    assert.equal(red.widen.seatW, 450, `seatW 应为 450，实际 ${red.widen.seatW}`);
    /* 轴距 450 − 座宽 450 = 0：两把椅子正好贴边，没有可让的间隙。 */
    assert.equal(red.widen.seatClear, 0, `4350 上可让应为 0，实际 ${red.widen.seatClear}`);
  });
  /* 「要再好多少」与「有多少可让」两个数必须自洽：可让 ≥ 要的，就说改得动；
     否则说单靠缩座垫不够。早先无此检查时，50 ≥ 43 却说成了做不到。 */
  /* 自洽性现在要拿**实测加宽量**比，不是拿缺口比（那就是原来那个错）。 */
  check('「改得动 / 改不动」的结论与两个数一致', () => {
    assert.ok(red.c25 && red.widen, 'C25 或加宽读数缺失');
    if (red.widen.need === null) { assert.match(red.c25.t, /不成立/); return; }
    const canFix = red.widen.seatClear >= red.widen.need;
    if (canFix) assert.match(red.c25.t, /就能过/,
      `seatClear ${red.widen.seatClear} ≥ need ${red.widen.need}，却说做不到`);
    else assert.match(red.c25.t, /不够/,
      `seatClear ${red.widen.seatClear} < need ${red.widen.need}，却说做到了`);
  });
  await setNum(V, 'x13', 410);

  // ---------- 3) 独立判别力 ----------
  console.log('3) 实验布局 4350 · 对坐：其余全绿、只有 C25 红');
  await V.p.locator('#lays button').nth(2).click(); await V.wait();
  const ind = await V.read();
  check('除 C25 外没有别的红（否则它只是顺带红）', () =>
    assert.deepEqual(ind.reds, ['C25·转身'], '红的是：' + JSON.stringify(ind.reds)));
  check('4350 帧的 C25 确实在场', () => assert.ok(ind.c25 && ind.swivel, 'C25 或读数缺失'));
  check('C25 读数 7.13 mm（朝内那侧）', () => assert.equal(ind.swivel.min, 7.13,
    '读数变了：' + JSON.stringify(ind.swivel)));
  /* 复核最关键的一条：4350 上另一侧是 300 mm，不是同一个小数。
     若哪一天两侧读数变相等，就说明旋转模型退化成「只转一个方向」。 */
  check('4350 朝外那侧是 300.26 mm（与朝内 7.13 不同）', () =>
    assert.equal(ind.swivel.outer, 300.26, '朝外读数变了：' + JSON.stringify(ind.swivel)));
  check('4350 两侧不对称（朝内远小于朝外）', () =>
    assert.ok(ind.swivel.inner < ind.swivel.outer / 10,
      `两侧不应接近：${ind.swivel.inner} vs ${ind.swivel.outer}`));
  /* 复核（2026-11-29）的原话：只加 43 mm 实测 45.18（仍不过），加到 50 才 51.47。
     所以页面的加宽量必须落在 48–50 这条带里，而不是等于缺口 42.87。 */
  check('4350 的加宽量落在 48–50 mm（不是缺口 42.87）', () => {
    assert.ok(ind.widen && ind.widen.need !== null, '没有加宽读数');
    assert.ok(ind.widen.need >= 48 && ind.widen.need <= 50,
      `实测应落在 48–50：${JSON.stringify(ind.widen)}`);
  });
  check('4350 报的加宽量确实够、且少 1.5 mm 就不够', () => {
    assert.ok(ind.widen, '没有加宽读数');
    assert.ok(ind.widen.atNeed >= ind.widen.knG,
      `加宽 ${ind.widen.need} 实测只有 ${ind.widen.atNeed}（门槛 ${ind.widen.knG}）`);
    assert.ok(ind.widen.justUnder < ind.widen.knG,
      `少 1.5 mm 还够（${ind.widen.justUnder}），报的量偏大`);
  });
  /* 车内件检查不许误报自己的椅子（人 + 自已那把椅子一起转）。
     实测没排除时，两个方向都在 111° 报「小腿×前排靠背」。 */
  check('车内件检查不把自己那把椅子算成撞件', () => {
    const bad = s => s.hitInner && /前座垫|前排靠背/.test(s.hitInner.first || '')
                    || s.hitOuter && /前座垫|前排靠背/.test(s.hitOuter.first || '');
    for (const [who, s] of [['紧凑4460 对坐', base], ['4350 对坐', ind]])
      assert.ok(!bad(s), `${who} 把自己那把椅子报成了撞件：` + JSON.stringify([s.hitInner, s.hitOuter]));
  });
  /* 图上不许对任意参数帧固定宣称「已查实心件」——监督者指出过这一点。
     要么现算本帧结果，要么明说只覆盖取样。 */
  check('图上不写“本轮已查实心件”这种对任意帧都成立的断言', () => {
    const src = fs.readFileSync(path.resolve(ROOT, PAGE), 'utf8');
    assert.ok(!/本轮已查实心件（hitsAny）/.test(src),
      '页面里仍有对任意参数帧都宣称“已查实心件”的字样');
  });
  check('4350 可让量为 0（两把 450 的椅子正好贴边）', () => {
    assert.ok(ind.widen, '没有加宽读数');
    assert.equal(ind.widen.seatW, 450);
    assert.equal(ind.widen.seatClear, 0);
  });
  /* 转身方向开关必须**改变结论**，否则就是装饰。
     监督者（2026-11-29）指出：同一帧按朝外看是过的，按两侧都要过就是红 —— 这个区别要保留。
     我先前把它误判成“无判别力”，因为我只把「朝内」当可选项，而朝内本就是较差侧。 */
  console.log('3b) 转向开关：同一帧 4350，默认红 / 已选定朝外绿');
  check('默认口径下 4350 是红（两侧较差）', () =>
    assert.equal(ind.c25 && ind.c25.ok, false, '默认应红'));
  {
    const btn = V.p.getByRole('button', { name: /转身方向|两侧都要能转|已选定朝外/ }).first();
    const has = await btn.count();
    check('界面上有「转身方向」开关', () => assert.ok(has > 0, '找不到转身方向按钮'));
    if (has) {
      await btn.click(); await V.wait();
      const sw = await V.read();
      check('切到「已选定朝外」后 4350 变绿', () =>
        assert.equal(sw.c25 && sw.c25.ok, true,
          '切到朝外仍红 —— 那一侧实测 300 mm，应当过：' + JSON.stringify(sw.swivel)));
      check('切到朝外后判定值 = 朝外那侧（不是较差值）', () => {
        const R = v => Math.round(v * 100) / 100;
        assert.equal(R(sw.swivel.judged), R(sw.swivel.outer),
          `判定值 ${sw.swivel.judged} 应等于朝外 ${sw.swivel.outer}`);
      });
      check('切到朝外后状态栏不再报 C25 红', () =>
        assert.ok(!/C25/.test(sw.status), '状态栏仍点名 C25：' + sw.status));
      /* 切回默认，不影响后续断言 */
      await btn.click(); await V.wait();
    }
  }

  // ---------- 4) 不误伤 ----------
  console.log('4) 其余端点不被 C25 弄红');
  await V.layout('紧凑 4460'); await V.wait();
  for (const name of ['常规', '升顶站立', '大床', '大床观影', '小床', '小床观影']) {
    await V.btn(name).click(); await V.wait();
    const s = await V.read();
    if (s.swivel) {
      check(`${name}：C25 适用且绿`, () => assert.ok(s.swivel.ok, `${name} 被 C25 弄红：` + s.swivel.min));
    } else {
      check(`${name}：C25 不适用（不是坐姿对坐）`, () => assert.equal(s.c25, null));
    }
    check(`${name}：没有因 C25 报红`, () =>
      assert.ok(!s.reds.includes('C25·转身'), `${name} 红：` + JSON.stringify(s.reds)));
  }

  // ---------- 5) 已发布端点逐位不变 ----------
  console.log('5) 已发布端点：硬判据集合只许多 C25·转身');
  const grabIds = async (file, preset) => {
    const W = await open(file);
    await W.layout('紧凑 4460'); await W.wait();
    if (preset !== '常规') { await W.btn(preset).click(); await W.wait(); }
    const r = await W.read();
    await W.p.close();
    return r.ids;
  };
  /* 比较基线是 v21 —— 它**没有床**。所以大床不能拿 v21 当基线比「多了什么」：
     C3·躺姿 是 v22 加的，跟本轮的 C25 无关，但会比出「多了 C3·躺姿」这个噪声。
     大床只断言两件跟本轮有关的事：旧判据一条不少，且没有多出 C25（它不是坐姿对坐）。 */
  for (const preset of ['常规', '升顶站立']) {
    const before = await grabIds(BASE.file, preset);
    const after = await grabIds(PAGE, preset);
    check(`${preset}：没有多出旧版没有的判据`, () =>
      assert.deepEqual(after.filter(x => !before.includes(x)), [], `${preset} 多了判据`));
    check(`${preset}：旧判据一条不少`, () =>
      assert.deepEqual(before.filter(x => !after.includes(x)), [], `${preset} 丢了判据`));
  }
  {
    const before = await grabIds(BASE.file, '大床');
    const after = await grabIds(PAGE, '大床');
    check('大床：旧判据一条不少', () =>
      assert.deepEqual(before.filter(x => !after.includes(x)), [], '大床 丢了判据'));
    check('大床：没有多出 C25·转身（它不是坐姿对坐）', () =>
      assert.ok(!after.includes('C25·转身'), 'C25 出现在大床帧'));
    check('大床：躺姿判据仍在（v22 的端点依据没被本轮弄丢）', () =>
      assert.ok(after.includes('C3·躺姿'), 'C3·躺姿 不见了'));
  }
  {
    const before = await grabIds(BASE.file, '对坐');
    const after = await grabIds(PAGE, '对坐');
    check('对坐：唯一增量是 C25·转身', () =>
      assert.deepEqual(after.filter(x => !before.includes(x)), ['C25·转身'],
        '增量不是恰好 C25：' + JSON.stringify(after.filter(x => !before.includes(x)))));
    check('对坐：旧判据一条不少', () =>
      assert.deepEqual(before.filter(x => !after.includes(x)), []));
  }

  await V.p.close();
  await b.close();

  /* fails 是**计数**，不是数组。早先写成 `if (fails.length)` —— 那是 undefined，永远为假，
     于是屏幕上有 ✗ 却报 PASS（本轮实测撞到过）。计数器只能跟数字比。 */
  if (fails > 0) {
    console.error(`判定：FAIL（${fails} 条）`);
    process.exit(1);
  }
  console.log('判定：PASS —— C25·转身 是硬判据、端点绿 63 mm、真实输入可达红（x13=380）、' +
    '在 4350 布局上独立指出问题、不误伤其余端点，且与 swivel.mjs 逐位一致。');
});
