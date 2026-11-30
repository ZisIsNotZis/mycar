// 只投影模型对象；动画是可拖动的姿态检查，不自动播放。
(() => {
  const $=id=>document.getElementById(id);
  const sides=['左','右'], fmt=n=>n.toFixed(1);
  const contacts={seat:'髋／坐点',back:'背',head:'头','palm.L':'左掌','palm.R':'右掌','heel.L':'左跟','heel.R':'右跟'};
  const titles={seat:'悬脚不动，移髋', 'left-over':'左鞋越板棱','right-over':'右鞋越板棱',lower:'背和头贴铺','deeper':'向铺内移','left-heel':'左跟落铺','right-heel':'右跟落铺'};
  const colors={deck:'#5c88a1',beam:'#a68d61',roof:'#5c88a1',topTread:'#a68d61',apertureFront:'#5c88a1',apertureLeft:'#436b83',apertureRight:'#436b83'};
  const warm='#ffd18b', mint='#84edc3', stopColor='#ffb0a6';
  let model, cert, groups, progress=0;
  function draw(svg,frame,plan,target,hit) {
    const lo=1550, hi=4460, bottom=plan?-1000:1620, top=plan?1000:2730;
    const py=p=>plan?p[2]:-p[1];
    const rect=(a,b,attrs)=>`<rect x="${a[0]}" y="${Math.min(py(a),py(b))}" width="${b[0]-a[0]}" height="${Math.abs(py(b)-py(a))}" ${attrs}/>`;
    const line=(a,b,attrs)=>`<line x1="${a[0]}" y1="${py(a)}" x2="${b[0]}" y2="${py(b)}" ${attrs}/>`;
    const point=(p,r,attrs)=>`<circle cx="${p[0]}" cy="${py(p)}" r="${r}" ${attrs}/>`;
    const label=(x,y,text,attrs='')=>`<text x="${x}" y="${y}" fill="#ecf3ef" font-size="76" ${attrs}>${text}</text>`;
    svg.setAttribute('viewBox',`${lo} ${plan?bottom:-top} ${hi-lo} ${top-bottom}`);
    const {solids,aperture}=model.geometry;
    const parts=[];
    for(const s of solids) {
      if(s.id==='floor'||(plan&&['roof','beam'].includes(s.id))||(!plan&&['apertureLeft','apertureRight'].includes(s.id))) continue;
      parts.push(rect(s.min,s.max,`data-solid="${s.id}" fill="${colors[s.id]}"${s.id===hit?.solidId?' stroke="'+stopColor+'" stroke-width="12"':''}`));
    }
    const deck=solids.find(s=>s.id==='deck');
    if(plan) {
      parts.push(rect([aperture.x[0],0,aperture.z[0]],[aperture.x[1],0,aperture.z[1]],'stroke="#82aabd" stroke-width="9" stroke-dasharray="22 18" fill="none"'));
      parts.push(label(1670,-570,'脚端通口'),label(4060,700,'铺板'));
    } else {
      parts.push(line([aperture.x[0],deck.max[1],0],[deck.min[0],deck.max[1],0],'stroke="#82aabd" stroke-width="9" stroke-dasharray="22 18"'));
      parts.push(label(1640,-2060,'脚端通口'),label(4340,-solids.find(s=>s.id==='roof').min[1]+100,'内顶 '+solids.find(s=>s.id==='roof').min[1],'text-anchor="end"'),label(4350,-deck.max[1]+120,'铺面 '+deck.max[1],'text-anchor="end"'));
    }
    const ordered=[...frame.capsules].sort((a,b)=>b.r-a.r);
    for(const c of ordered) {
      const fill=c.id.endsWith('.R')?'#97b7c8':'#d5e8ee';
      const attrs=`data-part="${c.id}" opacity=".82"`;
      parts.push((c.a[0]===c.b[0]&&py(c.a)===py(c.b))?point(c.a,c.r,`${attrs} fill="${fill}"`):line(c.a,c.b,`${attrs} stroke="${fill}" stroke-width="${2*c.r}" stroke-linecap="round"`));
    }
    for(const s of frame.shoes) {
      const edge=hit?.partId===s.id?stopColor:frame.contacts.some(c=>c.id==='heel.'+s.side)?mint:'#101a21';
      const attrs=`data-shoe="${s.side}" fill="${s.side==='L'?'#d5e8ee':'#97b7c8'}" stroke="${edge}" stroke-width="${edge===stopColor?15:8}"`;
      parts.push(plan?rect(s.min,s.max,attrs):`<polygon points="${s.vertices.map(p=>[p[0],py(p)].join(',')).join(' ')}" ${attrs}/>`);
    }
    if(target) parts.push(point(target,38,`data-target="palm" fill="none" stroke="${warm}" stroke-width="10" stroke-dasharray="23 12"`));
    for(const c of frame.contacts) parts.push(point(c.point,23,`data-contact="${c.id}" fill="${mint}" stroke="#173b37" stroke-width="8"`));
    svg.innerHTML=parts.join('');
  }
  function describe(p,sub) {
    if(p.swing!==-1) return `${sides[p.swing]}掌移向车尾，目标 x=${p.to.palms[p.swing]} mm；另一掌不动。`;
    switch(p.group) {
      case 'seat': return '两掌到位后，髋沿铺板向车尾移动 160 mm；两脚仍悬空。';
      case 'left-over': case 'right-over': return $('case').value==='flat'?'左鞋维持悬脚高度，直接往板内收。':`${p.group==='left-over'?'左':'右'}鞋${['抬离原位','抬高并向板棱靠近','旋转着越过板棱','踝移到板内，脚跟仍悬空'][sub]}；髋和两掌保持接触。`;
      case 'lower': return '双踝已到板棱内侧，鞋还悬着。上身后仰，背和头在本段末贴铺。';
      case 'deeper': return '两掌到位后，让髋和悬空的双脚一起向铺内移动。';
      case 'left-heel': case 'right-heel': return `${p.group==='left-heel'?'左':'右'}腿${sub===0?'先向脚端伸展，鞋跟暂不接触铺面':'伸开后再降脚，直到鞋跟碰到铺面'}。`;
      default: return '';
    }
  }
  function render() {
    const count=model.segments.length;
    const limit=cert.ok?count:cert.stop.index+cert.stop.t;
    progress=Math.max(0,Math.min(progress,limit));
    const index=Math.min(Math.floor(progress),count-1), t=progress-index, p=model.segments[index];
    const frame=model.sample(p,t), blocked=!cert.ok && progress===limit, end=cert.ok&&progress===count;
    const groupIndex=groups.findLastIndex(g=>g.start<=index), group=groups[groupIndex], sub=index-group.start;
    const next=groups[groupIndex+1]?.start??limit;
    const prev=progress>group.start?group.start:groups[groupIndex-1]?.start;
    const target=frame.palmTarget;
    const action=blocked?'左鞋卡住':end?'到达躺位':p.swing!==-1?`换${sides[p.swing]}掌` : titles[p.group];
    $('stage').textContent=`${groupIndex+1} / ${groups.length} · ${action}`;
    $('summary').textContent=blocked&&cert.stop.kind==='collision'?'左鞋后缘伸进板棱，髋和两掌仍贴铺。':end?'两只鞋跟都已落到铺面。':describe(p,sub);
    $('contacts').textContent='接触：'+frame.contacts.map(c=>contacts[c.id]).join('、');
    const status=blocked?(cert.stop.kind==='collision'?'停在这里：左鞋碰到铺板棱，不能继续往里收。':'停在没有通过连续核对的位置。'):
      end?'到躺位：髋、背、头和双跟贴铺；双掌保留在铺面。':
      cert.ok?`连续核对通过 · 非接触净距至少 ${Math.floor(10*Math.min(...cert.checks.map(c=>c.clearance.mm)))/10} mm。`:'查看反例：按「下个阶段」到左鞋卡住的位置。';
    $('status').dataset.blocked=String(blocked);
    if($('status').textContent!==status) $('status').textContent=status;
    const range=$('scrub');
    // 每个正例子段正好 100 格，所有换掌交接、越棱节点和落跟时刻均可精确拖到。
    range.max=cert.ok?count*100:1000;
    range.value=Math.round(Number(range.max)*progress/limit);
    const percent=(end?100:Math.min(99,Math.round(100*progress/count)))+'%'+(cert.ok?'':`（对照止于 ${Math.round(100*limit/count)}%）`);
    $('progress').value=percent;
    range.setAttribute('aria-valuetext',percent+(blocked?'，阻塞':''));
    range.oninput=e=>{progress=cert.ok?Number(e.target.value)/100:Number(e.target.value)*limit/Number(range.max);render();};
    $('next').disabled=blocked||end;
    $('next').onclick=()=>{progress=next;render();};
    $('prev').disabled=prev===undefined;
    $('prev').onclick=()=>{progress=prev;render();};
    $('gap').textContent=`髋 x=${fmt(frame.joints.hip[0])} mm · 左鞋最低 y=${fmt(frame.shoes[0].min[1])} mm · 右鞋最低 y=${fmt(frame.shoes[1].min[1])} mm`;
    $('joint').textContent=`相对踝角 · 左 ${fmt(frame.angles.L.ankle)}° / 右 ${fmt(frame.angles.R.ankle)}°`;
    draw($('side'),frame,false,target,blocked?cert.stop.collision:null);
    draw($('plan'),frame,true,target,blocked?cert.stop.collision:null);
  }
  const cache=new Map();
  function choose() {
    const key=$('case').value;
    if(!cache.has(key)) {
      const model=V29BunkModel.create({flat:key==='flat'});
      cache.set(key,{model,cert:V29BunkCert.verify(model)});
    }
    ({model,cert}=cache.get(key));
    groups=model.segments.map((p,index)=>({key:p.group,start:index})).filter((g,i,a)=>i===0||g.key!==a[i-1].key);
    progress=0;render();
  }
  $('case').onchange=choose;
  for(const view of ['side','plan']) $('show-'+view).onclick=()=>{
    $('side-figure').parentElement.dataset.view=view;
    for(const name of ['side','plan']) $('show-'+name).setAttribute('aria-pressed',String(view===name));
  };
  choose();
})();
