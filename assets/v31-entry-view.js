(() => {
  'use strict';
  const {base:b,cut,options,compare}=V31, $=id=>document.getElementById(id);
  const C={shell:'#688088',board:'#8d9ca1',well:'#80ab9b',target:'#ffcc80',person:'#a7e8c0',stop:'#ffac9e',ink:'#e1eee8',muted:'#b0c9c6'};
  const num=n=>Math.round(n), mm=n=>`${num(n)} mm`, signed=n=>`${n>0?'+':''}${num(n)} mm`;
  const range=(a,b)=>[a,b];
  let id='stock', stage='stand';
  const stages={stand:'双脚站位',reach:'首抓目标',step:'首踏目标'};
  function makeButtons(group,entries,get,set){
    entries.forEach(([k,label])=>{
      const button=document.createElement('button'); button.type='button'; button.dataset.value=k; button.textContent=label;
      button.setAttribute('aria-pressed',get()===k); group.append(button);
      button.addEventListener('click',()=>{set(k); for(const s of group.children)s.setAttribute('aria-pressed',s===button);render();});
    });
  }
  makeButtons($('choices'),Object.entries(options).map(([k,v])=>[k,v.label]),()=>id,k=>id=k);
  makeButtons($('stages'),Object.entries(stages),()=>stage,k=>stage=k);
  $('height').addEventListener('change',render); $('shift').addEventListener('change',render);
  function painter(node,X,Y){
    node.replaceChildren();
    const add=(tag,attr,content)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attr))el.setAttribute(k,v);if(content!==undefined)el.textContent=content;node.append(el);return el;};
    const line=(a,c,stroke,w=2,dash='')=>add('line',{x1:X(a[0]),y1:Y(a[1]),x2:X(c[0]),y2:Y(c[1]),stroke,'stroke-width':w,'stroke-dasharray':dash,'stroke-linecap':'round'});
    const box=(xr,yr,fill,opacity=1,stroke='none',dash='')=>add('rect',{x:X(xr[0]),y:Math.min(Y(yr[0]),Y(yr[1])),width:Math.max(0,X(xr[1])-X(xr[0])),height:Math.abs(Y(yr[1])-Y(yr[0])),fill,opacity,stroke,'stroke-dasharray':dash});
    const dot=(x,y,r,fill,op=1)=>add('circle',{cx:X(x),cy:Y(y),r,fill,opacity:op});
    const text=(x,y,t,color=C.ink,align='middle',size=23)=>add('text',{x:X(x),y:Y(y),fill:color,'text-anchor':align,'font-size':size,'font-weight':650},t);
    const poly=(points,fill,stroke='none',op=1)=>add('polygon',{points:points.map(([x,y])=>`${X(x)},${Y(y)}`).join(' '),fill,stroke,'stroke-width':2,opacity:op});
    return {add,line,box,dot,text,poly};
  }
  function side(r,h){
    const X=x=>16+x*.153, Y=y=>420-y*.142;
    const {box,dot,text,line,poly}=painter($('side'),X,Y);
    poly(b.hull,'#223e47',C.shell);
    box(b.opening,range(b.roof,b.raised),'#16333a');
    line([b.opening[0],b.roof],[b.opening[0],b.raised],C.shell,2,'4 4');
    line([b.opening[1],b.roof],[b.opening[1],b.raised],C.shell,2,'4 4');
    line([b.opening[0],b.raised],[b.opening[1],b.raised],C.shell,2);
    text(4010,2710,'升顶',C.muted);
    for(const w of b.wells){box(w,[160,b.floor],C.well,.32);line([w[0],b.floor],[w[1],b.floor],C.well,3);}
    for(const c of b.cushions)box(c,[b.cushionBottom,b.seat],C.board,.8);
    // Opposed seating reference: only center-profile backs, no inferred width or side aisle.
    for(const back of b.backs)poly(back,C.board,'none',.65);
    box([3570,4460],[160,b.seat],C.board,.33);
    const [a,d,under,top]=b.deck;
    for(const x of id==='stock'?[[a,d]]:[[a,cut.x[0]],[cut.x[1],d]])box(x,[under,top],C.board);
    const [j,k,u,v]=b.beam;box([j,k],[u,v],C.board);
    if(id!=='stock')line([cut.x[0],top],[cut.x[1],top],C.target,2,'5 5');
    const bodyEdge=b.bunks[h]; line([bodyEdge,1980],[4320,1980],r.score.lay.ok?C.person:C.stop,5,'9 5');
    text(3700,2100,'原躺位脚端 →',C.muted);
    text(1150,2070,id==='stock'?'连续铺板':'脚端改口',id==='stock'?C.muted:C.target);
    if(r.o.vertical)box(r.o.vertical,[660,1900],C.target,.23);
    if(r.o.foot)line(r.o.foot,r.o.head,C.target,7);
    if(r.o.step){line([r.o.step.x[0],r.o.step.y],[r.o.step.x[1],r.o.step.y],C.target,4);dot(r.o.grip[0],r.o.grip[1],4,C.target);}
    const body=r.standing?C.person:C.stop, [x]=r.head, hipY=r.hip[1], shY=r.shoulder[1];
    line([x,baseFloor()],[x,hipY],body,7);line([x,hipY],[x,shY],body,12);
    dot(x,r.head[1],115*r.k*.142,body,.88);
    line([x-100*r.k,baseFloor()],[x+100*r.k,baseFloor()],body,4);
    if(stage!=='stand'&&r.arm){line([r.arm.start[0],r.arm.start[1]],[r.arm.end[0],r.arm.end[1]],r.standing&&r.score.grip.ok?C.person:C.stop,2,'5 4');dot(r.arm.end[0],r.arm.end[1],6,C.target);}
    if(stage==='step'&&r.shoe){box(r.shoe.x,[r.shoe.y,r.shoe.y+95],'none',1,r.score.step.ok?C.person:C.stop,'4 3');}
    line([0,160],[b.L,160],C.shell);text(270,40,'车头',C.muted);text(4140,40,'车尾',C.muted);
  }
  function baseFloor(){return b.floor;}
  function plan(r){
    const X=x=>24+(x-1150)*.347, Y=z=>123-z*.105;
    const {box,dot,text,line}=painter($('plan'),X,Y);
    const cabin=[1200,3050], width=[-b.W/2,b.W/2];
    box(cabin,width,'#233b43',1,C.shell,'5 4');
    for(const w of b.wells)box(w,width,C.well,.28);
    for(const c of b.cushions)box(c,width,C.board,.32);
    line([cabin[0],0],[cabin[1],0],C.shell,1,'4 4');
    if(id!=='stock')box(cut.x,cut.z,'none',1,C.target,'5 4');
    box([b.beam[0],b.beam[1]],width,C.board,.34);
    if(r.o.deployed){box(r.o.deployed.x,r.o.deployed.z,C.target,.39,C.target);box(r.o.step.x,r.o.step.z,'none',1,C.target);}
    if(r.o.stowed)box(r.o.stowed.x,r.o.stowed.z,C.target,.74);
    for(const f of r.feet)box(f.x,f.z,r.score.ground.ok?C.person:C.stop,.85);
    if(stage!=='stand'&&r.arm){dot(r.arm.end[0],r.arm.end[2],5,C.target);line([r.arm.start[0],r.arm.start[2]],[r.arm.end[0],r.arm.end[2]],C.person,2,'4 4');}
    if(stage==='step'&&r.shoe){const mid=a=>(a[0]+a[1])/2;line([mid(r.feet[1].x),mid(r.feet[1].z)],[mid(r.shoe.x),mid(r.shoe.z)],C.target,2,'4 4');box(r.shoe.x,r.shoe.z,'none',1,r.score.step.ok?C.person:C.stop,'4 3');if(r.shoe.soleX&&r.shoe.soleZ)box(r.shoe.patch.x,r.shoe.patch.z,C.person,.53);}
    text(1450,-825,'前脚坑',C.muted,'middle',21);text(1840,-825,'前排',C.muted,'middle',21);text(2255,-825,'后脚坑',C.ink,'middle',21);text(2670,-825,'二排',C.muted,'middle',21);
  }
  function render(){
    const h=Number($('height').value), shift=Number($('shift').value), r=compare(id,{height:h,shift,stage}), s=r.score;
    side(r,h);plan(r);
    $('scenario').textContent=`${r.o.label} · ${stages[stage]}`;
    $('verdict').textContent=!r.standing?'直立起步不成立':stage==='stand'?'这组直立轮廓有空间':stage==='reach'?s.grip.ok?'首抓在几何触及范围内':'首抓超出试算触及范围':s.step.ok?'鞋底目标完整落在轮廓内':'首踏目标失去搭接或碰座垫';
    const notes=[];
    notes.push(s.ground.ok?`双鞋在地板脚坑内，离前后边较小余量 ${mm(s.ground.mm)}。`:`站位至少有一端越出脚坑 ${mm(-s.ground.mm)}。`);
    notes.push(id==='stock'?`铺板盖住开口；后脚坑到板底只有 ${mm(b.deck[2]-b.floor)}。`:`头或肩在铺板高度：${s.board.ok?'最小边余 '+mm(s.board.mm):'越过开口轮廓 '+mm(-s.board.mm)}。`);
    if(s.shin)notes.push(s.shin.ok?`直立小腿离展开首踏至少 ${mm(s.shin.mm)}。`:`直立小腿与展开首踏轮廓交叠 ${mm(-s.shin.mm)}。`);
    if(stage!=='stand'&&s.grip)notes.push(`右肩到首抓 ${mm(r.arm.dist)}（右肩下方 ${mm(r.arm.start[1]-r.arm.end[1])}）；试算触及余量 ${signed(s.grip.mm)}。${r.standing?'':'站位不成立，不能据此上手。'}`);
    if(stage==='step'&&s.step)notes.push(`右鞋底试放（不是抬脚路径）：搭接 ${mm(r.shoe.soleX)} × ${mm(r.shoe.soleZ)}（${num(r.shoe.percent)}%）；${r.shoe.seatOverlap?'鞋与座垫剖面重叠 '+mm(r.shoe.seatOverlap):'离踏面边最小余量 '+signed(s.step.mm)}。`);
    if(id!=='stock')notes.push(s.lay.ok?`改口后到 v27 原躺姿脚端投影相隔 ${mm(s.lay.mm)}。`:`改口伸入 v27 原躺姿脚端投影 ${mm(-s.lay.mm)}；不能保留同一躺位。`);
    $('results').replaceChildren(...notes.map(t=>Object.assign(document.createElement('li'),{textContent:t})));
    $('occupy').textContent=!r.use?'不占新的地板纵段，但也没有入口。':`展开占地投影 ${r.use.long} × ${r.use.wide} mm；覆盖后脚坑纵深 ${r.use.well}/410 mm。两侧分别剩 ${r.use.split.join(' / ')} mm 理论横宽${r.use.stow?`；假定收折后占横向 ${r.use.stow} mm`:'；移走后的存放位置未建模'}。不是走道净宽。`;
    $('compare').replaceChildren(...Object.keys(options).map(key=>{
      const q=compare(key,{height:h,shift});const tr=document.createElement('tr');
      for(const [t,ok] of [[q.o.label,true],[q.standing?'轮廓能直立':'不能直立',q.standing],[q.shoe?`${num(q.shoe.percent)}% 搭接${q.shoe.seatOverlap?' · 碰座垫':''}`:'无目标',q.score.step?.ok??true],[q.use?`${q.use.long} × ${q.use.wide} mm`:'—',true]]){const td=document.createElement('td');td.textContent=t;td.dataset.ok=ok;tr.append(td);}
      return tr;
    }));
  }
  render();
})();
