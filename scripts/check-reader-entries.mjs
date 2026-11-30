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

const ROOT = path.resolve(decodeURIComponent(new URL('..', import.meta.url).pathname));
const OUT = path.join(ROOT, '.tmp', 'reader-entries');
const keep = process.argv.includes('--keep');
const gateOut = path.join(OUT, 'reader-gate-out');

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
    id: 'RELEASE §5',
    page: REL,
    begin: '## 5. 门禁原始输出',
    end: '## 6. ',
    commit: 'c888a29',
    cmd: `node scripts/check-exit-v34.mjs ${JSON.stringify(gateOut)}`,
    expect: 0,
    gate: true,
  },
  {
    id: 'RELEASE §8.5',
    page: REL,
    begin: '## 8.5 A · 干净导出里的门禁与读者路径',
    end: '## 8.6',
    commit: 'fa35066',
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
function pinnedShas(it) {
  const p = path.join(ROOT, it.page);
  if (!fs.existsSync(p)) return { error: `页面不存在：${it.page}` };
  const text = fs.readFileSync(p, 'utf8');
  const a = text.indexOf(it.begin);
  if (a < 0) return { error: `页面里没有节标记「${it.begin}」` };
  const b = text.indexOf(it.end, a + it.begin.length);
  const body = b < 0 ? text.slice(a) : text.slice(a, b);
  const shas = [...body.matchAll(/git archive\s+([0-9a-f]{7,40})/g)].map(m => m[1]);
  return { body, shas, error: null };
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
      note: `页面钉 ${pin.shas.join(',')}，入口该在 ${it.commit} 上成立 —— 页面这节指错了提交`,
    });
    continue;
  }
  if (!pin.body.includes(path.basename(it.cmd.split(' ')[1] || ''))) {
    // 该节正文里连命令名都没出现，等于这张表在测一件页面没教的事。
    const script = it.cmd.split(' ')[1];
    if (script && !pin.body.includes(script)) {
      rows.push({ id: it.id, verdict: 'FAIL', rc: '-', note: `该节正文里找不到命令 ${script}` });
      continue;
    }
  }
  if (it.gate && !chrome) {
    rows.push({ id: it.id, verdict: 'UNKNOWN', rc: '-', note: '找不到本页写的 headless-shell：设 CHROME，或装 ~/.cache/hypermaker-chrome/' });
    continue;
  }
  if (it.gate) process.env.CHROME = chrome;
  let dir;
  try { dir = exportCommit(it.commit); }
  catch (e) { rows.push({ id: it.id, verdict: 'FAIL', rc: '-', note: String(e.message) }); continue; }
  const r = sh(it.cmd, dir);
  const verdict = r.rc === it.expect ? 'PASS' : isEnvFailure(r.out) ? 'UNKNOWN' : 'FAIL';
  const tail = r.out.trim().split('\n').slice(-1)[0]?.slice(0, 88) || '';
  rows.push({ id: it.id, verdict, rc: r.rc, note: tail });
}

const w = rows.reduce((m, r) => Math.max(m, r.id.length), 0);
for (const r of rows) console.log(`${r.verdict.padEnd(7)}  ${r.id.padEnd(w)}  rc=${String(r.rc).padEnd(4)}  ${r.note}`);
const pass = rows.filter(r => r.verdict === 'PASS').length;
const fail = rows.filter(r => r.verdict === 'FAIL').length;
const unknown = rows.filter(r => r.verdict === 'UNKNOWN').length;
if (fail) console.log(`TOTAL FAIL：${pass}/${rows.length} 按预期；${fail} 条入口在它指的提交上跑不通`);
else if (unknown) console.log(`TOTAL UNKNOWN：${pass}/${rows.length} 按预期；${unknown} 条无法判定（缺浏览器或依赖）—— 这不是绿`);
else console.log(`TOTAL PASS：${pass}/${rows.length} 条入口都在各自提交上按页面写的码退出`);

if (!keep) fs.rmSync(OUT, { recursive: true, force: true });
process.exit(fail || unknown ? 1 : 0);
