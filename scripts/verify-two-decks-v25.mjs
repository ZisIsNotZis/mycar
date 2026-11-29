// v25 判定：两层露营（上铺躺人 + 板下还坐着人）必须能被量、被说、被弄红。
//
// 这一片回答的是监督者用手机提出的问题：「升顶站立已经没有上铺板和上铺的人，
// 窗格仍写『上铺面…净空 740』—— 我会把它读成还能同时睡和站」。
//
// 断言分四组，每组证明一件不同的事：
//   A 真实入口   —— 从普通入口点进去，状态栏说出「板下净高多少、能坐不能站、头顶剩多少」
//   B 判据读实体 —— C26 的板底等于 solids 里那块板的下表面（不是 P.y3−40 这种第二份数学）
//   C 可达红     —— y3=1840：板没顶穿人、其余全绿，只有 C26 红；y3=1740：头被顶到板上面而 C3 仍绿
//   D 不越权     —— 没有板时判据不存在而不是「绿」；I6 不许给不存在的板作证；
//                   「上下两层都躺人」在这个模型里不存在（fold+升顶 时没有板），必须钉住
//
// usage: node scripts/verify-two-decks-v25.mjs [页面=蓝图-v25.html]
// 退出码：0 = PASS；1 = 判据失败（含基线漂移、页面脚本抛错）；2 = 环境不可用
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { launchChromium, runGuarded, EXIT } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v25.html';
const BASE = '蓝图-v24.html';          // 已发布版；用来证明七个已验收帧的判据集合没被动过

await runGuarded(async () => {
  const { browser: b } = await launchChromium();
  const errs = [];

  async function open(file) {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    p.on('pageerror', e => errs.push(`${file}: ${e.message}`));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await p.goto(pathToFileURL(path.resolve(ROOT, file)).href, { waitUntil: 'load', timeout: 30000 });
    const compact = p.locator('#lays button').filter({ hasText: '紧凑 4460' });
    if (await compact.count() === 0) throw new Error(`页面 ${file} 里没有「紧凑 4460」布局按钮：入口缺失，属产品问题。`);
    await compact.click({ timeout: 8000 });
    await p.waitForFunction(() => !ANIM.active);
    return p;
  }
  const go = async (p, name) => {
    const b0 = p.getByRole('button', { name, exact: true });
    if (await b0.count() === 0) throw new Error(`页面里没有「${name}」预设按钮：入口缺失，属产品问题。`);
    await b0.click({ timeout: 8000 });
    await p.waitForFunction(() => !ANIM.active);
    await p.waitForTimeout(250);
  };
  const setNum = async (p, id, v) => {
    await p.fill('#' + id, String(v));
    await p.press('#' + id, 'Enter');
    await p.waitForFunction(() => !ANIM.active);
    await p.waitForTimeout(350);
  };
  const read = p => p.evaluate(() => {
    const d = MY.derive(), R = v => Math.round(v * 10) / 10;
    const cs = MY.checks(d);
    const c26 = cs.find(c => c.id === 'C26·两层');
    const board = d.solids.find(s => s.nm === '上铺板');
    const top = j => Math.max(...MY.CAPS.map(([, g, r]) => Math.max(...g(j).map(q => q[1])) + r));
    return {
      title: document.querySelector('#review b')?.textContent || '',
      detail: document.querySelector('#review p')?.textContent || '',
      roster: MY.rosterOf(MY.P),
      board: board ? { under: Math.min(...board.poly.map(q => q[1])), x0: Math.min(...board.poly.map(q => q[0])),
                       x1: Math.max(...board.poly.map(q => q[0])) } : null,
      c26: c26 ? { ok: c26.ok, t: c26.t } : null,
      c27t: (cs.find(c => c.id === 'C27·上铺') || {}).t || null,
      c27ok: (cs.find(c => c.id === 'C27·上铺') || {}).ok,
      i6: (cs.find(c => c.id === 'I6') || {}).t || null,
      hard: cs.filter(c => c.lv === 'hard').map(c => c.id),
      reds: cs.filter(c => c.lv === 'hard' && !c.ok).map(c => c.id),
      deck: d.deckFit ? { under: d.deckFit.under, lowest: d.deckFit.lowest,
                          upper: d.deckFit.upper ? { top: d.deckFit.upper.top, ceil: d.deckFit.upper.ceil,
                                                     clear: d.deckFit.upper.clear, topNm: d.deckFit.upper.topNm } : null,
                          rows: d.deckFit.rows.map(r => ({ who: r.who, top: r.top, clear: r.clear })) } : null,
      dollsTop: d.dolls.map(j => ({ who: j.who, top: top(j), hit: j.hit })),
      y2: MY.P.y2, y3: MY.P.y3, y4: MY.P.y4, knG: MY.P.knG,
      dom: [...document.querySelectorAll('#chk [data-check]')].map(el => el.dataset.check),
    };
  });

  const out = {};

  /* ---------- A 真实入口 ---------- */
  {
    const p = await open(PAGE);
    await go(p, '对坐');
    out.face = await read(p);
    /* 对坐 → 升顶：第一次打开蓝图的人只能这样拼出「两层」，所以这条路必须是普通入口 */
    await p.locator('#t_popUp').click();
    await p.waitForFunction(() => !ANIM.active);
    await p.waitForTimeout(350);
    out.twoDeck = await read(p);
    assert.deepEqual(errs, [], '两层这一帧不许有页面异常');

    assert.deepEqual(out.twoDeck.roster, ['前排', '二排', '上铺'],
      `两层帧的乘员名单应含上铺，实得 ${JSON.stringify(out.twoDeck.roster)}`);
    assert.ok(out.twoDeck.board, '两层帧必须真有上铺板实体');
    assert.ok(/两层/.test(out.twoDeck.title),
      `状态栏必须自己说出「两层」，实得：${out.twoDeck.title}`);
    assert.ok(!/本路径端点/.test(out.twoDeck.title),
      `两层这一帧不许被说成「本路径端点」—— 本轮没有把它当验收端点。实得：${out.twoDeck.title}`);
    /* 用户要的是「能不能看出下层还能怎么用」，所以状态栏必须给净高与结论，不能只给一个判据号 */
    assert.ok(/板下净高\s*1050\s*mm/.test(out.twoDeck.title),
      `状态栏应报出板下净高 1050 mm，实得：${out.twoDeck.title}`);
    assert.ok(/站不起来/.test(out.twoDeck.title),
      `状态栏应直接说「站不起来」（板下 1050 < 1750），实得：${out.twoDeck.title}`);
    out.faceStatus = out.face.title;
    await p.close();
  }

  /* ---------- B 判据读实体 ---------- */
  {
    const t = out.twoDeck, d = t.deck;
    assert.ok(t.c26, '两层帧必须有 C26·两层 这条硬判据');
    assert.equal(t.c26.ok, true, `端点态 C26 应绿，实得：${t.c26.t}`);
    assert.ok(t.hard.includes('C26·两层'), 'C26·两层 必须是 hard，不能退成信息项');
    assert.ok(t.dom.includes('C26·两层'), 'C26·两层 必须真的画在判据表里（DOM），不能只存在于 checks()');
    /* 板底 = 实体下表面。若实现改回读 P.y3−40，这条仍会过 —— 所以下面 C 组还要把板挪走来证明。
       这一条锁的是「C26 报的数与实体一致」，不是「它读的是实体」。 */
    assert.equal(Math.round(d.under), Math.round(t.board.under),
      `C26 的板底 ${d.under} 必须等于上铺板实体下表面 ${t.board.under}`);
    assert.ok(Math.abs(d.under - (t.y3 - 40)) < 0.5,
      `默认几何下板底应是 y3−40 = ${t.y3 - 40}，实得 ${d.under}（若这一条挂了，先查板厚是不是改了）`);
    /* 读数与判据文本必须同源：文本里印出来的余量要等于 deckFit 的最紧值 */
    const m = t.c26.t.match(/最紧的是(\S+?)（(-?[\d.]+) mm）/);
    assert.ok(m, `C26 文本应点名最紧的人与余量，实得：${t.c26.t}`);
    assert.equal(m[1], d.rows.slice().sort((a, b2) => a.clear - b2.clear)[0].who, 'C26 点名的「最紧」必须与派生量一致');
    assert.ok(Math.abs(Number(m[2]) - d.lowest) < 0.6, `C26 印出的 ${m[2]} 必须等于派生量的 ${d.lowest}`);
    /* 两个下层乘客都要在读数里，不能只报一个 */
    assert.equal(d.rows.length, 2, `板下应有两个乘客的读数，实得 ${d.rows.length}`);
  }

  /* ---------- C 可达红 ---------- */
  {
    const p = await open(PAGE);
    await go(p, '对坐');
    await p.locator('#t_popUp').click();
    await p.waitForFunction(() => !ANIM.active);
    await p.waitForTimeout(300);

    await setNum(p, 'n_y3', 1840);
    out.red1840 = await read(p);
    /* 这一帧是「干净的可达红」：板还在人头顶之上（没有把人顶穿），所以红的是余量，不是穿模 */
    const r = out.red1840;
    assert.deepEqual(r.reds, ['C26·两层'],
      `y3=1840 应只有 C26·两层 红（其余硬判据全绿），实得 ${JSON.stringify(r.reds)}`);
    assert.ok(r.deck.lowest > 0 && r.deck.lowest < r.knG,
      `y3=1840 的可达红应是「余量不足」而不是「已经穿过」：最低余量 ${r.deck.lowest} 应落在 (0, ${r.knG})`);
    for (const row of r.deck.rows) {
      assert.ok(row.top < r.board.under,
        `${row.who} 的头顶 ${row.top} 应仍在板底 ${r.board.under} 之下 —— 否则这一帧证的不是「余量不足」`);
    }
    assert.ok(/几何约束未满足/.test(r.title) && /C26·两层/.test(r.title),
      `y3=1840 的状态栏应点名 C26·两层，实得：${r.title}`);
    /* 这一条盯的是「读哪一面」：板上表面比下表面高 40 mm。实测 y3=1840 上，
       读下表面是 13.6 mm（红），读上表面是 53.6 mm（**绿**）—— 这不是读数差一点，
       而是把一帧过不了的几何说成能过。所以门槛附近必须有一个可区分两面的帧。 */
    assert.ok(r.board.under < r.board.under + 40, 'sanity');
    assert.ok(r.deck.lowest + 40 >= r.knG,
      `y3=1840 必须靠近门槛到能区分板的上/下表面：下表面余量 ${r.deck.lowest} + 板厚 40 = `+
      `${r.deck.lowest + 40}，应 ≥ 门槛 ${r.knG}（否则读错面也看不出来，这道门就白设）`);

    /* 再压低：头被 PBD 从板下表面推到板上面。C3 说「不穿模」是真话，但它看不见「两层用不了」。 */
    await setNum(p, 'n_y3', 1740);
    out.red1740 = await read(p);
    const q = out.red1740;
    assert.ok(q.deck.lowest < 0, `y3=1740 时最低余量应为负（头在板上面），实得 ${q.deck.lowest}`);
    assert.ok(q.reds.includes('C26·两层'), 'y3=1740 时 C26 必须红');
    const c3 = q.dollsTop.filter(x => x.who === '前排' || x.who === '二排');
    assert.ok(c3.every(x => x.hit === null),
      `y3=1740 时下层两人的 C3 应当**仍然绿**（粒子被推到板上面，不在实体里）—— ` +
      `这正是 C26 存在的理由；实得 ${JSON.stringify(c3.map(x => [x.who, x.hit]))}`);
    assert.ok(q.dollsTop.filter(x => x.who === '前排' || x.who === '二排').every(x => x.top > q.board.under),
      'y3=1740 时下层头顶应已被推到板底之上（这就是「不穿模但用不了」的样子）');
    await p.close();
  }

  /* ---------- C2 上铺自己的头顶：C27（监督者 2026-11-29 用手机试出来的缺口） ----------
     这一帧是真实的调参路径：把 x30 / y3 / y4 一起往后推，找两层的空间边界。
     早先它零红，只因为 I6 是一行信息而不受判据管 —— 「上铺穿的顶棚」没有任何人负责。 */
  {
    const p = await open(PAGE);
    await go(p, '升顶');
    out.up0 = await p.evaluate(() => {
      const d = MY.derive(), cs = MY.checks(d);
      const c = cs.find(x => x.id === 'C27·上铺');
      return { c: c ? { ok: c.ok, t: c.t } : null, reds: cs.filter(x => x.lv === 'hard' && !x.ok).map(x => x.id) };
    });
    assert.ok(out.up0.c, '升顶帧必须有 C27·上铺（躺着的人头顶到升顶顶棚）');
    assert.equal(out.up0.c.ok, true, `升顶端点 C27 应绿，实得：${out.up0.c.t}`);

    await setNum(p, 'n_x30', 1800);
    await setNum(p, 'n_y3', 2410);
    await setNum(p, 'n_y4', 2620);
    out.upRed = await read(p);
    assert.deepEqual(out.upRed.reds, ['C27·上铺'],
      `y3=2410/y4=2620/x30=1800 这一帧应**只有** C27 红（其余硬判据全绿），实得 ${JSON.stringify(out.upRed.reds)}`);
    assert.ok(out.upRed.deck && out.upRed.deck.upper && out.upRed.deck.upper.clear < 0,
      `这一帧上铺头顶应已穿过升顶顶棚（余量为负），实得 ${JSON.stringify(out.upRed.deck && out.upRed.deck.upper)}`);
    assert.ok(/C27·上铺/.test(out.upRed.title), `状态栏应点名 C27·上铺，实得：${out.upRed.title}`);
    /* 监督者 2026-11-29：页首只点名判据号，读者不知道卡的是头还是别的部位。
       红色帧必须自己说清“哪个部位、差多少”。 */
    assert.ok(/卡住的是上铺的躯干与头/.test(out.upRed.title),
      `红色帧的页首应说清卡住的是哪个部位（实测：躯干与头并列），实得：${out.upRed.title}`);
    /* 注意实际句式是「（差 70）」—— 没有单位。断言写成文本真有的样子，
       不要为了让正则好看去改产品文案（反了）。 */
    assert.ok(/差\s*70/.test(out.upRed.title),
      `红色帧的页首应给出差多少（门槛 50 + 穿过 20 = 70），实得：${out.upRed.title}`);
    /* 并列部位必须写全：只报「头」或只报「躯干」都是把两个同高的部位说成了一个。 */
    assert.ok(/躯干与头/.test(out.upRed.c27t || ''),
      `C27 必须把并列的「躯干与头」写全，实得：${out.upRed.c27t}`);
    /* C27 的文本必须自己说出「穿过」与多少 mm，不能只给一个负余量让读者自己推。
       读的是页面上真画出来的那一行（DOM），不是派生量或我的猜测。 */
    assert.ok(/穿过升顶顶棚\s*20\s*mm/.test(out.upRed.c27t || ''),
      `C27 的判据行应明说「穿过升顶顶棚 20 mm」，实得：${out.upRed.c27t}`);
    /* C9 必须仍绿：它量的是「站着的人净空」，不是躺着的人。若这一帧 C9 也红，
       就分不清“是 C27 抓到”还是“被 C9 偾着抓住了”。 */
    assert.ok(!out.upRed.reds.includes('C9'),
      'C9 在这一帧应仍绿 —— 否则就看不出 C27 有没有独立判别力');
    await p.close();
  }

  /* ---------- D 不越权 ---------- */
  {
    const p = await open(PAGE);
    await go(p, '对坐');                       // 没有升顶 → 没有板
    out.noBoard = await read(p);
    assert.equal(out.noBoard.deck, null, '没有升顶时不应有 deckFit');
    assert.ok(!out.noBoard.hard.includes('C26·两层'),
      `没有板时 C26 必须**不出现**（而不是出现并变绿）—— 否则读者会把「不存在」读成「检查过了」。实得：${out.noBoard.hard.join(',')}`);
    assert.ok(!out.noBoard.dom.includes('C26·两层'), '没有板时判据表里也不许有 C26');

    await go(p, '升顶站立');                   // 板收起、上铺没人
    out.stand = await read(p);
    assert.equal(out.stand.deck, null, '升顶站立时不应有 deckFit（板已收起）');
    assert.equal(out.stand.board, null, '升顶站立时不应有上铺板实体');
    assert.ok(!out.stand.hard.includes('C26·两层'), '升顶站立时不许有 C26');
    /* 监督者的原话：这格仍写「上铺面…净空 740」，被读成「还能同时睡和站」。
       现在它必须说清板不在了。 */
    assert.ok(out.stand.i6, '升顶站立仍应有一条关于上铺的信息行');
    assert.ok(!/上铺面\s*=\s*顶棚/.test(out.stand.i6),
      `升顶站立时 I6 不许再打印「上铺面 = 顶棚 … 净空 740」这种给不存在的板作证的话，实得：${out.stand.i6}`);
    assert.ok(/没有上铺板|板收起/.test(out.stand.i6),
      `升顶站立时 I6 必须说清板不在、不能睡，实得：${out.stand.i6}`);
    /* 结构边界：「上下两层都躺人」在这个模型里不存在 —— 板只在二排坐着时搭。
       钉住它，免得将来有人以为页面已经支持而把文案写得更满。 */
    await go(p, '升顶站立');
    const combos = await p.evaluate(() => {
      const r = {};
      for (const [rot, fold, popUp] of [[0, 0, 1], [180, 0, 1], [0, 1, 1], [180, 1, 1]]) {
        Object.assign(MY.P, { rot, fold, pAng: fold ? 0 : 90, popUp });
        MY.SIM.sig = null; MY.render();
        const d = MY.derive();
        r[`rot${rot}/fold${fold}/pop${popUp}`] = {
          board: !!d.solids.find(s => s.nm === '上铺板'),
          roster: MY.rosterOf(MY.P),
        };
      }
      return r;
    });
    out.combos = combos;
    for (const k of ['rot0/fold0/pop1', 'rot180/fold0/pop1']) {
      assert.equal(combos[k].board, true, `${k} 应搭着上铺板`);
      assert.ok(combos[k].roster.includes('上铺'), `${k} 名单应含上铺`);
    }
    for (const k of ['rot0/fold1/pop1', 'rot180/fold1/pop1']) {
      assert.equal(combos[k].board, false,
        `${k}：二排放平时板必须不在 —— 「上下两层同时躺人」在这个模型里不可表示，` +
        '若将来支持了，改这条断言并同步改文案与判据，别让页面先说出去。');
    }
    await p.close();
  }

  /* ---------- F 新加的字不许压旧字 ----------
     v25 第一次画的「板下 1050」正好落在 y3−76 那条段名线上，与前脚/后脚空间逐字相压（实测）。
     抳掉它们时顺便量了一个基线：已发布 v24 本来就有 5 处文字互压（上铺板×顶横梁 等），
     那些是**继承的**，不在这一片内。所以这条只钉「不许比 v24 更多」——
     把它写成「零互压」会让这一片变成一次修图工程，而不是两层露营。 */
  {
    const overlaps = async file => {
      const p = await b.newPage({ viewport: { width: 1600, height: 1150 } });
      await p.goto(pathToFileURL(path.resolve(ROOT, file)).href, { waitUntil: 'load', timeout: 30000 });
      await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click({ timeout: 8000 });
      await p.waitForFunction(() => !ANIM.active);
      await go(p, '对坐');
      await p.locator('#t_popUp').click(); await p.waitForFunction(() => !ANIM.active);
      await p.waitForTimeout(300);
      const r = await p.evaluate(() => {
        const t = [...document.querySelectorAll('#sv text')].map(e => {
          const r = e.getBoundingClientRect();
          return { s: e.textContent.slice(0, 30), x: r.x, y: r.y, w: r.width, h: r.height };
        }).filter(x => x.w > 0);
        const hits = [];
        for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
          const A = t[i], B = t[j];
          if (Math.abs(A.y - B.y) < Math.max(A.h, B.h) * 0.6 && A.x < B.x + B.w && B.x < A.x + A.w)
            hits.push([A.s, B.s].join(' × '));
        }
        const el = document.querySelector('#review b');
        return { hits, clipped: el.scrollWidth > el.clientWidth + 1, lines: el.textContent.trim().length };
      });
      await p.close(); return r;
    };
    const base = await overlaps(BASE), cand = await overlaps(PAGE);
    out.overlaps = { base: base.hits.length, cand: cand.hits.length, newOnes: cand.hits.filter(h => !base.hits.includes(h)) };
    assert.deepEqual(out.overlaps.newOnes, [],
      `两层帧新增了文字互压：${JSON.stringify(out.overlaps.newOnes)} —— 量得出来的数写到左边账目块，别压在已有标签上`);
    assert.ok(cand.hits.length <= base.hits.length,
      `文字互压数从 ${base.hits.length} 涨到 ${cand.hits.length}：新加的东西不许把图挤得更乱`);
    assert.equal(cand.clipped, false, '状态栏那一句在桌面宽下被截断了（scrollWidth > clientWidth）');
  }

  /* ---------- E 已验收帧的判据集合不被动过 ---------- */
  {
    const snap = async (file, frames) => {
      const p = await open(file);
      const r = {};
      for (const f of frames) { await go(p, f); r[f] = (await read(p)).hard; }
      await p.close();
      return r;
    };
    const frames = ['常规', '对坐', '大床', '升顶站立'];
    const a = await snap(BASE, frames), c = await snap(PAGE, frames);
    out.idSets = {};
    for (const f of frames) {
      const miss = a[f].filter(x => !c[f].includes(x));
      const extra = c[f].filter(x => !a[f].includes(x));
      out.idSets[f] = { base: a[f].length, cand: c[f].length, miss, extra };
      assert.deepEqual(miss, [], `${f} 帧相对已发布 ${BASE} 少了判据 ${JSON.stringify(miss)}：端点会在少检查的情况下照样绿`);
      assert.deepEqual(extra, [], `${f} 帧相对已发布 ${BASE} 多了判据 ${JSON.stringify(extra)}：新判据要在本帧显式登记`);
    }
  }

  console.log(JSON.stringify({
    twoDeckTitle: out.twoDeck.title,
    boardUnder: out.twoDeck.deck.under,
    lowestAtEndpoint: out.twoDeck.deck.lowest,
    red1840: { reds: out.red1840.reds, lowest: out.red1840.deck.lowest },
    red1740: { reds: out.red1740.reds, lowest: out.red1740.deck.lowest,
               c3: out.red1740.dollsTop.map(x => [x.who, x.hit]) },
    standI6: out.stand.i6,
    combos: out.combos,
    idSets: out.idSets,
  }, null, 1));
  console.log('\n判定：PASS');
  await b.close();
  process.exit(EXIT.pass);
});
