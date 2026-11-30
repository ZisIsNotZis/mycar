// Verify the narrow reading path and the applicability of standing clearance.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {launchChromium,runGuarded} from './lib/browser.mjs';

const out=process.argv[2];
if(out) await mkdir(out,{recursive:true});
await runGuarded(async()=>{
  const {browser}=await launchChromium({retries:0});
  try {
    const page=await browser.newPage({viewport:{width:360,height:640},hasTouch:true,isMobile:true,offline:true});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(new URL('../蓝图-v27.html',import.meta.url).href);
    const settle=()=>page.waitForFunction(()=>!ANIM.active);
    const tap=async name=>{await page.getByRole('button',{name,exact:true}).tap();await settle();};
    const inset=page.locator('#bunkInset');
    await tap('紧凑 4460');
    await tap('对坐');
    await page.locator('#t_popUp').tap(); await settle();
    assert.equal(await inset.isVisible(),false);
    await page.locator('#bunkAccess summary').tap();
    const snap=()=>page.evaluate(()=>{
      const d=MY.derive();
      const svg=document.querySelector('#bunkInsetSvg');
      const bounds=svg.getBoundingClientRect();
      const dashed=svg.querySelector('line[stroke-dasharray]');
      return {bounds:{left:bounds.left,right:bounds.right,width:bounds.width},
        pageWidth:document.documentElement.scrollWidth,viewWidth:innerWidth,
        route:document.querySelector('#bunkRoute').textContent,
        localLabels:[...svg.querySelectorAll('text')].map(n=>n.textContent),
        reserve: dashed && [+dashed.getAttribute('x1'),+dashed.getAttribute('x2')],
        bar:[...svg.querySelectorAll('rect')].map(n=>[+n.getAttribute('x'),+n.getAttribute('width'), n.getBoundingClientRect().height]),
        stand:MY.checks(d).find(c=>c.id==='C9')??null, standClear:d.standClear,
        drawing:[...document.querySelectorAll('#sv text')].map(n=>n.textContent).filter(t=>/站立净空|铺板已就位/.test(t))};
    });
    const wide=await snap();
    await page.getByLabel('上铺参考身高').selectOption('1950');
    const tall=await snap();
    for(const s of [wide,tall]){
      assert.ok(s.bounds.left>=0 && s.bounds.right<=360 && s.bounds.width>=280);
      assert.equal(s.pageWidth,s.viewWidth);
      for(const label of ['车头侧','车尾侧','候选留口','脚端','躺姿外缘','顶横梁','实体铺板']) assert.ok(s.localLabels.includes(label),label);
      assert.equal(s.bar.length,3);
      assert.ok(s.bar.every(([,w,h])=>w>0 && h>=10));
      assert.equal(s.bar.at(-1)[1],207,'候选虚线不应抹掉实际连续铺板');
      assert.equal(s.stand,null); assert.equal(s.standClear,null);
      assert.deepEqual(s.drawing,['铺板已就位：板下净高见铺板下方']);
    }
    assert.ok(tall.reserve[1]<wide.reserve[1]);
    assert.ok(Math.abs(tall.reserve[1]-tall.bar[0][0])<1e-9,'1950 的候选终点与脚端对齐');
    if(out) await page.locator('#bunkAccess').screenshot({path:resolve(out,'05-手机局部-1950.png')});
    const roof=page.locator('#n_y4');
    await roof.fill('2700'); await roof.press('Tab'); await settle();
    const raised=await snap();
    assert.equal(raised.stand,null); assert.equal(raised.standClear,null);
    assert.deepEqual(raised.drawing,tall.drawing);
    await tap('紧凑 4460'); await tap('升顶站立');
    const stowed=await snap();
    assert.equal(stowed.stand?.ok,true);
    assert.equal(stowed.standClear,1830);
    assert.match(stowed.drawing[0],/站立净空 1830 mm/);
    assert.ok(stowed.localLabels.includes('已收起'));
    assert.equal(stowed.bar.length,1,'收板后只剩横梁');
    if(out) await page.locator('#bunkAccess').screenshot({path:resolve(out,'06-手机局部-收板.png')});
    await page.setViewportSize({width:1280,height:900});
    assert.equal(await inset.isVisible(),false,'桌面仍用整车侧剖');
    assert.deepEqual(errors,[]);
    if(out) await writeFile(resolve(out,'inset-measurements.json'),JSON.stringify({wide,tall,raised,stowed,errors},null,2)+'\n');
    console.log('PASS：360 px 局部图、脚端同步、带板不报 C9、收板保留 1830 mm；桌面不重复画。');
  } finally {await browser.close();}
});
