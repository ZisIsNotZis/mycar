// 铺边到躺位的动作节点；毫米、度、x 向车尾、y 向上。脚节点为 [踝 x, 踝 y, 鞋转角]。
(() => {
  const segments = [];
  const hang = [2235, 1885, 0];
  const hipEnd = 3440;
  let pose = {hip:2630, tilt:Math.atan2(Math.sqrt(520 ** 2 - 450 ** 2),450)*180/Math.PI,
    palms:[2805,2805], feet:[hang,hang]};
  function step(group, next, swing = -1) {
    const to = {...pose, ...next};
    segments.push({group, from:pose, to, swing});
    pose = to;
  }
  function replant(group, x) {
    step(group==='edge'?'left-palm':group, {palms:[x,pose.palms[1]]}, 0);
    step(group==='edge'?'right-palm':group, {palms:[x,x]}, 1);
  }
  function shift(group, hip) {
    const dx = hip - pose.hip;
    step(group, {hip, feet:pose.feet.map(([x,y,a]) => [x+dx,y,a])});
  }
  function foot(group, i, position) {
    const feet = [...pose.feet];
    feet[i] = position;
    step(group, {feet});
  }
  replant('edge',2990);
  step('seat',{hip:2790});
  for (let i = 0; i < 2; ++i) {
    for (const p of [[2235,1970,-15],[2330,2000,-22],[2425,2010,-24],[2530,2020,-24]]) {
      foot(i ? 'right-over' : 'left-over', i, p);
    }
  }
  step('lower',{tilt:0});
  shift('deeper',2940);
  replant('deeper',3260);
  shift('deeper',3210);
  replant('deeper',3530);
  shift('deeper',hipEnd);
  for (let i = 0; i < 2; ++i) {
    const group = i ? 'right-heel' : 'left-heel';
    foot(group,i,[2630,2020,-85]);
    foot(group,i,[hipEnd - Math.sqrt(819 ** 2 - (1970 - 2015) ** 2),1970,-90]);
  }
  globalThis.V29BunkStages = Object.freeze(segments);
})();
