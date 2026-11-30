// v28：沿本地离线可点击入口复验顶端通路，生成画面和同源世界坐标。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {checkBunkPathTouch} from './check-bunk-path-touch.mjs';

export async function renderBunkPath(p, file, outdir, errors) {
  p.setDefaultTimeout(6000);
  const frames = {};
  const read = async(name) => {
    frames[name] = await p.evaluate(() => {
      const f=id=>document.getElementById(id);
      const boxes=Object.fromEntries([...f('side').querySelectorAll('[data-solid]')].map(el=>[el.dataset.solid,
        [Number(el.getAttribute('x')),-Number(el.getAttribute('y')),Number(el.getAttribute('width')),Number(el.getAttribute('height'))]]));
      const feet=[...f('side').querySelectorAll('[data-shoe]')].map(el=>[Number(el.getAttribute('x')),-Number(el.getAttribute('y'))-Number(el.getAttribute('height'))]);
      return {boxes,feet,status:f('status').textContent,stage:f('stage').textContent,
        blocked:f('status').dataset.blocked==='true', contacts:[...f('plan').querySelectorAll('[data-contact]')].map(e=>e.dataset.contact),
        gap:f('gap').textContent,joint:f('joint').textContent,progress:f('progress').value, nextDisabled:f('next').disabled};
    });
    return frames[name];
  };
  const click = id=>p.locator('#'+id).click();
  await p.setViewportSize({width:1280,height:1040});
  assert.equal(await p.title(),'上铺通路 · 4460 驻车概念');
  for (const id of ['side','plan','next']) assert.ok(await p.locator('#'+id).isVisible(), `桌面缺少 ${id}`);
  assert.equal(await p.locator('#show-plan').isVisible(),false);
  const upStart=await read('upStart');
  assert.deepEqual(upStart.boxes.deck,[2500,1900,1900,40]);
  assert.deepEqual(upStart.boxes.beam,[2685,1900,80,60]);
  assert.deepEqual(upStart.boxes.topTread,[1900,1700,465,40]);
  assert.deepEqual(upStart.feet,[[1945,1700],[1945,1700]]);
  assert.deepEqual(upStart.contacts,['palm.L','palm.R','sole.L','sole.R']);
  assert.match(upStart.status,/至少 10\.5 mm/);
  await p.screenshot({path:path.join(outdir,'01-up-start.png'),fullPage:true});
  await click('next');
  assert.deepEqual((await read('upSeated')).contacts,['palm.L','palm.R','seat','sole.L','sole.R']);
  const scrub=p.locator('#scrub');
  await scrub.focus(); await scrub.press('End');
  assert.match((await read('upEnd')).status,/未接到躺位/);
  await click('down');
  assert.deepEqual((await read('downStart')).contacts,['palm.L','palm.R','seat']);
  await click('next');
  const hover=await read('downLeftHover');
  assert.equal(hover.feet[0][1],1715);
  assert.deepEqual(hover.contacts,['palm.L','palm.R','seat']);
  await click('next');
  const leftLanded=await read('downLeftLanded');
  assert.equal(leftLanded.feet[0][1],1700);
  assert.deepEqual(leftLanded.contacts,['palm.L','palm.R','seat','sole.L']);
  await click('next'); await click('next');
  const both=await read('downBothLanded');
  assert.deepEqual(both.contacts,['palm.L','palm.R','seat','sole.L','sole.R']);
  await click('next');
  const downEnd=await read('downEnd');
  assert.equal(downEnd.gap,upStart.gap);
  assert.deepEqual(downEnd.contacts,upStart.contacts);
  assert.match(downEnd.status,/未接到下一级/);

  await p.locator('#case').selectOption('missing');
  assert.equal(await p.locator('#up').isDisabled(),true);
  await scrub.focus(); await scrub.press('End');
  const missing=await read('noTreadStop');
  assert.equal(missing.boxes.topTread,undefined);
  assert.equal(missing.progress,'40%（本对照至 40%）');
  assert.ok(missing.blocked && missing.nextDisabled);
  assert.match(missing.status,/这里没有踏面/);
  assert.deepEqual(missing.contacts,['palm.L','palm.R','seat']);

  await p.setViewportSize({width:320,height:800});
  await p.locator('#case').selectOption('rear');
  await scrub.focus(); await scrub.press('End');
  const rear=await read('rearFootStop');
  assert.ok(rear.blocked && rear.nextDisabled && rear.boxes.topTread);
  assert.match(rear.status,/踝角越过设定上限/);
  assert.deepEqual(rear.contacts,['palm.L','palm.R','sole.L','sole.R']);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth===320 && ['side','plan','summary','status'].every(id=>{
    const b=document.getElementById(id).getBoundingClientRect(); return b.left>=0 && b.right<=320;
  })),'320 px 不应横向溢出');
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.screenshot({path:path.join(outdir,'02-rear-stop-320.png'),fullPage:true});
  const base=path.dirname(file);
  await p.locator('a', {hasText:'查看尺寸、证书与复跑方法'}).click();
  assert.equal(p.url(),pathToFileURL(path.join(base,'docs/plan/上铺顶端通路.md')).href);
  assert.equal(errors.length,0,errors.join('\n'));
  const sources=[path.basename(file),'assets/v28-segment-box.js','assets/v28-top-transfer.js','assets/v28-path-view.js'];
  const sha=Object.fromEntries(sources.map(s=>[s,createHash('sha256').update(fs.readFileSync(path.join(base,s))).digest('hex')]));
  await p.goto(pathToFileURL(file).href);
  const certificates=await p.evaluate(()=>[{}, {treadPresent:false}, {landingAnkleX:2265}].map(options=>V28TopTransfer.create(options).verify()));
  assert.equal(certificates[0].coverage.intervalsPerPhase,800);
  assert.ok(certificates[0].up.ok && certificates[0].down.ok);
  assert.equal(certificates[2].down.stop.kind,'joint-limit');
  assert.equal(errors.length,0,errors.join('\n'));
  fs.writeFileSync(path.join(outdir,'measurements.json'),JSON.stringify({sha,frames,certificates},null,2)+'\n');
  await checkBunkPathTouch(p.context().browser(),file,outdir);
  console.log('v28 通过：两向顶端转移、悬脚与落地、两种阻塞、桌面及 320/360 × 640 触屏同屏点按，无控制台错误。');
}
