// v28 顶踏到铺边的局部通路（世界坐标为毫米）。
(() => {
  'use strict';
  const N = 800, dy = Math.sqrt(520 ** 2 - 450 ** 2), DEG = 180 / Math.PI;
  const solids = [
    ['deck', '保留铺板', [2500,1860,-900], [4400,1900,900]],
    ['beam', '横梁', [2685,1840,-900], [2765,1900,900]],
    ['apertureLeft', '左口沿', [1600,1860,-900], [2500,1900,-450]],
    ['apertureRight', '右口沿', [1600,1860,450], [2500,1900,900]],
    ['apertureFront', '前口沿', [0,1860,-900], [1600,1900,900]],
    ['roof', '升顶', [1600,2640,-900], [4400,2700,900]],
    ['floor', '地板', [0,0,-900], [4400,460,900]],
  ];
  const tread = ['topTread', '顶踏', [1900,1660,-330], [2365,1700,330]];
  const downLabels = ['左脚沿口前探', '左脚最后下探15', '右脚沿口前探', '右脚最后下探15', '双脚保持、移髋离板'];
  const upLabels = ['双脚保持、移髋坐回板', '右脚抬起15', '右脚回悬', '左脚抬起15', '左脚回悬'];
  const capsuleLabels = {hip:'髋', trunk:'躯干', shoulders:'肩', head:'头', thigh:'大腿', shin:'小腿', upperArm:'上臂', forearm:'前臂', hand:'手'};
  const clip = (x,a,b) => Math.min(Math.max(x,a),b);
  const sub = (a,b) => a.map((v,i) => v-b[i]);
  const add = (a,b) => a.map((v,i) => v+b[i]);
  const mul = (a,s) => a.map(v => v*s);
  const dot = (a,b) => a.reduce((x,v,i) => x+v*b[i],0);
  const norm = a => Math.hypot(...a);
  const lerp = (a,b,t) => a.map((v,i) => v+(b[i]-v)*t);
  function deepFreeze(obj) {
    if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
      Object.values(obj).forEach(deepFreeze);
      Object.freeze(obj);
    }
    return obj;
  }

  const boxGap=(a,b)=>Math.hypot(...a.min.map((v,j)=>Math.max(v-b.max[j],b.min[j]-a.max[j],0)));
  function solve(A,B,l,m) {
    const [x,y]=sub(B,A), d=Math.hypot(x,y);
    const c=(d*d+l*l-m*m)/(2*d), q=Math.sqrt(l*l-c*c);
    return [A[0]+(c*x+q*y)/d,A[1]+(c*y-q*x)/d,A[2]]; // 始终使用同一个逆解分支。
  }
  function jointSpeed(A0,A1,B0,B1,l,m) {
    const v=sub(A1,A0), w=sub(sub(B1,B0),v), p=sub(B0,A0), sp=norm(w);
    const f=sp ? clip(-dot(p,w)/sp**2,0,1) : 0;
    const lo=norm(add(p,mul(w,f))), hi=Math.max(norm(p),norm(add(p,w)));
    const c=d=>(d*d+l*l-m*m)/(2*d);
    const cmax=Math.max(Math.abs(c(lo)),Math.abs(c(hi)));
    const qmin=Math.sqrt(l*l-cmax*cmax);
    if (!(lo>0 && qmin>0)) throw new Error('Top-transfer IK singularity');
    return norm(v)+l*sp*(1/lo+(.5+Math.abs(l*l-m*m)/(2*lo**2))/qmin);
  }
  function speed(a,b) {
    const h0=[a[0],2015,0],h1=[b[0],2015,0],v=norm(sub(h1,h0));
    const s0=add(h0,[450,dy,0]), s1=add(h1,[450,dy,0]);
    const w=[2770,1950,0], es=jointSpeed(s0,s1,w,w,300,255);
    const feet=[1,3].map(i=>{
      const p=[a[i],a[i+1],0], q=[b[i],b[i+1],0];
      return [norm(sub(p,q)), jointSpeed(h0,h1,p,q,420,400)];
    });
    return {gap:Math.max(v,es,...feet.flat())/(2*N),
      ankle:Math.max(...feet.map(([f,k])=>(f+k)/400))*DEG/(2*N),
      knee:Math.max(...feet.map(([f,k])=>(f+k)/400+(v+k)/420))*DEG/(2*N)};
  }
  function body(v) {
    const [hx,lx,ly,rx,ry]=v, hip=[hx,2015,0], shoulder=[hx+450,2015+dy,0];
    const head=add(shoulder,[215*450/520,215*dy/520,0]);
    const capsules=[], shoes=[], angles={}, joints={hip,shoulder,head};
    const cap=(id,a,b,r,side)=>capsules.push({id, label:(side || '')+capsuleLabels[id.split('.')[0]], a,b,r});
    cap('hip',[hx,2015,-75],[hx,2015,75],115);
    cap('trunk',hip,shoulder,115);
    cap('shoulders',[shoulder[0],shoulder[1],-210],[shoulder[0],shoulder[1],210],70);
    cap('head',head,head,115);
    let projectedMassX=.50*(hx+205)+.08*head[0];
    for (const [side,sgn,ax,ay] of [['L',-1,lx,ly],['R',1,rx,ry]]) {
      const H=[hx,2015,sgn*95], A=[ax,ay,sgn*95], K=solve(H,A,420,400);
      const S=[shoulder[0],shoulder[1],sgn*210], W=[2770,1950,sgn*210];
      const E=solve(S,W,300,255), P=[2805,1935,sgn*210];
      for (const [id,a,b,r] of [['thigh',H,K,65],['shin',K,A,50],['upperArm',S,E,39],['forearm',E,W,39],['hand',P,P,35]]) cap(`${id}.${side}`,a,b,r,side);
      shoes.push({id:`shoe.${side}`,side,min:[ax-190,ay-65,A[2]-50],max:[ax+70,ay+30,A[2]+50]});
      joints[side]={hip:H,shoulder:S,knee:K,ankle:A,elbow:E,wrist:W,hand:P};
      angles[side]={ankle:Math.atan2(ax-K[0],K[1]-ay)*DEG,
        knee:180-Math.acos((420**2+400**2-norm(sub(H,A))**2)/(2*420*400))*DEG};
      projectedMassX+=.10*lerp(H,K,.43)[0]+.046*lerp(K,A,.43)[0]+.014*(ax-60)+.035*lerp(S,E,.45)[0]+.015*lerp(E,W,.55)[0];
    }
    return {capsules,shoes,joints,angles,projectedMassX};
  }
  function create(options={}) {
    const {landingAnkleX:x=2135,treadPresent=true,segmentBoxDistance:distance=globalThis.V28SegmentBoxDistance}=options;
    if (typeof distance!=='function') throw new TypeError('缺少线段—盒净距函数');
    if (!(x>=2090 && x<=2295)) throw new RangeError('landingAnkleX must be 2090..2295 (entire rigid shoe on tread)');
    const geometry=deepFreeze({
      units:'mm', aperture:{x:[1600,2500],z:[-450,450]}, height:1750,
      solids:[...solids,...(treadPresent?[tread]:[])].map(([id,label,min,max])=>({id,label,min:[...min],max:[...max]})),
      palmTargets:[{id:'palm.L',point:[2805,1900,-210]},{id:'palm.R',point:[2805,1900,210]}],
      limits:{ankle:[-35,30],kneeMax:145}, excludes:['全程地板到铺面/进入悬脚起点','稳定性、载荷、腕关节、自身碰撞、人群适配','真实盲找踏点']});
    const deck=geometry.solids.find(s=>s.id==='deck'), topTread=geometry.solids.find(s=>s.id==='topTread');
    const a=[[2630,2235,1885,2235,1885],[2630,x,1780,2235,1885],[2630,x,1765,2235,1885],
      [2630,x,1765,x,1780],[2630,x,1765,x,1765],[2370,x,1765,x,1765]];
    const checkDirection=d=>{if (d!=='down' && d!=='up') throw new RangeError('direction must be down or up');};
    const eventsDown=[
      {id:'start-seated',phase:0,t:0,label:'两掌和坐点接触；双脚已悬空'},
      {id:'near-left',phase:0,t:1,label:'左鞋底到 y1715，尚未接触'},
      {id:'land-left',phase:1,t:1,label:'左鞋底到 y1700；必须实际有踏面'},
      {id:'near-right',phase:2,t:1,label:'右鞋底到 y1715，尚未接触'},
      {id:'land-right',phase:3,t:1,label:'右鞋底到 y1700；移髋前确认双足接触'},
      {id:'seat-edge',phase:4,t:.5,label:'髋点到 x2500，离开后靠双掌与双足'},
      {id:'end-off-deck',phase:4,t:1,label:'髋实体整体在板缘前；梯链未接通'},
    ];
    const upEvents={'end-off-deck':'从双掌、双足接触开始（不代表能从梯链到达）','seat-edge':'髋点重新触及板缘',
      'land-right':'保持坐点和双掌，右鞋开始卸载','near-right':'右鞋离踏15 mm','land-left':'保持坐点和双掌，左鞋开始卸载',
      'near-left':'左鞋离踏15 mm','start-seated':'两掌和坐点支撑，双脚回悬（未接到躺铺端）'};
    function events(d) {
      checkDirection(d);
      const up=d==='up';
      return (up?[...eventsDown].reverse():eventsDown).map(e=>({id:e.id, phase:up?4-e.phase:e.phase,
        t:up?1-e.t:e.t, progress:up?1-(e.phase+e.t)/5:(e.phase+e.t)/5, label:up?upEvents[e.id]:e.label}));
    }
    function phases(d) {
      checkDirection(d);
      return (d==='down'?downLabels:upLabels).map((label,i)=>({id:i,label,start:i/5,end:(i+1)/5,events:events(d).filter(e=>e.phase===i)}));
    }
    function calc(k,t) {
      const v=lerp(a[k],a[k+1],t), b=body(v), contacts=geometry.palmTargets.map(e=>({...e,kind:'palm',solidId:'deck'}));
      if (v[0]>=deck.min[0]) contacts.push({id:'seat',kind:'seat',solidId:deck.id,point:[v[0],deck.max[1],0]});
      if (topTread) for (const shoe of b.shoes) if (shoe.min[1]===topTread.max[1] &&
        [0,2].every(j=>shoe.min[j]>=topTread.min[j] && shoe.max[j]<=topTread.max[j])) {
        contacts.push({id:`sole.${shoe.side}`,kind:'sole',solidId:topTread.id,
          point:[(shoe.min[0]+shoe.max[0])/2,shoe.min[1],(shoe.min[2]+shoe.max[2])/2]});
      }
      let clearance={mm:Infinity}, collision=null;
      const update=(mm,partId,solidId)=>{
        if (mm<clearance.mm) clearance={mm,partId,solidId};
        if (mm<0 && (!collision || mm<collision.mm)) collision={mm,partId,solidId};
      };
      for (const c of b.capsules) for (const s of geometry.solids) {
        // 这些胶囊的最低 y 整段不变；最低点不低于板/梁上表面时，允许共面切触。
        if ((s.id==='deck'||s.id==='beam') && ['hip','trunk','hand.L','hand.R'].includes(c.id) &&
          Math.min(c.a[1],c.b[1])-c.r>=s.max[1]) continue;
        update(distance(c.a,c.b,s.min,s.max)-c.r,c.id,s.id);
      }
      for (const shoe of b.shoes) for (const s of geometry.solids) {
        // 足底高度在段内线性、且两端不低于踏面；允许足底与顶踏共面。
        if (s.id==='topTread' && shoe.min[1]>=s.max[1]) continue;
        const mm=boxGap(shoe,s);
        if (mm===0) collision={mm,partId:shoe.id,solidId:s.id};
        update(mm,shoe.id,s.id);
      }
      return {...b,contacts,clearance,collision};
    }
    function frame(d,p) {
      checkDirection(d);
      if (!Number.isFinite(p)) throw new TypeError('progress must be finite');
      const progress=clip(p,0,1), scalar=progress*5;
      const k=Math.min(4,Math.floor(scalar)), t=scalar-k, up=d==='up';
      return {direction:d,progress,phase:k,t,label:(up?upLabels:downLabels)[k],...calc(up?4-k:k,up?1-t:t)};
    }
    let result;
    function verify() {
      if (result) return result;
      const checks=[];
      const reason=(kind,k,i,details={})=>({kind,phase:k,t:i/N,progress:(k+i/N)/5,...details});
      let stop=null;
      for (let k=0;k<5 && !stop;++k) {
        let weakest={mm:Infinity}, minAnkle=Infinity,maxAnkle=-Infinity,maxKnee=0;
        let minMass=Infinity,maxMass=-Infinity,startContacts,endContacts;
        const b=speed(a[k],a[k+1]);
        for (let i=0;i<=N;++i) {
          const f=calc(k,i/N), contacts=f.contacts.map(c=>c.id);
          if (i===0) startContacts=contacts;
          if (i===N) endContacts=contacts;
          if (f.collision) { stop=reason('collision',k,i,{collision:f.collision}); break; }
          if (i===N && (k===1||k===3) && !contacts.includes(k===1?'sole.L':'sole.R')) {
            stop=reason('missing-contact',k,i,{contacts}); break;
          }
          if (!contacts.includes('seat') && !(contacts.includes('sole.L')&&contacts.includes('sole.R'))) {
            stop=reason('support-gap',k,i,{contacts}); break;
          }
          const {L,R}=f.angles, lo=Math.min(L.ankle,R.ankle), hi=Math.max(L.ankle,R.ankle), knee=Math.max(L.knee,R.knee);
          if (lo < -35 || hi > 30 || knee > 145) { stop=reason('joint-limit',k,i,{angles:f.angles,contacts,hipX:f.joints.hip[0]}); break; }
          if (f.clearance.mm<weakest.mm) weakest=f.clearance;
          minAnkle=Math.min(minAnkle,lo); maxAnkle=Math.max(maxAnkle,hi); maxKnee=Math.max(maxKnee,knee);
          minMass=Math.min(minMass,f.projectedMassX); maxMass=Math.max(maxMass,f.projectedMassX);
        }
        if (stop) break;
        const clearance={...weakest,mm:weakest.mm-b.gap}, ankle=[minAnkle-b.ankle,maxAnkle+b.ankle], kneeMax=maxKnee+b.knee;
        if (!(clearance.mm>0 && ankle[0]>=-35 && ankle[1]<=30 && kneeMax<=145)) {
          stop={kind:'unresolved-between-samples',phase:k,clearance,ankle,kneeMax}; break;
        }
        checks.push({phase:k,label:downLabels[k],clearance,ankle,kneeMax,projectedMassX:[minMass,maxMass],startContacts,endContacts});
      }
      const down={ok:!stop,stop,checks};
      const up=stop?{ok:false,stop:{kind:'no-certified-reverse'},checks:[]}:{ok:true,stop:null,
        checks:[...checks].reverse().map((c,i)=>({...c,phase:i,label:upLabels[i],startContacts:c.endContacts,endContacts:c.startContacts}))};
      result=deepFreeze({coverage:{method:'analytic contact constraints + Lipschitz-bounded whole phase',intervalsPerPhase:N,junctions:a.length,checksLocalOnly:true},down,up});
      return result;
    }
    return {geometry,phases,events,frame,verify};
  }
  globalThis.V28TopTransfer = {create};
})();
