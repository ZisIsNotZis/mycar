// v28 两端的必要条件反例。它们否定固定姿态的直接延伸，不证明所有动作都不可行。
import assert from 'node:assert/strict';
import '../assets/v28-segment-box.js';
import '../assets/v28-top-transfer.js';
const {create}=globalThis.V28TopTransfer;
const segmentBoxDistance=globalThis.V28SegmentBoxDistance;
const model=create(), start=model.frame('down',0), end=model.frame('down',1);
const deck=model.geometry.solids.find(s=>s.id==='deck');
const trunk=end.capsules.find(c=>c.id==='trunk');
const shift=(a,dy)=>[a[0],a[1]-dy,a[2]];
const trunkGap = dy => segmentBoxDistance(shift(trunk.a,dy),shift(trunk.b,dy),deck.min,deck.max)-trunk.r;
let lo=0, hi=100;
assert.ok(trunkGap(lo)>=0 && trunkGap(hi)<0);
for(let i=0;i<50;i++) {
  const mid=(lo+hi)/2;
  if(trunkGap(mid)>1e-9) lo=mid; else hi=mid;
}
assert.ok(hi>57 && hi<58);
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const {hip,shoulder,elbow,wrist,knee,ankle}=start.joints.L;
const arm=distance(shoulder,elbow)+distance(elbow,wrist);
const shoulderY=shoulder[1]-wrist[1], shoulderX=shoulder[0]-hip[0];
const hipMaxX=wrist[0]+Math.sqrt(arm**2-shoulderY**2)-shoulderX;
const sole=start.shoes[0].min;
const ankleX=deck.min[0]+ankle[0]-sole[0], ankleY=deck.max[1]+ankle[1]-sole[1];
const maxHipAnkle=Math.max(Math.hypot(deck.min[0]-ankleX,hip[1]-ankleY),Math.hypot(hipMaxX-ankleX,hip[1]-ankleY));
const thigh=distance(hip,knee), shin=distance(knee,ankle);
const minHipAnkle=Math.sqrt(thigh**2+shin**2+2*thigh*shin*Math.cos(model.geometry.limits.kneeMax*Math.PI/180));
assert.ok(maxHipAnkle<minHipAnkle);
console.log(JSON.stringify({
  '固定躯干角向下平移':{'触板棱前下降_mm':hi,'注意':'仅移动躯干作碰撞探针，不表示前面的关节和支撑可行'},
  '固定双掌同向平鞋收回':{'髋x上界_mm':hipMaxX,'鞋全上板时髋踝距上界_mm':maxHipAnkle,'膝角要求髋踝距下界_mm':minHipAnkle},
},null,2));
