import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {launchChromium,runGuarded} from './lib/browser.mjs';

await runGuarded(async()=>{
  const {browser}=await launchChromium({retries:0});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},offline:true,hasTouch:true,isMobile:true});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(resolve(import.meta.dirname,'../蓝图-v26.html')).href,{timeout:15000});
    const settle=()=>page.waitForFunction(()=>!ANIM.active);
    const click=async name=>{await page.getByRole('button',{name,exact:true}).tap();await settle();};
    const set=async(k,n)=>{const f=page.locator('#n_'+k);await f.fill(String(n));await f.press('Tab');await settle();};
    const snap=()=>page.evaluate(()=>{
      const d=MY.derive(), fit=d.bunkFit;
      const xs=d.dolls.filter(j=>j.bunk).flatMap(j=>DRAW_CAPS.flatMap(([,g,r])=>g(j).flatMap(([x])=>[x-r,x+r])));
      return {fit, drawn:xs.length?[Math.min(...xs),Math.max(...xs)]:null,
        check:document.querySelector('[data-check="C14"]')?.textContent,
        report:document.querySelector('#review p').textContent,
        figure:[...document.querySelectorAll('#sv text')].find(e=>e.textContent.startsWith('躺姿外缘'))?.textContent};
    });
    await click('紧凑 4460');await click('升顶');
    const base=await snap();
    assert.ok(base.fit.ok);assert.match(base.check,/✓ C14/);
    assert.match(base.report,/标称身高 1750 mm/);
    await set('x30',2000);await set('x02',1580);
    const short=await snap();
    assert.ok(short.fit.front < -30);assert.match(short.check,/✗ C14.*车头端越出 31\.3 mm/);
    assert.ok(short.report.includes('车头端越出 31.3 mm'));
    for(const s of [base,short]){
      assert.deepEqual([s.fit.env.lo,s.fit.env.hi],s.drawn);
      assert.equal(s.figure,`躺姿外缘 ${Math.round(s.drawn[1]-s.drawn[0])} mm`);
    }
    await click('紧凑 4460');
    assert.ok((await snap()).fit.ok);
    await click('升顶站立');
    assert.equal((await snap()).check,undefined);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({base,short},null,2));
  } finally { await browser.close(); }
});
