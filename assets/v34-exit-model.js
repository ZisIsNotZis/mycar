// 夜里出口 v34：两条**平面**包络（俯视 x–z、侧向 x–y）。每个输入都带来源标签：
//   真值     —— 来自 v27「紧凑 4460 · 小床」，由 scripts/capture-exit-v34.mjs 导出，门禁逐项比对；
//   推得     —— 只用真值加一条说得出的话算出来（例：趾端到内衬 = 车长 − 尾壁厚 − 趾端 x）；
//   假设     —— v27 里根本没有的数（侧围、尾壁、门的开口/门槛/扫掠），全是可切换输入。
//
// 这一页不画任何一扇「门」：v27 里侧门不存在，尾门只是 x=L 的一条车壳边。图上画的是
// 「围板这么厚时，人还剩多少净空」，以及「要开出多大开口才够」。每改一个假设，下面
// 三条阻塞各自的毫米数都会跟着变——能翻转的那条才是这一片真正的结论。
(() => {
  const V = globalThis.V34;
  const R = Math.round;
  const S = V.solids;

  // ── 默认假设（滑块初值）。每条都在页面上标「假设」，并显示它换掉的确切毫米数。
  const DEFAULTS = {
    sideSkin: 70,   // 侧围（腰线以下）总厚，含扶手/滑门机构内凸
    rearSkin: 80,   // 尾壁总厚（内衬 + 尾门结构），不含外挂件
    heel: 72,       // 鞋跟到趾端
    ankleLat: 58,   // 踝心到足外缘的横向半宽
    sideDoor: 720,  // 侧门开口净宽（沿 x）—— 未定
    tailDoor: 760,  // 尾门开口净宽（沿 z）—— 未定
    sideSill: 380,  // 侧门槛高（离地，沿 y）—— 未定
    tailSill: 200,  // 尾门槛高（离地，沿 y）—— 未定
    turn: 70,       // 坐起时小腿偏离垂线的前倾角
    footBack: 0,    // 后脚坑能不能在坐起时临时空出（0 = 不能；100 = 前排整体前移 100，假设）
  };

  // ── 真值锚：滑块怎么动都不许动这些数；门禁逐条比对。
  const TRUTH = {
    L: V.L, W: V.W, floor: V.floor, seat: V.seat, ceil: V.ceil,
    frontWell: V.frontWell, rearWell: V.rearWell, truncTop: V.truncTop, deckX: V.deck,
    footEnd: R(V.bedFit.x[1]), deckT: V.deckT,
  };

  const solid = nm => (S.find(s => s.nm === nm) || null);
  const span = nm => solid(nm).x;

  // ① 侧向（俯视 x–z）：从**落定足外缘**量到舱壁。
  //    足外缘 = 足中线 z=0 ± 假设踝宽；舱壁内表面 = 内宽半宽 − 假设侧围厚。
  //    结论是一个「单向净宽」，不是「门够不够宽」—— 门的 x 位置没有任何模型。
  function lateral(p = DEFAULTS) {
    const wallIn = V.W / 2 - p.sideSkin;
    const footEdge = p.ankleLat;
    return {
      wallIn, footEdge,
      clearOne: wallIn - footEdge,                    // 推得：足外缘到壁的单向净空
      wellX: V.frontWell,                             // 真值：前脚坑 1240–1690
      doorW: p.sideDoor, sill: p.sideSill,            // 假设
      heel: p.heel,
    };
  }

  // ② 尾向（俯视 x–z 的行程 + 侧向 x–y 的台阶）：
  //    躺姿趾端 → 床面 810 / 可翻件面 770 → 尾仓低段 3570–4460 实心 y160–810 → 尾壁。
  //    两处真实落差：尾仓低段顶就是床面（810），可翻件面低 40；尾端再往后只有车壳边。
  function rearApproach(p = DEFAULTS) {
    const footEnd = V.bedFit.x[1];                    // 真值：躺姿趾端
    const skinIn = V.L - p.rearSkin;                  // 推得：尾门内衬面
    return {
      footEnd, deckX: V.deck, skinIn,
      gapToRear: skinIn - footEnd,                    // 推得：趾端到内衬净距
      trunkX: span('尾仓低段'), trunkTop: solid('尾仓低段').y[1],
      deckFace: solid('可翻件').y[0], deckTop: solid('可翻件').y[1],
      tailSill: p.tailSill, tailDoor: p.tailDoor, rearSkin: p.rearSkin,
      // 尾壁上要开多大：从床面 810 往下到「能落地」的高差由尾门槛决定。
      needH: V.seat - p.tailSill,
      // 侧向要让开多宽：肩宽 230（真值 躯干胶囊直径）+ 两边各 50 —— 那 50 是假设。
      needW: V.an.torsoW + 2 * 50,
    };
  }

  // ③ 坐起那一下：小腿从座面前缘往前伸，膝必须高于踝才站得起来。
  //    v27 里这里有一条**自相矛盾**：后脚坑 2050–2460（410），可前排直背 2050–2150
  //    占掉其中 100，直背底 y810 与座面同高 —— 所以「膝下是空脚坑」只在 2150–2460 成立。
  function sitUp(p = DEFAULTS) {
    const kneeX = V.seat + V.an.shin * Math.sin(p.turn * Math.PI / 180);
    const kneeY = V.seat + V.an.shin * Math.cos(p.turn * Math.PI / 180);
    const back = solid('前排靠背');
    const footBackX = V.rearWell[0] + p.footBack;     // 前排可前移的极限（假设）
    // 膝要在踝上面（kneeY > seat 恒成立，因为前倾角 < 90°），所以站起来的唯一条件是
    // 膝能到座面前沿之外。直背底 y810 = 座面，所以膝一旦越过 x2050 就撞直背。
    return {
      kneeX, kneeY, backX: back.x, backY: back.y,
      kneePastSeat: kneeX - V.seat,
      hitsBack: kneeX > back.x[1] && kneeY < back.y[1],
      footBackReach: V.rearWell[1] - footBackX,
      contradictoryMM: back.x[1] - back.x[0],          // 直背压在脚坑上的那 100
      wellMM: V.rearWell[1] - V.rearWell[0],           // 脚坑本身 410
    };
  }

  // ④ 三条阻塞的现状与「翻到过得去」需要什么。
  function verdicts(p = DEFAULTS) {
    const lat = lateral(p), rear = rearApproach(p), sit = sitUp(p);
    return [
      { k: 'side', blocked: true,
        gap: lat.clearOne,
        why: `足外缘到侧壁单向净空 ${R(lat.clearOne)} mm（壁内 ${R(lat.wallIn)} − 踝宽 ${lat.footEdge}）；开口宽与门槛都没有真值，所以「门够不够」在这里只能记作未知。` },
      { k: 'rear', blocked: true,
        gap: rear.gapToRear,
        why: `趾端 x${R(rear.footEnd)} 到尾内衬 x${R(rear.skinIn)} 只有 ${R(rear.gapToRear)} mm；再往后是 ${R(rear.trunkX[1] - rear.trunkX[0])} mm 实心尾仓低段（y160–810），尾门要在高度上吃掉 ${R(rear.needH)} mm 才接地。` },
      { k: 'sit', blocked: sit.hitsBack,
        gap: -sit.kneePastSeat,
        why: `膝前伸 ${R(sit.kneePastSeat)} mm 越出座面前沿，直背 x${sit.backX[0]}–${sit.backX[1]}、y810–${sit.backY[1]} 正好挡在膝前；脚坑 410 mm 里有 ${sit.contradictoryMM} mm 被直背占掉。` },
    ];
  }

  // 读滑块：卡片/表格/图都走同一个函数，谁先加载都一样。
  function readInputs() {
    const p = { ...DEFAULTS };
    document.querySelectorAll('input[data-param]').forEach(el => {
      p[el.dataset.param] = el.type === 'checkbox' ? el.checked : Number(el.value);
    });
    return p;
  }

  globalThis.V34M = { DEFAULTS, TRUTH, readInputs, lateral, rearApproach, sitUp, verdicts, solid, span, R, V };
})();
