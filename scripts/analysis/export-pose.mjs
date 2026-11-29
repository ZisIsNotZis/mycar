#!/usr/bin/env node
/* 导出落定姿势证据：从**普通入口**点进各状态，取页面自己的关节/胶囊/实体，写成 pose.json。

   为什么这必须是仓库的一部分：swivel.mjs 与 bed.mjs 都会校页面 SHA-256，
   一旦页面字节变了就退出并说「证据不是这份页面导出的，先重新导出」。
   如果导出脚本只活在某个临时目录里，这条提示就没有兑现的路径 ——
   下一个人只能猜，或者干脆把校验删掉。所以导出器与校验器一起入库。

   只读页面，不写业务代码；输出纯 JSON。

用法：node scripts/analysis/export-pose.mjs [页面] [输出路径]
默认：蓝图-v21.html → evidence/2026-11-29-4460/v21/pose.json
退出码：0 = 导出完成；1 = 页面报错或读数缺失；2 = 环境起不来。
*/
import { pathToFileURL } from 'node:url';
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { launchChromium, runGuarded } from '../lib/browser.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const file = process.argv[2] || '蓝图-v21.html';
const outPath = process.argv[3] || 'evidence/2026-11-29-4460/v21/pose.json';

await runGuarded(async () => {
  const { browser: b } = await launchChromium({ args: ['--disable-background-networking'] });
  try {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await p.goto(pathToFileURL(path.resolve(root, file)).href);

    const btn = n => p.getByRole('button', { name: n, exact: true });
    const wait = async () => { await p.waitForFunction(() => !ANIM.active); await p.waitForTimeout(200); };
    await p.locator('#lays button').filter({ hasText: '紧凑 4460' }).click();
    await wait();

    const dump = () => p.evaluate(() => {
      const d = MY.derive(), R = v => Math.round(v * 100) / 100;
      const solids = d.solids.map(s => ({ nm: s.nm, soft: !!s.soft, poly: s.poly.map(q => [R(q[0]), R(q[1])]) }));
      return {
        L: R(d.L), W: R(MY.P.W), y2: R(MY.P.y2), y3: R(MY.P.y3), knG: R(MY.P.knG),
        pAng: R(MY.P.pAng), rot: R(MY.P.rot),
        bedLen: d.bed ? R(d.bed.len) : null,
        bedSeg: d.bedSeg ? d.bedSeg.map(s => [s[0], R(s[1]), R(s[2])]) : null,
        knG_footRadius: R(MY.AN.footW / 2),
        faceL: R(d.foot.lat),
        people: d.people ? { gap: R(d.people.gap), pair: d.people.pair } : null,
        /* v22（D70）床位账：与 C3·躺姿 / I13 / 画面同一份 d.bedFit。缺这一段，
           离线分析就只能自己再算一遍 —— 那就是第二份数学。 */
        bedFit: d.bedFit ? {
          headroom: R(d.bedFit.headroom), ceiling: R(d.bedFit.ceiling),
          roofUnder: d.bedFit.roofUnder, topNm: d.bedFit.topNm, topX: R(d.bedFit.topX),
          env: { top: R(d.bedFit.env.top), lo: R(d.bedFit.env.lo), hi: R(d.bedFit.env.hi),
                 span: R(d.bedFit.env.span) },
          footMargin: R(d.bedFit.footMargin), headMargin: R(d.bedFit.headMargin),
          used: R(d.bedFit.used), spare: R(d.bedFit.spare),
          seg: d.bedFit.seg.map(s => ({ nm: s.nm, x0: R(s.x0), x1: R(s.x1), used: R(s.used), len: R(s.len) })),
          jam: { what: d.bedFit.jam.what, mm: R(d.bedFit.jam.mm), need: R(d.bedFit.jam.need),
                 slack: R(d.bedFit.jam.slack), part: d.bedFit.jam.part },
        } : null,
        dolls: d.dolls.map(j => ({
          who: j.who,
          J: { 髋: [R(j.hip[0]), R(j.hip[1])], 膝: [R(j.knee[0]), R(j.knee[1])],
               踝: [R(j.ankle[0]), R(j.ankle[1])], 趾: [R(j.toe[0]), R(j.toe[1])],
               肩: [R(j.shd[0]), R(j.shd[1])], 头: [R(j.headC[0]), R(j.headC[1])] },
          zc: Object.fromEntries(Object.entries(j.zc || {}).map(([k, v]) => [k, R(v)])),
        })),
        caps: MY.CAPS.map(([nm, , r]) => [nm, r]),
        solids,
        status: document.querySelector('#review b')?.textContent?.trim() || '',
      };
    });

    const data = { file: path.basename(file),
                   sha256: createHash('sha256').update(readFileSync(path.resolve(root, file))).digest('hex'),
                   viewport: { width: 1500, height: 1000 }, states: {} };
    for (const st of ['对坐', '大床', '大床观影']) {
      await btn(st).click(); await wait();
      data.states[st] = await dump();
      await btn('常规').click(); await wait();
    }
    data.errs = errs;

    if (errs.length) {
      console.error('判定：FAIL —— 页面报错，导出的姿势不可信：' + errs[0]);
      process.exit(1);
    }
    if (!data.states['对坐'].people) {
      console.error('判定：FAIL —— 对坐态没有两人读数（people 为空），证据不完整。');
      process.exit(1);
    }
    if (!data.states['大床'].bedFit) {
      console.error('判定：FAIL —— 大床态没有床位账（bedFit 为空），证据不完整。');
      process.exit(1);
    }

    writeFileSync(path.resolve(root, outPath), JSON.stringify(data, null, 1) + '\n');
    console.log('已导出', outPath);
    console.log('  页面 SHA-256', data.sha256);
    console.log('  对坐 people', JSON.stringify(data.states['对坐'].people));
    console.log('  大床 status', data.states['大床'].status);
    console.log('  大床 bedFit', JSON.stringify(data.states['大床'].bedFit.jam));
    console.log('  页面报错', errs.length ? errs : '无');
  } finally {
    await b.close();
  }
});
