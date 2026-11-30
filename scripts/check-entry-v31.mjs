// Offline real entry + derived v27 reference + distinguish red/green perturbations.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { launchChromium, runGuarded } from './lib/browser.mjs';
import '../assets/v31-entry.js';
const root=path.resolve(import.meta.dirname,'..');
const out=path.resolve(process.argv[2]??'.tmp/v31-check');
const {base,cut,compare}=V31;
const snapshots={};
await runGuarded(async()=>{
  const {browser}=await launchChromium();
  try {
    await fs.mkdir(out,{recursive:true});
    const p=await browser.newPage({viewport:{width:1340,height:1040}});
    const errors=[]; p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
    const project=new URL('../',import.meta.url);
    for(const readme of ['README.md','README.zh-CN.md']){
      const text=await fs.readFile(path.join(root,readme),'utf8');
      const link=text.match(/v31[^\n]*\]\((上铺入口-v31\.html)\)/)?.[1];
      assert.ok(link,`missing v31 entry in ${readme}`);
      await p.goto(new URL(link,project).href);
      await p.getByRole('heading',{name:'站哪儿，先抓哪里？',exact:true}).waitFor();
    }
    const button=(name)=>p.getByRole('button',{name,exact:true});
    const text=(selector,re)=>p.locator(selector).textContent().then(t=>assert.match(t,re));
    await text('#verdict',/直立起步不成立/); await text('#results',/1400 mm/);
    await button('靠边折踏').click(); await text('#verdict',/直立轮廓有空间/); await text('#occupy',/305 × 380 mm/);
    await button('首抓目标').click(); await text('#verdict',/几何触及范围内/); await text('#results',/259 mm/);
    await button('首踏目标').click(); await text('#results',/100%.*15 mm/);
    await p.screenshot({path:path.join(out,'01-整车折踏.png'),fullPage:true});
    await p.selectOption('#shift','35'); await text('#results',/98%.*-5 mm/);
    await p.selectOption('#shift','0'); await p.selectOption('#height','1950'); await text('#results',/8 mm/); await text('#results',/120 mm/);
    await p.setViewportSize({width:360,height:780});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile page overflows');
    await p.screenshot({path:path.join(out,'02-手机高个对照.png'),fullPage:true});
    await p.selectOption('#height','1750'); await button('独立斜梯').click();
    await text('#verdict',/直立起步不成立/); await text('#results',/座垫剖面重叠 220 mm/);
    await p.setViewportSize({width:1340,height:1040});
    await p.screenshot({path:path.join(out,'03-斜梯冲突.png'),fullPage:true});
    await p.getByRole('link',{name:'紧凑 4460 整车蓝图'}).click();
    await button('紧凑 4460').click(); await p.waitForFunction(()=>!MY.ANIM.active);
    await button('对坐').click(); await p.waitForFunction(()=>!MY.ANIM.active);
    await p.locator('#t_popUp').click(); await p.waitForFunction(()=>!MY.ANIM.active);
    const ref=await p.evaluate(()=>{const d=MY.derive(),p=MY.P;
      const span=b=>[b.x0,b.x1];const bounds=nm=>{const s=d.solids.find(s=>s.nm===nm);return [0,1].flatMap(i=>[Math.min(...s.poly.map(q=>q[i])),Math.max(...s.poly.map(q=>q[i]))]);};
      return {L:d.L,W:p.W,floor:p.y1,seat:p.y2,roof:p.y3,raised:p.y4,cushionBottom:bounds('前座垫')[2],opening:span(d.C.opening),deck:bounds('上铺板'),beam:bounds('顶横梁'),wells:[span(d.B.footF),span(d.B.footR)],cushions:[span(d.B.seatF),span(d.B.seatR)],gaps:d.bunkAccess.gaps};});
    for(const [key,val] of Object.entries(ref))assert.deepEqual(key==='gaps'?[]:base[key],val,`v27 drift: ${key}`);
    snapshots.reference=ref;
    snapshots.reference.bunks={};
    for (const h of [1550,1750,1950]) {
      await p.getByLabel('上铺参考身高').selectOption(String(h));
      const x=await p.evaluate(()=>MY.derive().bunkFit.env.lo);
      assert.ok(Math.abs(base.bunks[h]-x)<0.02,`v27 lying envelope drift at ${h}: ${x}`);
      snapshots.reference.bunks[h]=x;
    }
    assert.equal(compare('fold').score.shin.mm,102);
    assert.equal(compare('ladder').score.shin.mm,-10);
    const keys=Object.keys(V31.options);
    snapshots.samples=[1550,1750,1950].flatMap(height=>[-35,0,35].flatMap(shift=>keys.map(id=>{const r=compare(id,{height,shift});return {height,shift,id,standing:r.standing,score:r.score,shoe:r.shoe,use:r.use};})));
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'measurements.json'),JSON.stringify({cut,...snapshots},null,2)+'\n');
    console.log(`PASS v31 offline: real entry, 360px, v27 reference, 27 trials — ${out}`);
  } finally { await browser.close(); }
});
