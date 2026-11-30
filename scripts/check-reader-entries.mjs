#!/usr/bin/env node
//
// READER-ENTRY
//
// 一句话：**页面告诉读者的复验入口，必须在它自己指的那个提交上真的能跑通。**
//
// 「能跑通」＝ 按页面写的命令原样执行，退出码是 0 或页面明说的那个非 0 值，
// 不是 ENOENT / ERR_MODULE_NOT_FOUND / "Missing script" / 解包目标不存在。
//
// 关键设计：**提交号是从页面正文里读出来的，不是从这张表里读的。**
// 所以在页面里把 `git archive <sha>` 改错一个提交，这条检查就会红 ——
// 它比对「该节正文钉的 sha」与「该节入口该在哪个提交上成立」，再拿页面那个 sha 真跑一遍。
//
// 每节的范围由 BEGIN/END 两个标记框住（标记本身也必须在页面里出现）。
// 三档判定：PASS（按预期退出）/ FAIL（跑不通、与预期不符、或页面钉错提交）/ UNKNOWN（缺浏览器或依赖）。
// **UNKNOWN 不让总退出码变绿** —— 不确定就说无法判定，不默认绿。
//
// 退出码：0 = 每条都 PASS；1 = 有 FAIL 或 UNKNOWN；2 = 本脚本自己起不来。
//
// 用法：
//   node scripts/check-reader-entries.mjs            # 导出到 .tmp/reader-entries/，跑完删
//   node scripts/check-reader-entries.mjs --keep     # 跑完不删（排障）
//   REEXPORT=1 node scripts/check-reader-entries.mjs # 强制重新导出
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(decodeURIComponent(new URL('..', import.meta.url).pathname));
const keep = process.argv.includes('--keep');

// ── 导出目录必须在仓库**之外** ────────────────────────────────────────────
// 上一版的 6/6 是假绿，根因就在这里：导出写到 `.tmp/reader-entries/<sha>`，而那个目录
// 嵌在仓库里，于是 Node 解析 `playwright` 时一路向上找到了父仓
// `/mnt/d/vibe/mycar/node_modules/playwright/index.js`。真正的读者在 `/var/tmp` 得到的
// 是 rc=2 ENV_UNAVAILABLE（实测：`require.resolve('playwright')` 在 `/var/tmp/r4537-a`
// → MODULE_NOT_FOUND，在 `mycar/.tmp/entry-wt2` → 父仓那份）。
// 所以导出默认落到系统临时目录；若有人把它指回仓库里，直接判 UNKNOWN 而不是跑出一堆绿。
const OUT = process.env.READER_ENTRIES_OUT || path.join('/var/tmp', `mycar-reader-entries-${process.pid}`);
const gateOut = path.join(OUT, 'reader-gate-out');
// 判据不是「在不在 ROOT 里」，而是「**从导出目录往上走**，能不能走到 node_modules 或 .git」。
// 后者才是那次假绿的真正机制：Node 从导出目录逐级向上找 node_modules。
// 这条比「在不在 ROOT 里」硬 —— `os.tmpdir()` 在本机就是 `TMPDIR=<仓库>/.tmp/...`，
// 只看 ROOT 会放过它，而它照样能爬到外层仓库的 node_modules（实测发生过）。
function reachableFromAbove(p) {
  const hits = [];
  let cur = path.resolve(p);
  for (;;) {
    for (const name of ['node_modules', '.git']) {
      if (fs.existsSync(path.join(cur, name))) hits.push(`${path.join(cur, name)}`);
    }
    const up = path.dirname(cur);
    if (up === cur) break;
    cur = up;
  }
  return hits;
}
const reach = reachableFromAbove(OUT);
if (reach.length) {
  console.log(`UNKNOWN  无法判定：导出目录 ${OUT} 的上层有可爬到的依赖/仓库：`);
  for (const h of reach) console.log(`           ${h}`);
  console.log('         Node 会从导出目录逐级向上解析 node_modules —— 在这里跑出的绿，读者在别处得不到。');
  console.log('         改 READER_ENTRIES_OUT 到一个上层没有 node_modules 与 .git 的目录再跑。');
  console.log('TOTAL UNKNOWN：0 条得到判定 —— 这不是绿');
  process.exit(1);
}

const CROSS = 'evidence/2026-11-29-4460/v34/CROSSCHECK.md';
const REL = 'evidence/2026-11-29-4460/v34/RELEASE.md';

// commit: 该节入口「应该」在哪个提交上成立（判断用的值，不是执行用的值）。
// cmd:    实际执行的命令；执行目录永远是「页面那个 sha」的导出。
const INDEX = [
  {
    id: 'CROSSCHECK §入口',
    page: CROSS,
    begin: '## 入口（先跑，再看结论）',
    end: '## 1. ',
    commit: '36924d8',
    cmd: 'node scripts/check-pose-anchor.mjs',
    expect: 0,
  },
  {
    id: 'CROSSCHECK §7 重跑',
    page: CROSS,
    begin: '## 7. 在**推送后的那个提交**上重跑',
    end: '## 8. ',
    commit: '6ac2dfb',
    cmd: 'node scripts/check-pose-anchor.mjs',
    expect: 0,
  },
  {
    id: 'CROSSCHECK §8.7 重跑',
    page: CROSS,
    begin: '### 8.7 在**推送后的那个提交**上重跑',
    end: '第一次在这个导出里做负控时',
    commit: 'ed70786',
    cmd: 'node scripts/analysis/exit-passage.mjs',
    expect: 0,
  },
  {
    id: 'CROSSCHECK §8.7 同屏另外两条',
    page: CROSS,
    begin: '### 8.7 在**推送后的那个提交**上重跑',
    end: '第一次在这个导出里做负控时',
    commit: 'ed70786',
    cmd: 'node scripts/check-pose-anchor.mjs && node scripts/analysis/docs-numbers.mjs && node scripts/check-doc-links.mjs',
    expect: 0,
  },
  {
    // 本片新加的：`docs/plan/4460-端点复验.md` 的 v18 入口。页面现在钉 3c95fcd 并写明了
    // 「发布头会 rc=1」，所以这里就该在那个提交上验证「钉的那个命令能跑」。
    id: '端点复验 §重跑 v18',
    page: 'docs/plan/4460-端点复验.md',
    begin: '## 重跑与取证',
    end: '同伴用独立 Chromium',
    commit: '3c95fcd',
    cmd: 'node scripts/render.mjs 蓝图-v18.html /var/tmp/entries-render',
    expect: 0,
    gate: true,
  },
  {
    id: 'RELEASE §5',
    page: REL,
    begin: '## 5. 门禁原始输出',
    end: '## 6. ',
    commit: 'c888a29',
    cmd: `node scripts/check-exit-v34.mjs ${JSON.stringify(gateOut)}`,
    // 这一版（c888a29）**没有**像素层判据 —— 那条是 fa35066 才加的
    // （`git show c888a29:scripts/check-exit-v34.mjs` 里 grep 不到 sha256/已提交/stale）。
    // 所以这一节按普通 rc=0 判，不寛容。
    expect: 0,
    gate: true,
  },
  {
    id: 'RELEASE §8.5',
    page: REL,
    begin: '## 8.5 A · 干净导出里的门禁与读者路径',
    end: '## 8.6',
    commit: '8708c74',
    cmd: `node scripts/check-exit-v34.mjs ${JSON.stringify(gateOut)}`,
    expect: 0,
    gate: true,
  },
];

function sh(cmd, cwd) {
  const r = spawnSync('bash', ['-c', cmd], { cwd, env: process.env, encoding: 'utf8', timeout: 600_000 });
  return { rc: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, err: r.error };
}

function isEnvFailure(text) {
  return /ENV_UNAVAILABLE|Cannot find package|Missing script|ERR_MODULE_NOT_FOUND|spawn .* ENOENT/.test(text);
}

// 该节正文里 `git archive <sha>` 钉的是哪个提交。多个就都返回，交给调用方判。
// 该节正文里 `git archive <sha>` 钉的是哪个提交。
// **只认第一条（可执行的那条）**：页面里通常还有很多历史读数（例如 §8.5 里保留的
// `fa35066` 旧输出、§5 里的 `c888a29`），把那些也算进来，就等于承认「页面任意处
// 出现过正确 sha 就算对」—— 而读者执行的是第一条。实测踩到过：把 §8.5 第一条改成
// `c888a29` 后，旧段里的 `c888a29` 让这个函数仍然认为「钉对了」。
// 返回的 `all` 只用于报错时展示。
function pinnedShas(it) {
  const p = path.join(ROOT, it.page);
  if (!fs.existsSync(p)) return { error: `页面不存在：${it.page}` };
  const text = fs.readFileSync(p, 'utf8');
  const a = text.indexOf(it.begin);
  if (a < 0) return { error: `页面里没有节标记「${it.begin}」` };
  const b = text.indexOf(it.end, a + it.begin.length);
  const body = b < 0 ? text.slice(a) : text.slice(a, b);
  const all = [...body.matchAll(/git archive\s+([0-9a-f]{7,40})/g)].map(m => m[1]);
  return { body, shas: all.slice(0, 1), all, error: null };
}

function exportCommit(sha) {
  const dir = path.join(OUT, sha);
  if (process.env.REEXPORT !== '1' && fs.existsSync(path.join(dir, 'package.json'))) return dir;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const r = sh(`git -C ${JSON.stringify(ROOT)} archive ${sha} | tar -x -C ${JSON.stringify(dir)}`, ROOT);
  if (r.rc !== 0) throw new Error(`导出 ${sha} 失败：${r.out.trim().split('\n').slice(-1)[0] || r.err}`);
  return dir;
}

// 门禁的退出码跟浏览器绑定：换一份 Chromium，像素就换一套。
// 所以只用页面写的那份；找不到就报 UNKNOWN，而不是拿别的浏览器跑出假 FAIL。
const DOC_CHROME = path.join(process.env.HOME || '', '.cache/hypermaker-chrome/chrome-headless-shell-linux64/chrome-headless-shell');
const chrome = process.env.CHROME || (fs.existsSync(DOC_CHROME) ? DOC_CHROME : null);

// ── 依赖从哪儿来：这是读者能不能重跑的分界线 ──────────────────────────────
// 在一个导出目录里问 Node「你的 playwright 在哪」，答案只有三种，三种含义不同：
//   ① 来自导出目录自己的 node_modules（读者跑过 npm ci）  → 读者拿得到，算真
//   ② 来自导出目录之外（
//        - PLAYWRIGHT_MODULE 指出去的绝对路径，或
//        - 父仓 / 系统全局的 node_modules）                → 读者不一定有，判 UNKNOWN
//   ③ 解析不到                                            → 命令自己会退 2 ENV_UNAVAILABLE，也是 UNKNOWN
// 「读不到」不等于「不在那里」：探针本身失败时一律 UNKNOWN，不默认绿。
//
// 探针必须先尊重项目自己的约定 `PLAYWRIGHT_MODULE`：`scripts/lib/playwright.mjs`
// 就是先看这个变量、再退回裸包名。不照着它做，页面写法的 PASS 会被误判成 UNKNOWN
// （实测踩过：给了 `PLAYWRIGHT_MODULE` 仍报 MODULE_NOT_FOUND，因为探针只看 `require.resolve`）。
function dependencyProvenance(dir) {
  const script = `
    const fs = require('fs'), path = require('path');
    const out = {};
    // ① 项目约定：PLAYWRIGHT_MODULE 指到文件或包目录
    const env = process.env.PLAYWRIGHT_MODULE;
    if (env) {
      let entry = env;
      try { if (fs.statSync(env).isDirectory()) {
        entry = ['index.mjs','index.js'].map(f => path.join(env,f)).find(f => fs.existsSync(f)) || entry;
      } } catch { /* 不存在就留给下面报 */ }
      out.viaEnv = entry;
    }
    // ② 裸包名解析（导出目录自己的 node_modules）
    for (const name of ['playwright', 'playwright-core']) {
      try { out[name] = require.resolve(name); }
      catch (e) { out[name] = 'ERR:' + (e.code || String(e.message).slice(0, 60)); }
    }
    console.log(JSON.stringify(out));
  `;
  const p = spawnSync(process.execPath, ['-e', script], { cwd: dir, env: process.env, encoding: 'utf8', timeout: 60_000 });
  if (p.error || p.status === null) return { verdict: 'UNKNOWN', why: `依赖探针起不来：${p.error?.message || 'status=null'}` };
  let seen;
  try { seen = JSON.parse((p.stdout || '').trim()); } catch { return { verdict: 'UNKNOWN', why: `依赖探针输出读不懂：${(p.stdout || '').slice(0, 80)}` }; }
  const viaEnv = seen.viaEnv || null;
  if (viaEnv) {
    if (!fs.existsSync(viaEnv)) return { verdict: 'UNKNOWN', why: `PLAYWRIGHT_MODULE 指到 ${viaEnv}，但这个文件不存在` };
    // 页面写法是显式指定模块路径，这时「不是导出目录内的」是预期的；但读者必须能拿到那一份。
    return { verdict: 'PASS', why: `模块按页面写法由 PLAYWRIGHT_MODULE 指定：${viaEnv}（读者要把这个变量换成自己那份）` };
  }
  const hit = seen.playwright?.startsWith('ERR:') ? seen['playwright-core'] : seen.playwright;
  if (!hit || hit.startsWith('ERR:')) return { verdict: 'UNKNOWN', why: `导出目录里解析不到 Playwright（${hit}）—— 读者要先 npm ci，或把 PLAYWRIGHT_MODULE 指到自己的那份 playwright/index.mjs` };
  if (!hit.startsWith(fs.realpathSync(dir) + path.sep)) {
    return { verdict: 'UNKNOWN', why: `依赖来自导出目录之外：${hit}。读者在别处没有它 —— 先 npm ci，或把 PLAYWRIGHT_MODULE 指到自己的那份` };
  }
  return { verdict: 'PASS', why: `模块来自导出目录自己的 node_modules：${hit}` };
}

// 这条检查靠 `git archive` 拿历史提交，所以必须在**仓库内**跑。
// 用一个 `git archive` 导出的目录跑它，答案只能是「无法判定」——不能算绿。
// 注意用 `$ROOT/.git` 而不是 `rev-parse`：后者会一路往上找到外层仓库，
// 于是在一个 `git archive` 导出目录里也会自称「有 git」，然后拿外层的历史
// 去填内层，报出一堆看似经过验证的读数。这里只认本目录自己的仓库。
const hasGit = fs.existsSync(path.join(ROOT, '.git'));
if (!hasGit) {
  console.log(`UNKNOWN  无法判定：${ROOT} 不是 git 仓库（或没有 git）。`);
  console.log('         这条检查要用 `git archive <提交>` 取历史版本；在导出目录里跑它证明不了任何事。');
  console.log('         请在仓库里跑：npm run check:entries（它需要 .git，不适用于 git archive 导出目录）');
  console.log('TOTAL UNKNOWN：0 条得到判定 —— 这不是绿');
  process.exit(1);
}

console.log(`导出位置：${OUT}（上层无 node_modules / .git，读者在这里得不到本机的依赖）`);
fs.mkdirSync(OUT, { recursive: true });
const rows = [];
for (const it of INDEX) {
  const pin = pinnedShas(it);
  if (pin.error) { rows.push({ id: it.id, verdict: 'FAIL', rc: '-', note: pin.error }); continue; }
  if (pin.shas.length === 0) {
    rows.push({ id: it.id, verdict: 'FAIL', rc: '-', note: `该节正文没写 \`git archive <提交>\` —— 读者不知道在哪个提交上跑` });
    continue;
  }
  if (!pin.shas.includes(it.commit)) {
    rows.push({
      id: it.id, verdict: 'FAIL', rc: '-',
      note: `页面这节第一条 \`git archive\` 钉的是 ${pin.shas[0]}（全节出现的提交：${pin.all.join(',')}），入口该在 ${it.commit} 上成立 —— 页面这节指错了提交`,
    });
    continue;
  }
  const script = it.cmd.split(' ')[1];
  if (script && !pin.body.includes(script)) {
    rows.push({ id: it.id, verdict: 'FAIL', rc: '-', note: `该节正文里找不到命令 ${script}` });
    continue;
  }
  if (it.gate && !chrome) {
    rows.push({ id: it.id, verdict: 'UNKNOWN', rc: '-', note: '找不到本页写的 headless-shell：设 CHROME，或装 ~/.cache/hypermaker-chrome/' });
    continue;
  }
  if (it.gate) process.env.CHROME = chrome;
  let dir;
  try { dir = exportCommit(it.commit); }
  catch (e) { rows.push({ id: it.id, verdict: 'FAIL', rc: '-', note: String(e.message) }); continue; }
  let dep = null;
  if (it.gate) {
    dep = dependencyProvenance(dir);
    if (dep.verdict !== 'PASS') { rows.push({ id: it.id, verdict: 'UNKNOWN', rc: '-', note: dep.why }); continue; }
  }
  const r = sh(it.cmd, dir);
  const wants = Array.isArray(it.expect) ? it.expect : [it.expect];
  const verdict = wants.includes(r.rc) ? 'PASS' : isEnvFailure(r.out) ? 'UNKNOWN' : 'FAIL';
  const tail = r.out.trim().split('\n').slice(-1)[0]?.slice(0, 88) || '';
  rows.push({ id: it.id, verdict, rc: r.rc, note: tail, dep: dep?.why });
}

const w = rows.reduce((m, r) => Math.max(m, r.id.length), 0);
for (const r of rows) {
  console.log(`${r.verdict.padEnd(7)}  ${r.id.padEnd(w)}  rc=${String(r.rc).padEnd(4)}  ${r.note}`);
  if (r.dep) console.log(`${''.padEnd(9)}依赖：${r.dep}`);
}
const pass = rows.filter(r => r.verdict === 'PASS').length;
const fail = rows.filter(r => r.verdict === 'FAIL').length;
const unknown = rows.filter(r => r.verdict === 'UNKNOWN').length;
if (fail) console.log(`TOTAL FAIL：${pass}/${rows.length} 按预期；${fail} 条入口在它指的提交上跑不通`);
else if (unknown) console.log(`TOTAL UNKNOWN：${pass}/${rows.length} 按预期；${unknown} 条无法判定（缺浏览器、缺依赖，或依赖来自导出目录之外）—— 这不是绿`);
else console.log(`TOTAL PASS：${pass}/${rows.length} 条入口都在各自提交上按页面写的码退出`);

if (!keep) fs.rmSync(OUT, { recursive: true, force: true });
process.exit(fail || unknown ? 1 : 0);
