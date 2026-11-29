// v21 判定：C3·人人 必须能因「人」报红。
//   1) 对坐（各自让开） → 绿，且读数来自落定
//   2) 两人横位 → 同一中线（退化输入） → 必须红，且红在 C3·人人 上
//   3) 碰撞自证（从重叠落下） → 落定后的 z 必须被推离 0（证明碰撞真的在推）
//   4) 常规 / 升顶站立 的硬判据与 v18 一致（不许回归）
//      基线必须是**已发布的** v18（c7ac29dd…），指纹写死在下面；工作区当年被
//      我自己漂移成 v20 撤回稿（2c6b79fc），正是那次飘移让「升顶站立少了前排的三条
//      判据」安静地通过了验收。所以这里同时校基线指纹与判据 ID 集合，只比条数不够。
// usage: node scripts/verify-face-v21.mjs
//   PLAYWRIGHT_MODULE=/path/playwright CHROME=/path/chrome node scripts/verify-face-v21.mjs
//   或直接 npm run verify（依赖自动发现，见 scripts/lib/playwright.mjs）
// 退出码：0 = PASS；1 = 判据失败（含基线漂移、页面脚本抛错）；2 = 环境不可用
//   （没 Playwright、没浏览器、浏览器启动或运行中死亡、导航超时）。
//
// 为什么整个 main 都包在 runGuarded 里：上一版只把 launch 那一步包了 try/catch，
// runGuarded 虽然 import 进来却一次都没调用。于是浏览器在 goto 阶段死掉、或宿主太慢
// 导致 goto 超时（复验者在别的机器上一轮撞到 5 次），都会以退出码 1 冒出去 ——
// 和「判据真的报红」长得一模一样。环境问题必须说自己是环境问题。
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
import assert from 'node:assert/strict';
import { launchChromium, runGuarded, EXIT, isBrowserFatal, isNavTimeout } from './lib/browser.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

/* 已发布 v18 的指纹（git 3c95fcdf 的干净远端检出）。基线一旦漂移，下面的无回归断言
   就不再是「和发布版比」，会变成「和上一版我自己比」—— 那正是本轮的故障形态。 */
const BASE = { file: '蓝图-v18.html', sha256: 'c7ac29dd6895b123432c8cc0e08b3af0f98f0e1eb84e0ddd221585164fb58d71' };

/* 导航超时算环境（本地 file://，慢不等于页面错）；ERR_FILE_NOT_FOUND 不算 ——
   本仓库少一个 HTML 是真实的打包故障，必须留在退出码 1。 */
const retryable = e => isNavTimeout(e) || isBrowserFatal(e);

await runGuarded(async () => {
  // 1) 基线指纹（判据的一部分：漂移必须退出 1，不能被当成环境问题）
  {
    const got = createHash('sha256').update(fs.readFileSync(path.resolve(ROOT, BASE.file))).digest('hex');
    assert.equal(got, BASE.sha256,
      `${BASE.file} 不是已发布的 v18。无回归必须拿发布版当基线，否则比对对象会悄悄变成上一版自己。\n`+
      `  期望 ${BASE.sha256}\n  实得 ${got}\n`+
      `  修法：从干净检出取回该文件，或同步更新 BASE.sha256 并说明为什么换了基线。`);
  }

  const { browser: b } = await launchChromium();

  /** 有界重试的导航：只有环境类错误重试，断言/页面异常不吞。 */
  async function gotoRetry(p, url, tries = 3) {
    let last;
    for (let i = 0; i < tries; i++) {
      try { await p.goto(url, { waitUntil: 'load', timeout: 30000 }); return; }
      catch (e) {
        last = e;
        if (!retryable(e)) throw e;
        if (i < tries - 1) await p.waitForTimeout(800 * (i + 1));
      }
    }
    throw last;
  }

  /* 入口交互只等 8 秒：控件在就是一瞬间的事。它是「产品入口」，不是网络资源，
     没出现就是入口没了 —— 等 30 秒只会让失败变慢，判断还一样。 */
  const ENTRY_TIMEOUT = 8000;

  async function open(file) {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await gotoRetry(p, pathToFileURL(path.resolve(ROOT, file)).href);
    const btn = n => p.getByRole('button', { name: n, exact: true });
    const compact = p.locator('#lays button').filter({ hasText: '紧凑 4460' });
    // 先确认入口在，再把话说清楚：否则报错只有一句 locator.click 超时。
    if (await compact.count() === 0) {
      const labels = await p.locator('#lays button').allTextContents();
      throw new Error(`页面里没有「紧凑 4460」布局按钮（现有：${labels.join(' / ') || '无'}）。`+
        ` 本轮三个端点都按这个布局验收，入口没了就没法验 —— 这是产品问题，不是环境问题。`);
    }
    await compact.click({ timeout: ENTRY_TIMEOUT });
    await p.waitForFunction(() => !ANIM.active);
    const go = async n => {
      const b0 = btn(n);
      if (await b0.count() === 0) throw new Error(`页面里没有「${n}」预设按钮；入口缺失，属产品问题。`);
      await b0.click({ timeout: ENTRY_TIMEOUT });
      await p.waitForFunction(() => !ANIM.active);
      await p.waitForTimeout(250);
    };
    const read = () => p.evaluate(() => {
      const d = MY.derive(), R = v => Math.round(v * 10) / 10;
      const F = d.dolls.find(j => j.who === '前排'), Bk = d.dolls.find(j => j.who === '二排');
      const cs = MY.checks(d);
      return {
        status: document.querySelector('#review b')?.textContent,
        people: d.people ? { gap: R(d.people.gap), pair: d.people.pair } : null,
        zHip: F && Bk && F.zc && Bk.zc ? [R(F.zc.髋), R(Bk.zc.髋)] : null,
        hard: cs.filter(c => c.lv === 'hard').map(c => [c.id, c.ok]),
        reds: cs.filter(c => c.lv === 'hard' && !c.ok).map(c => c.id),
        personCheck: cs.find(c => c.id === 'C3·人人') || null,
      };
    });
    return { p, btn, go, read, errs };
  }

  const out = {};
  // 1) 对坐：各自让开
  {
    const s = await open('蓝图-v21.html');
    await s.go('对坐'); out.face = await s.read();
    out.faceLane = await s.p.locator('#t_lanes').textContent();
    assert.deepEqual(s.errs, [], '对坐页面无异常');
    assert.ok(out.face.people, '对坐应有两人读数');
    assert.ok(out.face.personCheck, 'C3·人人 必须出现');
    assert.equal(out.face.personCheck.ok, true, '对坐（各偏 225）应绿');
    assert.deepEqual(out.face.reds, [], '对坐不应有硬判据报红');
    assert.ok(out.face.zHip[0] < -100 && out.face.zHip[1] > 100, '两人应落在各自一侧');
    // 2) 退化输入：同一中线（状态钮 #t_lanes，点一下从「各自让开」拨到「同一中线」）
    await s.p.locator('#t_lanes').click();
    await s.p.waitForFunction(() => !ANIM.active); await s.p.waitForTimeout(300);
    out.sameZ = await s.read();
    out.sameZ.state = await s.p.evaluate(() => ({ lanes: MY.P.lanes, toggle: document.getElementById('t_lanes').textContent,
      ragLanes: MY.SIM.rags.map(r => r.lane ? [r.who, r.lane.z0, r.lane.l] : [r.who, null, null]),
      zOf: MY.SIM.rags.map(r => [r.who, Math.round(r.p.find(q => q.nm === '髋').z)]) }));
    if (!out.sameZ.reds.includes('C3·人人')) { console.log(JSON.stringify(out, null, 1)); console.log('\n判定：FAIL —— 同中线未报红'); await b.close(); process.exit(EXIT.fail); }
    assert.ok(out.sameZ.people.gap < 0, `同中线净距应为负，实得 ${out.sameZ.people.gap}`);
    /* 座位带必须真的在夹人 —— 否则「撤掉带」这一格没有任何读数会变。
       复验者实测：同中线种子 ±10、带 [0,0] → 落定 0/0；撤带 → 碰撞把人推开 275 mm。
       所以退化态下两人髋的 z 必须还停在 0 附近；若 clampLane 失效或 LANE_SLIP=0，
       碰撞会把他们推开，下面这条就会红。没有它，带坏了门禁也照样 PASS。 */
    for (const [who, z] of out.sameZ.state.zOf) {
      assert.ok(Math.abs(z) <= 15, `座位带应把 ${who} 留在中线（|z|≤15），实得 ${z} mm —— 带可能已失效`);
    }
    // 3) 碰撞自证：拨回各自让开，再从重叠落下
    await s.p.locator('#t_lanes').click();
    await s.p.waitForFunction(() => !ANIM.active); await s.p.waitForTimeout(300);
    await s.p.locator('#demoZBtn').click();
    await s.p.waitForFunction(() => !ANIM.active); await s.p.waitForTimeout(400);
    out.selfProof = await s.read();
    /* 自证：从 ±10 mm 的近重叠落下，横位带已拿掉，分开多少完全由碰撞决定。
       若是「常量声明不重叠」，落定后两人会停在 ±10；若是真碰撞，会被推得很远。 */
    assert.ok(out.selfProof.people, '自证仍有读数');
    const sep = Math.abs(out.selfProof.zHip[0] - out.selfProof.zHip[1]);
    out.selfProof.separation = sep;
    assert.ok(sep > 200, `碰撞应把两人大幅推开，实际只分开了 ${sep} mm`);
    assert.ok(out.selfProof.people.gap >= 0,
      `碰撞后应不再穿透，实得净距 ${out.selfProof.people.gap} mm`);
    await s.p.close();
  }
  // 4) 回归：常规 / 升顶站立
  for (const [name, preset] of [['常规', '常规'], ['升顶站立', '升顶站立']]) {
    const v18 = await open('蓝图-v18.html'); await v18.go(preset); const a = await v18.read(); await v18.p.close();
    const v21 = await open('蓝图-v21.html'); await v21.go(preset); const c = await v21.read(); await v21.p.close();
    const ids = r => r.hard.map(([id]) => id);
    out[name] = { v18reds: a.reds, v21reds: c.reds, v18status: a.status, v21status: c.status,
      missing: ids(a).filter(id => !ids(c).includes(id)), extra: ids(c).filter(id => !ids(a).includes(id)) };
    assert.deepEqual(c.reds, [], `${name} 不应报红`);
    assert.deepEqual(c.reds, a.reds, `${name} 的失败项应与 v18 一致`);
    /* 必须逐条比 ID，不能只比条数：当年用一条新判据换掉丢失的「升顶站立·前排」三条中的
       一条，条数照样够，页面却真的少了检查。 */
    assert.deepEqual(c.hard.map(([id]) => id), ids(a),
      `${name} 的硬判据集合应与已发布 v18 逐条相同；缺 ${JSON.stringify(out[name].missing)}，多 ${JSON.stringify(out[name].extra)}`);
  }
  console.log(JSON.stringify(out, null, 1));
  console.log('\n判定：PASS');
  await b.close();
  process.exit(EXIT.pass);
});
