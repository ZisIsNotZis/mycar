// 找到本机的 Playwright 与 Chromium —— 不写死任何绝对路径。
//
// 为什么要有这个文件：README 的第一条命令曾在干净检出里退出 1，因为它 import 的是
// 某次会话里某个项目的一份 node_modules 绝对路径。在一台机器上「能跑」不等于别人
// checkout 之后能跑 —— 依赖必须被发现，而不是被记住。
//
// 查找顺序（第一个存在者胜出）：
//   Playwright 模块  PLAYWRIGHT_MODULE（文件或目录） → `playwright` → `playwright-core`
//   Chromium 可执行  CHROME → Playwright 自带的下载 → 常见缓存目录 → PATH 里的 chrome/chromium
// 都找不到时给出安装办法，而不是抛一句 ERR_MODULE_NOT_FOUND。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

const isFile = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/** 把 PLAYWRIGHT_MODULE 的几种写法收敛到要 import 的那个文件。 */
function asEntry(p) {
  if (!p) return null;
  if (isFile(p)) return p;
  if (isDir(p)) for (const c of ['index.mjs', 'index.js', 'package.json']) {
    const q = path.join(p, c);
    if (c === 'package.json') {                       // 目录是包根：按包入口解析
      if (!isFile(q)) continue;
      try {
        const pkg = JSON.parse(fs.readFileSync(q, 'utf8'));
        const main = pkg.exports?.['.']?.import?.default || pkg.exports?.['.']?.import
          || pkg.module || pkg.main || 'index.js';
        const r = path.join(p, typeof main === 'string' ? main : 'index.js');
        if (isFile(r)) return r;
      } catch { /* 坏 package.json 就当没写 */ }
      continue;
    }
    if (isFile(q)) return q;
  }
  return null;
}

/** @returns {string|null} 可 import 的 Playwright 入口绝对路径；null 表示应走裸包名。 */
export function resolvePlaywrightModule() {
  return asEntry(process.env.PLAYWRIGHT_MODULE);
}

// 只往「浏览器二进制缓存」里找，不猜别的会话的临时目录。
const CHROME_PATTERNS = [
  [path.join(os.homedir(), '.cache', 'ms-playwright'), /^chromium-\d+$/, ['chrome-linux', 'chrome-linux64'], 'chrome'],
  [path.join(os.homedir(), '.cache', 'puppeteer', 'chrome'), /^linux-\d+\.\d+\.\d+\.\d+$/, ['chrome-linux64', 'chrome-linux'], 'chrome'],
  [path.join(os.homedir(), '.cache', 'puppeteer', 'chrome-headless-shell'), /^linux-\d+\.\d+\.\d+\.\d+$/, ['chrome-headless-shell-linux64'], 'chrome-headless-shell'],
];

function scanCache() {
  const hits = [];
  for (const [root, dirRe, subdirs, bin] of CHROME_PATTERNS) {
    let names = [];
    try { names = fs.readdirSync(root); } catch { continue; }
    for (const n of names.filter(n => dirRe.test(n))) {
      for (const sub of subdirs) {
        const p = path.join(root, n, sub, bin);
        if (isFile(p)) hits.push({ p, key: n });
      }
    }
  }
  // 版本号大者优先（linux-157.0… > linux-120.0…）
  hits.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }));
  return hits.length ? hits[hits.length - 1].p : null;
}

function onPath(names) {
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    for (const n of names) { const p = path.join(dir, n); if (isFile(p)) return p; }
  }
  return null;
}

/** @returns {string|null} Chromium 可执行文件；null = 交给 Playwright 默认值。 */
export function resolveChrome() {
  if (process.env.CHROME) {
    if (!isFile(process.env.CHROME)) {
      throw new Error(`CHROME 指向的文件不存在：${process.env.CHROME}`);
    }
    return process.env.CHROME;
  }
  return scanCache() || onPath(['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']);
}

const INSTALL_HINT =
  '需要本机有 Playwright（含 Chromium）。三选一：\n' +
  '  1) 在本仓库安装：npm i -D playwright && npx playwright install --with-deps chromium\n' +
  '  2) 用已有安装：PLAYWRIGHT_MODULE=/abs/path/to/node_modules/playwright CHROME=/abs/path/to/chrome node scripts/…\n' +
  '  3) 只指定浏览器、模块走包解析：CHROME=/abs/path/to/chrome node scripts/…\n' +
  '用 `node scripts/lib/playwright.mjs` 可以打印当前发现了什么。';

/** @returns {Promise<{chromium:any, module:string, chrome:string|null}>} */
export async function loadPlaywright() {
  const entry = resolvePlaywrightModule();
  const candidates = entry ? [pathToFileURL(entry).href] : ['playwright', 'playwright-core'];
  const errors = [];
  for (const spec of candidates) {
    try {
      const mod = await import(spec);
      const chromium = mod.chromium || mod.default?.chromium;
      if (!chromium) { errors.push(`${spec}: 这个模块没有导出 chromium`); continue; }
      return { chromium, module: spec, chrome: resolveChrome() };
    } catch (e) {
      if (e?.message?.startsWith('CHROME 指向')) throw e;
      errors.push(`${spec}: ${String(e.message).split('\n')[0]}`);
    }
  }
  const err = new Error(`找不到可用的 Playwright。\n  ${errors.join('\n  ')}\n${INSTALL_HINT}`);
  err.name = 'PlaywrightUnavailable';
  throw err;
}

/** 供 README 与排障使用：打印发现了什么，不启动浏览器。 */
export function describeEnvironment() {
  const lines = [];
  const entry = resolvePlaywrightModule();
  lines.push(`PLAYWRIGHT_MODULE : ${process.env.PLAYWRIGHT_MODULE || '(未设置)'}`);
  lines.push(`  解析到         : ${entry || '(未设置或路径不存在 → 走包解析 playwright / playwright-core)'}`);
  lines.push(`CHROME            : ${process.env.CHROME || '(未设置)'}`);
  try { lines.push(`  解析到         : ${resolveChrome() || '(未找到 → 交给 Playwright 默认值)'}`); }
  catch (e) { lines.push(`  解析到         : 错误 — ${e.message}`); }
  lines.push(`node              : ${process.version}`);
  return lines.join('\n');
}

/* 懒加载的 chromium 代理：老脚本写 `import { chromium } from "./lib/playwright.mjs"`
   后照旧 `await chromium.launch()` 即可，executablePath 由发现结果注入。
   这样「依赖怎么找」只有一处实现，不必让每个脚本各记一次。 */
const envExit = e => { console.error(`\nENV_UNAVAILABLE：${e.message}`); process.exit(2); };

export const chromium = {
  async launch(options = {}) {
    let real;
    try { real = await loadPlaywright(); } catch (e) { return envExit(e); }
    const executablePath = options.executablePath || real.chrome || undefined;
    const opts = { ...options, ...(executablePath ? { executablePath } : {}) };
    // 这些老脚本没有 runGuarded：浏览器起不来时也必须以 2 退出，不能伪装成判据失败。
    let last;
    for (let i = 0; i < 3; i++) {
      try { return await real.chromium.launch(opts); }
      catch (e) { last = e; if (i < 2) await new Promise(r => setTimeout(r, 1200 * (i + 1))); }
    }
    envExit({ message: `Chromium 起不来：${String(last && last.message).split('\n')[0]}` });
  },
  async launchPersistentContext(dir, options = {}) {
    const real = await loadPlaywright();
    const executablePath = options.executablePath || real.chrome || undefined;
    return real.chromium.launchPersistentContext(dir, { ...options, ...(executablePath ? { executablePath } : {}) });
  },
};

/* 直接运行本文件 = 自检（不启动浏览器）：
     node scripts/lib/playwright.mjs
   发现失败时退出 2，与门禁的「环境不可用」约定一致。 */
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  console.log(describeEnvironment());
  try {
    const { module, chrome } = await loadPlaywright();
    console.log(`\nPlaywright 可用：${module}`);
    if (!chrome) console.log('Chromium：未在缓存里找到，将使用 Playwright 自带的下载（若也未安装，launch 会失败）。');
    else console.log(`Chromium 可用：${chrome}`);
  } catch (e) {
    console.error(`\nENV_UNAVAILABLE：${e.message}`);
    process.exit(2);
  }
}
