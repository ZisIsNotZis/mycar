// 真触点点按：只在进工作区时滚一次；后续坐标点按不会替用户滚动页面。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export async function checkBunkPathTouch(browser, file, outdir) {
  const base = path.dirname(file);
  const readme = fs.readFileSync(path.join(base,'README.zh-CN.md'),'utf8');
  const entry = readme.match(/试走上铺：\*\* 打开 \[[^\]]+\]\(([^)]+)\)/)?.[1];
  assert.ok(entry, '中文 README 缺少试走入口');
  const url = pathToFileURL(path.resolve(base,decodeURIComponent(entry))).href;
  assert.equal(url,pathToFileURL(file).href);
  const viewports = {};
  for (const width of [320,360]) {
    const p = await browser.newPage({viewport:{width,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    const errors = [];
    try {
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
      await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
      await p.goto(url);
      const box = async id => {
        const b = await p.locator('#'+id).boundingBox();
        assert.ok(b && b.x>=0 && b.y>=0 && b.x+b.width<=width && b.y+b.height<=640, `${width}: ${id} 未完整同屏 ${JSON.stringify(b)}`);
        return b;
      };
      const tap = async id => {
        const b = await box(id);
        assert.ok(b.width>=44 && b.height>=44, `${id} 触区过小`);
        await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
      };
      await tap('down');
      // 模拟用户滚到试走区，不使用会在每次点按前重新滚动的 Locator.tap。
      await p.locator('.drawings').evaluate(el=>scrollTo(0,el.getBoundingClientRect().top+scrollY-14));
      const y = await p.evaluate(()=>scrollY);
      const contact = () => p.locator('#contacts').textContent();
      const side = await box('side');
      const nav = await box('next');
      assert.ok(side.width>=width-28 && side.height>=145, `${width}: 侧视不应缩成缩略图`);
      assert.equal(await p.locator('#plan').isVisible(),false);
      assert.equal(await contact(),'接触：左掌、右掌、坐点');
      await tap('next');
      assert.match(await p.locator('#stage').textContent(),/^2 \/ 5/);
      const shoeY = () => p.locator('#side [data-shoe="L"]').getAttribute('y');
      const hovering = Number(await shoeY());
      assert.equal(await contact(),'接触：左掌、右掌、坐点');
      await tap('next');
      assert.match(await p.locator('#stage').textContent(),/^3 \/ 5/);
      assert.equal(await contact(),'接触：左掌、右掌、坐点、左脚');
      assert.equal(Number(await shoeY())-hovering,15);
      assert.equal(await p.locator('#side [data-contact="sole.L"]').count(),1);
      assert.deepEqual(await box('side'),side);
      assert.deepEqual(await box('next'),nav);
      await box('contacts');
      await p.screenshot({path:path.join(outdir,`03-touch-${width}-side.png`)});
      await tap('show-plan');
      assert.equal(await p.locator('#show-plan').getAttribute('aria-pressed'),'true');
      assert.equal(await p.locator('#side').isVisible(),false);
      const plan = await box('plan');
      assert.ok(plan.width>=width-28 && plan.height>=250, `${width}: 俯视不应缩成缩略图`);
      assert.equal(await contact(),'接触：左掌、右掌、坐点、左脚');
      await tap('prev');
      assert.match(await p.locator('#stage').textContent(),/^2 \/ 5/);
      assert.equal(await contact(),'接触：左掌、右掌、坐点');
      await tap('next'); await tap('next'); await tap('next');
      assert.match(await p.locator('#stage').textContent(),/^5 \/ 5/);
      assert.equal(await contact(),'接触：左掌、右掌、坐点、左脚、右脚');
      assert.deepEqual(await box('plan'),plan);
      await box('contacts');
      const planNav = await box('next');
      assert.equal(await p.evaluate(()=>scrollY),y,'同一组点按不应滚走画面');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      await p.screenshot({path:path.join(outdir,`04-touch-${width}-plan.png`)});
      await tap('show-side');
      assert.deepEqual(await box('side'),side);
      assert.equal(await contact(),'接触：左掌、右掌、坐点、左脚、右脚');
      await tap('next');
      assert.match(await p.locator('#status').textContent(),/未接到下一级/);
      assert.ok(await p.locator('#next').isDisabled());
      assert.equal(await p.evaluate(()=>scrollY),y);
      assert.deepEqual(errors,[]);
      viewports[width]={scrollY:y, side, nav, plan, planNav};
    } finally { await p.close(); }
  }
  fs.writeFileSync(path.join(outdir,'touch-viewports.json'),JSON.stringify(viewports,null,2)+'\n');
}
