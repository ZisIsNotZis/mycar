// 共面可行性图：不加任何横向错位，两人都在这条纵剖面里对坐。
// 纯解析计算，不需要浏览器，没有网络访问。
//
// 关键是把脚放在真正的脚坑地面 y1=460（v19 曾把脚错放在座面 810，腿被折起来，凭空制造碰撞）。
// 这里再收紧一步：髋不能贴死在靠背上，按 seedSeat 的自然坐姿留出余量。
//
// 复跑（默认紧凑 4460）：
//   node scripts/analysis/coplanar-face.mjs
//     期望输出：共面可行组合 0/16；最优 -5.8 mm（卡在大腿×大腿）
// 换布局时覆盖区间参数：
//   node scripts/analysis/coplanar-face.mjs --fw0=2360 --fw1=2880 --sf0=1920 --sf1=2360 --sr0=2880 --sr1=3260
//
// 这条负结果的含义：4460 的**同一条纵剖面**里两人放不下。它不证明「对坐不可能」——
// 缺的是横向自由度，见 docs/plan/对坐-横向实证.md 与 v21 的 C3·人人。
const AN = { ankle:80, shin:400, thigh:420, torso:520, headR:115, legW:130, shinW:100, torsoW:230, footW:80, footL:80 };
// 可传布局：node fit-face4.mjs --y2=810 --floor=460 --fw0=2050 --fw1=2460 --sf0=1690 --sf1=2050 --sr0=2460 --sr1=2830
const A = Object.fromEntries(process.argv.slice(2).filter(s=>s.startsWith('--')).map(s=>s.slice(2).split('=')));
const nv=(k,v)=>A[k]!=null?+A[k]:v;
const Y2 = nv('y2',810), HIPY = Y2 + 90, FLOOR = nv('floor',460);
const footwell = [nv('fw0',2050), nv('fw1',2460)];
const seatF = [nv('sf0',1690), nv('sf1',2050)], seatR = [nv('sr0',2460), nv('sr1',2830)];

function ik(hipX, face, ankleX, footY){
  const hip = [hipX, HIPY], ankle = [ankleX, footY + AN.ankle], toe = [ankleX + face * AN.footL, footY + AN.footW / 2];
  const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], dist = Math.hypot(dx, dy);
  if (dist > AN.thigh + AN.shin - 1) return null;
  const base = Math.atan2(dy, dx);
  const a = Math.acos(Math.max(-1, Math.min(1, (AN.thigh ** 2 + dist ** 2 - AN.shin ** 2) / (2 * AN.thigh * dist))));
  const kUp = [hip[0] + AN.thigh * Math.cos(base + a), hip[1] + AN.thigh * Math.sin(base + a)];
  const kDn = [hip[0] + AN.thigh * Math.cos(base - a), hip[1] + AN.thigh * Math.sin(base - a)];
  const knee = kUp[1] >= kDn[1] ? kUp : kDn;
  return { hip, knee, ankle, toe, shd: [hip[0], HIPY + AN.torso], headC: [hip[0], HIPY + AN.torso + 215] };
}
const CAPS = j => [['大腿', [j.hip, j.knee], AN.legW / 2], ['小腿', [j.knee, j.ankle], AN.shinW / 2],
  ['足', [j.ankle, j.toe], AN.footW / 2], ['躯干', [j.hip, j.shd], AN.torsoW / 2], ['头', [j.headC, j.headC], AN.headR]];
function ptSeg(p, a, b){ const ex=b[0]-a[0], ey=b[1]-a[1], L2=ex*ex+ey*ey||1e-12;
  let t=((p[0]-a[0])*ex+(p[1]-a[1])*ey)/L2; t=Math.max(0,Math.min(1,t));
  return Math.hypot(a[0]+ex*t-p[0], a[1]+ey*t-p[1]); }
function segSeg(a,b,c,d){ const s=(p1,p2,p3)=>(p2[0]-p1[0])*(p3[1]-p1[1])-(p2[1]-p1[1])*(p3[0]-p1[0]);
  if (s(a,b,c)*s(a,b,d)<0 && s(c,d,a)*s(c,d,b)<0) return 0;
  return Math.min(ptSeg(a,c,d),ptSeg(b,c,d),ptSeg(c,a,b),ptSeg(d,a,b)); }
function clearance(A,B){ let best=Infinity,worst=null;
  for (const [n1,g1,r1] of CAPS(A)) for (const [n2,g2,r2] of CAPS(B)){
    const d=segSeg(g1[0],g1[1],g2[0],g2[1])-r1-r2;
    if (d<best){best=d;worst=n1+'×'+n2;} }
  return {d:best,worst}; }
function bestFor(hxF,hxR){
  let best={d:-1e9};
  for (let axF=footwell[0]+40; axF<=footwell[1]-40; axF+=5)
   for (let axR=footwell[0]+40; axR<=footwell[1]-40; axR+=5){
     const F=ik(hxF,1,axF,FLOOR), R=ik(hxR,-1,axR,FLOOR);
     if(!F||!R) continue;
     const c=clearance(F,R);
     if(c.d>best.d) best={...c,axF,axR,F,R};
   }
  return best;
}
const rd=v=>Math.round(v*10)/10;
// 前排背靠 1690（转过来后靠背在 x0），髋离靠背 110 才自然（seedSeat 给 1800）；二排靠背在 2830，髋 2708。
console.log('前排髋 / 二排髋 → 共面最大间隙（mm，脚落在 y1=460 脚坑地面）');
const rows=[];
for (const dF of [110,160,210,260])
 for (const dR of [70,120,170,220]){
   const hxF=seatF[0]+dF, hxR=seatR[1]-dR;
   if (hxF>seatF[1]-40 || hxR<seatR[0]+40) continue;
   const b=bestFor(hxF,hxR);
   rows.push({hxF,hxR,dF,dR,clearance:rd(b.d),worst:b.worst,axF:b.axF,axR:b.axR,
     kneeF:b.F&&rd(b.F.knee[1]),kneeR:b.R&&rd(b.R.knee[1])});
 }
console.table(rows);
const feasible=rows.filter(r=>r.clearance>=0);
console.log(`共面可行组合：${feasible.length}/${rows.length}；最优 ${rows.length?Math.max(...rows.map(r=>r.clearance)):NaN} mm`);
