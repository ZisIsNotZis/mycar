// 通过普通页面按钮取证；不在浏览器里给预设注入参数。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export async function renderEndpoints(page, file, outdir, errors) {
  const button=name=>page.getByRole('button',{name,exact:true});
  const wait=()=>page.waitForFunction(()=>!ANIM.active);
  const click=async name=>{ await button(name).click(); await wait(); };
  const read=()=>page.evaluate(()=>{
    const d=MY.derive();
    const knee=Object.fromEntries(d.dolls.filter(j=>j.who==='前排'||j.who==='二排').map(j=>[j.who,d.kneeGap(j)]));
    const {ok,open,support,headClear,hit,demoFootClear}=d.standRef||{};
    return {layout:document.querySelector('#lays .on')?.textContent,preset:document.querySelector('#modes .on')?.textContent,
      status:document.querySelector('#review')?.innerText||null,L:d.L,backEnd:d.backZone.x1,trunkStart:d.A.trunk.x0,
      backClear:d.A.trunk.x0-d.backZone.x1,backLen:d.backZone.len,bed:d.bed,bedSeg:d.bedSeg,standClear:d.standClear,
      opening:d.C.opening,standing:d.standRef?{ok,open,support,headClear,hit,demoFootClear}:null,knee,
      states:Object.fromEntries(MY.STATES.map(({k})=>[k,MY.P[k]])),checks:MY.checks(d)};
  });
  const save=async id=>{
    await page.locator('.panel').first().screenshot({path:path.join(outdir,id+'.jpg'),type:'jpeg',quality:87,scale:'css'});
  };
  const modes=[];
  const push=async(id,shot=true)=>{const r=await read();modes.push({id,...r});if(shot)await save(id);return r;};
  const v18=await page.locator('#review').count()>0;
  await push('default',false);
  await click('紧凑 4460');
  const names=await page.evaluate(()=>MY.PRESETS.map(([name])=>name));
  for(const [i,name] of names.entries()){
    await click(name);
    await push(`4460-${i}`, [0,1,2,7].includes(i));
  }
  await click('常规');
  await push('4460-return');
  await click('升顶站立');
  await click(v18?'默认 5000':'现状 4870（= 新默认）');
  await push('default-from-stand',false);
  const assertions=[];
  const check=(message,fn)=>{fn(); assertions.push(message);};
  if(v18){
    await page.locator('#lays button').filter({hasText:'紧凑 4460'}).click();
    await button('升顶站立').click();
    const pending=await page.evaluate(()=>({active:ANIM.active,status:document.querySelector('#review').textContent,
      count:document.querySelectorAll('#chk [data-check]').length}));
    check('连点期间没有旧的已停稳判据',()=>{assert.equal(pending.active,true);assert.match(pending.status,/切换中/);assert.equal(pending.count,0);});
    await save('transition');
    await wait();
    await push('rapid-target',false);

    const at=id=>modes.find(r=>r.id===id);
    check('常规、升顶站立、回切及连点端点均取停稳实值',()=>{
      for (const id of ['4460-0','4460-7','4460-return','rapid-target']){
        const r=at(id);
        assert.equal(r.L,4460,id); assert.equal(r.backLen,740,id);
        assert.equal(r.backEnd,3570,id); assert.equal(r.trunkStart,3570,id);
        assert.deepEqual(r.checks.filter(c=>c.lv==='hard'&&!c.ok),[],id);
        assert.match(r.status,/本路径端点.*通过/,id);
      }
      assert.deepEqual(at('4460-0').states,at('4460-return').states);
      assert.deepEqual(at('rapid-target').states,at('4460-7').states);
    });
    check('实际二排膝前净空 ≥50 mm，直立参考脚落床面、头顶余量 80 mm',()=>{
      const regular=at('4460-0'), stand=at('4460-7');
      assert.equal(regular.knee['二排'].who,'前排靠背');
      assert.ok(regular.knee['二排'].gap>=50 && regular.knee['二排'].gap<100);
      assert.equal(stand.standClear,1830);
      assert.deepEqual({...stand.standing,demoFootClear:0},{ok:true,open:true,support:true,headClear:80,hit:null,demoFootClear:0});
      assert.ok(stand.standing.demoFootClear>0);
    });
    check('其它预设不冒充已验收，默认标签是派生 5000 且不更换机构',()=>{
      // v22（D70）：大床/大床观影/小床/小床观影 现在都是端点，不再是「未纳入验收」的样板。
      // 有两层判据的版本单列「停稳 · 两层」；两层净空不是上下铺路径端点。
      const pop=at('4460-6');
      assert.match(pop.status,pop.checks.some(c=>c.id==='C26·两层')?/停稳 · 两层：/:/未纳入本轮验收/);
      assert.doesNotMatch(pop.status,/本路径端点/);
      assert.match(at('4460-2').status,/本路径端点：大床/);
      assert.match(at('4460-3').status,/本路径端点：大床观影/);
      assert.equal(at('default-from-stand').layout,'默认 5000');
      assert.equal(at('default-from-stand').L,5000);
      assert.deepEqual(at('default-from-stand').states,at('4460-7').states);
    });
    // 负控一：普通参数控件制造真实相交，确保修复不是压掉 C13/C17。
    await page.locator('#n_x02').fill('2140'); await page.locator('#n_x02').press('Tab');
    const shorter=await push('negative-trunk',false);
    check('尾仓进 10 mm 如实报 C13/C17，编辑后不再选中快照',()=>{
      assert.equal(shorter.backClear,-10); assert.equal(shorter.layout,undefined);
      const bad=shorter.checks.filter(c=>c.lv==='hard'&&!c.ok).map(c=>c.id);
      assert.ok(bad.includes('C13')&&bad.includes('C17')); assert.match(shorter.status,/几何约束未满足/);
    });
    await click('紧凑 4460');
    const bounds=await page.evaluate(()=>{
      // 合成负控：反向端点仍查纵向外沿；开口之外不借用升顶高度。
      const d=MY.derive();
      const head=[1000,1200], hip=[d.L-30,1000], knee=[d.L-140,1000];
      const j={who:'包络反向样例',headC:head,shd:[1060,990],hip,knee,ankle:[d.L-140,600],toe:[d.L-220,600]};
      return MY.checks({...d,dolls:[j]}).filter(c=>!c.ok&&['C16','C20'].includes(c.id));
    });
    check('合成反向胶囊越尾、升顶开口外越壳均报红',()=>{
      assert.match(bounds.find(c=>c.id==='C16')?.t||'',/包络反向样例·大腿/);
      assert.match(bounds.find(c=>c.id==='C20')?.t||'',/包络反向样例/);
    });
    await page.setViewportSize({width:390,height:844});
    const narrow=await page.evaluate(()=>({page:document.documentElement.scrollWidth<=innerWidth, drawing:document.querySelector('.drawing').scrollWidth>document.querySelector('.drawing').clientWidth}));
    check('窄屏页面无横向溢出，侧剖独立横向滚动',()=>assert.deepEqual(narrow,{page:true,drawing:true}));
    await save('mobile-stand');
  }
  const sha256=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  fs.writeFileSync(path.join(outdir,'measurements.json'), JSON.stringify({file:path.basename(file),sha256,errors,assertions,modes},null,2)+'\n');
  console.log(`已渲染 ${modes.length} 个状态，${assertions.length} 组断言通过；${path.join(outdir,'measurements.json')}`);
}
