// 从 README 给出的本地入口，以键盘、鼠标和触屏验收，再保存同源帧与检查数据。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export async function renderFloorPath(p,file,outdir,errors){
  const base=path.dirname(file), shots=(page,name)=>page.screenshot({path:path.join(outdir,name)});
  const read=page=>page.evaluate(()=>{
    const $=id=>document.getElementById(id);
    return {title:$('step').textContent,summary:$('summary').textContent,status:$('status').textContent,
      blocked:$('status').dataset.blocked,nextDisabled:$('next').disabled,progress:$('progress').value,
      stops:Object.fromEntries([...$('side').querySelectorAll('[data-contact]')].map(n=>[n.dataset.contact,n.dataset.on])),
      readout:['sole-L','sole-R','palm-L','palm-R'].map(id=>$(id).textContent),
      view:document.querySelector('.drawings').dataset.view};
  });
  const link=fs.readFileSync(path.join(base,'README.zh-CN.md'),'utf8').match(/\[地板到顶踏 v30\]\(([^)]+)\)/)?.[1];
  assert.equal(link,path.basename(file));
  const url=pathToFileURL(path.join(base,link)).href;
  await p.setViewportSize({width:1280,height:870});
  await p.goto(url);
  assert.match(await p.title(),/^地板到顶踏/);
  const frames=[], start=await read(p);
  assert.equal(start.stops['sole.L'],'floor');assert.equal(start.stops['sole.R'],'floor');
  assert.equal(start.blocked,'false');
  frames.push(start);
  await shots(p,'01-floor.png');
  let mixed=false;
  while(!frames.at(-1).nextDisabled){
    assert.ok(frames.length<80,'阶段键未能抵达终点');
    await p.locator('#next').click();
    const frame=await read(p);
    assert.notEqual(frame.progress,frames.at(-1).progress);
    frames.push(frame);
    const l=frame.stops['sole.L'],r=frame.stops['sole.R'];
    if(!mixed&&l&&r&&l!==r){mixed=true;await shots(p,'02-split-treads.png');}
  }
  assert.ok(mixed,'至少存在一帧左右脚在不同踏面');
  const end=frames.at(-1);
  assert.equal(end.title,'到达顶踏');
  assert.deepEqual(end.stops,{'sole.L':'topTread','sole.R':'topTread','palm.L':'deck','palm.R':'deck'});
  await shots(p,'03-top.png');
  await p.locator('#handoff a').click();
  assert.equal(p.url(),pathToFileURL(path.join(base,'上铺通路-v28.html')).href);
  await p.goto(url);
  await p.locator('#case').selectOption('missing');
  await p.locator('#scrub').press('End');
  const stop=await read(p);
  assert.equal(stop.blocked,'true');assert.equal(stop.nextDisabled,true);
  assert.match(stop.status,/缺|没有|未接触/);
  assert.equal(stop.progress,'已停止');
  assert.ok(stop.stops['sole.L']&&stop.stops['sole.R']&&stop.stops['palm.R']&&!stop.stops['palm.L'],
    '对照停止时两鞋与原右掌留在原处，左掌未接触');
  assert.equal(await p.locator('#handoff').isVisible(),false);
  assert.ok(await p.locator('#side [data-target]').count(),'在图中标出缺失位置');
  await shots(p,'04-stop.png');
  await p.locator('#prev').click();
  assert.equal((await read(p)).blocked,'false');
  await p.locator('#case').selectOption('normal');
  assert.deepEqual(await read(p),start,'切回完整布局应恢复地板起点');
  const mobile=await p.context().browser().newPage({viewport:{width:320,height:640},hasTouch:true,isMobile:true});
  let touch;
  try {
    mobile.setDefaultTimeout(6500);
    mobile.on('pageerror',e=>errors.push(e.message));
    mobile.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    await mobile.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
    await mobile.goto(url);
    await mobile.locator('.drawings').evaluate(el=>el.scrollIntoView({block:'start'}));
    const onscreen=async ids=>{
      for(const id of ids) assert.ok(await mobile.locator(id).evaluate(el=>{
        const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;
      }),id+' 不在短屏视区');
      assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    };
    await onscreen(['#side','#sole-L','#palm-R','#next']);
    await mobile.locator('#next').tap();
    await mobile.locator('#next').tap();
    const side=await read(mobile);
    assert.notEqual(side.progress,start.progress);
    await onscreen(['#side','#sole-L','#palm-R','#next']);
    await shots(mobile,'05-touch-320-side.png');
    await mobile.locator('#show-front').tap();
    touch=await read(mobile);
    assert.deepEqual(touch,{...side,view:'front'});
    await onscreen(['#front','#sole-R','#palm-L','#next']);
    await shots(mobile,'06-touch-320-front.png');
    await mobile.locator('#case').selectOption('missing');
    await mobile.locator('#scrub').press('End');
    await mobile.locator('.drawings').evaluate(el=>el.scrollIntoView({block:'start'}));
    await onscreen(['#front','#status','#sole-L','#palm-R','#prev','#next']);
    assert.equal((await read(mobile)).nextDisabled,true);
    await shots(mobile,'07-touch-320-stop.png');
  } finally {await mobile.close();}
  assert.deepEqual(errors,[]);
  const geometry=await p.evaluate(()=>{
    const model=V30FloorPath.create(),missing=V30FloorPath.create({missingGrip:true});
    const v28=V28TopTransfer.create().frame('up',0), last=model.sample(model.segments.at(-1),1);
    const normal=model.verify(), negative=missing.verify();
    return {layout:model.geometry,normal,negative,v28,last,first:model.sample(model.segments[0],0),
      blocked:missing.sample(missing.segments[negative.stop.index],negative.stop.t),
      itinerary:model.segments.map(s=>({group:s.group,title:s.title,summary:s.summary,target:s.target,
        start:model.sample(s,0).contacts,end:model.sample(s,1).contacts}))};
  });
  assert.ok(geometry.normal.ok,JSON.stringify(geometry.normal.stop));
  assert.ok(geometry.normal.coverage.terminalMatch,'未替换的逆解终点必须与 v28 相符');
  for(const check of geometry.normal.checks) assert.ok(check.heldContacts.length>=3,
    `子段 ${check.index} 同时离开超过一个接触点`);
  assert.equal(geometry.negative.stop.kind,'missing-grip');
  assert.deepEqual(geometry.last.shoes.map(s=>[s.min,s.max]),geometry.v28.shoes.map(s=>[s.min,s.max]));
  assert.deepEqual(geometry.last.contacts.map(c=>[c.id,c.solidId,c.point]).sort(),geometry.v28.contacts.map(c=>[c.id,c.solidId,c.point]).sort());
  assert.equal(geometry.last.capsules.length,geometry.v28.capsules.length);
  for(const a of geometry.v28.capsules){
    const b=geometry.last.capsules.find(c=>c.id===a.id);
    assert.equal(a.r,b?.r);
    const v=[...b.a,...b.b];
    assert.ok([...a.a,...a.b].every((n,i)=>Math.abs(n-v[i])<1e-8),a.id+' 未对上 v28');
  }
  const files=[link,...['v28-segment-box','v28-top-transfer','v30-floor-path','v30-floor-view'].map(n=>'assets/'+n+'.js')];
  const sha=Object.fromEntries(files.map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(base,f))).digest('hex')]));
  fs.writeFileSync(path.join(outdir,'measurements.json'),JSON.stringify({sha,frames,stop,touch,...geometry},null,2)+'\n');
  console.log(`v30 通过：${frames.length} 帧阶段端点、缺抓点停止、v28 起帧一致，320×640 触屏同屏。检查范围：${JSON.stringify(geometry.normal.coverage)}`);
}
