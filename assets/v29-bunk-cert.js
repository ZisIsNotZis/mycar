// 连续区间界：中心帧提供几何，运动上界把净距和关节角推广到整格。
(() => {
  const N=800, half=1/(2*N), deg=180/Math.PI;
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  // 固定逆解 K=A+c(d) e+q(d) e_perp；该写法等价为长度 l、方向为 e 加 acos(c/l)。
  function ik(a,b,l,m,va,vr) {
    const d=distance(a,b), lo=d-vr*half, hi=d+vr*half;
    if(!(lo>Math.abs(l-m) && hi<l+m)) return null;
    const c=d=>(d*d+l*l-m*m)/(2*d);
    const turning=l>m?Math.sqrt(l*l-m*m):0;
    const maxC=Math.max(Math.abs(c(lo)),Math.abs(c(hi)),lo<=turning && turning<=hi ? turning : 0);
    const q=Math.sqrt(l*l-maxC*maxC);
    const radial=(.5+Math.abs(l*l-m*m)/(2*lo**2))/q;
    return {endpoint:va+l*vr*(1/lo+radial), bend:vr*radial, direction:vr/lo};
  }
  function bound(p,f,dimensions) {
    const {from:a,to:b,swing}=p;
    const hip=Math.abs(b.hip-a.hip), tilt=Math.abs(b.tilt-a.tilt)/deg;
    const shoulder=hip+dimensions.trunk*tilt, head=hip+dimensions.head*tilt;
    const motion=[hip,shoulder,head]; let ankle=0,knee=0;
    for(const [i,side] of [[0,'L'],[1,'R']]) {
      const ca=a.feet[i], cb=b.feet[i], j=f.joints[side];
      const speed=distance(ca,cb), turn=Math.abs(cb[2]-ca[2])/deg;
      const relative=Math.hypot(cb[0]-ca[0]-(b.hip-a.hip),cb[1]-ca[1]);
      const {thigh,shin:shinLength,upperArm,forearm,lift,shoeRadius}=dimensions;
      const leg=ik(j.hip,j.ankle,thigh,shinLength,hip,relative), shin=ik(j.ankle,j.hip,shinLength,thigh,speed,relative);
      const wrist=Math.hypot(b.palms[i]-a.palms[i],swing===i?lift*Math.PI:0);
      const arm=ik(j.shoulder,j.wrist,upperArm,forearm,shoulder,shoulder+wrist);
      if(!leg||!shin||!arm) return null;
      // 外包盒各轴可能由不同转鞋角点给出，分别界定后合成欧氏位移。
      motion.push(leg.endpoint,speed+Math.SQRT2*shoeRadius*turn,wrist,arm.endpoint);
      const worldAngle=f.angles[side].ankle+f.shoes[i].turn;
      if(Math.abs(worldAngle)+(shin.bend+shin.direction)*deg*half>=180) return null;
      ankle=Math.max(ankle,(shin.bend+shin.direction+turn)*deg*half);
      knee=Math.max(knee,(leg.bend+shin.bend)*deg*half);
    }
    return {mm:Math.max(...motion)*half+1e-8,ankle:ankle+1e-8,knee:knee+1e-8};
  }
  function verify(model) {
    const checks=[];
    for(const [index,p] of model.segments.entries()) {
      const start=model.sample(p,0), end=model.sample(p,1);
      const startContacts=start.contacts.map(c=>c.id), endContacts=end.contacts.map(c=>c.id);
      const stop=(kind,t,details)=>({ok:false,checks,stop:{kind,index,t,...details}});
      // 仰角非负使髋、头、躯干永不下穿铺面。髋始终在板上；抬掌始终只动一边。
      const deck=model.geometry.solids.find(s=>s.id==='deck');
      const onDeck=x=>x>=deck.min[0] && x<=deck.max[0];
      if(![p.from,p.to].every(x=>x.tilt>=0 && x.tilt<=90 && onDeck(x.hip) && x.palms.every(onDeck)) || ![-1,0,1].includes(p.swing) ||
        p.from.palms.some((x,i)=>i!==p.swing && x!==p.to.palms[i])) {
        return stop('support',0,{});
      }
      // 若证书不能闭合，区分可画出的实撞帧和仅仅余量不足。
      let unresolved=null, clearance={mm:Infinity}, ankle=[Infinity,-Infinity], knee=0;
      for(let i=0;i<N;i++) {
        const t=(i+.5)/N,f=model.sample(p,t);
        if(f.collision) return stop('collision',t,{collision:f.collision});
        const b=bound(p,f,model.dimensions), angles=Object.values(f.angles);
        const k=Math.max(...angles.map(a=>a.knee)), l=Math.min(...angles.map(a=>a.ankle)), h=Math.max(...angles.map(a=>a.ankle));
        if(!(l>=-35 && h<=30 && k<=145)) return stop('joint-limit',t,{angles:f.angles});
        if(!b || !(f.clearance.mm>b.mm && l-b.ankle>=-35 && h+b.ankle<=30 && k+b.knee<=145)) {
          unresolved??=t;
        } else {
          const mm=f.clearance.mm-b.mm;
          if(mm<clearance.mm) clearance={...f.clearance,mm,t};
          ankle=[Math.min(ankle[0],l-b.ankle),Math.max(ankle[1],h+b.ankle)];
          knee=Math.max(knee,k+b.knee);
        }
      }
      if(end.collision) return stop('collision',1,{collision:end.collision});
      if(unresolved!==null) return stop('unresolved',unresolved,{});
      checks.push({index,group:p.group,clearance,ankle,knee,startContacts,endContacts});
    }
    return {ok:true,checks,stop:null,coverage:{intervalsPerSegment:N,method:'解析接触与中心帧运动上界'}};
  }
  globalThis.V29BunkCert={verify};
})();
