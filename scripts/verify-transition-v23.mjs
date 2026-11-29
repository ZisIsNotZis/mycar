// v23 判定：切换途中说的人，必须就是车上的人。
//
//   1) 名单是一条规则：rosterOf 存在，且 buildSim 建出来的布偶逐名等于它
//      （v21 曾把规则改写成 `if(!bed)`，静默丢掉床态前排的三条判据）
//   2) 切换中要说人话：不能只是「暂不判定端点」；要说出谁离开 / 谁就位
//   3) 面板点名的离开者，落定后 C3·<谁> 必须真的不在；没说离开的，C3 必须还在
//   4) 目的地机构读数不许报错：大床 → 大床观影 可翻件 0° → 45°（不是「立 90°」）
//   5) 改参数不是切换：旧的「从哪儿来」要消失
//
// usage: node scripts/verify-transition-v23.mjs [页面=蓝图-v23.html]
// 退出码：0 = PASS；1 = 判据/产品失败；2 = 环境不可用
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchChromium, runGuarded, isBrowserFatal, isNavTimeout } from './lib/browser.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v23.html';
const results = [];
const check = (ok, id, msg) => { results.push({ ok, id, msg }); };

await runGuarded(async () => {
  const pagePath = path.isAbsolute(PAGE) ? PAGE : path.join(ROOT, PAGE);
  assert.ok(fs.existsSync(pagePath), `${pagePath} 不存在。`);
  const src = fs.readFileSync(pagePath, 'utf8');

  /* ① 规则必须存在，且名字是产品的一部分（不是藏在 buildSim 里的条件） */
  const hasRoster = /function rosterOf\s*\(/.test(src);
  check(hasRoster, 'roster', '页面里找不到 rosterOf()：乘员名单必须是一条有名字的规则，不能只写在 buildSim 里。');
  const buildReadsRoster = /const roster = rosterOf\(P\)/.test(src);
  check(buildReadsRoster, 'roster-use', 'buildSim 没有读 rosterOf(P)：名单与物理各写一遍就是两份数学。');
  /* v21 的真故障：这行不许再出现 */
  check(!/if\s*\(!bed \|\| P\.rot<=90\)\s*\{/.test(src), 'roster-inline',
    'buildSim 又出现了内联的 `!bed || P.rot<=90`：v21 正是这样丢掉床态前排三条判据的。');
  check(/throw new Error\('乘员名单与布偶不一致/.test(src), 'roster-assert',
    '缺少「名单 = 实际布偶」的断言：漏建一个乘客，他的判据会静默消失。');

  const { browser: b } = await launchChromium();
  const retryable = e => isNavTimeout(e) || isBrowserFatal(e);
  try {
    const open = async () => {
      const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
      const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
      for (let i = 0; i < 3; i++) {
        try {
          await p.goto(pathToFileURL(pagePath).href, { waitUntil: 'load', timeout: 30000 });
          break;
        } catch (e) { if (!retryable(e) || i === 2) throw e; await p.waitForTimeout(800 * (i + 1)); }
      }
      return { p, errs };
    };
    const { p, errs } = await open();
    const wait = async () => { await p.waitForFunction(() => !ANIM.active, null, { timeout: 15000 }); await p.waitForTimeout(220); };
    const click = n => p.evaluate(x => {
      const b = [...document.querySelectorAll('#modes button')].find(y => y.textContent === x);
      if (!b) throw new Error('没有预设按钮：' + x);
      b.click();
    }, n);
    const read = () => p.evaluate(() => ({
      title: document.querySelector('#review b').textContent.trim(),
      detail: (document.querySelector('#review p')?.textContent || '').trim(),
      roster: MY.rosterOf(MY.P),
      dolls: MY.SIM.rags.map(r => r.who),
      hardIds: MY.checks(MY.derive()).filter(c => c.lv === 'hard').map(c => c.id),
    }));

    await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();

    /* ② 常规 → 大床：两名乘客离开，床面就位；面板与判据必须一致 */
    await click('常规'); await wait();
    const before = await read();
    check(JSON.stringify(before.roster) === JSON.stringify(before.dolls), 'roster-match-1',
      `常规：名单 ${before.roster.join(',')} ≠ 实际布偶 ${before.dolls.join(',')}`);
    await click('大床');
    await p.waitForFunction(() => ANIM.active, null, { timeout: 5000 }).catch(() => {});
    const mid = await read();
    await wait();
    const after = await read();
    check(JSON.stringify(after.roster) === JSON.stringify(after.dolls), 'roster-match-2',
      `大床：名单 ${after.roster.join(',')} ≠ 实际布偶 ${after.dolls.join(',')}`);

    check(!/暂不判定端点/.test(mid.title), 'mid-speaks',
      `切换中仍是旧黑障：「${mid.title}」`);
    check(/离开/.test(mid.title) && /就位/.test(mid.title), 'mid-roster',
      `切换中没说清谁离开/谁就位：「${mid.title}」`);
    for (const who of ['前排', '二排']) {
      check(before.hardIds.includes('C3·' + who), 'before-c3-' + who,
        `落定前应有 C3·${who}`);
      check(!after.hardIds.includes('C3·' + who), 'gone-c3-' + who,
        `面板说 ${who} 离开，落定后 C3·${who} 仍在：${after.hardIds.join(',')}`);
    }
    check(after.hardIds.includes('C3·床面'), 'bed-c3', '大床缺 C3·床面。');
    check(/大床/.test(after.title), 'bed-title', `停稳后端点名不对：「${after.title}」`);
    /* 停稳后要留下刚才那次切换（监督者实测：途中那段 760 ms 读不完）。
       这一条也是 edit-clears 的前提 —— 若这句话根本不出现，那条断言就是空转。 */
    check(/本次切换/.test(after.detail), 'after-keeps-record',
      `停稳后没留下这次切换的记录：「${after.detail}」`);
    /* 屏幕上的乘员名必须是人话：名单里的「床面/站立」是槽位，直接写成
       「床面 留在车上，姿势在变」会被读成床板在翻（监督者的原话）。 */
    check(!/床面 离开|床面 就位|^床面|床面，/.test(mid.title), 'human-names-mid',
      `切换中用槽位名当乘员：「${mid.title}」`);
    check(/乘客/.test(mid.title), 'human-names-present',
      `切换中没说清是谁：「${mid.title}」`);

    /* ③ 改参数不是切换 —— 必须在**名单真的变了**的那一帧后面测：
       若刚做过同乘员的切换，LAST.from 与当前名单相等，本来就打印不出来，验不到东西。 */
    const nX = await p.locator('#n_x02');
    await nX.fill('2000'); await nX.press('Tab'); await wait();
    const edited = await read();
    /* 注意这里是 **本次切换** —— 屏幕用语改过人话后，旧断言还在查「切换而来」，
       而那串字已经不存在了：一条永远为真的检查跟绿一模一样。 */
    check(!/本次切换/.test(edited.detail), 'edit-clears',
      `改参数后仍挂着这次切换的记录：「${edited.detail}」`);

    /* ④ 回到紧凑布局，大床 → 大床观影：同乘员，说「姿势在变」；目的地必须是 45°，不是 90° */
    await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click(); await wait();
    await click('大床'); await wait();
    await click('大床观影');
    await p.waitForFunction(() => ANIM.active, null, { timeout: 5000 }).catch(() => {});
    const mid2 = await read();
    await wait();
    check(!/离开/.test(mid2.title), 'same-crew', `同乘员切换却说了「离开」：「${mid2.title}」`);
    check(/仍在车上|身体重新落定/.test(mid2.title), 'same-crew-words',
      `同乘员切换应说「仍在车上 / 身体重新落定」：「${mid2.title}」`);
    check(/躺|乘客/.test(mid2.title) && !/^床面/.test(mid2.title), 'human-names-same-crew',
      `同乘员切换的乘员名不是人话：「${mid2.title}」`);
    const pAngLine = (mid2.detail.match(/可翻件[^·。]*/) || [''])[0];
    check(/45/.test(pAngLine), 'dest-45',
      `大床 → 大床观影 的可翻件目的地应报 45°，实报「${pAngLine}」`);
    check(!/立 90/.test(pAngLine), 'dest-not-90',
      `大床 → 大床观影 不许报「立 90°（常规）」：「${pAngLine}」`);

    /* ⑤ 判据文字本身不能自相矛盾（复核 #4072 r2 的必修项）：
       C16 的补语曾用 `over.every(...)` 当条件，空数组恒真 → 绿帧也打印
       「✓ C16 …躺姿身体越出车尾 -969 mm」。绿勾配负数，方向反了。
       这里不看 ok 字段，只读**屏幕上最终那行字**：绿帧不许出现「越出 … -N」。 */
    const greens = await p.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('#chk [data-check]')) {
        if (!el.classList.contains('ok')) continue;
        const t = el.textContent;
        const m = t.match(/越出[^0-9\-]*(-?\d+(?:\.\d+)?)/);
        if (m) out.push({ id: el.dataset.check, n: Number(m[1]), t: t.slice(0, 120) });
      }
      return out;
    });
    const badGreen = greens.filter(g => g.n < 0);
    check(badGreen.length === 0, 'green-text-sane',
      `绿判据里出现了负的「越出」：${badGreen.map(g => `${g.id} ${g.n} mm`).join('、')}`);

    /* ⑥ DOM 里那行字必须就是当前状态下的 checks() —— 防「陈旧 DOM 冒充判据」。
       复核用 x10=0 演示过：draw() 抛异常后 report() 不跑，状态栏停在旧的「端点·通过」。 */
    const domVsChecks = await p.evaluate(() => {
      const hard = MY.checks(MY.derive()).filter(c => c.lv === 'hard');
      const dom = [...document.querySelectorAll('#chk [data-check]')]
        .map(el => ({ id: el.dataset.check, ok: el.classList.contains('ok') }));
      const inDom = new Map(dom.map(x => [x.id, x.ok]));
      const missing = hard.filter(c => !inDom.has(c.id)).map(c => c.id);
      const disagree = hard.filter(c => inDom.has(c.id) && inDom.get(c.id) !== c.ok)
        .map(c => `${c.id}(DOM ${inDom.get(c.id)} / checks ${c.ok})`);
      return { missing, disagree };
    });
    check(domVsChecks.missing.length === 0, 'dom-matches-checks-missing',
      `DOM 缺这些硬判据：${domVsChecks.missing.join('、')}（report() 没跑？）`);
    check(domVsChecks.disagree.length === 0, 'dom-matches-checks',
      `DOM 与 checks() 不一致：${domVsChecks.disagree.join('、')}`);

    check(errs.length === 0, 'no-pageerror', `页面报错：${errs.join('; ')}`);
  } finally { await b.close(); }

  const bad = results.filter(r => !r.ok);
  /* msg 写的是**失败时**的理由，所以只在失败时打出来；
     通过的项只报 id —— 否则一屏「✓ …找不到…」读起来像一屏错误。 */
  for (const r of results) console.log(r.ok ? `✓ ${r.id}` : `✗ ${r.id} ${r.msg || ''}`);
  if (bad.length) { console.log(`\n判定：FAIL（${bad.length} 项）。`); process.exitCode = 1; }
  else console.log('\n判定：PASS');
});
