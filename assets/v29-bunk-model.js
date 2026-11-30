// 接触、测距、绘图使用同一帧。转鞋为刚性斜盒；测距用其保守外包盒。
(() => {
  const rad=Math.PI/180, yHip=2015, deckY=1900;
  const sole=[[-190,-65],[70,-65],[70,30],[-190,30]];
  const dimensions=Object.freeze({trunk:520,head:735,thigh:420,shin:400,upperArm:300,forearm:255,lift:85,
    shoeRadius:Math.max(...sole.map(([x,y])=>Math.hypot(x,y)))});
  const mix=(a,b,t)=>a+(b-a)*t;
  const tuple=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const names={hip:'髋',trunk:'躯干',head:'头',shoulders:'肩',thigh:'大腿',shin:'小腿',upperArm:'上臂',forearm:'前臂',hand:'手掌'};
  function solve(a,b,l,m) {
    const x=b[0]-a[0], y=b[1]-a[1], d=Math.hypot(x,y);
    const c=(d*d+l*l-m*m)/(2*d), q=Math.sqrt(l*l-c*c);
    return [a[0]+(c*x+q*y)/d,a[1]+(c*y-q*x)/d,a[2]];
  }
  // 两种可解析的落跟阶段：保持直鞋，或以更快的竖直下降量抵消旋转的最坏竖直变化。
  function heelPlane(a,b) {
    const [,,u]=a, [,y,v]=b;
    return y===1970 && v===-90 && (a[1]-y >= dimensions.shoeRadius*Math.abs(v-u)*rad);
  }
  const boxGap=(a,b)=>Math.hypot(...a.min.map((v,i)=>Math.max(v-b.max[i],b.min[i]-a.max[i],0)));
  function create({flat=false}={}) {
    const {geometry}=V28TopTransfer.create();
    const deck=geometry.solids.find(s=>s.id==='deck');
    const normal=V29BunkStages;
    const left=normal.find(p=>p.group==='left-over');
    const segments=flat ? [...normal.slice(0,normal.indexOf(left)),
      {...left,to:{...left.from,feet:[[2530,1885,0],left.from.feet[1]]}}] : normal;
    function sample(segment,t) {
      const {from:a,to:b,swing}=segment;
      const hip=mix(a.hip,b.hip,t), tilt=mix(a.tilt,b.tilt,t)*rad;
      const H=[hip,yHip,0], S=[hip+dimensions.trunk*Math.cos(tilt),yHip+dimensions.trunk*Math.sin(tilt),0];
      const Q=[hip+dimensions.head*Math.cos(tilt),yHip+dimensions.head*Math.sin(tilt),0];
      const joints={hip:H,shoulder:S,head:Q}, capsules=[], shoes=[], contacts=[], angles={};
      const cap=(id,a,b,r)=>capsules.push({id,a,b,r,label:(id.endsWith('.L')?'左':id.endsWith('.R')?'右':'')+names[id.split('.')[0]]});
      const touch=(id,x,z)=>{if(x>=deck.min[0] && x<=deck.max[0] && z>=deck.min[2] && z<=deck.max[2]) contacts.push({id,point:[x,deckY,z],solidId:'deck'});};
      touch('seat',hip,0);
      if(tilt===0){touch('back',S[0],0);touch('head',Q[0],0);}
      cap('hip',[hip,yHip,-75],[hip,yHip,75],115);
      cap('trunk',H,S,115);
      cap('shoulders',[S[0],S[1],-210],[S[0],S[1],210],70);
      cap('head',Q,Q,115);
      for(const [i,side,sign] of [[0,'L',-1],[1,'R',1]]) {
        const z=sign*95,wz=sign*210;
        const [x,y,turn]=tuple(a.feet[i],b.feet[i],t), theta=turn*rad;
        const h=[hip,yHip,z], s=[S[0],S[1],wz], ankle=[x,y,z], knee=solve(h,ankle,dimensions.thigh,dimensions.shin);
        const palm=mix(a.palms[i],b.palms[i],t);
        const lift=swing===i && t>0 && t<1 ? dimensions.lift*Math.sin(Math.PI*t) : 0;
        const wrist=[palm-35,1950+lift,wz], elbow=solve(s,wrist,dimensions.upperArm,dimensions.forearm), hand=[palm,1935+lift,wz];
        joints[side]={hip:h,shoulder:s,knee,ankle,elbow,wrist,hand};
        for(const [id,a,b,r] of [['thigh',h,knee,65],['shin',knee,ankle,50],['upperArm',s,elbow,39],['forearm',elbow,wrist,39],['hand',hand,hand,35]]) cap(id+'.'+side,a,b,r);
        if(lift===0) touch('palm.'+side,palm,wz);
        const c=Math.cos(theta), d=Math.sin(theta);
        const vertices=sole.map(([u,v])=>[x+u*c-v*d,y+u*d+v*c,z]);
        const min=[Math.min(...vertices.map(p=>p[0])),Math.min(...vertices.map(p=>p[1])),z-50];
        const max=[Math.max(...vertices.map(p=>p[0])),Math.max(...vertices.map(p=>p[1])),z+50];
        shoes.push({id:'shoe.'+side,side,vertices,min,max,turn});
        if(turn===-90 && y===1970 && min[0]>=deck.min[0] && max[0]<=deck.max[0]) touch('heel.'+side,(min[0]+max[0])/2,z);
        const distance=Math.hypot(x-hip,y-yHip);
        angles[side]={ankle:Math.atan2(x-knee[0],knee[1]-y)/rad-turn,
          knee:180-Math.acos(clamp((dimensions.thigh**2+dimensions.shin**2-distance**2)/(2*dimensions.thigh*dimensions.shin),-1,1))/rad};
      }
      let clearance={mm:Infinity}, collision=null;
      const take=(mm,partId,solidId,hit)=>{
        if(mm<clearance.mm) clearance={mm,partId,solidId};
        if(hit && (!collision || mm<collision.mm)) collision={mm,partId,solidId};
      };
      for(const c of capsules) for(const s of geometry.solids){
        const coplanar=s.id==='deck'||s.id==='beam';
        if(coplanar && ['hip','trunk','head','hand.L','hand.R'].includes(c.id) && Math.min(c.a[1],c.b[1])-c.r>=s.max[1]) continue;
        const mm=V28SegmentBoxDistance(c.a,c.b,s.min,s.max)-c.r;
        take(mm,c.id,s.id,mm<0);
      }
      for(const shoe of shoes) for(const s of geometry.solids){
        const i=shoe.side==='L'?0:1;
        if((s.id==='deck'||s.id==='beam') && heelPlane(a.feet[i],b.feet[i])) continue;
        const mm=boxGap(shoe,s);
        take(mm,shoe.id,s.id,mm===0);
      }
      const palmTarget=swing===-1?null:[b.palms[swing],deckY,joints[swing===0?'L':'R'].wrist[2]];
      return {joints,capsules,shoes,contacts,angles,clearance,collision,palmTarget};
    }
    return {geometry,dimensions,segments,sample};
  }
  globalThis.V29BunkModel={create};
})();
