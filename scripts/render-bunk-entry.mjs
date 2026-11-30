// 用真实入口和真实按键核对 v29，结束时保存页面、同源帧和连续证书。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export async function renderBunkEntry(p,file,outdir,errors) {
  p.setDefaultTimeout(7500);
  const click=id=>p.locator('#'+id).click();
  const read=()=>p.evaluate(()=>({
    stage:document.querySelector('#stage').textContent, summary:document.querySelector('#summary').textContent,
    status:document.querySelector('#status').textContent,
    nextDisabled:document.querySelector('#next').disabled, progress:document.querySelector('#progress').value,
    contacts:[...document.querySelectorAll('#plan [data-contact]')].map(n=>n.dataset.contact),
    marks:[...document.querySelectorAll('#plan [data-target]')].map(n=>[+n.getAttribute('cx'),+n.getAttribute('cy')]),
    leftShoe:document.querySelector('#side [data-shoe="L"]').getAttribute('points'),
  }));
  const frames={};
  await p.setViewportSize({width:1280,height:960});
  assert.equal(await p.title(),'铺边进躺位 · 4460 驻车概念');
  frames.start=await read();
  assert.deepEqual(frames.start.contacts,['seat','palm.L','palm.R']);
  assert.deepEqual(frames.start.marks,[[2990,-210]]);
  assert.match(frames.start.status,/连续核对通过/);
  await p.screenshot({path:path.join(outdir,'01-start.png'),fullPage:true});
  const scrub=p.locator('#scrub');
  await scrub.focus(); await scrub.press('Home');
  for(let i=0;i<4;i++) await scrub.press('ArrowRight');
  frames.leftPalmInAir=await read();
  assert.deepEqual(frames.leftPalmInAir.contacts,['seat','palm.R']);
  await click('next');
  frames.rightPalmStart=await read();
  assert.match(frames.rightPalmStart.stage,/换右掌/);
  assert.deepEqual(frames.rightPalmStart.marks,[[2990,210]]);
  await click('next'); await click('next');
  assert.match((await read()).stage,/左鞋越板棱/);
  await click('next'); await click('next'); await click('next'); await click('next');
  frames.leftHeelStart=await read();
  assert.match(frames.leftHeelStart.stage,/左跟落铺/);
  assert.ok(!frames.leftHeelStart.contacts.includes('heel.L'));
  await click('next');
  frames.rightHeelStart=await read();
  assert.deepEqual(frames.rightHeelStart.contacts,['seat','back','head','palm.L','heel.L','palm.R']);
  await click('next');
  frames.end=await read();
  assert.ok(frames.end.nextDisabled);
  assert.match(frames.end.status,/到躺位/);
  assert.deepEqual(frames.end.contacts,['seat','back','head','palm.L','heel.L','palm.R','heel.R']);
  await p.screenshot({path:path.join(outdir,'02-lie.png'),fullPage:true});
  await scrub.focus(); await scrub.press('ArrowLeft');
  frames.beforeRightHeel=await read();
  assert.equal(frames.beforeRightHeel.progress,'99%');
  assert.ok(!frames.beforeRightHeel.contacts.includes('heel.R'));
  await p.locator('#case').selectOption('flat');
  await scrub.focus(); await scrub.press('End');
  frames.blocked=await read();
  assert.match(frames.blocked.status,/左鞋碰到铺板棱/);
  assert.match(frames.blocked.progress,/对照止于 92%/);
  assert.ok(frames.blocked.nextDisabled);
  assert.equal(await p.locator('#side [data-shoe="L"]').getAttribute('stroke'),'#ffb0a6');
  await p.screenshot({path:path.join(outdir,'03-stop.png'),fullPage:true});

  const mobile=await p.context().browser().newPage({viewport:{width:320,height:640},hasTouch:true,isMobile:true});
  try {
    mobile.on('pageerror',e=>errors.push(e.message));
    mobile.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    await mobile.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
    const base=path.dirname(file);
    // 本地 README 是文本文件；先核对项目的公开链接，再在同一浏览会话打开该入口。
    const text=fs.readFileSync(path.join(base,'README.zh-CN.md'),'utf8');
    const link=text.match(/\[铺边进躺位 v29\]\(([^)]+)\)/)?.[1];
    assert.equal(link,path.basename(file));
    await mobile.goto(pathToFileURL(path.join(base,link)).href);
    await mobile.locator('.drawings').evaluate(n=>n.scrollIntoView({block:'start'}));
    const before=await mobile.evaluate(()=>scrollY);
    const visible=async id=>assert.ok(await mobile.locator(id).evaluate(n=>{const r=n.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight && r.right<=innerWidth;}),id+' 不在视区');
    for(const id of ['#show-plan','#next','#side','#contacts']) await visible(id);
    await mobile.locator('#next').tap();
    assert.match(await mobile.locator('#stage').textContent(),/换右掌/);
    await mobile.locator('#next').tap();
    await mobile.locator('#next').tap();
    assert.match(await mobile.locator('#stage').textContent(),/左鞋越板棱/);
    const knob=mobile.locator('#scrub');
    const {width,height}=await knob.boundingBox();
    const foot=mobile.locator('#side [data-shoe="L"]');
    const start=await foot.getAttribute('points');
    await knob.tap({position:{x:width*4/23,y:height/2}});
    assert.match(await mobile.locator('#stage').textContent(),/左鞋越板棱/);
    assert.notEqual(await foot.getAttribute('points'),start,'抬脚阶段须画出另一帧');
    const progress=await mobile.locator('#progress').textContent();
    await visible('#side'); await visible('#next'); await visible('#scrub');
    await mobile.screenshot({path:path.join(outdir,'05-touch-320-side.png')});
    await mobile.locator('#show-plan').tap();
    await visible('#plan'); await visible('#next');
    assert.equal(await mobile.locator('#progress').textContent(),progress);
    assert.equal(await mobile.evaluate(()=>scrollY),before);
    await mobile.screenshot({path:path.join(outdir,'04-touch-320.png')});
  } finally { await mobile.close(); }
  const base=path.dirname(file);
  await p.locator('a',{hasText:'查看连续证书与复跑方法'}).click();
  assert.equal(p.url(),pathToFileURL(path.join(base,'docs/plan/铺边进躺位.md')).href);
  assert.equal(errors.length,0,errors.join('\n'));
  await p.goto(pathToFileURL(file).href);
  const geometry=await p.evaluate(()=>{
    const model=V29BunkModel.create(), flat=V29BunkModel.create({flat:true}), a=V28TopTransfer.create().frame('up',1);
    const stop=V29BunkCert.verify(flat);
    const blocker=flat.sample(flat.segments[stop.stop.index],stop.stop.t);
    return {a,b:model.sample(model.segments[0],0),end:model.sample(model.segments.at(-1),1),
      normal:V29BunkCert.verify(model),flat:stop,
      overlap:{shoe:blocker.shoes[0],deck:flat.geometry.solids.find(s=>s.id==='deck')}};
  });
  for(const a of geometry.a.capsules) {
    const b=geometry.b.capsules.find(b=>b.id===a.id);
    assert.equal(a.r,b.r); assert.ok([...a.a,...a.b].every((v,i)=>Math.abs(v-[...b.a,...b.b][i])<1e-8),'v28 拼接误差 '+a.id);
  }
  assert.deepEqual(geometry.a.shoes.map(s=>[s.min,s.max]),geometry.b.shoes.map(s=>[s.min,s.max]));
  const {normal,flat,end,overlap}=geometry;
  assert.ok(overlap.shoe.min.every((lo,i)=>Math.max(lo,overlap.deck.min[i])<Math.min(overlap.shoe.max[i],overlap.deck.max[i])),'对照帧须实质重叠，不只是阈值警告');
  assert.ok(normal.ok && normal.checks.length===23 && normal.coverage.intervalsPerSegment===800);
  assert.ok(!flat.ok && flat.stop.kind==='collision' && flat.stop.collision.partId==='shoe.L' && flat.stop.collision.solidId==='deck');
  const sources=[path.basename(file),...['v28-segment-box','v28-top-transfer','v29-bunk-stages','v29-bunk-model','v29-bunk-cert','v29-bunk-view'].map(n=>'assets/'+n+'.js')];
  const sha=Object.fromEntries(sources.map(s=>[s,createHash('sha256').update(fs.readFileSync(path.join(base,s))).digest('hex')]));
  fs.writeFileSync(path.join(outdir,'measurements.json'),JSON.stringify({sha,frames,normal,flat,overlap,end},null,2)+'\n');
  console.log(`v29 通过：端点一致，23×800 全段核验，保守净距 ${Math.min(...normal.checks.map(c=>c.clearance.mm)).toFixed(3)} mm；左鞋对照在第 ${flat.stop.index+1} 子段 t=${flat.stop.t} 碰棱；桌面及 320 × 640 无控制台错误。`);
}
