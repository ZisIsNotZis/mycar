// 门禁：夜里出口 v34。
//
// 这一片最容易出的错是「把假设画成已实现的门」，所以门禁的第一组判据不是版面，
// 而是**来源**：v27 重跑出来的数与提交数据逐项一致；图上每个金色元素都必须是
// 虚线的假设；每个滑块都必须在标签里写清「假设/未知」；真值锚一个都不许被滑块动。
//
// 第二组是 v33 遗留下来的两件：SVG 必须有与 viewBox 同比例的固有宽高（打印/等比
// 缩放不变形），以及文字不压图形、不互相压、不出图幅。
//
// 第三组是「滑块确实在读」：改一个输入，结论数字必须跟着变；两条能翻的必须真翻得过去。
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { launchChromium, runGuarded } from './lib/browser.mjs';
import { capture } from './capture-exit-v34.mjs';

const root = new URL('../', import.meta.url);
const out = path.resolve(process.argv[2] ?? '.tmp/v34-check');
const R = Math.round;
const pageUrl = new URL('夜里出口-v34.html', root).href;

const readData = async () => {
  const text = await fs.readFile(new URL('assets/v34-exit-data.js', root), 'utf8');
  return JSON.parse(text.replace(/^[\s\S]*?globalThis\.V34=/, '').replace(/;\s*$/u, ''));
};

await runGuarded(async () => {
  await fs.mkdir(out, { recursive: true });
  const say = m => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
  say('读取已提交数据');
  const committed = await readData();
  const { browser } = await launchChromium({ retries: 6 });
  const errors = [];
  try {
    say('重跑 v27 导出并与提交数据逐项比较');
    const fresh = await capture({ browser });
    assert.deepEqual(fresh, committed, 'v34 数据与 v27 停稳状态不一致：若是有意改动，跑 capture-exit-v34.mjs --write 并复核图');

    // ── 真值锚：滑块动不到这些数，页面也不许另算 ─────────────────────
    assert.equal(committed.L, 4460);
    assert.equal(committed.W, 1800);
    assert.equal(committed.floor, 460);
    assert.equal(committed.seat, 810);
    assert.equal(committed.ceil, 1900);
    assert.deepEqual(committed.frontWell, [1240, 1690]);
    assert.deepEqual(committed.rearWell, [2050, 2460]);
    assert.deepEqual(committed.deck, [3570, 4460]);
    assert.equal(R(committed.bedFit.x[1]), 3950);
    // v27 里根本没有门的任何数：数据文件里出现这些键就说明有人把假设写进了真值。
    for (const forbidden of ['doorW', 'doorX', 'hinge', 'sill', 'sweep', 'threshold']) {
      assert.ok(!(forbidden in committed), `数据里出现了 v27 没有的 ${forbidden}：假设不能进真值`);
    }

    // ── 两个 README 都要能进这一页 ──────────────────────────────────
    for (const name of ['README.md', 'README.zh-CN.md']) {
      const md = await fs.readFile(new URL(name, root), 'utf8');
      assert.match(md, /\]\(夜里出口-v34\.html\)/, `${name} 缺 v34 入口`);
    }
    const plan = await fs.readFile(new URL('docs/plan/夜间出口.md', root), 'utf8');
    assert.match(plan, /\]\(\.\.\/\.\.\/夜里出口-v34\.html\)/, '计划页缺入口链接');
    assert.match(plan, /\]\(\.\.\/\.\.\/蓝图-v27\.html\)/, '计划页缺 v27 链接');

    const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    const ready = { timeout: 60000 };
    await page.goto(pageUrl, ready);
    await page.waitForFunction(() => globalThis.V34UI && document.getElementById('draw').children.length > 15, null, ready);

    say('来源判据：假设不许画成门');
    const provenance = await page.evaluate(() => {
      const svg = document.getElementById('draw');
      const labels = [...svg.querySelectorAll('text')].map(n => n.textContent);
      const assumed = [...svg.querySelectorAll('[data-assumed]')].map(n => ({
        key: n.dataset.assumed, dash: n.getAttribute('stroke-dasharray') || '',
        fillIsHatch: (n.getAttribute('fill') || '').includes('hatch'),
      }));
      const truth = [...svg.querySelectorAll('[data-truth]')].map(n => n.dataset.truth);
      const unknown = [...svg.querySelectorAll('[data-unknown]')].map(n => n.dataset.unknown);
      // 图上不许出现「门」字：这一页没有任何一扇门被画出来。
      const doorWords = labels.filter(t => /门|铰链|扫掠/.test(t));
      return { assumed, truth, unknown, doorWords, labels };
    });
    assert.ok(provenance.assumed.length >= 2, '图上应至少有两处假设（侧围、尾壁）');
    for (const a of provenance.assumed) {
      assert.ok(a.dash, `假设 ${a.key} 没画成虚线，读者会当成实物`);
      assert.equal(a.fillIsHatch, true, `假设 ${a.key} 没上斜线填充`);
    }
    assert.deepEqual(provenance.doorWords, [], `图上出现了门/铰链/扫掠字样：${provenance.doorWords.join(' / ')}`);
    assert.ok(provenance.truth.includes('frontWell') && provenance.truth.includes('rearWell'), '图缺脚坑真值');
    assert.ok(provenance.unknown.includes('backWidth'), '图应把「直背横向宽度未知」单独标出');

    say('输入判据：每个滑块都写明来源');
    const inputs = await page.evaluate(() => [...document.querySelectorAll('input[data-param]')].map(el => {
      const label = el.closest('label');
      const tagNode = label && label.querySelector('.tag');
      return { key: el.dataset.param, min: el.min, max: el.max, value: el.value,
        tag: tagNode ? tagNode.textContent.trim() : null,
        out: (label && label.querySelector('output') ? label.querySelector('output').textContent : null) };
    }));
    assert.ok(inputs.length >= 8, `可调输入只有 ${inputs.length} 个`);
    // 「72 mm」不许拆成两行：用 Range 量每个回显的前半段与整体是否同一行。
    // 一行时，单位那一段与数字在同一「行盒」里：它的顶不会掉到整个盒子的下半截。
    // 拆行时单位会整段落到下一行，顶部明显更低。用这个判，比比 bottom 稳（行内对齐会差）。
    const split = await page.evaluate(() => [...document.querySelectorAll('output[data-out]')]
      .filter(el => {
        const text = el.textContent.trim();
        const space = text.indexOf(' ');
        if (space < 0) return false;
        const r = document.createRange();
        r.setStart(el.firstChild, space + 1);
        r.setEnd(el.firstChild, text.length);
        const unit = r.getBoundingClientRect(), box = el.getBoundingClientRect();
        return unit.top - box.top > box.height * 0.45;
      })
      .map(el => `${el.dataset.out}=${el.textContent}`));
    assert.deepEqual(split, [], `这些回显把数字和单位拆到了两行：${split.join(', ')}`);
    for (const i of inputs) {
      assert.ok(i.tag && /假设|未知/.test(i.tag), `输入 ${i.key} 没有标「假设/未知」`);
      assert.match(i.out || '', /^\d+ mm$/, `输入 ${i.key} 的回显不是毫米读数：${i.out}`);
    }
    // 页面上必须有一句明确的「未验」声明。
    const bodyText = await page.evaluate(() => document.body.innerText);
    for (const needle of ['承载未验', '实车通行未验', '抓稳未验', '假设', '真值']) {
      assert.ok(bodyText.includes(needle), `页面缺少声明「${needle}」`);
    }
    // 不许把假设写成已经实现的出口。但「不是已实现的」是**反对**这句话，不能算违规：
    // 逐个出现位置看它前面有没有否定词——裸查子串会冤枉原文。
    const NEG = /[不非未没无]\s*$/u;
    for (const word of ['已实现', '已做成', '实测门宽', '门净宽']) {
      for (let at = bodyText.indexOf(word); at >= 0; at = bodyText.indexOf(word, at + 1)) {
        const before = bodyText.slice(Math.max(0, at - 10), at).replace(/\s+/gu, '');
        const after = bodyText.slice(at, at + word.length + 8);
        assert.ok(/(?:不是|并非|不算|未|没有|无)$/u.test(before), `页面把假设写成了实物：「…${before}${after}…」`);
      }
    }

    say('滑块判据：改输入必须改结论');
    const readState = () => page.evaluate(() => {
      const t = id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim();
      const p = globalThis.V34M.readInputs();
      const lat = globalThis.V34M.lateral(p), rear = globalThis.V34M.rearApproach(p), sit = globalThis.V34M.sitUp(p);
      return { sit: t('v-sit'), side: t('v-side'), rear: t('v-rear'),
        nums: [Math.round(lat.clearOne), Math.round(rear.gapToRear), Math.round(sit.kneePastSeat)] };
    });
    const base = await readState();
    assert.deepEqual(base.nums, [772, 430, 376], `默认假设下的三个读数变了：${base.nums}`);
    const setParam = async (key, value) => {
      await page.evaluate(([k, v]) => {
        const el = document.querySelector(`input[data-param="${k}"]`);
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, [key, value]);
      await page.waitForTimeout(60);
    };
    await setParam('sideSkin', 200);
    const thick = await readState();
    assert.equal(thick.nums[0], 772 - 130, '侧围加厚 130 后单向净空没有同步减少');
    assert.notEqual(thick.side, base.side, '侧围变了，卡片文字却没变');
    await setParam('sideSkin', 70);
    await setParam('rearSkin', 300);
    const deep = await readState();
    assert.equal(deep.nums[1], 430 - 220, '尾壁加厚 220 后尾端净距没有同步减少');
    await setParam('rearSkin', 80);
    await setParam('turn', 0);
    const upright = await readState();
    assert.equal(upright.nums[2], 0, '前倾角 0° 时膝不该越出座面前沿');
    await setParam('turn', 70);
    assert.deepEqual((await readState()).nums, base.nums, '把输入调回默认值后读数没有回到原样（说明状态被写死）');

    say('方向判据：躺姿是头朝车尾，不许再把 e.hi 当趾端');

    // 这一条是**源码层**，不是像素层：直接读产生图的那段代码。它便宜、没有浏览器也能跑，
    // 但只有本段末尾那条 PNG 哈希判据才能证明「图里真的是这句话」。
    const exitSrc = await fs.readFile(new URL('assets/v34-exit.js', root), 'utf8');
    const note6 = exitSrc.split('\n').find(l => l.includes("'⑥尾端净距'"));
    assert.ok(note6, '源码里找不到第 ⑥ 条的注脚');
    assert.ok(/头朝车尾/.test(note6), '第 ⑥ 条源码没写「头朝车尾」');
    assert.ok(/headEnd/.test(note6) && /toeEnd/.test(note6), '第 ⑥ 条源码没有同时写头端与趾端');
    assert.ok(!/趾端\s*x\$\{R\(rear\.headEnd\)\}/.test(note6), '第 ⑥ 条源码把 e.hi（头端）又当成了趾端');
    const orient = await page.evaluate(() => {
      const M = globalThis.V34M, V = M.V;
      const r = M.rearApproach();
      const toe = V.lying.caps.find(c => c.nm === '足').b[0];
      return { headEnd: Math.round(r.headEnd), toeEnd: Math.round(r.toeEnd),
        gapToRear: Math.round(r.gapToRear), toeToRear: Math.round(r.toeToRear),
        toeTruth: Math.round(toe), bodyText: document.body.innerText };
    });
    // 头端 = 头心 + 头半径，这是 v27 的 e.hi；趾端 = 足胶囊的 b 端。两个都必须钉住。
    assert.equal(orient.headEnd, 3950, `头端算成了 ${orient.headEnd}，与 v27 的 e.hi 不符`);
    assert.equal(orient.toeEnd, orient.toeTruth, '趾端没有取足胶囊的 b 端');
    assert.equal(orient.gapToRear, 430, `头端到内衬应剩 430，实际 ${orient.gapToRear}`);
    assert.equal(orient.toeToRear, 2176, `趾端到内衬应剩 2176，实际 ${orient.toeToRear}`);
    // 页面上必须明说「头朝车尾」，且不许再说「趾端到内衬 430」。
    assert.ok(/头朝车尾|头贴车尾/.test(orient.bodyText), '页面没有说明躺姿哪一端朝尾门');
    assert.ok(!/趾端到内衬/.test(orient.bodyText), '页面仍在说「趾端到内衬」，方向写反了');

    say('已发布 v33 的更正：原文保留、更正段可查、结论里不许再留错话');
    const soloPath = new URL('docs/plan/单人过夜.md', root);
    const solo = await fs.readFile(soloPath, 'utf8');
    const soloHead = solo.split('## 更正（')[0];
    assert.ok(solo.includes('## 更正（'), 'v33 计划页没有更正段：读者看不到自己被改了什么');
    // 原文必须**一字未动**地留在更正段里，否则读者认不出改的是哪一句。
    assert.ok(/#?\s*>?\s*一处要挪脚，一处只能贴着躺姿脚端/.test(solo),
      '更正段里没有原句（或原句被改写）：读者无法对照');
    // 位置区分：结论正文里不许再出现那句；只许出现在更正段内。
    assert.ok(!soloHead.includes('贴着躺姿脚端'), '正文结论里仍有「贴着躺姿脚端」，只该留在更正段内作原文');
    assert.ok(/一处要挪脚，一处只能贴着躺姿的尾向一端/.test(soloHead), '正文结论没有换成不含方向的写法');
    // 四个数必须都在：头端 3950 / 趾端 2204 / 头端到内衬 430 / 趾端到内衬 2176。
    for (const needle of ['x3950', 'x2204', '430', '2176', '头朝车尾', 'e.hi']) {
      assert.ok(solo.includes(needle), `v33 更正缺少 ${needle}`);
    }
    assert.ok(!/趾端[^\n]{0,12}x3950/.test(solo), '更正里仍把 3950 叫作趾端');
    assert.ok(/头端[^\n]{0,12}x3950/.test(solo), '更正里没有把 3950 钉成头端');

    say('放物判据：两处试放的结果与 v27 真值一致');
    const placeP = await page.evaluate(() => {
      const P = globalThis.V34P;
      if (!P) return null;
      const p = { ...globalThis.V34M.readInputs() };
      const v = P.verdicts(p);
      return { hasP: true, fwOk: v.frontWell.ok, fwHits: v.frontWell.hits.map(h => h.nm),
        btOk: v.bedTail.ok, tbSpan: v.bedTail.tb.span, tbSlack: v.bedTail.tb.slack,
        orient: v.orientation };
    });
    assert.ok(placeP && placeP.hasP, '页面没有加载放物模型（v34-placement.js）');
    // v33 已判死的第一条：前脚坑压前排落定足。这一片必须得到同一个结论。
    assert.equal(placeP.fwOk, false, '前脚坑居然判合格了——v33 的负结果被丢掉');
    assert.ok(placeP.fwHits.includes('足'), `前脚坑应压到落定足，实际碰 ${placeP.fwHits.join('、')}`);
    assert.equal(placeP.btOk, true, '默认件在床尾应形状上放得下');
    assert.equal(placeP.tbSpan, 430, `头端→内衬的可用段应为 430，实际 ${placeP.tbSpan}`);
    assert.equal(placeP.tbSlack, 130, `300 长件应剩 130，实际 ${placeP.tbSlack}`);
    assert.deepEqual(placeP.orient, { headToRear: true, headEnd: 3950, toeEnd: 2204 }, '方向字段不对');

    say('「侧门未知」的最小清单：只列缺什么，不给估值');
    const miss = await page.evaluate(() => [...document.querySelectorAll('#missingList li')].map(li => li.innerText));
    assert.ok(miss.length >= 5, `缺失清单只有 ${miss.length} 条`);
    const missText = miss.join('\n');
    for (const needle of ['x 区间', '门槛离地高度', '内凸', '扫掠', '横向宽度']) {
      assert.ok(missText.includes(needle), `缺失清单没有列出「${needle}」`);
    }
    // 每条都必须写「从哪来」，否则清单只是抱怨。
    assert.equal(miss.filter(l => /来源/.test(l)).length, miss.length, '有缺失项没写来源');
    // 清单里不许出现倒填进来的估值（这些数在 v27 里根本不存在）。
    const NUM = miss.map(l => (l.match(/\d+\s*mm/g) || []));
    assert.deepEqual(NUM, miss.map(() => []), `缺失清单里出现了具体毫米估值：${JSON.stringify(NUM)}`);

    say('打印判据：固有高宽比 = viewBox 比例');
    const printInfo = await page.evaluate(() => {
      const svg = document.getElementById('draw');
      const vb = svg.viewBox.baseVal;
      const rect = svg.getBoundingClientRect();
      const attrW = Number(svg.getAttribute('width')), attrH = Number(svg.getAttribute('height'));
      return { vb: [vb.width, vb.height], attr: [attrW, attrH], rendered: [rect.width, rect.height],
        hasHeight: svg.hasAttribute('height') };
    });
    assert.equal(printInfo.hasHeight, true, 'SVG 没有固有 height：打印/等比缩放会变形（v33 遗留缺陷）');
    const vbRatio = printInfo.vb[0] / printInfo.vb[1];
    const attrRatio = printInfo.attr[0] / printInfo.attr[1];
    const drawnRatio = printInfo.rendered[0] / printInfo.rendered[1];
    assert.ok(Math.abs(attrRatio - vbRatio) < 0.002, `固有宽高比 ${attrRatio.toFixed(4)} ≠ viewBox ${vbRatio.toFixed(4)}`);
    assert.ok(Math.abs(drawnRatio - vbRatio) / vbRatio < 0.01, `屏幕渲染比例 ${drawnRatio.toFixed(4)} 与 viewBox ${vbRatio.toFixed(4)} 差超过 1%`);
    // 真按打印媒体渲一遍：高度仍由比例决定，且没有把整张图压成 0 或拉满一页。
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(120);
    const printed = await page.evaluate(() => {
      const svg = document.getElementById('draw');
      const vb = svg.viewBox.baseVal, r = svg.getBoundingClientRect();
      return { ratio: r.width / r.height, vbRatio: vb.width / vb.height, w: Math.round(r.width), h: Math.round(r.height) };
    });
    await page.emulateMedia({ media: 'screen' });
    assert.ok(printed.h > 40, `打印媒体下图高只有 ${printed.h} px`);
    assert.ok(Math.abs(printed.ratio - printed.vbRatio) / printed.vbRatio < 0.01,
      `打印媒体下比例 ${printed.ratio.toFixed(4)} 与 viewBox ${printed.vbRatio.toFixed(4)} 不一致（会变形）`);

    say('版面判据：文字不压图形、不互压、不出图幅');
    const layout = await page.evaluate(() => {
      const svg = document.getElementById('draw');
      const all = [...svg.querySelectorAll('*')];
      const texts = [...svg.querySelectorAll('text')].map(n => {
        const b = n.getBBox();
        // 记下它在文档里的绘制次序：只有**后画**的块才能盖住它。
        return { text: n.textContent, x: b.x, y: b.y, w: b.width, h: b.height, at: all.indexOf(n) };
      });
      const solids = [...svg.querySelectorAll('rect,line')].map(n => {
        const b = n.getBBox();
        return { tag: n.tagName, x: b.x, y: b.y, w: b.width, h: b.height, unknown: n.dataset.unknown || '',
          assumed: n.dataset.assumed || '',
          fill: n.getAttribute('fill') || '', at: all.indexOf(n),
          // 只有**不透明**的块才能真的盖住字。空心虚线框（脚坑/总宽）本来就该把标签装在框里，
          // 把它当成「压住」会逼人把标签挪到框外，反而更难读。
          opaque: (n.tagName === 'rect') && !(n.getAttribute('fill') || '').includes('hatch')
            && Number(n.getAttribute('fill-opacity') ?? 1) >= 0.5 };
      }).filter(r => r.w > 1.5 && r.h > 1.5);
      const vb = svg.viewBox.baseVal;
      return { texts, solids, vb: [vb.width, vb.height], nan: [...svg.querySelectorAll('*')]
        .filter(n => [...n.attributes].some(a => String(a.value).includes('NaN'))).length };
    });
    assert.equal(layout.nan, 0, '图里出现 NaN 属性');
    const overlap = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5
      && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
    for (const t of layout.texts) {
      assert.ok(t.x >= 0 && t.x + t.w <= layout.vb[0] + 0.5, `文字出图幅：${t.text}（${R(t.x)}–${R(t.x + t.w)}）`);
      for (const s of layout.solids) {
        // 先画的字被后画的实心块盖住 = 真看不见（这一片踩过两次：地板标注被尾仓矩形埋掉）。
        if (s.tag === 'line' || !s.opaque || s.at < t.at) continue;
        assert.ok(!overlap(t, s), `文字被后画的实体盖住：${t.text}`);
      }
    }
    const labels = layout.texts.filter(t => t.w > 0);
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i], b = labels[j];
      if (a.text === b.text && Math.abs(a.y - b.y) < 1) continue;   // 图例里同字重复不算
      assert.ok(!overlap(a, b), `图内两段文字重叠：${a.text} / ${b.text}`);
    }

    say('桌面截图');
    await page.screenshot({ path: path.join(out, 'desktop.png'), fullPage: true });
    await page.locator('figure').screenshot({ path: path.join(out, 'desktop-figure.png') });

    say('手机 320 px');
    const phone = await browser.newPage({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    phone.on('pageerror', e => errors.push(e.message));
    phone.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await phone.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await phone.goto(pageUrl, ready);
    await phone.waitForFunction(() => globalThis.V34UI && document.getElementById('draw').children.length > 15, null, ready);
    const narrow = await phone.evaluate(() => {
      const scroller = document.querySelector('.scroller');
      const svg = document.getElementById('draw');
      const parts = ['俯视（x–z）：座舱前段', '侧向（x–y）：车尾'].map(t =>
        [...svg.querySelectorAll('text')].find(n => n.textContent === t));
      const boxes = parts.map(n => n.getBBox());
      const vb = svg.viewBox.baseVal;
      const scale = svg.getBoundingClientRect().width / vb.width;
      const sizes = [...svg.querySelectorAll('text')].map(n => Number(n.getAttribute('font-size')) || 0);
      return { docW: document.documentElement.scrollWidth, vp: innerWidth,
        overflowX: scroller.scrollWidth - scroller.clientWidth,
        svgW: Math.round(svg.getBoundingClientRect().width),
        vpH: Math.round(svg.getBoundingClientRect().height),
        // 叠放 = 第二块板的标题在第一块板的图幅下沿之下。
        secondBelowFirst: boxes[1].y > boxes[0].y + 40,
        // 1:1 绘制，所以比例应该正好是 1，字号不缩水。
        scale: Math.round(scale * 100) / 100,
        minFont: Math.round(Math.min(...sizes) * scale * 10) / 10 };
    });
    assert.ok(narrow.docW <= narrow.vp, `320 px 整页横向溢出 ${narrow.docW} > ${narrow.vp}`);
    assert.ok(narrow.overflowX <= 1, `320 px 图仍需要横滑 ${narrow.overflowX} px`);
    assert.ok(narrow.svgW <= narrow.vp, `320 px 图画得比屏还宽：${narrow.svgW}`);
    assert.equal(narrow.secondBelowFirst, true, '320 px 两块投影应上下叠放，不是挤成左右两根窄条');
    assert.ok(Math.abs(narrow.scale - 1) < 0.02, `320 px 图不是 1:1 绘制：比例 ${narrow.scale}`);
    assert.ok(narrow.minFont >= 10, `320 px 图上最小字号只有 ${narrow.minFont} px`);
    const notes = await phone.evaluate(() => [...document.querySelectorAll('#drawNotes li')].map(li => li.innerText));
    assert.ok(notes.length >= 6, `图外注脚只有 ${notes.length} 条`);
    const noteText = notes.join('\n');
    for (const needle of ['1240–1690', '2050', '410', '100', '3570–4460', '3950', '40 mm']) {
      assert.ok(noteText.includes(needle), `图外注脚缺少 ${needle}`);
    }
    // 表格在窄屏上不许把每格挤成细条：要么真能读，要么已经改成一行一张卡片。
    const cells = await phone.evaluate(() => [...document.querySelectorAll('table td')].map(td => {
      const r = td.getBoundingClientRect();
      const text = td.innerText.replace(/\s+/gu, '');
      return { w: Math.round(r.width), h: Math.round(r.height), chars: text.length, display: getComputedStyle(td).display };
    }));
    for (const c of cells) {
      assert.ok(c.w >= 120 || c.display === 'block', `320 px 表格单元格只有 ${c.w} px 宽却被当成表列`);
    }
    await phone.locator('figure').screenshot({ path: path.join(out, 'phone-figure.png') });
    await phone.screenshot({ path: path.join(out, 'phone.png'), fullPage: true });

    say('宽度扫描：图始终装得下、始终 1:1、窄屏才叠放');
    const bands = [];
    for (const width of [320, 420, 500, 639, 640, 760, 900, 1280]) {
      await phone.setViewportSize({ width, height: 800 });
      await phone.waitForTimeout(220);
      bands.push(await phone.evaluate(() => {
        const scroller = document.querySelector('.scroller'), svg = document.getElementById('draw');
        // 每块板的真实范围：页面上给它的每个元素都打了 data-board，直接取并集。
        const partBox = ['0', '1'].map(idx => {
          const nodes = [...svg.querySelectorAll(`[data-board="${idx}"]`)].filter(n => typeof n.getBBox === 'function');
          const bs = nodes.map(n => n.getBBox()).filter(b => b.width || b.height);
          const y = Math.min(...bs.map(b => b.y)), bot = Math.max(...bs.map(b => b.y + b.height));
          return { y, height: bot - y };
        });
        const r = svg.getBoundingClientRect();
        return { w: innerWidth, svgW: Math.round(r.width), docOverflow: document.documentElement.scrollWidth - innerWidth,
          overflowX: scroller.scrollWidth - scroller.clientWidth, scale: Math.round(r.width / svg.viewBox.baseVal.width * 100) / 100,
          // 叠放 = 两块板在**纵向**上下首尾相接（第二块的顶在第一块的底之下）。
          stacked: partBox[1].y >= partBox[0].y + partBox[0].height,
          container: Math.round(r.width), ratio: Math.round(r.width / r.height * 1000) / 1000,
          // 叠放时第二块标题必须真的在**第一块图幅下沿**之后，不能只比标题位置。
          gap: Math.round(partBox[1].y - (partBox[0].y + partBox[0].height)),
          firstBottom: Math.round(partBox[0].y + partBox[0].height),
          secondTop: Math.round(partBox[1].y),
          vbRatio: Math.round(svg.viewBox.baseVal.width / svg.viewBox.baseVal.height * 1000) / 1000 };
      }));
    }
    for (const b of bands) {
      assert.ok(b.docOverflow <= 0, `${b.w} px 整页横向溢出 ${b.docOverflow}`);
      assert.ok(b.overflowX <= 1, `${b.w} px 图需要横滑 ${b.overflowX} px`);
      assert.ok(b.svgW <= b.w, `${b.w} px 图宽 ${b.svgW} 超过屏宽`);
      assert.ok(Math.abs(b.scale - 1) < 0.02, `${b.w} px 图不是 1:1：比例 ${b.scale}`);
      // 固有比例必须等于 viewBox 比例：这两条一起就是「打印不变形」的屏幕侧证据。
      assert.ok(Math.abs(b.ratio - b.vbRatio) / b.vbRatio < 0.01, `${b.w} px 渲染比例与 viewBox 不一致（会变形）`);
      // 版式阈值看的是**容器实测宽**（页宽减边距），不是视口宽。
      assert.equal(b.stacked, b.container < 640, `${b.w} px（容器 ${b.container}）叠放判断错了（实际 ${b.stacked ? '叠' : '并排'}）`);
      if (b.stacked) assert.ok(b.gap >= 10, `${b.w} px 两块板靠得太近（或叠住）：上下沿间距 ${b.gap} px（上块底 ${b.firstBottom}，下块顶 ${b.secondTop}）`);
    }
    assert.ok(bands.some(b => b.stacked) && bands.some(b => !b.stacked), '扫描里应同时出现叠放与并排两种版式');
    await phone.setViewportSize({ width: 320, height: 720 });
    assert.deepEqual(errors, []);

    // ── 证据图：判据在这一轮改过一次，读这段的人需要知道为什么 ──────────────
    //
    // 原判据是「六张已提交 PNG 必须与现在渲出来的逐字节一致（SHA-256）」，理由是「截图
    // 在这台机上是确定性的」。**那个前提是假的。** 实测（同一提交 `38ffc32`、同一份
    // `~/.cache/hypermaker-chrome/.../chrome-headless-shell` 149.0.7790.0、同一份
    // playwright 1.65.1，从同一干净导出连跑 5 次）：
    //   desktop.png 出现 3 种 SHA-256（bfdf58… / 3e748e… / d0f68a…），0/5 等于已提交的 491a2bc5；
    //   已提交 vs 现渲的像素 diff = 1526 px（0.038%），包围盒就是图例那一行文字。
    // 决定性的一条不是「跑几次不一致」，而是**同一提交里 `05-假设-默认.png` 与
    // `desktop-figure.png` 是同一元素、同一状态，却差同样的 1526 px** —— 连「同一次生成
    // 的两张图」都不一致 ⇒ 不存在确定性截图，判据的前提不成立。
    //
    // 所以这一层**降级为报告项**：照旧截图、照旧逐张算 SHA-256、照旧打印「已提交 vs 现渲」，
    // 但不再断言相等。降级不是放宽 —— 它原本要证明的事改由下面两条接住，而且这两条可复现：
    //   ① 图里的那句话：直接读图元素自己的文字（`#draw` 的 `<text>` 与 `#drawNotes` DOM），
    //      不经过像素；
    //   ② 图与文档的账：仓库里这六张 PNG 的 SHA-256 必须等于 RELEASE §8.2 表里写的短值，
    //      挡掉「换了图没改账」与「账写了新值、仓库里还是旧图」。
    // ②抓不住「图比页面旧」这一类 —— 那一点写在 RELEASE §8.8 的「仍未验」里，不假装抓得住。
    say('证据图：像素层（报告项，不断言）');
    const shootFigure = async name => page.locator('figure').screenshot({ path: path.join(out, name) });
    const RESET = async () => {
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('input[data-param]')) {
          el.value = el.defaultValue;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      await page.waitForTimeout(150);
    };
    await RESET();
    await shootFigure('05-假设-默认.png');
    await setParam('sideSkin', 200);
    await setParam('rearSkin', 300);
    await page.waitForTimeout(150);
    await shootFigure('06-假设-侧围200尾壁300.png');
    await RESET();

    const evidenceDir = new URL('evidence/2026-11-29-4460/v34/', root);
    const { createHash } = await import('node:crypto');
    const sha256 = async path => createHash('sha256').update(await fs.readFile(path)).digest('hex');
    const images = {};
    const drift = [];
    const NAMES = ['05-假设-默认.png', '06-假设-侧围200尾壁300.png', 'desktop.png', 'desktop-figure.png', 'phone.png', 'phone-figure.png'];
    for (const name of NAMES) {
      images[name] = { rendered: await sha256(path.join(out, name)) };
      images[name].committed = await sha256(new URL(name, evidenceDir)).catch(() => null);
      images[name].sameAsCommitted = images[name].committed === images[name].rendered;
      if (!images[name].sameAsCommitted) drift.push(`${name}（已提交 ${String(images[name].committed).slice(0, 12)} vs 现渲 ${images[name].rendered.slice(0, 12)}）`);
    }
    console.log(drift.length
      ? `报告项：${drift.length}/6 张与现渲不同 —— 这**不是**失败，像素层不可复现（理由见 §8.8）：${drift.join('；')}`
      : '报告项：6/6 张与现渲相同（偶然一致也只是报告项，不构成判据）');

    // ① 图里的那句话：读图自己的文字，不读像素。
    //    第 ⑥ 条的事实必须同时出现在图外注脚 DOM 与图内 `<text>` 标签里 —— 这两处都是
    //    产生这张图的那份代码写进去的，页面改了而图没重出，这里读到的仍是旧话。
    say('图内文字判据：第 ⑥ 条的方向与两个端点必须在图里读得到');
    const figureText = await page.evaluate(() => {
      const svg = document.getElementById('draw');
      const texts = [...svg.querySelectorAll('text')].map(n => n.textContent.trim());
      const notes = [...document.querySelectorAll('#drawNotes li')].map(li => li.innerText.trim());
      return { texts, notes, joined: texts.join('\n'), noteSix: notes.find(t => t.includes('⑥')) || '' };
    });
    assert.ok(figureText.noteSix, '图外注脚里找不到第 ⑥ 条');
    assert.ok(/头朝车尾/.test(figureText.noteSix), `第 ⑥ 条注脚没写「头朝车尾」：${figureText.noteSix.slice(0, 60)}`);
    for (const needle of ['3950', '2204', '430', '2176']) {
      assert.ok(figureText.noteSix.includes(needle), `第 ⑥ 条注脚缺数字 ${needle}：${figureText.noteSix.slice(0, 90)}`);
    }
    assert.ok(!/趾端[^\n]{0,12}3950/.test(figureText.noteSix), '第 ⑥ 条注脚仍把 3950 叫成趾端');
    assert.ok(figureText.texts.some(t => t.includes('◇头')), '图内没有标「◇头」的标签，方向在图上读不出');
    // 图内只标头端的**净距**（`⑥ 430`）与方向（`◇头`）；3950 本身写在注脚，不写进 SAP。
    // 所以这里只钉「头端那一端有个带数字的标签」，不要求把 mm 坐标$x$ 也画上去。
    assert.ok(figureText.texts.some(t => /^⑥\s/.test(t)), '图内没有标「⑥ …」的头端净距标签');
    assert.ok(figureText.texts.some(t => t.includes('430')), '图内没有出现头端净距 430 的读数');
    // 报告项（**不判**）：`assets/v34-exit.js:126` 的注释写「两头都画出来，方向就看得见」，
    // 但代码只在头端画了 `◇头`，趾端没有任何图内标记。这一轮不改图（会动已发布的六张 PNG），
    // 所以只把它打出来记着 —— 图内那句话的可验证部分只有头端的 `◇头` 与 `⑥ 430`。
    const toeOnCanvas = figureText.texts.some(t => /◇趾|趾/.test(t));
    if (!toeOnCanvas) {
      console.log('报告项：图内只有头端标记（◇头），趾端只写在注脚 —— 与 assets/v34-exit.js:126 的注释「两头都画出来」不一致');
    }

    // ② 图与文档的账：§8.2 表里那六行短 sha256 必须等于仓库里这六张图。
    //    这条**故意**只比较「仓库 vs 文档」，不比较「现渲」—— 它可复现，而且正好挡掉
    //    「换了图没改账 / 账写了新值、仓库里还是旧图」这两类已经发生过的事。
    say('图与文档的账：六张已提交 PNG 的 sha256 必须等于 RELEASE §8.2 表');
    // 这条只对**已经有 §8.2 账目**的提交生效：早于 §8.2 的提交（例如 c888a29）里根本没有
    // 这张表，在那里判「账对不上」等于给读者造一堵新墙。没有表就明说「这一版还没有账」，
    // 是报告项，不是失败。
    const releaseDoc = await fs.readFile(new URL('evidence/2026-11-29-4460/v34/RELEASE.md', root), 'utf8');
    const sec82 = releaseDoc.includes('## 8.2') ? releaseDoc.split('## 8.2')[1].split('## 8.3')[0] : '';
    const booked = new Map();
    for (const row of sec82.split('\n')) {
      const m = row.match(/^\|\s*`([^`]+?\.png)`\s*\|[^|]*\|\s*`([0-9a-f]{8,16})`/u);
      if (m) booked.set(m[1], m[2]);
    }
    if (!booked.size) {
      console.log('账目：这一版 RELEASE 还没有 §8.2 表（报告项，不判）');
    } else {
      assert.equal(booked.size, 6, `§8.2 表里应恰好 6 行图，读到 ${booked.size} 行`);
      const wrong = [];
      for (const [name, short] of booked) {
        const actual = await sha256(new URL(name, evidenceDir)).catch(() => null);
        if (!actual || !actual.startsWith(short)) wrong.push(`${name}（表里 ${short} vs 仓库 ${String(actual).slice(0, 12)}）`);
      }
      assert.deepEqual(wrong, [], `§8.2 的账与仓库里的图对不上：${wrong.join('；')}`);
      console.log('账目：§8.2 六行与仓库六张 PNG 逐条相等');
    }
    await fs.writeFile(path.join(out, 'measurements.json'), JSON.stringify({
      data: committed, provenance, inputs: inputs.map(i => ({ key: i.key, tag: i.tag })),
      base, loaded: { thick, deep, upright }, printInfo, printed, narrow, bands, errors, images, figureText,
      pixelLayer: { verdict: 'REPORT-ONLY', why: '截图在本机不可复现：同提交同浏览器连跑 5 次出现 3 种 SHA-256；05 与 desktop-figure 同元素同状态也差 1526 px', drift },
    }, null, 2) + '\n');
    console.log(`通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px、图内文字与 §8.2 账目；${out}`);
    console.log(`像素层：报告项（${drift.length}/6 张与现渲不同），不代表可复现性 —— 见 RELEASE §8.8`);
  } finally { await browser.close(); }
});
