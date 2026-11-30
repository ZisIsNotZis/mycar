// v30 地板到顶踏：同一帧供测距与绘图。尺寸为 mm，角度暂以度表示。
(() => {
  'use strict';
  const rad=Math.PI/180, sides=['L','R'], spans={thigh:420,shin:400,upperArm:300,forearm:255};
  const mix=(a,b,t)=>t===0?a:t===1?b:a+(b-a)*t;
  const lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const norm=a=>Math.hypot(...a);
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const names={hip:'髋',trunk:'躯干',head:'头',shoulders:'肩',thigh:'大腿',shin:'小腿',upperArm:'上臂',forearm:'前臂',hand:'手'};
  const label=id=>(id.endsWith('.L')?'左':id.endsWith('.R')?'右':'')+names[id.split('.')[0]];
  const sideTreadOverlap=[100,18];
  const sideZ=i=>(i===0?-1:1)*210;
  const freeze=x=>{
    if(x && typeof x==='object' && !Object.isFrozen(x)) {Object.values(x).forEach(freeze);Object.freeze(x);}
    return x;
  };
  function solve(a,b,l,m) {
    const [x,y]=sub(b,a), d=Math.hypot(x,y);
    const c=(d*d+l*l-m*m)/(2*d), q=Math.sqrt(l*l-c*c);
    return [a[0]+(c*x+q*y)/d,a[1]+(c*y-q*x)/d,a[2]];
  }
  function create({missingGrip=false}={}) {
    const v28=V28TopTransfer.create(), terminal=v28.frame('up',0);
    const [tx,ty]=terminal.joints.hip;
    const terminalTilt=Math.atan2(terminal.joints.shoulder[1]-ty,terminal.joints.shoulder[0]-tx)/rad;
    const levels=[['floor',485,460],['tread1',755,667],['tread2',1025,874],['tread3',1295,1081],['tread4',1560,1288],['tread5',1827,1495],['topTread',2135,1700]];
    const treads=levels.slice(1,-1).flatMap(([id,x,y],i)=>sides.map((s,j)=>({id:`${id}.${s}`,label:`第 ${i+1} 级${j?'右':'左'}侧踏块`,min:[x-157,y-35,j?126:-164],max:[x-45,y,j?164:-126]})));
    const gripSpecs=[['base','起始',1050,1180],['relay','中继',1400,1335],['upper','上段',1450,1450],['lip','口前',1785,1510],['rim','口中',1890,1725],['high','口内',2290,1970]];
    const grips=gripSpecs.flatMap(([key,name,x,y])=>sides.map((s,i)=>{
      const id=`grip.${key}.${s}`, z=sideZ(i), label=`${name}${i?'右':'左'}掌点`;
      return {id,solidId:id,label,point:[x,y,z]};
    }));
    const gripSolid=g=>{
      const [x,y,z]=g.point;
      return {id:g.solidId,label:g.label,min:[x-12,y-32,z-14],max:[x+12,y,z+14]};
    };
    const absentId='grip.relay.L';
    const deckTargets=v28.geometry.palmTargets.map((g,i)=>({...g,solidId:'deck',label:`铺面${i?'右':'左'}掌点`}));
    const geometry=freeze({...v28.geometry,solids:[...v28.geometry.solids,...treads,...grips.filter(g=>!missingGrip||g.id!==absentId).map(gripSolid)],
      gripTargets:[...grips.filter(g=>!missingGrip||g.id!==absentId),...deckTargets],
      excludes:['支撑稳定性与载荷','腕关节、手指包握和自身碰撞','真实踏具、安装、实车安全与人群适配','顶踏之后由 v28、v29 分别核对']});
    const solidById=new Map(geometry.solids.map(s=>[s.id,s]));
    const foot=(index,lift=0)=>[levels[index][1],levels[index][2]+65+lift];
    const target=(key,i)=>key==='deck'?deckTargets[i]:grips.find(g=>g.id===`grip.${key}.${sides[i]}`);
    const hand=(key,i)=>{
      const [x,y]=target(key,i).point;
      return [x,y+35];
    };
    const segments=[];
    let pose={hip:[755,1025],tilt:70,feet:[foot(0),foot(0)],palms:[hand('base',0),hand('base',1)]};
    function step(group,title,summary,next,extra={}) {
      const to={...pose,...next};
      segments.push({group,title,summary,from:pose,to,...extra});
      pose=to;
    }
    function moveBody(group,hip,tilt,summary='双脚与双掌保持，移动髋和肩。') {
      step(group,'移髋',summary,{hip,tilt});
    }
    function moveFoot(group,i,to,{x=foot(to)[0],lift=25,adjust=false}={}) {
      const s=i?'右':'左', top=levels[to], startX=pose.feet[i][0];
      const solid=solidById.get(`${top[0]}.${sides[i]}`)??solidById.get(top[0]);
      const goal={id:`sole.${sides[i]}`,solidId:solid.id,label:solid.label,point:solid.id==='topTread'?[x-60,top[2],i?95:-95]:[(solid.min[0]+solid.max[0])/2,top[2],i?135.5:-135.5]};
      const title=adjust?`${s}脚对齐顶踏终点`:`${s}脚上${to===levels.length-1?'顶踏':`第 ${to} 级`}`;
      const move=(p,summary,extra)=>step(group,title,summary,{feet:pose.feet.map((v,j)=>i===j?p:v)},{target:goal,...extra});
      move([startX,foot(to,lift)[1]],`${s}鞋抬至目标踏面上方；另一脚和双掌不动。`);
      move([x,foot(to,lift)[1]],`${s}鞋水平移到目标位置上方，尚未接触。`);
      move([x,foot(to)[1]],`${s}鞋垂直下探 ${lift} mm，确认鞋底到位。`,{landing:{id:goal.id,solidId:solid.id}});
    }
    function moveHand(i,from,to) {
      const s=i?'右':'左', group=`hand-${to}-${sides[i]}`, goal=target(to,i), title=`${s}掌移向${goal.label.replace(/[左右]掌点$/,'')}支点`;
      const high=Math.max(hand(from,i)[1],hand(to,i)[1])+(from==='relay'&&to==='upper'?20:65);
      const move=(p,summary,extra)=>step(group,title,summary,{palms:pose.palms.map((v,j)=>i===j?p:v)},{target:goal,...extra});
      if(to==='lip') {
        const [x,y]=hand(to,i), mid=x-60;
        for(const p of [[hand(from,i)[0],1505],[mid,1505],[mid,y+30],[x,y+30]]) move(p,`${s}掌绕过前口沿；另一掌与双鞋保持接触。`);
      } else {
        move([hand(from,i)[0],high],`${s}掌离开原位，另一掌与双鞋保持接触。`);
        move([hand(to,i)[0],high],`${s}掌移向标出的接触点，另一掌不动。`);
      }
      move(hand(to,i),`${s}掌下移，确认接触后才继续。`,{landing:{id:`palm.${sides[i]}`,solidId:goal.solidId}});
    }
    moveBody('align-1',[992,1035],70);
    moveFoot('level-1-L',0,1);
    moveFoot('level-1-R',1,1);
    moveHand(0,'base','relay');
    moveHand(1,'base','relay');
    moveBody('align-2',[992,1190],47);
    moveBody('align-2',[1262,1242],45);
    moveFoot('level-2-L',0,2);
    moveFoot('level-2-R',1,2);
    moveHand(0,'relay','upper');
    moveHand(1,'relay','upper');
    moveBody('align-3',[1262,1397],37);
    moveBody('align-3',[1536,1413],55);
    moveFoot('level-3-L',0,3);
    moveFoot('level-3-R',1,3);
    moveHand(0,'upper','lip');
    moveHand(1,'upper','lip');
    moveBody('align-4',[1536,1604],36);
    moveHand(0,'lip','rim');
    moveHand(1,'lip','rim');
    moveBody('align-4b',[1783,1654],90);
    moveFoot('level-4-L',0,4);
    moveFoot('level-4-R',1,4);
    moveBody('align-5a',[1783,1826],70);
    moveHand(0,'rim','high');
    moveHand(1,'rim','high');
    moveBody('align-5b',[2096,1823],36);
    moveFoot('level-5-L',0,5);
    moveFoot('level-5-R',1,5);
    moveBody('align-6',[2285,1943],44);
    moveHand(0,'high','deck');
    moveHand(1,'high','deck');
    moveFoot('level-6-L',0,6,{x:2095,lift:10});
    moveFoot('level-6-R',1,6,{x:2095,lift:10});
    moveBody('splice',[tx,ty],terminalTilt,'两鞋都在顶踏上，两掌都在铺面上；保持接触，移动髋与肩。');
    moveFoot('splice-L',0,6,{lift:10,adjust:true});
    moveFoot('splice-R',1,6,{lift:10,adjust:true});

    function poseAt(p,t) {
      if(t===0)return p.from;
      if(t===1)return p.to;
      const {from:a,to:b}=p;
      return {hip:lerp(a.hip,b.hip,t),tilt:mix(a.tilt,b.tilt,t),feet:a.feet.map((v,i)=>lerp(v,b.feet[i],t)),palms:a.palms.map((v,i)=>lerp(v,b.palms[i],t))};
    }
    function build(p,t) {
      const k=poseAt(p,t), [x,y]=k.hip, theta=k.tilt*rad;
      const along=m=>[x+m*Math.cos(theta),y+m*Math.sin(theta),0];
      const hip=[x,y,0], shoulder=along(520), head=along(735);
      const joints={hip,shoulder,head}, capsules=[], shoes=[], angles={};
      const cap=(id,a,b,r)=>capsules.push({id,a,b,r,label:label(id)});
      cap('hip',[x,y,-75],[x,y,75],115);
      cap('trunk',hip,shoulder,115);
      cap('shoulders',[shoulder[0],shoulder[1],-210],[shoulder[0],shoulder[1],210],70);
      cap('head',head,head,115);
      for(const [i,side] of sides.entries()){
        const z=i===0?-95:95, wz=sideZ(i);
        const h=[x,y,z], s=[shoulder[0],shoulder[1],wz], ankle=[...k.feet[i],z];
        const knee=solve(h,ankle,spans.thigh,spans.shin);
        const [u,v]=k.palms[i], wrist=[u-35,v+15,wz], elbow=solve(s,wrist,spans.upperArm,spans.forearm), hand=[u,v,wz];
        joints[side]={hip:h,shoulder:s,knee,ankle,elbow,wrist,hand};
        for(const [id,a,b,r] of [['thigh',h,knee,65],['shin',knee,ankle,50],['upperArm',s,elbow,39],['forearm',elbow,wrist,39],['hand',hand,hand,35]]) cap(`${id}.${side}`,a,b,r);
        const [ax,ay]=ankle;
        shoes.push({id:`shoe.${side}`,side,min:[ax-190,ay-65,z-50],max:[ax+70,ay+30,z+50]});
        const d=norm(sub(h,ankle));
        angles[side]={ankle:Math.atan2(ax-knee[0],knee[1]-ay)/rad,
          knee:180-Math.acos(clamp((420**2+400**2-d*d)/(2*420*400),-1,1))/rad};
      }
      return {joints,capsules,shoes,angles};
    }
    const onSurface=(a,b,s)=>[0,2].every(j=>a[j]>=s.min[j]&&b[j]<=s.max[j]);
    function sample(p,t) {
      const b=build(p,t), contacts=[];
      for(const shoe of b.shoes) for(const [id] of levels) {
        const s=solidById.get(`${id}.${shoe.side}`)??solidById.get(id);
        const lo=[0,2].map(j=>Math.max(shoe.min[j],s.min[j])), hi=[0,2].map(j=>Math.min(shoe.max[j],s.max[j]));
        const overlap=hi.map((v,j)=>v-lo[j]), partial=s.id.startsWith('tread');
        if(shoe.min[1]===s.max[1]&&(partial?overlap.every((v,j)=>v>=sideTreadOverlap[j]):onSurface(shoe.min,shoe.max,s))) {
          contacts.push({id:`sole.${shoe.side}`,kind:'sole',solidId:s.id,point:[(lo[0]+hi[0])/2,shoe.min[1],(lo[1]+hi[1])/2],...(partial?{overlap}:{})});
        }
      }
      for(const [i,side] of sides.entries()) for(const g of geometry.gripTargets) {
        const h=b.joints[side].hand;
        if(h[0]===g.point[0]&&h[1]-35===g.point[1]&&h[2]===g.point[2]) contacts.push({id:`palm.${side}`,kind:'palm',solidId:g.solidId,point:g.point});
      }
      let clearance={mm:Infinity}, collision=null;
      const take=(mm,partId,solidId,penetrates)=>{
        if(mm<clearance.mm) clearance={mm,partId,solidId};
        if(penetrates&&(!collision||mm<collision.mm)) collision={mm,partId,solidId};
      };
      // 端点都在盒顶同一侧，则线性运动整段不下穿。允许共面碰触，
      // 这些已解析分离的对子不计入下文的非接触净距余量。
      const {from:a,to:z}=p;
      for(const c of b.capsules) for(const s of geometry.solids){
        if(c.id.startsWith('hand.')) {
          const i=c.id.endsWith('.L')?0:1;
          if(Math.min(a.palms[i][1],z.palms[i][1])-c.r>=s.max[1]) continue;
        }
        const mm=V28SegmentBoxDistance(c.a,c.b,s.min,s.max)-c.r;
        take(mm,c.id,s.id,mm<0);
      }
      for(const shoe of b.shoes) for(const s of geometry.solids){
        const i=shoe.side==='L'?0:1;
        if(Math.min(a.feet[i][1],z.feet[i][1])-65>=s.max[1]) continue;
        const gap=shoe.min.map((v,j)=>Math.max(v-s.max[j],s.min[j]-shoe.max[j]));
        const mm=gap.every(g=>g<=0)?Math.max(...gap):Math.hypot(...gap.map(g=>Math.max(0,g)));
        take(mm,shoe.id,s.id,mm<=0);
      }
      return {...b,contacts,clearance,collision,target:p.target};
    }
    // 中心帧到两端的距离上界；连续逆解始终远离完全伸直或完全折叠。
    function ik(a,b,l,m,va,relative,half) {
      const d=norm(sub(a,b)), lo=d-relative*half, hi=d+relative*half;
      if(!(lo>Math.abs(l-m)&&hi<l+m)) return null;
      const c=d=>(d*d+l*l-m*m)/(2*d);
      const maxC=Math.max(Math.abs(c(lo)),Math.abs(c(hi)));
      const q=Math.sqrt(l*l-maxC*maxC);
      const bend=relative*(.5+Math.abs(l*l-m*m)/(2*lo*lo))/q;
      const direction=relative/lo;
      return {endpoint:va+l*(direction+bend),angle:direction+bend,bend};
    }
    function motion(p,f,half) {
      const h=sub(p.to.hip,p.from.hip), hp=norm(h), tilt=Math.abs(p.to.tilt-p.from.tilt)*rad;
      const sh=hp+520*tilt;
      let speed=hp+735*tilt, ankle=0,knee=0;
      for(const [i,s] of sides.entries()) {
        const j=f.joints[s], dv=sub(p.to.feet[i],p.from.feet[i]), fv=norm(dv), relative=norm(sub(dv,h));
        const pv=norm(sub(p.to.palms[i],p.from.palms[i]));
        const k=ik(j.hip,j.ankle,420,400,hp,relative,half), l=ik(j.ankle,j.hip,400,420,fv,relative,half);
        const e=ik(j.shoulder,j.wrist,300,255,sh,sh+pv,half);
        if(!k||!l||!e||Math.abs(f.angles[s].ankle)+l.angle*half/rad>=180) return null;
        speed=Math.max(speed,fv,pv,k.endpoint,e.endpoint);
        ankle=Math.max(ankle,l.angle*half/rad);
        knee=Math.max(knee,(k.bend+l.bend)*half/rad);
      }
      return {mm:speed*half+1e-8,ankle:ankle+1e-8,knee:knee+1e-8};
    }
    let result;
    function verify() {
      if(result) return result;
      const checks=[], maxDepth=11, minimumSubdivision=2**-maxDepth;
      const finish=sample(segments.at(-1),1);
      const numeric=(a,b)=>a.flatMap((v,i)=>[...v].map((n,j)=>Math.abs(n-b[i][j])));
      const source=f=>[...f.capsules.flatMap(c=>[c.a,c.b,[c.r]]),...f.shoes.flatMap(s=>[s.min,s.max]),...sides.map(s=>[f.angles[s].ankle,f.angles[s].knee]),
        f.joints.hip,f.joints.shoulder,f.joints.head,...sides.flatMap(s=>Object.values(f.joints[s]))];
      const terminalDelta=Math.max(...numeric(source(finish),source(terminal)));
      const contactsEqual=finish.contacts.length===terminal.contacts.length&&finish.contacts.every(c=>terminal.contacts.some(v=>v.id===c.id&&v.solidId===c.solidId&&v.point.every((n,j)=>n===c.point[j])));
      const sideLandings=segments.filter(p=>p.landing?.solidId.startsWith('tread'))
        .map(p=>sample(p,1).contacts.find(c=>c.id===p.landing.id&&c.solidId===p.landing.solidId)?.overlap);
      const actualSideTreadOverlap=sideLandings.every(Boolean)?[0,1].map(j=>Math.min(...sideLandings.map(o=>o[j]))):null;
      const coverage={method:'解析接触保持 + 中心帧运动上界（只对通过的子段）',maxIntervalsPerSegment:2**maxDepth, adaptiveBisection:true,
        startsWithBothPalmsSeated:true,requiredSideTreadOverlap:sideTreadOverlap,actualSideTreadOverlap,clearanceScope:'不计已由共面/上方分离解析核对的手和鞋对子',terminalPoseSource:'v28 up @ 0',terminalDelta,terminalMatch:terminalDelta<=1e-9&&contactsEqual};
      const takeResult=stop=>(result=freeze({ok:!stop,checks,stop,coverage}));
      for(const [index,p] of segments.entries()) {
        const start=sample(p,0), end=sample(p,1);
        const contactIds=f=>f.contacts.map(c=>c.id);
        const held=start.contacts.filter(c=>{
          const i=c.id.endsWith('.L')?0:1, key=c.kind==='sole'?'feet':'palms';
          return p.from[key][i].every((v,j)=>v===p.to[key][i][j]);
        });
        const stop=(kind,t,detail={})=>takeResult({kind,index,t,target:p.target,...detail});
        if(held.length<3||!held.some(c=>c.kind==='sole')||!held.some(c=>c.kind==='palm')) return stop('support-gap',0);
        const angleOK=f=>Object.values(f.angles).every(a=>a.ankle>=-35&&a.ankle<=30&&a.knee<=145);
        const finite=f=>f.capsules.every(c=>[...c.a,...c.b].every(Number.isFinite));
        const invalid=f=>!finite(f)?{kind:'ik-unreachable'}:f.collision?{kind:'collision',collision:f.collision}:
          !angleOK(f)?{kind:'joint-limit',angles:f.angles}:null;
        const intervals=[[0,1]];
        let clearance={mm:Infinity}, ankle=[Infinity,-Infinity], kneeMax=0, cells=0;
        const initial=invalid(start);
        if(initial) return stop(initial.kind,0,initial);
        while(intervals.length) {
          const [left,right]=intervals.pop(), half=(right-left)/2, t=(left+right)/2;
          const f=sample(p,t), issue=invalid(f);
          if(issue) return stop(issue.kind,t,issue);
          const b=motion(p,f,half), vals=Object.values(f.angles);
          const lo=Math.min(...vals.map(a=>a.ankle)), hi=Math.max(...vals.map(a=>a.ankle)), knee=Math.max(...vals.map(a=>a.knee));
          if(!b||!(f.clearance.mm>b.mm+0.1&&lo-b.ankle>=-35&&hi+b.ankle<=30&&knee+b.knee<=145)) {
            if(right-left<=minimumSubdivision) return stop('unresolved-between-samples',left);
            intervals.push([t,right],[left,t]);
            continue;
          }
          cells++;
          if(f.clearance.mm-b.mm<clearance.mm) clearance={...f.clearance,mm:f.clearance.mm-b.mm,t};
          ankle=[Math.min(ankle[0],lo-b.ankle),Math.max(ankle[1],hi+b.ankle)];
          kneeMax=Math.max(kneeMax,knee+b.knee);
        }
        const final=invalid(end);
        if(final) return stop(final.kind,1,final);
        const check={index,group:p.group,cells,clearance,ankle,kneeMax,startContacts:contactIds(start),endContacts:contactIds(end),heldContacts:held.map(c=>c.id)};
        if(p.landing&&!end.contacts.some(c=>c.id===p.landing.id&&c.solidId===p.landing.solidId)) {
          return stop(p.landing.id.startsWith('palm.')?'missing-grip':'missing-contact',1,{contacts:contactIds(end),check});
        }
        checks.push(check);
      }
      return takeResult(coverage.terminalMatch?null:{kind:'v28-splice-mismatch',index:segments.length-1,t:1,terminalDelta,contactsEqual});
    }
    return {geometry,segments:freeze(segments),sample,verify,terminal:freeze(terminal)};
  }
  globalThis.V30FloorPath={create};
})();
