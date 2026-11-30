// 夜里出口 v34 · 放物：只从 v27 真值 + v33 已判死的两个试放落点出发，回答
// 「这一帧里，一个件放不放得进」和「放它要不要先动人」。
//
// 为什么能算：件的形状是一个轴对齐盒子，身体是 v27 已经导出的一条条胶囊。
// 「撞没撞上」= 4–5 条胶囊 × 1 个盒子的精确距离，没有体素边长、没有近似外接盒，
// 所以门禁可以在另一个进程里算出同一个数。
//
// 状态只有四种，页面上每个数都挂着其中一种：
//   真值   —— v27 导出的躺姿/前排胶囊、实体、脚坑、座面；
//   推得   —— 只用真值算出来的（净空相减）；
//   不合格 —— 用真值判死的落点；v33 的两条负结果在这里接住，不重画一遍再发现一次；
//   假设   —— 件的尺寸（300 × 200 × 120 是 v33 的试放件），所以是滑块。
(() => {
  const V = globalThis.V34;
  const R = Math.round;

  // 件：300（沿车长）× 200（横向）× 120（高）。底面贴在某一层上。
  const DEFAULTS = { w: 300, d: 200, h: 120 };

  // v27 里能当台面的水平层（真值）。地板 460、可翻件面 770、床面 810。
  const SURFACES = [
    { k: 'floor', nm: '地板', y: V.floor, x: V.frontWell },
    { k: 'deckFace', nm: '可翻件面', y: 770, x: V.deck },
    { k: 'bed', nm: '床面', y: V.seat, x: V.bed },
  ];
  const surface = k => SURFACES.find(s => s.k === k);
  const box = (x0, yBottom, w, h) => ({ x: [x0, x0 + w], y: [yBottom, yBottom + h] });

  // 线段到轴对齐盒的最短距离。盒与胶囊相交 ⇔ 该距离 ≤ r。
  function segBoxDist(ax, ay, bx, by, B) {
    const dx = bx - ax, dy = by - ay, ll = dx * dx + dy * dy;
    const cx = Math.max(B.x[0], Math.min(ax, B.x[1])), cy = Math.max(B.y[0], Math.min(ay, B.y[1]));
    let t = ll === 0 ? 0 : ((cx - ax) * dx + (cy - ay) * dy) / ll;
    t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx, py = ay + t * dy;
    const qx = Math.max(B.x[0], Math.min(px, B.x[1])), qy = Math.max(B.y[0], Math.min(py, B.y[1]));
    return Math.hypot(px - qx, py - qy);
  }
  const hitsBody = (pose, B) => (pose ? pose.caps
    .filter(c => segBoxDist(c.a[0], c.a[1], c.b[0], c.b[1], B) <= c.r)
    .map(c => ({ nm: c.nm, r: c.r, a: c.a, b: c.b, gap: R(segBoxDist(c.a[0], c.a[1], c.b[0], c.b[1], B) - c.r) })) : []);
  const hitsSolid = (B) => V.solids.filter(s =>
    Math.min(s.x[1], B.x[1]) - Math.max(s.x[0], B.x[0]) > 0 &&
    Math.min(s.y[1], B.y[1]) - Math.max(s.y[0], B.y[0]) > 0).map(s => s.nm);

  // ── 落点一：前脚坑，地板 460，件从 x1380 起（v33 的试放位置）。 ────────────────
  // v33 的结论「前排落定足部的中线整段落在包内」在这里用真值重算：碰的是哪几条胶囊。
  // 另外件高必须整个落在腿托底（770）之下，否则那不叫放进坑里。
  function frontWell(p = DEFAULTS) {
    const x0 = 1380;
    const s = surface('floor');
    const B = box(x0, s.y, p.w, p.h);
    const legRest = V.solids.find(o => o.nm === '腿托');
    const ceiling = legRest ? legRest.y[0] : null;      // 真值 770
    const headroom = ceiling === null ? null : ceiling - s.y;   // 推得 310
    const hits = hitsBody(V.front, B);
    return {
      x: B.x, y: B.y, ceiling, headroom,
      fitsHeight: headroom === null ? null : p.h <= headroom,
      hits, insideWell: B.x[0] >= V.frontWell[0] && B.x[1] <= V.frontWell[1],
      well: V.frontWell,
      // 坑里还有多少连续空段：真值相减，不靠件是否恰好摆在 1380。
      freeX: [V.frontWell[0], V.frontWell[1]],
    };
  }

  // ── 落点二：床尾，床面 810，件从 x4000 起（v33 的试放位置）。 ──────────────────
  // 两个必须分开说的数：
  //   clear  —— 件与躺姿碰没碰（真值判定）；
  //   slack  —— 头端到尾内衬 430 里，件长占掉多少，剩多少（真值相减）。
  // 还有一件不能编的事：躺在床上够不够得到，v27 没有任何伸手模型 ⇒ 永远「未知」。
  function bedTail(p = DEFAULTS) {
    const x0 = 4000;
    const s = surface('bed');
    const B = box(x0, s.y, p.w, p.h);
    const headEnd = V.bedFit.x[1];                        // 真值：头端（e.hi）
    const toeEnd = V.lying.caps.find(c => c.nm === '足').b[0];  // 真值：趾端
    const hits = hitsBody(V.lying, B);
    const skinIn = V.L - (p.rearSkin ?? 80);              // 内衬面：车长 − 尾壁厚（假设）
    return {
      x: B.x, y: B.y, headEnd, toeEnd, skinIn,
      hits, clearsBody: hits.length === 0,
      // 件前端越过头的多少：正数 = 件在头的外侧（朝尾），负数 = 压在头上。
      pastHead: R(B.x[0] - headEnd),
      // 件尾端到内衬还剩多少：正数 = 还塞得下。
      slackToRear: R(skinIn - B.x[1]),
      reach: null,
    };
  }

  // 件长多长才「贴着身子塞进尾端」：头端 3950 → 内衬 4380 = 430。
  // 这一条不是估值，是把同一份真值再相减一次——所以它可以写在页面上。
  function tailBudget(p = DEFAULTS) {
    // 尾壁厚是出口模型里的假设滑块，不属于本文件：这里只借用它的当前值。
    const rearSkin = p.rearSkin ?? (globalThis.V34M ? globalThis.V34M.DEFAULTS.rearSkin : 80);
    const skinIn = V.L - rearSkin;
    const span = skinIn - V.bedFit.x[1];
    return { span: R(span), fits: p.w <= span, slack: R(span - p.w),
      headEnd: V.bedFit.x[1], skinIn };
  }

  function verdicts(p = DEFAULTS) {
    const fw = frontWell(p), bt = bedTail(p), tb = tailBudget(p);
    p = { ...DEFAULTS, ...p };
    const names = hs => hs.map(h => h.nm).join('、');
    return {
      frontWell: { ...fw, ok: fw.hits.length === 0 && fw.fitsHeight === true && fw.insideWell,
        why: !fw.insideWell ? `件 x${R(fw.x[0])}–${R(fw.x[1])} 不在前脚坑 x${fw.well[0]}–${fw.well[1]} 之内。`
          : fw.fitsHeight === false ? `件高 ${p.h} 超过腿托底 y${fw.ceiling} 给出的 ${fw.headroom} mm 净高。`
            : fw.hits.length ? `压到${names(fw.hits)}：要放先得让那只脚退出去，退到哪儿没有模型。`
              : `脚坑里不压落定足与小腿，件高 ${p.h} 也在腿托底 ${fw.ceiling} 之下。` },
      bedTail: { ...bt, tb, ok: bt.clearsBody,
        why: bt.clearsBody
          ? `件与躺姿不碰，但从**头端** x${R(bt.headEnd)} 量起：件长 ${p.w} 占去 ${tb.span} mm 里的 ${p.w}，到内衬只剩 ${bt.slackToRear} mm（趾端 x${R(bt.toeEnd)} 在另一头）。够不够得到仍是未知。`
          : `件压在躺姿的${names(bt.hits)}上。` },
      // v27 的躺姿是头朝车尾，所以「床尾那一段空处」其实在**头旁**，不在脚旁。
      // 这一句是本片最容易写错的地方，单独留一个字段给门禁比对。
      orientation: { headToRear: true, headEnd: R(V.bedFit.x[1]), toeEnd: R(bt.toeEnd) },
    };
  }

  globalThis.V34P = { DEFAULTS, SURFACES, surface, frontWell, bedTail, tailBudget, verdicts,
    hitsBody, hitsSolid, segBoxDist, R };
})();
