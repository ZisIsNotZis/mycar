// 门禁：先重跑 v27 导出与已提交数据逐项比较，再从真实页面读图。
// 图与读数共用同一份数据；这里不另算几何，也不模拟下床动作。
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { launchChromium, runGuarded } from './lib/browser.mjs';
import { capture } from './capture-solo-v33.mjs';

const root = new URL('../', import.meta.url);
const out = path.resolve(process.argv[2] ?? '.tmp/v33-check');
const R = Math.round;
const readJson = async file => {
  const text = await fs.readFile(new URL(file, root), 'utf8');
  return JSON.parse(text.replace(/^[\s\S]*?globalThis\.V33=/, '').replace(/;\s*$/u, ''));
};

await runGuarded(async () => {
  await fs.mkdir(out, { recursive: true });
  const say = (msg) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
  say('读取已提交数据');
  const committed = await readJson('assets/v33-solo-data.js');
  // 只开一个浏览器：导出与网页校验共用它，避免共享线程池被打满时把自己误判成产品故障。
  const { browser } = await launchChromium();
  const errors = [];
  try {
    say('重跑 v27 导出');
    const fresh = await capture({ browser });
    say('导出与提交数据逐项比较');
    assert.deepEqual(fresh, committed, 'v33 数据与 v27 停稳状态不一致：若是有意改动，跑 capture-solo-v33.mjs --write 并复核图');
    const page = await browser.newPage({ viewport: { width: 1280, height: 920 } });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());

    // 两个 README 都要能进这一页，且页面里的上游链接可达。
    for (const name of ['README.md', 'README.zh-CN.md']) {
      const md = await fs.readFile(new URL(name, root), 'utf8');
      assert.match(md, /\]\(一个人过夜-v33\.html\)/, `${name} 缺 v33 入口`);
    }
    const md = await fs.readFile(new URL('docs/plan/单人过夜.md', root), 'utf8');
    assert.match(md, /\]\(\.\.\/\.\.\/一个人过夜-v33\.html\)/, '计划页缺入口链接');
    assert.match(md, /\]\(\.\.\/\.\.\/蓝图-v27\.html\)/, '计划页缺 v27 链接');

    const ready = { timeout: 60000 };
    await page.goto(new URL('一个人过夜-v33.html', root).href, ready);
    await page.waitForFunction(() => globalThis.V33UI && document.getElementById('draw').children.length > 20, null, ready);

    const probe = () => page.evaluate(() => {
      const svg = document.getElementById('draw');
      const texts = [...svg.querySelectorAll('text')].map(node => {
        const b = node.getBBox();
        return { text: node.textContent, x: b.x, y: b.y, w: b.width, h: b.height };
      });
      const solids = [...svg.querySelectorAll('[data-who]')].map(node => {
        const b = node.getBBox();
        return { who: node.dataset.who, x: b.x, y: b.y, w: b.width, h: b.height, sw: Number(node.getAttribute('stroke-width')) };
      });
      const objects = [...svg.querySelectorAll('[data-object]')].map(node => {
        const b = node.getBBox();
        return { where: node.dataset.object, x: b.x, y: b.y, w: b.width, h: b.height };
      });
      return {
        version: globalThis.V33.version, texts, solids, objects, viewBox: svg.getAttribute('viewBox'),
        height: Number(svg.getAttribute('height')),
        docWidth: document.documentElement.scrollWidth, viewport: innerWidth,
        nan: [...svg.querySelectorAll('*')].filter(n => [...n.attributes].some(a => String(a.value).includes('NaN'))).length,
      };
    });
    say('读图');
    const shot = await probe();
    say('文字/人形/落点判定');
    assert.equal(shot.version, 'v33-2');
    assert.deepEqual(errors, []);
    assert.equal(shot.nan, 0, '图里出现 NaN 属性');
    assert.ok(shot.docWidth <= shot.viewport, `桌面横向溢出 ${shot.docWidth} > ${shot.viewport}`);

    // 竖直方向：文字带之间不许压住别人；文字也不许压在人形或实心件上。
    // 车壳 polygon 是背景内填（文字本来就写在车内），不算“压住”。
    const solidsRects = (await page.evaluate(() => {
      const svg = document.getElementById('draw');
      return [...svg.querySelectorAll('rect,line')].map(n => {
        if (typeof n.getBBox !== 'function') return null;
        const b = n.getBBox();
        return { x: b.x, y: b.y, w: b.width, h: b.height, tag: n.tagName };
      }).filter(Boolean).filter(b => b.w > 1.5 && b.h > 1.5);
    })).filter(r => r.tag !== 'polygon');
    for (const t of shot.texts) {
      if (t.w <= 0 || t.text.length <= 4) continue;
      for (const r of solidsRects) {
        const overlapX = Math.min(t.x + t.w, r.x + r.w) - Math.max(t.x, r.x);
        const overlapY = Math.min(t.y + t.h, r.y + r.h) - Math.max(t.y, r.y);
        assert.ok(!(overlapX > 1 && overlapY > 1), `文字压住图形：${t.text}（${r.tag}）`);
      }
    }

    // 第二道：文字之间。
    const within = (a, b, pad = 0) => a.y + pad < b.y + b.h && b.y + pad < a.y + a.h;
    const labels = shot.texts.filter(t => t.w > 0);
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i], b = labels[j];
      if (a.text === b.text) continue;
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      // 允许虚线/编号这类有意贴在实体旁的小标注，但正文注脚之间必须分开。
      if (overlapX > 0 && overlapY > 0 && a.text.length > 6 && b.text.length > 6) {
        assert.fail(`图内两段文字重叠：${a.text} / ${b.text}`);
      }
    }
    // 图上文字也不许超出图幅：窄屏滑到最左时首字仍要完整。
    for (const t of labels) {
      assert.ok(t.x >= 0 && t.x + t.w <= 740, `文字超出图幅：${t.text}（${Math.round(t.x)}–${Math.round(t.x + t.w)}）`);
      if (t.text.length <= 6) continue;
      for (const s of shot.solids) {
        const overlapX = Math.min(t.x + t.w, s.x + s.w) - Math.max(t.x, s.x);
        const overlapY = Math.min(t.y + t.h, s.y + s.h) - Math.max(t.y, s.y);
        assert.ok(!(overlapX > 0 && overlapY > 0), `文字压住人形：${t.text} / ${s.who}`);
      }
    }

    // 两个落点：前落点要真的落在脚坑里、并包住前排落定足中线；后落点落在床面余段。
    assert.deepEqual(shot.objects.map(o => o.where).sort(), ['front', 'rear']);
    const front = shot.objects.find(o => o.where === 'front');
    const rear = shot.objects.find(o => o.where === 'rear');
    assert.ok(front.x >= 0 && rear.x > front.x, '前落点应在车头侧、床尾落点在其后');
    const geo = await page.evaluate(() => {
      const V = globalThis.V33, s = V['小床'];
      const foot = s.pose.find(p => p.who === '前排').caps.find(c => c.nm === '足');
      const t = globalThis.V33UI.trial(s, 'front');
      const inside = p => ['x', 'y', 'z'].every((k, i) => p[i] > t[k][0] && p[i] < t[k][1]);
      return { foot: [foot.a, foot.b], inside: [inside(foot.a), inside(foot.b)],
        hits: globalThis.V33UI.hitsFoot(s), gap: globalThis.V33UI.gapToLying(s),
        notch: globalThis.V33UI.notch(s) };
    });
    assert.deepEqual(geo.inside, [true, true], '试放件应包住前排两只足胶囊端点');
    assert.equal(geo.hits, true);
    assert.equal(R(geo.gap), 50);
    assert.deepEqual(geo.notch.x, [2050, 2150]);
    assert.equal(R(geo.notch.clear), 350);

    // 图与数据必须一致：大床/小床/升顶三行的床长与净高都来自同一份导出。
    const expected = [
      R(committed['大床'].bed[1] - committed['大床'].bed[0]),
      R(committed['小床'].bed[1] - committed['小床'].bed[0]),
    ];
    assert.deepEqual(expected, [2770, 2310]);
    assert.equal(R(committed['小床'].fit.used), 1786);
    assert.equal(R(committed['大床'].fit.used), 1786);
    // 站立净高只在升顶那一帧成立；小床/大床本帧没有这个读数，不能被当成 0 或 1830。
    assert.equal(committed['小床'].standClear, null);
    assert.equal(R(committed.raised.standClear), 1830);
    assert.equal(committed.raised.top, 2640);
    assert.equal(committed['小床'].top, 1900);
    assert.deepEqual(committed.raised.roofSpans.map(([x]) => R(x)), [1565, 4400]);
    assert.deepEqual(committed.raised.opening, committed['小床'].opening);

    await fs.writeFile(path.join(out, 'desktop.png'), '');
    await page.locator('figure').screenshot({ path: path.join(out, 'desktop.png') });

    // 320 px：不许横向溢出；图改横向滑动而不是把正文挤成一条缝。
    const phone = await browser.newPage({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    phone.on('pageerror', e => errors.push(e.message));
    phone.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await phone.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await phone.goto(new URL('一个人过夜-v33.html', root).href, ready);
    await phone.waitForFunction(() => globalThis.V33UI && document.getElementById('draw').children.length > 20, null, ready);
    const narrow = await phone.evaluate(() => {
      const scroller = document.querySelector('.scroller');
      const svg = document.getElementById('draw');
      const rendered = svg.getBoundingClientRect().width;
      const hintNode = document.getElementById('scrollHint');
      const hint = getComputedStyle(hintNode).display;
      const hintText = hintNode.textContent;
      // 图上最小的注脚字号换算成实际像素：必须还看得清（≥ 9 px）。
      const vb = svg.viewBox.baseVal.width;
      const minFontPx = 11 * rendered / vb;
      return { docWidth: document.documentElement.scrollWidth, viewport: innerWidth,
        rendered: Math.round(rendered), minFontPx: Math.round(minFontPx * 10) / 10, hint, hintText,
        label: scroller.getAttribute('aria-label'), tabIndex: scroller.tabIndex,
        scrollable: scroller.scrollWidth > scroller.clientWidth + 1 };
    });
    assert.ok(narrow.docWidth <= narrow.viewport, `手机横向溢出 ${narrow.docWidth} > ${narrow.viewport}`);
    assert.notEqual(narrow.hint, 'none', '窄屏应提示图可横向滑动');
    assert.match(narrow.label, /可横向滚动/, '窄屏读屏名称应说明可滚动');
    assert.match(narrow.hintText, /方向键/, '窄屏提示应同时说明键盘也可用');
    assert.equal(narrow.tabIndex, 0, '窄屏图应在 Tab 路线里');
    assert.ok(narrow.rendered >= 660 || !narrow.scrollable, `窄屏图宽只有 ${narrow.rendered} px，却没有横向滑动`);
    assert.ok(narrow.minFontPx >= 9, `窄屏注脚字号只有 ${narrow.minFontPx} px`);
    // 最窄可见窗：任何一句都必须在某个滚动位置能整段读完，不能永久被裁。
    const lines = await phone.evaluate(() => {
      const svg = document.getElementById('draw');
      const scroller = document.querySelector('.scroller');
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      const window = scroller.clientWidth;
      return { window: Math.round(window), widest: [...svg.querySelectorAll('text')]
        .map(n => ({ text: n.textContent, px: Math.round(n.getBBox().width * scale) }))
        .sort((a, b) => b.px - a.px).slice(0, 5) };
    });
    for (const line of lines.widest) {
      assert.ok(line.px <= lines.window,
        `320 px 可见窗 ${lines.window} px，但「${line.text}」宽 ${line.px} px，永远读不全`);
    }
    // 图外说明必须覆盖图上编号与关键读数，且不进 SVG（不需要横滑就能读）。
    const notes = await phone.evaluate(() => [...document.querySelectorAll('#drawNotes li')].map(li => li.innerText));
    assert.ok(notes.length >= 5, `图外说明只有 ${notes.length} 条`);
    const notesText = notes.join('\n');
    for (const needle of ['2770', '1786', '969', '1380–1680', '4000–4300', '50 mm', '100 mm', '350 mm', '1830', '25 mm', '80 mm']) {
      assert.match(notesText, new RegExp(needle), `图外说明缺少 ${needle}`);
    }
    // 编号必须在图上，说明必须在图外：两边都不能缺。
    const marks = await phone.evaluate(() => [...document.querySelectorAll('#draw [data-object]')].map(n => n.dataset.object));
    assert.deepEqual(marks.sort(), ['front', 'rear']);
    // 键盘：焦点进图后，右方向键能滚到车尾；此时读屏名称也应说明可滚动。
    await phone.locator('.scroller').focus();
    await phone.keyboard.press('ArrowRight');
    await phone.waitForTimeout(200);
    const keys = await phone.evaluate(() => {
      const scroller = document.querySelector('.scroller');
      return { left: Math.round(scroller.scrollLeft), focused: document.activeElement === scroller,
        label: scroller.getAttribute('aria-label') };
    });
    assert.equal(keys.focused, true, '方向键前图应可聚焦');
    assert.ok(keys.left > 20, `右方向键应真的滚动图，实际 ${keys.left} px`);
    assert.match(keys.label, /可横向滚动/);
    say('手机 320 px 截图');
    // 上面的键盘测试会把图滚到中间；截图必须回到车头端，否则看到的不是用户的第一眼。
    await phone.evaluate(() => { document.querySelector('.scroller').scrollLeft = 0; });
    await phone.waitForTimeout(150);
    await phone.locator('figure').screenshot({ path: path.join(out, 'phone.png') });

    // 中间宽度（平板/半屏）：图确实装不下时，提示必须出现；装得下时不许出现。
    say('中间宽度扫描');
    const bands = [];
    for (const width of [661, 720, 800, 900]) {
      await phone.setViewportSize({ width, height: 800 });
      await phone.waitForTimeout(120);
      bands.push(await phone.evaluate(() => {
        const scroller = document.querySelector('.scroller');
        const hint = document.getElementById('scrollHint');
        const shown = !hint.hidden && getComputedStyle(hint).display !== 'none';
        const overflow = scroller.scrollWidth - scroller.clientWidth;
        return { width: innerWidth, overflow: Math.round(overflow), hint: shown,
          label: scroller.getAttribute('aria-label'), tabIndex: scroller.tabIndex,
          docOverflow: document.documentElement.scrollWidth - innerWidth };
      }));
    }
    for (const band of bands) {
      assert.equal(band.hint, band.overflow > 1,
        `${band.width} px：溢出 ${band.overflow} px 与滑动提示 ${band.hint ? '显示' : '隐藏'}不一致`);
      assert.ok(band.overflow <= 1 || band.hint, `${band.width} px 右边缘被裁却没有任何滑动提示`);
      assert.ok(band.docOverflow <= 0, `${band.width} px 整页横向溢出 ${band.docOverflow} px`);
      assert.equal(/可横向滚动/.test(band.label), band.overflow > 1,
        `${band.width} px：读屏名称与溢出状态不一致（${band.label}）`);
      assert.equal(band.tabIndex === 0, band.hint,
        `${band.width} px：Tab 路线与溢出状态不一致`);
    }
    assert.ok(bands.some(b => b.overflow > 1), '中间宽度样本里应至少有一个确实装不下的情形');
    assert.ok(bands.some(b => b.overflow <= 1), '中间宽度样本里应至少有一个装得下的情形');
    await phone.setViewportSize({ width: 320, height: 720 });
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(out, 'measurements.json'),
      JSON.stringify({ data: committed, geometry: geo, desktop: shot, narrow, bands, errors }, null, 2) + '\n');
    console.log(`通过：v27 导出逐项一致、三行图与读数、两个落点、无文字压人、桌面 1280、手机 320 px 与 661–900 px 横向装裁；${out}`);
  } finally { await browser.close(); }
});
