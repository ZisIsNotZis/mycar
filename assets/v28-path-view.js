// 只投影通路模型，不另造一份碰撞几何。
(() => {
  const $ = id => document.getElementById(id);
  const model = options => V28TopTransfer.create(options);
  const cases = {normal: model(), missing: model({treadPresent:false}), rear: model({landingAnkleX:2265})};
  const contactNames = {'palm.L':'左掌','palm.R':'右掌',seat:'坐点','sole.L':'左脚','sole.R':'右脚'};
  const descriptions = {
    up: ['双脚和双掌到位后，髋向铺板移动。','坐点和双掌保持，右鞋只抬离踏面 15 mm。','右鞋离开寻找踏点的位置，回到悬脚位。','坐点和双掌保持，左鞋只抬离踏面 15 mm。','左鞋回悬，到铺边为止；没有继续翻到躺位。'],
    down: ['两掌和坐点保持，左鞋底先停在踏面高度上方 15 mm。','左鞋最后下探 15 mm，先确认足底碰到踏面。','左脚、坐点和双掌保持，右鞋先停在踏面高度上方 15 mm。','右鞋最后下探 15 mm；两脚都到位才能移髋。','保持两脚和双掌接触，把髋向开口移动；此段不到下一级。'],
  };
  const color = {deck:'#5c88a1',beam:'#a68d61',roof:'#5c88a1',topTread:'#a68d61',apertureLeft:'#436b83',apertureRight:'#436b83',apertureFront:'#5c88a1'};
  const mm = x => x.toFixed(1);
  const contactColor = '#84edc3';
  let direction = 'up', progress = 0;

  function draw(svg, geometry, frame, plan) {
    const xStart = 1450, xEnd = 3660, top = plan ? 990 : 2730, bottom = plan ? -990 : 1590;
    const y = p => plan ? p[2] : -p[1];
    svg.setAttribute('viewBox',`${xStart} ${plan ? bottom : -top} ${xEnd-xStart} ${top-bottom}`);
    const rect = (a,b,attrs) => `<rect x="${a[0]}" y="${Math.min(y(a),y(b))}" width="${b[0]-a[0]}" height="${Math.abs(y(a)-y(b))}" ${attrs}/>`;
    const line = (a,b,attrs) => `<line x1="${a[0]}" x2="${b[0]}" y1="${y(a)}" y2="${y(b)}" ${attrs}/>`;
    const mark = (p,r,attrs) => `<circle cx="${p[0]}" cy="${y(p)}" r="${r}" ${attrs}/>`;
    const label = (x,y,text,attrs='') => `<text x="${x}" y="${y}" fill="#eff4ee" font-size="68" ${attrs}>${text}</text>`;
    const aperture = geometry.aperture;
    const parts = [];
    for (const s of geometry.solids) {
      if (s.id==='floor' || (plan && s.id==='roof') || (!plan && ['apertureLeft','apertureRight'].includes(s.id))) continue;
      if (plan && s.id==='beam') continue; // 梁用虚线覆盖后绘，区分板与下方的梁。
      parts.push(rect(s.min,s.max,`data-solid="${s.id}" fill="${color[s.id]}"`));
    }
    if (plan) {
      const beam=geometry.solids.find(s=>s.id==='beam');
      parts.push(rect(beam.min,beam.max,`data-solid="beam" fill="none" stroke="${color.beam}" stroke-width="9" stroke-dasharray="28 18"`));
      parts.push(rect([aperture.x[0],0,aperture.z[0]],[aperture.x[1],0,aperture.z[1]],'fill="none" stroke="#82aabd" stroke-width="9" stroke-dasharray="22 18"'));
    } else {
      const edge=geometry.solids.find(s=>s.id==='deck').max[1];
      parts.push(line([aperture.x[0],edge,0],[aperture.x[1],edge,0],'stroke="#82aabd" stroke-width="9" stroke-dasharray="22 18"'));
      parts.push(label(aperture.x[0]+32,-edge-140,'脚端通口'));
    }
    const has = id => frame.contacts.some(c=>c.id===id);
    // 大件先绘，异侧用不同明度；点胶囊用同半径的圆。
    const ordered=[...frame.capsules].sort((a,b)=>b.r-a.r);
    for (const c of ordered) {
      const fill=c.id.endsWith('.R')?'#97b7c8':'#d5e8ee';
      const attrs=`data-part="${c.id}" opacity=".82"`;
      parts.push((c.a[0]===c.b[0] && y(c.a)===y(c.b)) ? mark(c.a,c.r,`${attrs} fill="${fill}"`) : line(c.a,c.b,`${attrs} stroke="${fill}" stroke-width="${2*c.r}" stroke-linecap="round"`));
    }
    for (const s of frame.shoes) parts.push(rect(s.min,s.max,`data-shoe="${s.side}" fill="${s.side==='L'?'#d5e8ee':'#97b7c8'}" stroke="${has('sole.'+s.side)?contactColor:'#101a21'}" stroke-width="8"`));
    for (const c of frame.contacts) parts.push(mark(c.point,22,`data-contact="${c.id}" fill="${contactColor}" stroke="#173b37" stroke-width="7"`));
    if (plan) {
      const width=aperture.x[1]-aperture.x[0], across=aperture.z[1]-aperture.z[0];
      parts.push(label((aperture.x[0]+aperture.x[1])/2,-570,`开口 ${width} × ${across}`,'text-anchor="middle"'));
      parts.push(label(3280,695,'保留铺板','text-anchor="middle"'));
    } else {
      const tread=geometry.solids.find(s=>s.id==='topTread');
      parts.push(label(1510,-1610,tread?'顶踏 '+tread.max[1]:'无顶踏'));
      const roof=geometry.solids.find(s=>s.id==='roof');
      parts.push(label(3610,-roof.min[1]+86,'顶 '+roof.min[1],'text-anchor="end"'));
      parts.push(label(3610,-geometry.solids.find(s=>s.id==='deck').max[1]-36,'铺面','text-anchor="end"'));
    }
    svg.innerHTML=parts.join('');
  }

  function render() {
    const active=cases[$('case').value], cert=active.verify()[direction], steps=active.phases(direction);
    const limit=cert.ok?1:cert.stop.progress ?? steps[cert.stop.phase]?.start ?? 0;
    progress=Math.max(0,Math.min(progress,limit));
    const frame=active.frame(direction,progress), blocked=!cert.ok && Math.abs(progress-limit)<1e-10;
    const displayPhase=blocked?cert.stop.phase ?? frame.phase:frame.phase;
    const prev=steps.map(s=>s.start).filter(n=>n<progress-1e-10).at(-1);
    const next=steps.map(s=>s.end).find(n=>n>progress+1e-10);
    const end = progress===1;
    $('up').disabled=$('case').value!=='normal';
    $('up').setAttribute('aria-pressed',String(direction==='up'));
    $('down').setAttribute('aria-pressed',String(direction==='down'));
    $('stage').textContent=`${displayPhase+1} / ${steps.length} · ${steps[displayPhase].label.replace(/15$/,' 15 mm')}`;
    $('summary').textContent=blocked?'这是对照中的首次阻塞，后续动作不再显示。':descriptions[direction][displayPhase];
    $('progress').value=`${Math.round(100*progress)}%${cert.ok?'':`（本对照至 ${Math.round(100*limit)}%）`}`;
    $('scrub').value=limit?Math.round(1000*progress/limit):0;
    $('scrub').setAttribute('aria-valuetext',`${Math.round(100*progress)}%${blocked?'，对照在此阻塞':''}`);
    $('scrub').oninput=e=>{progress=Number(e.target.value)/1000*limit;render();};
    $('prev').disabled=prev===undefined;
    $('prev').onclick=()=>{progress=prev;render();};
    $('next').disabled=next===undefined||blocked;
    $('next').onclick=()=>{progress=next;render();};
    const contacts=frame.contacts.map(c=>contactNames[c.id]);
    $('contacts').textContent=`接触：${contacts.join('、')}`;
    const nearest=[...frame.capsules,...frame.shoes].find(p=>p.id===frame.clearance.partId);
    const nearestName=nearest.side?(nearest.side==='L'?'左鞋':'右鞋'):nearest.label.replace(/^L/,'左').replace(/^R/,'右');
    const solid=active.geometry.solids.find(s=>s.id===frame.clearance.solidId);
    $('gap').textContent=`非接触净距 ${mm(frame.clearance.mm)} mm · ${nearestName} ↔ ${solid.label}`;
    const {L,R}=frame.angles;
    $('joint').textContent=`这一帧最大踝背屈 ${Math.max(L.ankle,R.ankle).toFixed(3)}°（模型上限 ${active.geometry.limits.ankle[1]}°）`;
    $('status').dataset.blocked=String(blocked);
    let status='';
    if(blocked) status=cert.stop.kind==='missing-contact'?'停在左脚下探：这里没有踏面。保留双掌与坐点，不再移髋。':cert.stop.kind==='joint-limit'?`停在移髋：落脚后移后，踝角越过设定上限；髋在 x=${mm(cert.stop.hipX)} mm。`:'停在未通过核对的位置，不演示后段。';
    else if(end) status=direction==='up'?'到铺边：两脚悬空，两个手掌和坐点接触；未接到躺位。':'到顶踏：两脚在踏面上，髋已离板；未接到下一级。';
    else if(cert.ok) status=`本段连续核对：非接触净距至少 ${mm(Math.floor(Math.min(...cert.checks.map(s=>s.clearance.mm))*10)/10)} mm。`;
    else status='此对照不能反走上行。向右拖到底，可查看首次阻塞。';
    if($('status').textContent!==status) $('status').textContent=status;
    draw($('side'),active.geometry,frame,false);
    draw($('plan'),active.geometry,frame,true);
  }
  function choose(d) { direction=d; progress=0; render(); }
  $('up').onclick=()=>choose('up');
  $('down').onclick=()=>choose('down');
  $('case').onchange=()=>choose($('case').value==='normal'?direction:'down');
  function chooseView(view) {
    $('side-figure').parentElement.dataset.view=view;
    for (const name of ['side','plan']) $('show-'+name).setAttribute('aria-pressed',String(name===view));
  }
  $('show-side').onclick=()=>chooseView('side');
  $('show-plan').onclick=()=>chooseView('plan');
  render();
})();
