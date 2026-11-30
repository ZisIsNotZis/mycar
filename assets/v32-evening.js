// 驻车的离散交接，不插值虚构机构或人体运动。长度均为世界毫米。
(() => {
  const {base,cut,options,compare}=V31;
  // v27 紧凑 4460 对坐足胶囊的落定投影；门禁从真实 UI 独立比较。
  const feet=[{x:[2176.887,2336.249],z:[-265,-185]},{x:[2178.608,2337.972],z:[185,265]}];
  const well=base.wells[1], span=([a,b])=>b-a;
  const steps={
    day:{short:'对坐',title:'脚坑现在属于两个人',move:'先不挪座椅。前排已经转向车尾，前后两人都把脚放在同一个后脚坑。',handoff:'前排占图上侧，二排占图下侧；这是 v27 落定姿势的足部投影。',verdict:`后脚坑纵深 ${span(well)} mm。无论铺哪张床，先让出这块地板。`},
    clear:{short:'清脚',title:'两人先把脚收出脚坑',move:'拿开脚坑里的鞋和散物（如果有），把后脚坑空出来。清空是流程前提，不等于已有收纳位。',handoff:'前排让出折踏路线的站脚侧，二排让出拟展开踏具的一侧。两人都要离开脚区；谁先、能不能留在车内，模型没给答案。',verdict:'图上清空只是把脚区交出去；未证明人和物能挪到哪里。'},
    bed:{short:'铺床',title:'下床铺好，脚坑被盖住',move:'前排保持朝后，放平二排靠背、放下后方可翻件、伸出腿托。此处列状态变化，不规定机构动作先后。',handoff:'两人都不能把脚留在腿托跨度里；v27 的下床只核对了一人躺位。',verdict:`腿托盖满 ${span(well)} mm 后脚坑；下床纵长 2770 mm。`},
    lock:{short:'升顶',title:'下床不撤，升顶也不能上铺',move:'保持下床放平，只升顶。顶升起来了，腿托没有收、上铺板没有搭。',handoff:'不是再让一个人就能解决：地板起步位置仍被腿托盖住，上面也没有上铺落点。',verdict:`锁住：脚坑 ${span(well)} mm 全盖，上铺板不在。模型的站人立在床面，不代表能上铺。`,blocked:true},
    undo:{short:'撤回',title:'想试上铺，得先把下床撤掉',move:'收回腿托、竖起后靠背、立回后方可翻件，恢复对坐机构状态再升顶留板。',handoff:'脚坑重新露出，不等于两人回座；仍须如清脚区那步让位。',verdict:'撤床只消除这个锁住；原铺板仍把通口盖满，不能直接上铺。'},
    raise:{short:'留板',title:'升顶留板，但原板没有通口',move:'保留对坐机构状态，只升顶。下床不铺，腿托不伸出；原板就位。',handoff:'继续让出脚坑。静态蓝图上的下方座位不等于攀爬时还能坐在那里。',verdict:'原上铺静态躺姿有空间，但整块铺板连续覆盖，通口 0 mm。',blocked:true},
    fold:{short:'展开折踏',title:'试改口，再占一侧脚坑',move:'概念上在原板脚端留口、展开靠边折踏。保留横梁；开口、踏具和握点均未安装验证。',handoff:'前排脚位让给起步者站脚，二排脚位让给踏具展开投影。投影重叠不是直接撞鞋的判断。'},
    limit:{short:'边界',title:'试放鞋，不等于人已上铺',move:'几何只核到站位、首抓与首踏目标；不把旧局部攀爬拼成同一条通路。下床仍没铺。',handoff:'未验证另一人能否回座、上铺者如何转身入躺，也未验证夜里下撤时两人怎么再让位。'}
  };
  const routes={lower:['day','clear','bed','lock','undo'],upper:['day','clear','raise','fold','limit']};
  let route='lower', index=0;
  const el=id=>document.getElementById(id);
  const svg='http://www.w3.org/2000/svg';
  const color={seat:'#738589',well:'#80ab9b',front:'#a7e8c0',rear:'#acd9ef',bed:'#ffac9e',step:'#ffd59a',cut:'#ffd59a',climber:'#a7e8c0'};
  function plan(id,result) {
    const root=el('plan'); root.replaceChildren();
    const add=(tag,attrs={},text='')=>{
      const n=document.createElementNS(svg,tag); for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
      if(text)n.textContent=text; root.append(n); return n;
    };
    const x=v=>12+(v-base.cushions[0][0])*456/(base.cushions[1][1]-base.cushions[0][0]);
    const z=v=>124+v*.1;
    const box=(layer,s,c,extra={})=>add('rect',{'data-layer':layer,x:x(s.x[0]),width:x(s.x[1])-x(s.x[0]),y:z(s.z[0]),height:z(s.z[1])-z(s.z[0]),rx:2,fill:c,...extra});
    const label=(s,y,text)=>add('text',{x:x((s[0]+s[1])/2),y,fill:'#eef5ef','text-anchor':'middle','font-size':17},text);
    const full=[-base.W/2,base.W/2];
    add('title',{id:'diagramTitle'},steps[id].title);
    add('desc',{id:'diagramDesc'},id==='day'?'俯视前排座位、共用后脚坑和二排座位。两人足部沿两侧错开。':id==='bed'||id==='lock'?'腿托覆盖整段后脚坑。':result?'折踏与起步鞋占脚坑不同的两侧。小空框是试放鞋，虚线是上方拟做的开口。':'共用后脚坑已让出，没有画人或物的去处。');
    base.cushions.forEach((s,i)=>{box('seat',{x:s,z:full},color.seat,{'fill-opacity':.23});label(s,23,i?'二排':'前排');});
    box('well',{x:well,z:full},color.well,{'fill-opacity':.28}); label(well,23,'共用后脚坑');
    add('line',{x1:x(well[0]),x2:x(well[1]),y1:z(0),y2:z(0),stroke:'#80ab9b','stroke-opacity':.55,'stroke-dasharray':'5 5'});
    if(id==='day') feet.forEach((f,i)=>box(i?'person-rear':'person-front',f,i?color.rear:color.front));
    if(id==='bed'||id==='lock'){
      box('bed-cover',{x:well,z:full},color.bed,{'fill-opacity':.29,stroke:color.bed});label(well,130,`腿托 ${span(well)} mm`);
    }
    if(result){
      box('step-cover',options.fold.deployed,color.step,{'fill-opacity':.45,stroke:color.step});
      box('tread',options.fold.step,color.step,{'fill-opacity':.3});
      result.feet.forEach(f=>box('climber',f,color.climber));
      box('target-shoe',result.shoe,'none',{stroke:result.score.step.ok?'#eef5ef':color.bed,'stroke-width':1.8,'stroke-dasharray':'2 2'});
      box('entry-cut',cut,'none',{stroke:color.cut,'stroke-width':1.8,'stroke-dasharray':'5 4'});
    }
    const legend=el('legend'); legend.replaceChildren();
    const keys=[['后脚坑',color.well]];
    if(id==='day') keys.push(['前排的脚',color.front],['二排的脚',color.rear]);
    if(id==='bed'||id==='lock') keys.push(['腿托纵向全盖；不量侧向净宽',color.bed]);
    if(result) keys.push(['站脚参考',color.climber],['踏具展开',color.step],['鞋底试放',result.score.step.ok?'#eef5ef':color.bed,true],['铺板改口',color.cut,true]);
    for(const [text,c,line] of keys){const item=document.createElement('span');item.className=line?'key outline':'key';item.style.setProperty('--color',c);item.textContent=text;legend.append(item);}
  }
  function render(focusStep=false) {
    const list=routes[route], id=list[index], s=steps[id];
    Object.assign(document.documentElement.dataset,{route,step:id});
    document.querySelectorAll('[data-route]').forEach(b=>{if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',String(b.dataset.route===route));});
    el('steps').replaceChildren(...list.map((k,i)=>{
      const b=document.createElement('button'); b.type='button'; b.textContent=`${i+1} ${steps[k].short}`;
      if(i===index)b.setAttribute('aria-current','step'); b.onclick=()=>{index=i;render(true);}; return b;
    }));
    if(focusStep)el('steps').children[index].focus();
    el('stepCount').textContent=`第 ${index+1} / ${list.length} 步`;
    el('stepTitle').textContent=s.title; el('move').textContent=s.move; el('handoff').textContent=s.handoff;
    el('prev').disabled=index===0; el('next').disabled=index===list.length-1;
    const h=Number(el('height').value), shift=Number(el('shift').value);
    const result=id==='fold'||id==='limit'?compare('fold',{height:h,shift}):null;
    el('sample').hidden=!result;
    let verdict=s.verdict, blocked=!!s.blocked;
    if(result){
      const {ground,board,lay,shin,grip,step}=result.score;
      const issues=[!ground.ok?`站脚越出脚坑 ${Math.round(-ground.mm)} mm`:'',!board.ok?`头肩越界 ${Math.round(-board.mm)} mm`:'',!lay.ok?`改口侵入原躺姿投影 ${Math.round(-lay.mm)} mm`:'',!shin.ok?'胫部和踏具重叠':'',!grip.ok?'超出试算首抓范围':'',!step.ok?`鞋底搭接 ${Math.round(result.shoe.percent)}%，最小边余 ${Math.round(step.mm)} mm`:''].filter(Boolean);
      blocked=issues.length>0;
      const trial=blocked?`${h} mm 参考：${issues.join('，')}。`:`${h} mm 参考：头肩最小边余 ${Math.round(board.mm)} mm，鞋底可完整试放，最小边余 ${Math.round(step.mm)} mm。`;
      verdict=id==='fold'?`展开占后脚坑 ${result.use.well} / ${span(well)} mm 纵深。${trial}`:`${trial}没有连续上下证据，不计为额外可用床位。`;
    }
    el('verdict').textContent=verdict; el('verdict').dataset.blocked=String(blocked); plan(id,result);
  }
  document.querySelectorAll('button[data-route]').forEach(b=>b.onclick=()=>{
    if(route===b.dataset.route)return;
    route=b.dataset.route; index=Math.min(index,1); render();
  });
  el('prev').onclick=()=>{if(index>0){index--;render();if(el('prev').disabled)el('next').focus();}};
  el('next').onclick=()=>{if(index<routes[route].length-1){index++;render();if(el('next').disabled)el('prev').focus();}};
  el('height').onchange=el('shift').onchange=()=>render();
  render();
})();
