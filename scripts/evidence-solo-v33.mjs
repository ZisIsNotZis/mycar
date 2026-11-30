// 生成 v33 的证据包：一套字面中文文件名，只对应最后一次候选。
// 用法：node scripts/evidence-solo-v33.mjs [gate 读数目录]
// 看图脚本与判据脚本分开：这里只截图和搬运读数，不另算任何几何。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium, runGuarded } from './lib/browser.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = path.join(root, 'evidence/2026-11-29-4460/v33');
const pageUrl = `file://${path.join(root, '一个人过夜-v33.html')}`;
const files = {
  desktop: '01-桌面-全页.png',
  figure: '02-桌面-对照图.png',
  phone: '03-手机-全页.png',
  phoneFigure: '04-手机-图车头端.png',
};

await runGuarded(async () => {
  await fs.mkdir(dir, { recursive: true });
  // 先清掉旧名字（含历史遗留的 %E6… 百分号编码名），避免同一张图出现两份。
  for (const name of await fs.readdir(dir)) {
    if (name.endsWith('.png') && !Object.values(files).includes(name)) await fs.rm(path.join(dir, name));
  }
  const { browser } = await launchChromium();
  const errors = [];
  try {
    const open = async (width, height, mobile) => {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
      await page.goto(pageUrl);
      await page.waitForFunction(() => globalThis.V33UI && document.getElementById('draw').children.length > 20);
      await page.waitForTimeout(400);   // 字体就绪后滑动提示会再校一次
      return page;
    };
    const desk = await open(1280, 920, false);
    await desk.screenshot({ path: path.join(dir, files.desktop), fullPage: true });
    await desk.locator('figure').screenshot({ path: path.join(dir, files.figure) });
    const phone = await open(320, 720, true);
    await phone.screenshot({ path: path.join(dir, files.phone), fullPage: true });
    await phone.locator('.scroller').screenshot({ path: path.join(dir, files.phoneFigure) });
    if (errors.length) throw new Error(`页面报错：${errors.join('；')}`);
    const gate = process.argv[2];
    if (gate) await fs.copyFile(path.join(path.resolve(gate), 'measurements.json'), path.join(dir, '05-复跑读数.json'));
    const sizes = await Promise.all(Object.values(files).map(async name => {
      const buf = await fs.readFile(path.join(dir, name));
      return `${name} ${Math.round(buf.length / 1024)} KB`;
    }));
    console.log(`证据已写入 ${dir}\n  ${sizes.join('\n  ')}`);
  } finally { await browser.close(); }
});
