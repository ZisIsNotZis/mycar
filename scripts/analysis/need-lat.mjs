// 一个探针，一次跑完两种布局，全部取页面自己的数：
//   · 座垫/脚坑区间（证明我喂给离线搜索的输入是真的）
//   · 页面落定的同剖最近距离（faceGap.inPlane）
//   · 要留 0 mm 净距需要的横向偏移（按页面自己的 CAPS 半径逐对解，取最大）
//   · 硬判据失败项
// 需要浏览器（取页面自己的胶囊半径与落定姿势）。依赖自动发现，见 scripts/lib/playwright.mjs。
// usage: node scripts/analysis/need-lat.mjs [被测.html]
//   默认 蓝图-v21.html；也接受 蓝图-v18.html 等旧引擎文件作对照。
//
// 退出码：0 = 量完；1 = 页面里的入口/判据不对（产品结论）；2 = 环境起不来（不是结论）。
//
// 为什么套 runGuarded：这个脚本原先裸 launch + 裸 await。宿主紧张时
// `waitForFunction: Timeout 30000ms` 会抛出来、被 exit 1 收尾 —— 一次环境抖动
// 看起来就像「入口失效」。已经实测到过（check:analysis 五次里红一次）。
// 仓库里早有把「环境 / 产品」分开的机制，用它，别自己再写一套。
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { launchChromium, runGuarded } from '../lib/browser.mjs';

const file = process.argv[2] || '蓝图-v21.html';

await runGuarded(async () => {
  const { browser: b } = await launchChromium({ args: ['--disable-background-networking'] });
  const errs = [];
  try {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await p.goto(pathToFileURL(path.resolve(file)).href);
    const btn = n => p.getByRole('button', { name: n, exact: true });
    const rows = [];
    for (const lay of ['紧凑 4460', '默认 5000']) {
      await p.locator('#lays button').filter({ hasText: lay }).click();
      await p.waitForFunction(() => !ANIM.active);
      await p.waitForTimeout(200);
      await btn('对坐').click();
      await p.waitForFunction(() => !ANIM.active);
      await p.waitForTimeout(200);
      rows.push(await p.evaluate(() => {
        const d = MY.derive(), R = v => Math.round(v);
        const F = d.dolls.find(j => j.who === '前排'), Bk = d.dolls.find(j => j.who === '二排');
        const sf = d.seat.front.cush, sr = d.seat.rear.cush;
        const fg = MY.faceGap(F, Bk, 225);
        let need = 0, worst = null;
        for (const [n1, g1, r1] of MY.CAPS) for (const [n2, g2, r2] of MY.CAPS) {
          const [a1, b1] = g1(F), [a2, b2] = g2(Bk);
          const d2 = MY.segSegDist(a1, b1, a2, b2), rs = r1 + r2;
          const h = Math.sqrt(Math.max(0, rs * rs - d2 * d2));
          if (h > need) { need = h; worst = n1 + '×' + n2; }
        }
        return {
          layout: document.querySelector('#lays .on')?.textContent, L: R(d.L),
          seatF: [R(sf[0]), R(sf[1])], seatR: [R(sr[0]), R(sr[1])],
          footwell: [R(sf[1]), R(sr[0]), R(sr[0] - sf[1])],
          status: document.querySelector('#review b')?.textContent,
          inPlane: R(fg.inPlane), worst: fg.worst,
          lateralEach: R(need / 2), lateralWorst: worst,
          roomEachSide: R(MY.P.W / 2 - AN.torsoW / 2),
          fails: MY.checks(d).filter(c => c.lv === 'hard' && !c.ok).map(c => c.id),
        };
      }));
    }
    console.log(JSON.stringify({ errs, rows }, null, 1));
  } finally {
    await b.close();
  }
});
