// 普通入口：改上铺参考身高、压短开口、核对上下铺两个停稳帧。
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {launchChromium,runGuarded} from './lib/browser.mjs';

const out=process.argv[2];
if(out) await mkdir(out,{recursive:true});
await runGuarded(async()=>{
  const {browser}=await launchChromium({retries:0});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:960},offline:true});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    await page.goto(pathToFileURL(resolve(import.meta.dirname,'../蓝图-v27.html')).href,{timeout:15000});
    const settle=()=>page.waitForFunction(()=>!ANIM.active);
    const click=async name=>{await page.getByRole('button',{name,exact:true}).click();await settle();};
    const set=async(k,n)=>{const f=page.locator('#n_'+k);await f.fill(String(n));await f.press('Tab');await settle();};
    const size=n=>page.getByLabel('上铺参考身高').selectOption(String(n));
    const shot=async name=>{if(out) await page.locator('.panel').first().screenshot({path:resolve(out,name+'.jpg'),type:'jpeg',quality:89});};
    const snap=()=>page.evaluate(()=>{
      const d=MY.derive(), j=d.dolls.find(j=>j.bunk);
      const rows=MY.checks(d);
      const p=SIM.rags.find(r=>r.who==='上铺');
      const cap=p?.CO.find(c=>c.na==='头');
      const head=[...document.querySelectorAll('#sv circle')].find(c=>+c.getAttribute('r')===cap?.r*VIEW.k && c.getAttribute('fill')==='#d69a86');
      return {fit:d.bunkFit,access:d.bunkAccess,upper:d.deckFit?.upper,lower:d.deckFit?.rows,
        headRadius:cap?.r,links:p?.C.map(c=>c.L),headDrawn:!!head,
        c14:rows.find(r=>r.id==='C14'),c27:rows.find(r=>r.id==='C27·上铺'),
        route:document.querySelector('#bunkRoute').textContent,next:document.querySelector('#bunkNext').textContent, study:!document.querySelector('#bunkStudy').hidden,
        status:document.querySelector('#review').innerText,
        widthOK:document.documentElement.scrollWidth<=innerWidth,
        figure:[...document.querySelectorAll('#sv text')].map(e=>e.textContent).filter(t=>t.startsWith('躺姿外缘')||t.startsWith('脚端候选区'))};
    });
    await click('紧凑 4460');
    assert.equal((await snap()).study,false);
    await click('对坐');
    await page.locator('#t_popUp').click(); await settle();
    await page.locator('#bunkAccess summary').click();
    const adult={};
    for (const n of [1750,1550,1950]){
      await size(n);
      const s=adult[n]=await snap();
      assert.equal(s.fit.stature,n);assert.equal(s.c14.ok,true);assert.equal(s.c27.ok,true);
      assert.equal(s.headRadius,115*(n/1750));assert.ok(s.headDrawn);
      assert.deepEqual(s.links,[400,420,520,215,80].map(x=>x*(n/1750)));
      assert.deepEqual(s.access.gaps,[]);assert.equal(s.access.roofLen,2800);assert.equal(s.access.rise,1440);
      assert.match(s.route,/通口为 0 mm/);assert.match(s.next,/返回时先往下找脚点/);
      assert.deepEqual(s.lower,adult[1750].lower);
      assert.equal(s.figure[0],`躺姿外缘 ${Math.round(s.fit.env.span)} mm`);
      assert.equal(s.figure[1],'脚端候选区（板未开口）');
    }
    assert.equal(Math.round(adult[1750].fit.env.span),1786);
    assert.equal(adult[1750].access.footOverlap,410);
    assert.ok(adult[1550].fit.env.span<adult[1750].fit.env.span && adult[1750].fit.env.span<adult[1950].fit.env.span);
    assert.ok(adult[1550].upper.clear>adult[1750].upper.clear && adult[1750].upper.clear>adult[1950].upper.clear);
    assert.ok(adult[1950].access.footOverlap<adult[1750].access.footOverlap);
    await shot('01-对坐升顶-1950');
    await set('x30',2000);await set('x02',1580);
    const tight={};
    for(const n of [1550,1950]){await size(n);tight[n]=await snap();}
    assert.equal(tight[1550].c14.ok,true);assert.equal(tight[1950].c14.ok,false);
    assert.match(tight[1950].c14.t,/车头端越出/);
    assert.equal(tight[1950].access.reserve,null);assert.deepEqual(tight[1950].access.gaps,[]);
    await shot('02-缩短开口-1950');
    await click('紧凑 4460');
    await set('y3',2350);
    const lowRoof={};
    for(const n of [1550,1950]){await size(n);lowRoof[n]=await snap();}
    assert.equal(lowRoof[1550].c27.ok,true);assert.equal(lowRoof[1950].c27.ok,false);
    assert.ok(lowRoof[1550].upper.clear>=50 && lowRoof[1950].upper.clear<50);
    await click('紧凑 4460'); await size(1750);
    await click('升顶站立');
    const stand=await snap();
    assert.equal(stand.fit,undefined);assert.equal(stand.c14,undefined);assert.equal(stand.access.board,null);
    assert.deepEqual(stand.access.gaps,[[1600,2685],[2765,4400]]);
    assert.match(stand.route,/没有上铺落点/);assert.equal(await page.getByLabel('上铺参考身高').isDisabled(),true);
    await shot('03-板收起');
    await page.setViewportSize({width:390,height:844});
    await click('升顶');
    const narrow=await snap();
    assert.equal(narrow.widthOK,true);assert.equal(narrow.fit.stature,1750);
    await shot('04-窄屏-1750');
    await click('常规');assert.equal((await snap()).study,false);
    assert.deepEqual(errors,[]);
    const result={adult,tight,lowRoof,stand,narrow,errors};
    if(out)await writeFile(resolve(out,'measurements.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(Object.values(adult).map(s=>({参考身高:s.fit.stature,外缘:s.fit.env.span,上方余量:s.upper.clear,脚端候选:s.access.reserve,脚区重叠:s.access.footOverlap}))));
  } finally { await browser.close(); }
});
