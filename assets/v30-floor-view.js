// 只投影模型给出的对象；侧视读高度与前后位置，横向投影拆开左右肢体。
(() => {
  const $=id=>document.getElementById(id);
  const mint='#84edc3', amber='#ffd18b', rose='#ffb0a6', blue='#82aabd';
  const sideNames={L:'左',R:'右'};
  const ids=['sole.L','sole.R','palm.L','palm.R'];
  const cache=new Map();
  let model, cert, stops, cursor=0;
  const solidBy=id=>model.geometry.solids.find(s=>s.id===id);
  const isTread=s=>s.id==='floor'||/tread/i.test(s.id);
  const zBounds=[-660,660];
  let xBounds;
  function measureBounds(){
    let lo=Infinity,hi=-Infinity;
    const include=(a,b)=>{if(Number.isFinite(a)&&Number.isFinite(b)){lo=Math.min(lo,a);hi=Math.max(hi,b);}};
    for(const seg of model.segments) for(const t of [0,.5,1]) {
      const f=model.sample(seg,t);
      for(const c of f.capsules) include(Math.min(c.a[0],c.b[0])-c.r,Math.max(c.a[0],c.b[0])+c.r);
      for(const s of f.shoes) include(s.min[0],s.max[0]);
    }
    return [Math.floor((lo-270)/50)*50,Math.ceil((hi+90)/50)*50];
  }
  function solePatch(frame,c){
    const shoe=frame.shoes.find(s=>s.side===c.id.at(-1)), tread=solidBy(c.solidId);
    if(!shoe||!tread) return null;
    return [[Math.max(shoe.min[0],tread.min[0]),c.point[1],Math.max(shoe.min[2],tread.min[2])],
            [Math.min(shoe.max[0],tread.max[0]),c.point[1],Math.min(shoe.max[2],tread.max[2])]];
  }
  function draw(svg,frame,lateral,targets,blocked) {
    const [lo,hi]=lateral?zBounds:xBounds;
    const x=p=>p[lateral?2:0], y=p=>-p[1];
    const rect=(a,b,attrs)=>`<rect x="${x(a)}" y="${y(b)}" width="${x(b)-x(a)}" height="${y(a)-y(b)}" ${attrs}/>`;
    const point=(p,r,attrs)=>`<circle cx="${x(p)}" cy="${y(p)}" r="${r}" ${attrs}/>`;
    const line=(a,b,attrs)=>`<line x1="${x(a)}" y1="${y(a)}" x2="${x(b)}" y2="${y(b)}" ${attrs}/>`;
    svg.setAttribute('viewBox',`${lo} -2710 ${hi-lo} 2310`);
    const {solids,gripTargets}=model.geometry;
    const parts=[];
    for(const s of solids){
      if((lateral&&['deck','beam','apertureFront'].includes(s.id))||(!lateral&&['apertureLeft','apertureRight'].includes(s.id))) continue;
      const fill=isTread(s)?'#b59a68':/grip/i.test(s.id)?'#5d879e':'#436b83';
      parts.push(rect(s.min,s.max,`data-solid="${s.id}" fill="${fill}" opacity="${lateral&&isTread(s)&&s.id!=='floor'?'.66':'1'}"`));
    }
    for(const g of gripTargets) parts.push(point(g.point,23,`data-grip="${g.id}" fill="${blue}" stroke="#15242e" stroke-width="7"`));
    const sorted=[...frame.capsules].sort((a,b)=>b.r-a.r);
    for(const c of sorted) {
      const fill=c.id.endsWith('.R')?'#a0bece':'#d5e8ee';
      const attrs=`data-part="${c.id}" opacity=".84"`;
      parts.push(x(c.a)===x(c.b)&&y(c.a)===y(c.b)?point(c.a,c.r,`${attrs} fill="${fill}"`):line(c.a,c.b,`${attrs} stroke="${fill}" stroke-width="${2*c.r}" stroke-linecap="round"`));
    }
    for(const s of frame.shoes) {
      const attrs=`data-shoe="${s.side}" fill="${s.side==='L'?'#d5e8ee':'#a0bece'}" stroke="#15242e" stroke-width="9"`;
      parts.push(!lateral&&s.vertices?`<polygon points="${s.vertices.map(p=>`${x(p)},${y(p)}`).join(' ')}" ${attrs}/>`:rect(s.min,s.max,attrs));
    }
    for(const c of frame.contacts) {
      const data=`data-contact="${c.id}" data-on="${c.solidId}"`;
      const patch=c.id.startsWith('sole.')?solePatch(frame,c):null;
      parts.push(patch?line(...patch,`${data} stroke="${mint}" stroke-width="13"`):point(c.point,24,`${data} fill="${mint}" stroke="#173b37" stroke-width="8"`));
    }
    for(const target of targets) {
      const p=target.point, r=blocked?53:38, color=blocked?rose:amber;
      parts.push(point(p,r,`data-target="${target.id??''}" fill="none" stroke="${color}" stroke-width="10" stroke-dasharray="20 11"`));
      if(blocked) {
        parts.push(`<path d="M${x(p)-17} ${y(p)-17}l34 34m0 -34l-34 34 M${x(p)-48} ${y(p)-26}l-74 -54" fill="none" stroke="${rose}" stroke-width="10"/>`);
        parts.push(`<text x="${x(p)-133}" y="${y(p)-80}" text-anchor="end" fill="${rose}" font-size="${lateral?87:105}" font-weight="700" paint-order="stroke" stroke="#15242e" stroke-width="16">${cert.stop?.kind==='missing-grip'?'缺掌点':'待核对'}</text>`);
      }
    }
    // 成对踏块在侧视重叠，只标一次；文字贴近相应踏面。
    if(!lateral) {
      const steps=[...new Map(solids.filter(isTread).map(s=>[s.max[1],s])).values()].sort((a,b)=>a.max[1]-b.max[1]);
      for(const [i,s] of steps.entries()){
        const tx=s.id==='floor'?lo+28:s.max[0]+32, ty=-s.max[1]+(s.id==='floor'?-22:54), name=s.id==='floor'?'地板':s.id==='topTread'?'顶踏':`第 ${i} 级`;
        parts.push(`<text x="${tx}" y="${ty}" fill="#ecf3ef" font-size="92" paint-order="stroke" stroke="#15242e" stroke-width="13">${name}</text>`);
      }
    } else {
      for(const [tx,name] of [[-505,'左'],[505,'右']]) parts.push(`<text x="${tx}" y="-2520" fill="#ecf3ef" font-size="104" text-anchor="middle">${name}</text>`);
    }
    svg.innerHTML=parts.join('');
  }
  function location(contact, id) {
    if(!contact) return id.startsWith('sole.')?'未踩面':'未接触';
    const solid=solidBy(contact.solidId);
    const grip=model.geometry.gripTargets.find(g=>g.solidId===contact.solidId && g.point[2]===contact.point[2]);
    return grip?.label??(solid?.id==='deck'?'铺面掌点':solid?.label??contact.label??'已接触');
  }
  function render() {
    const failure=cert.stop, missing=failure?.kind==='missing-grip';
    // 遇到未认证的子段，不让滑块进入它所报告的碰撞候选帧。
    const stopT=missing?failure.t:0;
    const count=model.segments.length, end=cert.ok?count:failure.index+stopT;
    cursor=Math.max(0,Math.min(cursor,end));
    const arrived=cert.ok&&cursor===count, blocked=!cert.ok&&cursor===end;
    const index=blocked?cert.stop.index:Math.min(Math.floor(cursor),count-1);
    const t=blocked?stopT:cursor-index, segment=model.segments[index];
    const frame=model.sample(segment,t);
    const step=stops.findLastIndex(p=>p<=index), title=segment.title??segment.label;
    const target=blocked?(cert.stop.target??frame.target??segment.target):(frame.target??segment.target);
    const targets=arrived||!target?[]:Array.isArray(target)?target:[target];
    $('step').textContent=blocked?(missing?'停在这里 · 左掌未接触':'停在这里 · '+title):arrived?'到达顶踏':'第 '+(step+1)+' 步 · '+title;
    $('summary').textContent=arrived?'双脚在顶踏，两掌到铺面；与下一段的起始姿态对齐。':blocked?'':(t===0?'接下来：':'')+(segment.summary??'');
    const status=blocked?(missing?'左掌没有接触中继抓点；双脚和右掌留在原处，不进入下一动作。':'下一段未通过几何核对。画面停在该段起点，不进入未认证的姿态。'):'';
    if($('status').textContent!==status) $('status').textContent=status;
    $('status').dataset.blocked=String(blocked);
    document.querySelector('.drawings').dataset.blocked=String(blocked);
    $('target-key').textContent=blocked?(missing?'缺失':'未通过'):'目标';
    $('handoff').hidden=!arrived;
    for(const id of ids){
      const el=$(id.replace('.','-'));
      const c=frame.contacts.find(c=>c.id===id);
      el.dataset.touch=String(Boolean(c));
      el.textContent=location(c,id);
      const patch=c&&/^tread[0-9]/.test(c.solidId)?solePatch(frame,c):null;
      if(patch){
        const span=document.createElement('small');
        span.className='patch';
        span.textContent=`搭接 ${Math.round(patch[1][0]-patch[0][0])} × ${Math.round(patch[1][2]-patch[0][2])} mm`;
        el.append(span);
      }
    }
    const back=cursor>stops[step]?stops[step]:stops[step-1];
    const onward=Math.min(end,stops[step+1]??end);
    $('prev').disabled=back===undefined;
    $('prev').onclick=()=>{cursor=back;render();};
    $('next').disabled=arrived||blocked;
    $('next').onclick=()=>{cursor=onward;render();};
    const scrub=$('scrub'), max=Math.max(0,Math.floor(100*end));
    scrub.max=max;scrub.disabled=end===0;
    scrub.value=cursor===end?max:Math.floor(cursor*100+.00001);
    const value=arrived?'终点':blocked?'已停止':`${Math.min(99,Math.floor(100*cursor/count))}%`;
    $('progress').value=value;
    scrub.setAttribute('aria-valuetext',`${value}，${$('step').textContent}`);
    scrub.oninput=()=>{cursor=+scrub.value===max?end:+scrub.value/100;render();};
    draw($('side'),frame,false,targets,blocked);
    draw($('front'),frame,true,targets,blocked);
  }
  function choose(){
    const missingGrip=$('case').value==='missing';
    if(!cache.has(missingGrip)) {
      const model=V30FloorPath.create({missingGrip});
      cache.set(missingGrip,{model,cert:model.verify()});
    }
    ({model,cert}=cache.get(missingGrip));
    stops=model.segments.map((s,i,a)=>i===0||!s.group||s.group!==a[i-1].group?i:null).filter(i=>i!==null);
    xBounds=measureBounds();
    cursor=0;render();
  }
  $('case').onchange=choose;
  for(const id of ['side','front']) $('show-'+id).onclick=()=>{
    document.querySelector('.drawings').dataset.view=id;
    $('orientation').textContent=id==='side'?'车头在左 · 毫米':'叠合前后位置 · 毫米';
    for(const view of ['side','front']) $('show-'+view).setAttribute('aria-pressed',String(view===id));
  };
  choose();
})();
