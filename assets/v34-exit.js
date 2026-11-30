// 夜里出口 v34 的图：两块**平面**投影，各画 200 mm 方格。
//   · 俯视（x–z）：座舱前段。侧向还剩多宽？后脚坑被直背占掉多少？
//   · 侧向（x–y）：车尾。从床面撤向车尾，真实台阶有几级？
//
// 两块投影不是同一种画面。窄屏时它们各自按自己的世界画、上下叠；宽屏并排时
// 用**同一个** mm→px 比例，读者可以直接横着比高低，又不会被拉成两条细缝。
// 不假装「共用一个比例」的地方是：并排时两块的 x 轴范围本来就不同，格线各标各的。
//
// 版式：整幅图按 1:1 的 CSS 像素绘制（viewBox 宽度 = 容器实测宽度），文字永远是
// 设计好的 10.5 / 12 px，不会被缩放压小，所以不需要横向滚动。v33 用 700 px 固宽 +
// 横滑，是因为它三行必须共用一把尺；这里没有那个约束。
//
// 着色与线型规矩：
//   绿实线/虚线框 = v27 真值（有确切 x/y 的东西）
//   蓝细线       = 只由真值算出的净距
//   金色虚线+斜线 = 页面假设（围板厚度），**从不**画成门：没有门框、铰链、扫掠弧
//   点线         = 只知道一维、另一维在 v27 里没有（例：前排直背的横向宽度）
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const M = globalThis.V34M, V = M.V, R = M.R;
  const $ = id => document.getElementById(id);

  const col = { ink: '#eef5ef', soft: '#b8ccc8', shell: '#6c8c8f', floor: '#cfdfda',
    truth: '#a7e8c0', derived: '#9dc9e0', assumed: '#ffd59a', warn: '#ffac9e',
    body: '#e9c4b5', grid: '#1e3a44', unknown: '#c9b6d6' };

  const PAD = 6, GAP = 20, HEAD = 22, FOOT = 24, STACK_AT = 640;
  const TOPO = { x0: 1240, x1: 2560, y0: -900, y1: 900 };
  // 右侧那块留一条标注带（3250–3570）：床面/地板/可翻件的读数写在那里，不压在尾仓上。
  const SIDE = { x0: 3250, x1: 4460, y0: 380, y1: 900 };
  const SIDE_INK = 3570;

  // forcedK：并排时传同一个 mm→px 比例；不传就按这块板自己的窗口取。
  function board(w, cx, cy, cw, ch, forcedK) {
    const k = forcedK || Math.min(cw / (w.x1 - w.x0), ch / (w.y1 - w.y0));
    const pw = (w.x1 - w.x0) * k, ph = (w.y1 - w.y0) * k;
    const px = cx + (cw - pw) / 2, py = cy + (ch - ph) / 2;
    return { k, w: pw, h: ph, X: x => px + (x - w.x0) * k, Y: y => py + (w.y1 - y) * k,
      x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, px, py };
  }

  // 图幅下沿 + 「每格 200 mm」那一行（几何确定，就直接算，不去 getBBox 现量：
  // 文字 descent 要等版面层算完才准，画的时候量会把下一块板放到重叠位置）。
  const boardBottom = b => b.py + b.h + 18;

  function grid(mk, b, step = 200) {
    for (let x = Math.ceil(b.x0 / step) * step; x <= b.x1; x += step)
      mk('line', { x1: b.X(x), x2: b.X(x), y1: b.Y(b.y1), y2: b.Y(b.y0), stroke: col.grid, 'stroke-width': .6 });
    for (let y = Math.ceil(b.y0 / step) * step; y <= b.y1; y += step)
      mk('line', { x1: b.X(b.x0), x2: b.X(b.x1), y1: b.Y(y), y2: b.Y(y), stroke: col.grid, 'stroke-width': .6 });
    mk('text', { x: b.px, y: b.py + b.h + 14, fill: col.soft, 'font-size': 10.5 }, `每格 ${step} mm`);
  }

  function drawTopo(mk, p, lat, sit, cx, cy, cw, ch, forcedK) {
    const L = board(TOPO, cx, cy, cw, ch, forcedK);
    mk('text', { x: L.px, y: cy - 8, fill: col.ink, 'font-size': 12, 'font-weight': 700 }, '俯视（x–z）：座舱前段');
    grid(mk, L);

    const wallIn = V.W / 2 - p.sideSkin;
    for (const [z0, z1] of [[-V.W / 2, -wallIn], [wallIn, V.W / 2]]) {
      mk('rect', { x: L.X(L.x0), y: L.Y(z1), width: (L.x1 - L.x0) * L.k, height: (z1 - z0) * L.k,
        fill: 'url(#hatch)', stroke: col.assumed, 'stroke-dasharray': '4 3', 'stroke-width': .9, 'data-assumed': 'sideSkin' });
    }
    mk('line', { x1: L.X(L.x0), x2: L.X(L.x1), y1: L.Y(0), y2: L.Y(0), stroke: col.soft,
      'stroke-dasharray': '2 5', 'stroke-width': .7, 'stroke-opacity': .5 });

    const well = (x, ink, data, mark) => {
      mk('rect', { x: L.X(x[0]), y: L.Y(wallIn), width: (x[1] - x[0]) * L.k, height: 2 * wallIn * L.k,
        fill: ink, 'fill-opacity': .07, stroke: ink, 'stroke-dasharray': '5 4', 'stroke-width': 1, 'data-truth': data });
      mk('text', { x: L.X(x[0]) + 3, y: L.Y(wallIn) + 12, fill: ink, 'font-size': 10.5 }, `${mark} ${R(x[1] - x[0])}`);
    };
    well(V.frontWell, col.truth, 'frontWell', '①');
    well(V.rearWell, col.truth, 'rearWell', '②');

    // 前排直背：v27 只有侧剖（x、y），横向宽度没有数过。画点线带 + 「宽未知」，
    // 绝不填实成「横贯全宽的一块」——那正是上一页把 100 mm 误读成过道的原因。
    const bk = sit.backX;
    mk('rect', { x: L.X(bk[0]), y: L.Y(wallIn), width: (bk[1] - bk[0]) * L.k, height: 2 * wallIn * L.k,
      fill: col.unknown, 'fill-opacity': .1, stroke: col.unknown, 'stroke-width': 1.1,
      'stroke-dasharray': '1 3', 'data-unknown': 'backWidth' });
    mk('text', { x: L.X(bk[0]) - 5, y: L.Y(0) - 6, fill: col.unknown, 'font-size': 10.5, 'text-anchor': 'end' }, '③ 宽未知');

    const footX = 1539;
    mk('line', { x1: L.X(footX), x2: L.X(footX), y1: L.Y(-p.ankleLat), y2: L.Y(p.ankleLat),
      stroke: col.body, 'stroke-width': 9, 'stroke-linecap': 'round', 'data-truth': 'foot' });
    mk('text', { x: L.X(footX) + 7, y: L.Y(-p.ankleLat) + 11, fill: col.body, 'font-size': 10.5 }, '◇足');

    const edgeY = Math.min(wallIn - 40, p.ankleLat + 120);
    mk('line', { x1: L.X(footX), x2: L.X(L.x0) + 2, y1: L.Y(edgeY), y2: L.Y(edgeY), stroke: col.derived,
      'stroke-width': 1, 'stroke-dasharray': '3 3', 'data-derived': 'clearOne' });
    mk('text', { x: L.X(footX) + 6, y: L.Y(edgeY) - 5, fill: col.derived, 'font-size': 10.5 }, `④ ${R(lat.clearOne)}`);

    return boardBottom(L);
  }

  function drawSide(mk, p, rear, cx, cy, cw, ch, forcedK) {
    const Rp = board(SIDE, cx, cy, cw, ch, forcedK);
    mk('text', { x: Rp.px, y: cy - 8, fill: col.ink, 'font-size': 12, 'font-weight': 700 }, '侧向（x–y）：车尾');
    grid(mk, Rp);

    const tr = rear.trunkX;
    const yLow = Math.max(V.y0, Rp.y0), yTop = Math.min(V.ceil, Rp.y1);
    mk('line', { x1: Rp.X(Rp.x0), x2: Rp.X(Rp.x1), y1: Rp.Y(V.floor), y2: Rp.Y(V.floor), stroke: col.floor, 'stroke-width': 1.5 });
    mk('line', { x1: Rp.X(Rp.x0), x2: Rp.X(Rp.x1), y1: Rp.Y(V.seat), y2: Rp.Y(V.seat), stroke: col.truth,
      'stroke-width': 1.2, 'stroke-dasharray': '5 4' });
    // 先画实体，再画字：后画的实心块会盖住先写的字（这一片自己踩过两次）。
    mk('rect', { x: Rp.X(tr[0]), y: Rp.Y(rear.trunkTop), width: (tr[1] - tr[0]) * Rp.k,
      height: (rear.trunkTop - yLow) * Rp.k, fill: '#25404a', stroke: col.shell, 'stroke-width': 1, 'data-truth': 'trunk' });
    mk('rect', { x: Rp.X(rear.deckX[0]), y: Rp.Y(810), width: (rear.deckX[1] - rear.deckX[0]) * Rp.k,
      height: V.deckT * Rp.k, fill: '#f0d08155', stroke: '#f0d081', 'stroke-width': .9, 'data-truth': 'deck' });
    mk('rect', { x: Rp.X(rear.skinIn), y: Rp.Y(yTop), width: (V.L - rear.skinIn) * Rp.k,
      height: (yTop - yLow) * Rp.k, fill: 'url(#hatch)', stroke: col.assumed, 'stroke-dasharray': '4 3',
      'stroke-width': .9, 'data-assumed': 'rearSkin' });

    // 三条读数写在图幅左侧的空白里（图会居中，左侧总有一块空地），
    // 不压在实心尾仓上——那会变成「深色底上的深色字」。
    // 三条读数按固定 14 px 行距排在标注带里：810 与 770 只差 40 mm，按 y 值排会叠字。
    const tagX = Rp.X(SIDE_INK) - 8;
    const tags = [[col.truth, `床面 ${V.seat}`], ['#f0d081', `可翻件 ${rear.deckFace}`], [col.floor, `地板 ${V.floor}`]];
    const tagTop = Rp.Y(V.seat) - 4;
    tags.forEach(([ink, text], i) => mk('text', {
      x: tagX, y: tagTop + i * 14, fill: ink, 'font-size': 10.5, 'text-anchor': 'end' }, text));
    mk('text', { x: Rp.X((tr[0] + tr[1]) / 2), y: Rp.Y(600), fill: col.soft, 'font-size': 10.5,
      'text-anchor': 'middle' }, `⑤ 实心 ${R(tr[1] - tr[0])}`);

    // 躺姿是头朝车尾：这里标的是**头端** e.hi，不是趾端。两头都画出来，方向就看得见。
    mk('line', { x1: Rp.X(rear.headEnd), x2: Rp.X(rear.headEnd), y1: Rp.Y(V.seat) - 13, y2: Rp.Y(V.seat),
      stroke: col.body, 'stroke-width': 4, 'stroke-linecap': 'round', 'data-truth': 'headEnd' });
    mk('line', { x1: Rp.X(rear.headEnd), x2: Rp.X(rear.skinIn), y1: Rp.Y(V.seat) - 19, y2: Rp.Y(V.seat) - 19,
      stroke: col.derived, 'stroke-width': 1, 'data-derived': 'gapToRear' });
    mk('text', { x: Rp.X(rear.headEnd) + 3, y: Rp.Y(V.seat) - 24, fill: col.derived, 'font-size': 10.5 }, `⑥ ${R(rear.gapToRear)}`);
    mk('text', { x: Rp.X(rear.headEnd) + 3, y: Rp.Y(V.seat) - 9, fill: col.body, 'font-size': 10.5 }, '◇头');

    return boardBottom(Rp);
  }

  function paint() {
    const p = M.readInputs();
    const lat = M.lateral(p), rear = M.rearApproach(p), sit = M.sitUp(p);

    document.querySelectorAll('input[data-param]').forEach(el => {
      const out = document.querySelector(`[data-out="${el.dataset.param}"]`);
      if (out) out.textContent = `${el.value} mm`;
    });

    const host = $('draw');
    if (!host) return;
    // 1:1 绘制：先量容器，再按那个宽度建 viewBox。
    const box = host.parentElement || host;
    const CW = Math.max(240, Math.round(box.clientWidth || 640));
    host.replaceChildren();

    const mk = (tag, attrs = {}, text = '') => {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      if (text) n.textContent = text;
      host.append(n);
      return n;
    };

    const defs = document.createElementNS(NS, 'defs');
    const pat = document.createElementNS(NS, 'pattern');
    for (const [k, v] of Object.entries({ id: 'hatch', width: '7', height: '7', patternTransform: 'rotate(45)', patternUnits: 'userSpaceOnUse' })) pat.setAttribute(k, v);
    const hl = document.createElementNS(NS, 'line');
    for (const [k, v] of Object.entries({ x1: '0', y1: '0', x2: '0', y2: '7', stroke: col.assumed, 'stroke-width': '1.5', 'stroke-opacity': '.5' })) hl.setAttribute(k, v);
    pat.append(hl); defs.append(pat); host.append(defs);

    mk('title', { id: 'title' }, '夜里出口：侧向还剩多宽，车尾那一步有几级台阶');
    mk('desc', { id: 'desc' }, '上图从上往下看座舱前段，下图从侧面看车尾。绿线是 v27 停稳状态的尺寸，蓝细线是由这些尺寸算出的净距，金色虚线加斜线是页面假设，点线表示只知道一个方向、另一个方向在 v27 里没有。');

    // 给每块板画出来的元素打 data-board，门禁据此量「两块板之间真的留了空」。
    const mark = (from, idx) => { for (const n of [...host.children].slice(from)) n.setAttribute('data-board', String(idx)); };
    const stacked = CW < STACK_AT;
    let cursor = HEAD;

    if (stacked) {
      let from = host.children.length;
      cursor = drawTopo(mk, p, lat, sit, PAD, cursor, CW - PAD * 2, 268) + 34;
      mark(from, 0);
      from = host.children.length;
      cursor = drawSide(mk, p, rear, PAD, cursor, CW - PAD * 2, 210) + 16;
      mark(from, 1);
    } else {
      // 并排：**各用各的比例**。这不是偷懒——两块是不同投影，横竖本来就不可比；
      // 真要用同一比例，尾段只有 920 × 520 mm，会被压成一个看不出台阶的小方块。
      // 每块下面都标了「每格 200 mm」，读者按格数比，不按像素猜。
      const partW = Math.floor((CW - PAD * 2 - GAP) / 2);
      let from = host.children.length;
      const b0 = drawTopo(mk, p, lat, sit, PAD, cursor, partW, 300);
      mark(from, 0);
      from = host.children.length;
      const b1 = drawSide(mk, p, rear, PAD + partW + GAP, cursor, partW, 300);
      mark(from, 1);
      cursor = Math.max(b0, b1) + 16;
    }

    // 图例跟着图走（不靠外部 HTML 色块，打印也在）。上面留 10 px 躲开板底那行字。
    const items = [['—', col.truth, 'v27 真值'], ['—', col.derived, '推得净距'],
      ['⌁', col.assumed, '假设（可调）'], ['▮', col.warn, '被直背占掉']];
    let lx = PAD;
    for (const [glyph, ink, text] of items) {
      const t = mk('text', { x: lx, y: cursor + 10, fill: ink, 'font-size': 10.5 }, `${glyph} ${text}`);
      lx += Math.round(t.getBBox().width) + 16;
    }
    cursor += FOOT;

    const H = Math.round(cursor);
    host.setAttribute('viewBox', `0 0 ${CW} ${H}`);
    // 固有尺寸真的写出来：打印/等比缩放的宽高比由几何决定，不靠 CSS 兜。
    host.setAttribute('width', String(CW));
    host.setAttribute('height', String(H));

    renderNotes(lat, rear, sit, p);
  }

  function renderNotes(lat, rear, sit, p) {
    const notes = $('drawNotes');
    if (!notes) return;
    const items = [
      ['①前脚坑', `x${lat.wellX[0]}–${lat.wellX[1]}，v27 真值。横向边界就是舱壁：按假设侧围 ${p.sideSkin} mm，壁内表面在 z±${R(lat.wallIn)}。`],
      ['②后脚坑', `x${V.rearWell[0]}–${V.rearWell[1]} = ${V.rearWell[1] - V.rearWell[0]} mm，v27 真值。③ 压在这条带上的前端 ${sit.contradictoryMM} mm 上。`],
      ['③前排直背', `x${sit.backX[0]}–${sit.backX[1]}、y810–${sit.backY[1]} 来自 v27 侧剖；它的<b>横向宽度 v27 没有</b>，所以只画点线、不填实。它是不是整条过道都堵住，取决于这个没数过的宽度。`],
      ['④单向净空', `落定足中线在 z=0（v27 真值），外缘取假设踝宽 ${p.ankleLat} mm；到壁内表面剩 ${R(lat.clearOne)} mm。这是「还剩多宽」，不是「门够不够」。`],
      ['⑤尾仓低段', `x${rear.trunkX[0]}–${rear.trunkX[1]}、y160–810 是实心件（v27 真值）——不是踏步，也没有承重数据。`],
      ['⑥尾端净距', `躺姿是<b>头朝车尾</b>（v27 原话「头贴车尾、脚朝床头板」）：头端 x${R(rear.headEnd)}（真值 e.hi）到假设尾内衬 x${R(rear.skinIn)} 只有 ${R(rear.gapToRear)} mm；趾端在 x${R(rear.toeEnd)}，离内衬 ${R(rear.toeToRear)} mm。上一版把 e.hi 当趾端，方向搞反了。可翻件面 ${rear.deckFace} 比床面只低 40 mm，之后没有任何台阶数字。`],
    ];
    notes.replaceChildren(...items.map(([label, text]) => {
      const li = document.createElement('li');
      const b = document.createElement('b');
      b.textContent = label + '：';
      const span = document.createElement('span');
      span.innerHTML = text;
      li.append(b, span);
      return li;
    }));
  }

  globalThis.V34UI = { paint };
  paint();
  document.querySelectorAll('input[data-param]').forEach(el => el.addEventListener('input', paint));

  // 只在**宽度真的变了**时重画：ResizeObserver 会因滚动条出现等情形连发，
  // 每发一次就重建整棵树会让滑块拖动时闪。取整比较，抖动 < 1 px 直接忽略。
  let lastW = Math.round(($('draw').parentElement || $('draw')).clientWidth || 0);
  const onResize = () => {
    const host = $('draw');
    if (!host) return;
    const w = Math.round((host.parentElement || host).clientWidth || 0);
    if (w === lastW) return;
    lastW = w;
    paint();
  };
  if (window.ResizeObserver) new ResizeObserver(onResize).observe($('draw').parentElement || $('draw'));
  addEventListener('resize', onResize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);
})();
