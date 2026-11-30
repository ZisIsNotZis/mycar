// 一个人过夜：只画 assets/v33-solo-data.js 里从 v27 停稳状态取来的几何。
// 三行共用一个毫米比例；升顶那一行只加行高，不缩放。试放件固定 300×200×120 mm。
//
// 版式原则：SVG 里只放短标注（编号、名称、读数），所有解释性长句放在图外的正文里。
// 这样 320 px 手机上不需要为了读一句话而横滑半屏，桌面也不会被挤成窄条。
(() => {
  const V = globalThis.V33;
  const NS = 'http://www.w3.org/2000/svg';
  const pack = { x: 300, z: 200, y: 120 };
  const R = Math.round;
  const trial = (s, where) => where === 'front'
    ? { x: [1380, 1680], y: [s.floor, s.floor + pack.y], z: [-100, 100] }
    : { x: [4000, 4300], y: [s.seat, s.seat + pack.y], z: [-100, 100] };
  const footAxis = s => {
    const p = s.pose.find(item => item.who === '前排');
    const f = p && p.caps.find(c => c.nm === '足');
    return f ? [f.a, f.b] : null;
  };
  const insideBox = (pt, box) => ['x', 'y', 'z'].every((key, i) => pt[i] > box[key][0] && pt[i] < box[key][1]);
  const hitsFoot = s => {
    const pts = footAxis(s);
    return pts ? pts.every(pt => insideBox(pt, trial(s, 'front'))) : false;
  };
  const gapToLying = s => (s.fit ? trial(s, 'rear').x[0] - s.fit.x[1] : null);
  const shape = (s, name) => {
    const found = s.solids.find(item => item.nm === name);
    if (!found) return null;
    const xs = found.poly.map(q => q[0]), ys = found.poly.map(q => q[1]);
    return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
  };
  // 腿托没盖住脚坑时露出的那段（不是落脚点）：宽度与上方最近实体的底面净高。
  const notch = s => {
    const leg = shape(s, '腿托'), back = shape(s, '前排靠背');
    if (!leg || !s.rearWell) return null;
    const x = [s.rearWell[0], Math.min(s.rearWell[1], leg.x[0])];
    if (x[1] - x[0] < 1) return null;
    return { x, under: back ? [back.y[0], back.y[1]] : null, clear: back ? back.y[0] - s.floor : null };
  };
  // 图上短标注的换行：只在空白处断，绝不在数字与单位之间断（「350 mm」不许拆开）。
  function wrap(text, limit) {
    const unit = ch => /[\u1100-\u11ff\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.55;
    const width = str => [...str].reduce((sum, ch) => sum + unit(ch), 0);
    if (width(text) <= limit) return [text];
    const tokens = text.split(/(\s+|，|。|；|、|·)/).filter(Boolean);
    const lines = [];
    let line = '';
    for (const token of tokens) {
      if (width(line + token) <= limit || !line) { line += token; continue; }
      lines.push(line.trimEnd());
      line = token.trimStart();
    }
    if (line) lines.push(line);
    return lines;
  }
  const ready = () => {
    if (!V || V.version !== 'v33-2') throw new Error('v33 数据缺失或过期：跑 scripts/capture-solo-v33.mjs --write');
  };

  // 图从座舱前部（x=1040）开始画：车头前段是实心的前备箱/机能体，在 262 px 的窄窗里
  // 只能看到它，白白占掉首屏。裁掉这段后窄屏第一眼就是座椅、脚坑和床。
  const W = 740, left = 10, X0 = 1040, floorY = 460, shellY = 1900, LIMIT = 84;
  const k = (W - left - 18) / (4460 - X0);
  const px = x => left + (x - X0) * k;
  const col = { shell: '#6c8c8f', floor: '#cfdfda', soft: '#b8ccc8', ink: '#eef5ef',
    front: '#9dc9e0', pose: '#e9c4b5', stand: '#a7e8c0', warn: '#ffac9e', trial: '#ffd59a',
    slot: '#7fe3c5', leg: '#f0d08155' };
  const who = { 前排: col.front, 躺姿: col.pose, 床面: col.pose, 站立: col.stand };

  function draw() {
    const host = document.getElementById('draw');
    if (!host) return;
    ready();
    host.replaceChildren();
    const mk = (tag, attrs = {}, text = '') => {
      const node = document.createElementNS(NS, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      if (text) node.textContent = text;
      host.append(node); return node;
    };
    const big = V['大床'], small = V['小床'], raised = V.raised;
    const rows = [
      { s: big, title: `大床 ${big.bed[1] - big.bed[0]} mm`, note: '先转前排朝后；腿托盖满后脚坑 410 mm' },
      { s: small, title: `小床 ${small.bed[1] - small.bed[0]} mm`, note: '前排仍朝前；腿托只盖 310 / 410 mm' },
      { s: raised, title: '小床放平后单独升顶', note: '开口内没有棚，也没有铺板' },
    ];

    rows.forEach(row => {
      const s = row.s;
      const solidsTop = Math.max(...s.solids.map(item => Math.max(...item.poly.map(q => q[1]))));
      const headTop = Math.max(...s.pose.map(p => Math.max(...p.caps.flatMap(c => [c.a[1] + c.r, c.b[1] + c.r]))));
      row.top = Math.max(shellY + 60, s.top, solidsTop, headTop);
      // 图向下画到车壳底（y160），不只是地板（y460）：行高必须按最低绘制线算，
      // 否则第二/三行的说明会被上一行的车壳底边穿过。
      const yMin = Math.min(floorY, ...s.hull.map(q => q[1]));
      row.drawH = Math.round((row.top - yMin) * k);
      // 行内标题/说明一律从 0 起，不从 left 起：窄屏可滚动，但首字不能落在图幅外。
      row.textX = 6;
      row.titleLines = wrap(row.title, LIMIT);
      row.noteLines = wrap(row.note, LIMIT);
      row.oy = 0;
    });
    let cursor = 0;
    rows.forEach(row => {
      row.titleH = 20 * row.titleLines.length;
      row.noteH = 16 * row.noteLines.length;
      // 剖图顶端就是顶棚带（y1960），它紧贴说明文字；给说明留 28 px 空带，
      // 升顶行再多 26 px 给「升顶 2640」那条线。
      row.padTop = 28 + (row.s.roofSpans.length > 1 ? 26 : 0);
      row.oy = cursor;
      // 标题 + 说明 + 空带 + 剖图 + 脚坑名带（22 px）。
      row.drawTop = row.oy + 8 + row.titleH + row.noteH + 6 + row.padTop;
      row.h = 8 + row.titleH + row.noteH + 6 + row.padTop + row.drawH + 22;
      cursor += row.h;
    });
    const H = Math.round(cursor + 26);
    // drawTop 就是「世界最高点」那一行的像素位置；向下按同一比例展开。
    const py = (row, y) => row.drawTop + row.drawH - (y - Math.min(floorY, ...row.s.hull.map(q => q[1]))) * k;

    mk('title', { id: 'title' }, '紧凑 4460：一个人停车后，大床与小床怎么选');
    mk('desc', { id: 'desc' }, '车头在左，车尾在右，三行共用一个毫米比例。大床与小床各只核对了一具躺姿；第三行是同一张小床单独升顶的停稳状态。两个虚线框是同一个 300 × 200 × 120 mm 的物件，互为替代。');

    rows.forEach(row => {
      const s = row.s;
      row.titleLines.forEach((text, i) => mk('text', { x: row.textX, y: row.oy + 20 + 20 * i, fill: col.ink, 'font-size': 15.5, 'font-weight': 700 }, text));
      row.noteLines.forEach((text, i) => mk('text', { x: row.textX, y: row.oy + 8 + row.titleH + 12 + 16 * i, fill: col.soft, 'font-size': 12 }, text));

      mk('polygon', { points: s.hull.map(([x, y]) => `${px(x)},${py(row, y)}`).join(' '), fill: '#11262c', stroke: col.shell, 'stroke-width': 1.2 });
      mk('rect', { x: px(0), y: py(row, s.floor), width: 4460 * k, height: 2, fill: col.floor });
      [[s.frontWell, '前脚坑', col.stand], [s.rearWell, '后脚坑', col.front]].forEach(([well, name, ink]) => {
        mk('rect', { x: px(well[0]), y: py(row, s.floor) - 6, width: (well[1] - well[0]) * k, height: 5, fill: ink, 'fill-opacity': .7 });
        mk('text', { x: px((well[0] + well[1]) / 2), y: row.drawTop + row.drawH + 15, fill: ink, 'font-size': 10, 'text-anchor': 'middle' }, name);
      });
      s.solids.filter(item => item.nm !== '顶棚' && item.nm !== '顶横梁').forEach(item => {
        const xs = item.poly.map(q => q[0]), ys = item.poly.map(q => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const fill = item.nm === '腿托' ? col.leg : item.nm === '前排靠背' || item.nm === '二排靠背' ? '#4d6a70' : '#9dc9e022';
        mk('rect', { x: px(x0), y: py(row, y1), width: Math.max(1.4, (x1 - x0) * k), height: Math.max(1.4, (y1 - y0) * k), fill, stroke: '#25404a', 'stroke-width': .8 });
      });
      s.roofSpans.forEach(([x0, x1]) => {
        mk('rect', { x: px(x0), y: py(row, shellY + 60), width: (x1 - x0) * k, height: 8, fill: '#33515a', stroke: col.shell, 'stroke-width': .8 });
      });
      // 露出的一段：实线细框 + 淡填，与试放件的虚线明确分开。
      const notchInfo = notch(s);
      if (notchInfo) {
        mk('rect', { x: px(notchInfo.x[0]), y: py(row, notchInfo.under[0]), width: (notchInfo.x[1] - notchInfo.x[0]) * k, height: (notchInfo.under[0] - s.floor) * k, fill: col.slot, 'fill-opacity': .12, stroke: col.slot, 'stroke-width': 1.2, 'data-void': 'notch' });
        mk('text', { x: px(notchInfo.x[1]) + 6, y: py(row, (notchInfo.under[0] + s.floor) / 2) + 3, fill: col.slot, 'font-size': 10 }, `${R(notchInfo.x[1] - notchInfo.x[0])} mm`);
      }
      if (s.fit) {
        mk('rect', { x: px(s.fit.x[0]), y: py(row, s.seat) - 9, width: (s.fit.x[1] - s.fit.x[0]) * k, height: 6.5, rx: 3, fill: col.pose });
        if (row === rows[0]) mk('text', { x: px(s.fit.x[1]) + 5, y: py(row, s.seat) - 12, fill: col.pose, 'font-size': 10.5 }, `躺姿 ${R(s.fit.used)}`);
      }
      s.pose.forEach(person => {
        const ink = who[person.who] || col.pose;
        person.caps.forEach(c => {
          mk('line', { x1: px(c.a[0]), y1: py(row, c.a[1]), x2: px(c.b[0]), y2: py(row, c.b[1]),
            stroke: ink, 'stroke-width': Math.max(3, c.r * 2 * k), 'stroke-linecap': 'round', 'data-who': person.who });
        });
      });
      if (s.roofSpans.length > 1) {
        const f = s.pose.find(p => p.who === '站立').caps.find(c => c.nm === '足');
        mk('rect', { x: px(s.opening[0]), y: py(row, shellY + 60), width: (s.opening[1] - s.opening[0]) * k, height: 8, fill: 'none', stroke: col.trial, 'stroke-dasharray': '4 6', 'stroke-width': .9 });
        mk('line', { x1: px(s.opening[0]), x2: px(s.opening[1]), y1: py(row, s.top), y2: py(row, s.top), stroke: col.trial, 'stroke-width': 1.2 });
        mk('text', { x: px(s.opening[0]) + 8, y: py(row, s.top) - 6, fill: col.trial, 'font-size': 10.5 },
          wrap(`升顶 ${s.top} · 开口内无棚`, LIMIT)[0]);
        // 标踝心，不标趾端：足胶囊下缘离床面多少在图外说明里讲，避免「足底」被读成「踩实了」。
        mk('text', { x: px(f.a[0]) + 8, y: py(row, f.a[1]) + 18, fill: col.stand, 'font-size': 10.5 }, `踝心 y ${R(f.a[1])}`);
      }
    });

    const smallRow = rows[1], s = small, hit = hitsFoot(s);
    [['front', '①'], ['rear', '②']].forEach(([where, mark]) => {
      const t = trial(s, where), ink = where === 'front' && hit ? col.warn : col.trial;
      mk('rect', { x: px(t.x[0]), y: py(smallRow, t.y[1]), width: (t.x[1] - t.x[0]) * k, height: (t.y[1] - t.y[0]) * k, fill: ink, 'fill-opacity': .3, stroke: ink, 'stroke-width': 1.3, 'stroke-dasharray': '4 3', 'data-object': where });
      // 编号放在框顶边上，不压人形、不压框内的实体。
      mk('text', { x: px((t.x[0] + t.x[1]) / 2), y: py(smallRow, t.y[1]) - 5, fill: ink, 'font-size': 12, 'text-anchor': 'middle', 'font-weight': 700 }, mark);
    });
    const tail = wrap('车头 ← （图从座舱前部画起）· 实线取自 v27 停稳状态', LIMIT);
    tail.forEach((text, i) => mk('text', { x: 6, y: cursor + 8 + 15 * i, fill: col.soft, 'font-size': 11 }, text));

    host.setAttribute('viewBox', `0 0 ${W} ${H}`);
    host.setAttribute('height', String(Math.min(1240, H)));

    // 图外的说明：与图同源，逐条可读，不占图的横向宽度。
    const notes = document.getElementById('drawNotes');
    if (notes) {
      const info = notch(small), gap = gapToLying(small);
      const f = raised.pose.find(p => p.who === '站立').caps.find(c => c.nm === '足');
      const items = [
        ['大床', `床长 ${R(big.bed[1] - big.bed[0])} mm = 躺姿 ${R(big.fit.used)} + 脚端余 ${R(big.fit.foot)} + 尾端余 ${R(big.fit.tail)}。腿托 x2050–2460 跨满后脚坑；上铺板不在，只升顶也换不到上铺落点。`],
        ['小床 · ① 前落点', `x1380–1680、地板 y460 起。前排落定足中线${hit ? '整段落在包内' : '不在包内'}：要放东西，先得让那只脚退出来。`],
        ['小床 · ② 床尾落点', `x4000–4300、床面 y810 起，与这一帧躺姿脚端相距 ${R(gap)} mm。床外是尾仓的碰撞外包层，不是腾出来的柜子。`],
        ['小床 · 实线细框', `腿托未盖的 ${R(info.x[1] - info.x[0])} mm；上方是前排直背，底面离地 ${R(info.clear)} mm。它既不是过道也不是站位。`],
        ['单独升顶', `开口 ${raised.opening[0]}–${raised.opening[1]} 内既没有铺板也没有棚；床面到升顶 ${R(raised.standClear)} mm。吊绳人踝心 y ${R(f.a[1])}，足胶囊下缘离床面 ${R(raised.standRef.demoFootClear)} mm；另测「脚落床面」的直立参考头顶余 ${R(raised.standRef.headClear)} mm。两者都不是站稳，也不证明能从床面走到门边。`],
      ];
      notes.replaceChildren(...items.map(([label, text]) => {
        const li = document.createElement('li');
        const b = document.createElement('b');
        b.textContent = label + '：';
        li.append(b, text);
        return li;
      }));
    }
  }
  // 滑动提示与读屏名称都跟真实溢出走，而不是跟断点走：
  // 661–800 px 这种中间宽度也要能看出图还没装下；整图可见时就不说「可滚动」，也不必进 Tab 路线。
  function syncHint() {
    const scroller = document.querySelector('.scroller');
    const hint = document.getElementById('scrollHint');
    if (!scroller || !hint) return;
    const overflow = scroller.scrollWidth - scroller.clientWidth;
    const scrolls = overflow > 1;
    hint.hidden = !scrolls;
    scroller.tabIndex = scrolls ? 0 : -1;
    scroller.setAttribute('aria-label', scrolls ? '对照图，可横向滚动、可用左右方向键' : '对照图');
  }
  globalThis.V33UI = { draw, trial, gapToLying, hitsFoot, notch, pack, wrap, syncHint };
  draw();
  syncHint();
  addEventListener('resize', syncHint);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncHint);
})();
