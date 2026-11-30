// 真实按钮走双路线；另开 v27 交叉取证，不用 v32 的文案给自己作证。
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const root = new URL('../', import.meta.url);
const out = path.resolve(process.argv[2] ?? '.tmp/v32-check');
const url = name => new URL(name, root).href;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const round = n => Math.round(n * 10) / 10;

async function referenceV27(page) {
  await page.goto(url('蓝图-v27.html'));
  const wait = () => page.waitForFunction(() => globalThis.MY && !MY.ANIM.active);
  const click = async name => { await button(page, name).click(); await wait(); };
  const pop = async () => { await page.locator('#t_popUp').click(); await wait(); };
  const read = () => page.evaluate(() => {
    const { P, derive, rosterOf, checks, caps3 } = MY;
    const d = derive();
    const span = s => s ? [s.x0, s.x1] : null;
    const solid = name => {
      const s = d.solids.find(s => s.nm === name);
      if (!s) return null;
      const x = s.poly.map(p => p[0]), y = s.poly.map(p => p[1]);
      return { x: [Math.min(...x), Math.max(...x)], y: [Math.min(...y), Math.max(...y)] };
    };
    return {
      L: d.L, W: P.W, floor: P.y1, seat: P.y2, raised: P.y4,
      feet: d.dolls.filter(j => j.who === '前排' || j.who === '二排').map(j => {
        const foot = caps3(j).find(c => c.nm === '足');
        const span = i => [Math.min(foot.a[i], foot.b[i]) - foot.r, Math.max(foot.a[i], foot.b[i]) + foot.r];
        return { who: j.who, x: span(0), z: span(2) };
      }),
      mode: [P.rot, P.fold, P.pAng, P.popUp],
      roster: rosterOf(P), drawn: d.dolls.map(j => ({ who: j.who, toe: j.toe, z: j.z?.['趾'] })),
      frontWell: span(d.B.footF), rearWell: span(d.B.footR),
      bed: span(d.bed), bedUsed: d.bedFit?.used ?? null, legRest: solid('腿托'),
      board: solid('上铺板'), beam: solid('顶横梁'), opening: span(d.C.opening),
      bunk: d.bunkFit ? { lo: d.bunkFit.env.lo, hi: d.bunkFit.env.hi, ok: d.bunkFit.ok } : null,
      gaps: d.bunkAccess?.gaps ?? null, footOverlap: d.bunkAccess?.footOverlap ?? null,
      standClear: d.standClear, under: d.deckFit?.rows.map(row => row.clear) ?? null,
      red: checks(d).filter(c => c.lv === 'hard' && !c.ok).map(c => c.id),
      status: document.querySelector('#review').innerText,
    };
  });
  await click('紧凑 4460');
  await click('对坐'); const facing = await read();
  await click('大床'); const bed = await read();
  await pop(); const raisedBed = await read();
  await click('对坐'); await pop(); const board = await read();
  await page.getByLabel('上铺参考身高').selectOption('1950'); const longBoard = await read();
  await click('升顶站立'); const standPreset = await read();
  const states = { facing, bed, raisedBed, board, longBoard, standPreset };

  for (const [name, s] of Object.entries(states)) {
    assert.equal(s.L, 4460, name);
    assert.deepEqual(s.roster, s.drawn.map(j => j.who), `${name}：名单与布偶不一致`);
    assert.deepEqual(s.red, [], `${name}：v27 底图出现新红项`);
  }
  assert.deepEqual(facing.mode, [180, 0, 90, 0]);
  assert.deepEqual(facing.roster, ['前排', '二排']);
  assert.deepEqual(facing.frontWell, [1240, 1690]);
  assert.deepEqual(facing.rearWell, [2050, 2460]);
  assert.deepEqual(facing.drawn.map(j => j.z), [-225, 225]);
  for (const { toe } of facing.drawn) {
    assert.ok(toe[0] > facing.rearWell[0] && toe[0] < facing.rearWell[1], '对坐两人的脚尖应在同一后脚坑');
  }
  assert.equal(facing.legRest, null);
  assert.deepEqual(bed.roster, ['床面']);
  assert.deepEqual(bed.bed, [1690, 4460]);
  assert.deepEqual(bed.legRest?.x, facing.rearWell, '下床实际腿托须覆盖整个后脚坑');
  assert.equal(bed.legRest?.y[1], bed.seat);
  assert.equal(Math.round(bed.bedUsed), 1786);
  assert.match(bed.status, /本路径端点：大床/);
  assert.deepEqual(raisedBed.mode, [180, 1, 0, 1]);
  assert.deepEqual(raisedBed.roster, ['站立']);
  assert.equal(raisedBed.board, null);
  assert.equal(raisedBed.bunk, null);
  assert.equal(raisedBed.standClear, 1830);
  assert.deepEqual(raisedBed.gaps, [[1600, 2685], [2765, 4400]]);
  assert.match(raisedBed.status, /未纳入本轮验收.*站立态/);
  assert.deepEqual(standPreset.roster, ['前排', '站立'], '升顶站立预设不是大床单独开顶');
  assert.equal(standPreset.board, null);
  assert.deepEqual(board.roster, ['前排', '二排', '上铺']);
  assert.equal(board.bed, null);
  assert.deepEqual(board.board, { x: board.opening, y: [1860, 1900] });
  assert.deepEqual(board.beam, { x: [2685, 2765], y: [1840, 1900] });
  assert.deepEqual(board.gaps, [], '原铺板连盖，不应当有通口');
  assert.equal(board.board.y[1] - board.floor, 1440);
  assert.deepEqual(board.under.map(round), [99.4, 114.6]);
  assert.equal(board.footOverlap, 410);
  assert.equal(round(board.bunk.lo), 2534.2);
  assert.equal(round(longBoard.footOverlap), 280.2);
  assert.equal(round(longBoard.bunk.lo), 2330.2);
  return { states, facingFeet: facing.feet };
}

function watch(page, name, errors) {
  page.on('pageerror', err => errors.push({ page: name, message: err.message }));
  page.on('console', msg => { if (msg.type() === 'error') errors.push({ page: name, message: msg.text() }); });
  return page.route('**/*', route => route.request().url().startsWith('file:') ? route.continue() : route.abort());
}

function ui(page) {
  const next = () => button(page, '下一步').click();
  const prev = () => button(page, '上一步').click();
  const select = name => page.getByRole('navigation', { name: '夜间路线' }).getByRole('button', { name }).click();
  const shot = name => page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
  const read = () => page.evaluate(() => {
    const get = id => document.getElementById(id);
    const bounds = layer => {
      const element = get('plan').querySelector(`[data-layer=${layer}]`);
      if (!element) return null;
      const { x, y, width, height } = element.getBBox();
      return { x, y, width, height };
    };
    return {
      route: document.documentElement.dataset.route, step: document.documentElement.dataset.step,
      title: get('stepTitle').innerText, move: get('move').innerText, handoff: get('handoff').innerText, verdict: get('verdict').innerText,
      blocked: get('verdict').dataset.blocked ?? null,
      diagram: get('plan').querySelector('desc')?.textContent ?? '',
      layers: [...get('plan').querySelectorAll('[data-layer]')].map(el => el.dataset.layer),
      bounds: Object.fromEntries(['well', ...['person-front', 'person-rear'], 'bed-cover', 'step-cover', 'entry-cut'].map(layer => [layer, bounds(layer)])),
      selected: document.querySelector('[data-route][aria-pressed=true]')?.dataset.route,
      currentSteps: get('steps').querySelectorAll('[aria-current=step]').length,
      height: get('sample').hidden ? null : get('height').value,
      shift: get('sample').hidden ? null : get('shift').value,
      prevDisabled: get('prev').disabled, nextDisabled: get('next').disabled,
    };
  });
  const step = async (route, key, options = {}) => {
    const r = await read(); const id = `${route}/${key}`;
    assert.deepEqual([r.route, r.step, r.selected, r.currentSteps], [route, key, route, 1], `${id}：步骤或路线未同步`);
    for (const field of ['title', 'move', 'handoff', 'verdict', 'diagram']) assert.ok(r[field].trim(), `${id}：缺 ${field}`);
    for (const field of ['prevDisabled', 'nextDisabled']) {
      if (field in options) assert.equal(r[field], options[field], `${id}：${field}`);
    }
    for (const layer of options.with ?? []) assert.ok(r.layers.includes(layer), `${id}：缺图层 ${layer}`);
    for (const layer of options.without ?? []) assert.ok(!r.layers.includes(layer), `${id}：误保留图层 ${layer}`);
    return r;
  };
  return { next, prev, select, shot, step };
}

const people = ['person-front', 'person-rear'];
const deck = ['bed-cover'];
const trial = ['step-cover', 'entry-cut', 'climber'];

async function desktopEvening(page) {
  // 从真实 README 取链接，而不是记住文件名。
  const readme = await fs.readFile(new URL('README.zh-CN.md', root), 'utf8');
  const link = readme.match(/\[夜间转场 v32\]\(([^)]+)\)/)?.[1];
  assert.ok(link, 'README.zh-CN.md 必须仍链到 v32 入口');
  await page.goto(new URL(decodeURI(link), root).href);
  await page.getByRole('heading', { name: '今晚睡哪儿？', exact: true }).waitFor();
  const { next, prev, select, shot, step } = ui(page);
  const r = {};
  r.lowerDay = await step('lower', 'day', { with: [...people, 'seat', 'well'], without: [...deck, ...trial], prevDisabled: true, nextDisabled: false });
  await next(); r.lowerClear = await step('lower', 'clear', { without: [...people, ...deck, ...trial] });
  await next(); r.bed = await step('lower', 'bed', { with: deck, without: [...people, ...trial] });
  assert.match(`${r.bed.move} ${r.bed.verdict}`, /2770/);
  await next(); r.lock = await step('lower', 'lock', { with: deck, without: [...people, ...trial] });
  assert.equal(r.lock.blocked, 'true', '开顶仍不能上铺，须有阻断状态');
  assert.match(`${r.lock.title} ${r.lock.move} ${r.lock.verdict}`, /上铺板|无铺板|没有铺板/);
  await shot('01-桌面-下床锁住上铺');
  await next(); r.undo = await step('lower', 'undo', { without: [...deck, ...trial], nextDisabled: true });
  await prev(); r.lockAgain = await step('lower', 'lock', { with: deck, without: trial });
  assert.equal(r.lockAgain.verdict, r.lock.verdict, '回退不能漏掉阻断结果');
  await select('先留上铺');
  r.switchToUpper = await step('upper', 'clear', { without: [...people, ...deck, ...trial] });
  await prev(); r.upperDay = await step('upper', 'day', { with: people, without: [...deck, ...trial] });
  await next(); r.upperClear = await step('upper', 'clear', { without: [...people, ...deck, ...trial] });
  await next(); r.raise = await step('upper', 'raise', { without: [...deck, ...trial] });
  await next(); r.fold = await step('upper', 'fold', { with: trial, without: deck });
  assert.equal(r.fold.height, '1750');
  await next(); r.limit = await step('upper', 'limit', { with: trial, without: deck, nextDisabled: true });
  assert.match(`${r.limit.handoff} ${r.limit.verdict}`, /回程|下撤|下踏|下来|返回/);
  await select('先铺下床'); r.switchToLower = await step('lower', 'clear', { without: [...people, ...deck, ...trial] });
  return r;
}

async function mobileEvening(page) {
  const readme = await fs.readFile(new URL('README.md', root), 'utf8');
  const link = readme.match(/\[v32 · Evening changeover\]\(([^)]+)\)/)?.[1];
  assert.ok(link, 'README.md 必须仍链到 v32 入口');
  await page.goto(new URL(decodeURI(link), root).href);
  const { next, prev, select, shot, step } = ui(page);
  const noOverflow = async () => {
    const m = await page.evaluate(() => {
      const plan = document.getElementById('plan').getBoundingClientRect();
      return { viewport: innerWidth, scroll: document.documentElement.scrollWidth, planLeft: plan.left, planRight: plan.right, planWidth: plan.width };
    });
    assert.equal(m.viewport, 320, '设备视口应按 320 CSS px 渲染');
    assert.ok(m.scroll <= m.viewport, `手机页面横向溢出：${JSON.stringify(m)}`);
    assert.ok(m.planLeft >= 0 && m.planRight <= m.viewport && m.planWidth > 0, '俯视图不能越出手机视口或收成零宽');
    return m;
  };
  await select('先留上铺');
  for (let i = 0; i < 3; i++) await next();
  const fold = await step('upper', 'fold', { with: trial, without: deck });
  assert.equal(fold.height, '1750');
  const defaultViewport = await noOverflow();
  await shot('02-手机-1750-展开折踏');
  assert.equal(fold.shift, '0');
  await page.locator('#shift').selectOption('35');
  const tail = await step('upper', 'fold', { with: trial, without: deck });
  assert.equal(tail.shift, '35');
  assert.equal(tail.blocked, 'true');
  assert.match(tail.verdict, /98%.*[-−]5\s*mm/);
  await page.locator('#shift').selectOption('0');
  const centered = await step('upper', 'fold');
  assert.equal(centered.verdict, fold.verdict, '恢复居中后首踏应回到原读数');
  await page.locator('#height').selectOption('1950');
  const tallFold = await step('upper', 'fold', { with: trial, without: deck });
  assert.equal(tallFold.height, '1950');
  assert.notEqual(tallFold.verdict, fold.verdict, '换成 1950 后必须显示边界变化');
  assert.equal(tallFold.blocked, 'true');
  assert.match(tallFold.verdict, /头肩越界\s*8\s*mm.*侵入.*120\s*mm/);
  await next();
  const tallLimit = await step('upper', 'limit', { with: trial, nextDisabled: true });
  assert.equal(tallLimit.height, '1950', '前进一步不应偷偷恢复 1750');
  const tallViewport = await noOverflow();
  await shot('03-手机-1950-证据边界');
  await prev();
  const restored = await step('upper', 'fold');
  assert.equal(restored.verdict, tallFold.verdict, '回退后应保留高个边界');
  return { fold, tail, tallFold, tallLimit, defaultViewport, tallViewport };
}

await runGuarded(async () => {
  await fs.mkdir(out, { recursive: true });
  const { browser } = await launchChromium();
  const errors = [];
  try {
    const desktop = await browser.newPage({ viewport: { width: 1280, height: 920 } });
    await watch(desktop, 'desktop', errors);
    const { states: reference, facingFeet } = await referenceV27(desktop);
    const flow = await desktopEvening(desktop);
    const phone = await browser.newPage({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await watch(phone, 'phone', errors);
    const mobile = await mobileEvening(phone);
    // 将 SVG 实际包围盒用后脚坑当尺，换回世界毫米，再对照 v27 落定足部。
    const { well, ...bounds } = flow.lowerDay.bounds;
    const [x0, x1] = reference.facing.rearWell;
    const W = reference.facing.W;
    const world = rect => ({
      x: [rect.x, rect.x + rect.width].map(x => x0 + (x - well.x) / well.width * (x1 - x0)),
      z: [rect.y, rect.y + rect.height].map(y => (y - well.y) / well.height * W - W / 2),
    });
    const projectedFeet = Object.fromEntries(facingFeet.map(({ who, x, z }) => {
      const actual = world(bounds[who === '前排' ? 'person-front' : 'person-rear']);
      for (const [axis, expected] of Object.entries({ x, z })) {
        expected.forEach((n, i) => assert.ok(Math.abs(actual[axis][i] - n) <= 1, `${who} ${axis}[${i}]：图上 ${actual[axis][i]} ≠ v27 ${n}`));
      }
      return [who, actual];
    }));
    for (const state of [flow.bed, flow.lock]) {
      const covered = world(state.bounds['bed-cover']).x.map(round);
      assert.deepEqual(covered, [x0, x1], '床态图层须盖满经 v27 核实的后脚坑');
    }
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(out, 'measurements.json'), JSON.stringify({ reference, projectedFeet, flow, mobile, errors }, null, 2) + '\n');
    console.log(`通过：v27 停稳交叉证据、v32 双路线、320 px、1950 mm 边界；${out}`);
  } finally { await browser.close(); }
});
