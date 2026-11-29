// v24 负控：把 C25·转身 弄坏/掏空，verify-swivel-v24 必须 exit 1 并点名。
//
// 只验「退非零」不够 —— 语法错、未捕获异常、被信号杀也都是非零。
// 所以每个 case 都要求：exit 1（恰好 1，不是 2 = 环境）+ 输出含「判定：FAIL」+ 输出点名预期字符串。
//
// 三种坏法，各自证明一件不同的事：
//   drop      把 C25 整条删掉         → 证明「端点必须有一条读转身的判据」不是口号
//   always    把 C25 的门槛改成永真    → 证明「恒绿判据」会被抓住
//   static    让 C25 去读静态净距     → 证明它量的必须是途中，不是停着的那一刻
//   one-side  退回「只量一侧」        → 证明双向不是可有可无的细节（复核 2026-11-29）
//
// usage: node scripts/neg-swivel-v24.mjs [页面=蓝图-v24.html]
// 退出码：0 = 每个 case 都被抓住；1 = 有 case 没被抓住；2 = 环境不可用
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v24.html';
const src = readFileSync(path.resolve(ROOT, PAGE), 'utf8');
const runner = path.join(ROOT, 'scripts/verify-swivel-v24.mjs');
const tmp = mkdtempSync(path.join(tmpdir(), 'neg-swivel-'));

const CASES = [
  {
    id: 'drop',
    desc: '把 C25·转身 整条判据删掉（端点少一条必查项）',
    want: 'C25·转身 是硬判据',
    patch: s => s.replace(
      /      H\('C25·转身', sw\.ok,[\s\S]*?\)\);\n/,
      ''),
  },
  {
    id: 'always',
    desc: '把 C25 的门槛改成永真（恒绿判据）',
    want: 'C25 红',
    patch: s => s.replace(
      "      H('C25·转身', sw.ok,",
      "      H('C25·转身', true,"),
  },
  {
    id: 'one-side',
    desc: '退回「只量一侧」（复核指出的那个缺陷：把一侧过不去说成转身过不去）',
    want: '同时报了朝内与朝外两侧',
    patch: s => s.replace(
      '  const plus=sweep(+1), minus=sweep(-1);',
      '  const plus=sweep(+1), minus=sweep(+1);   // 故意：两侧都算同一侧'),
  },
  {
    id: 'static',
    desc: '让 C25 去读静态净距而不是途中最小（丢掉转身本身）',
    want: 'C25 红',
    /* 把两侧读数都换成「不转时」的静态值 —— 旋转就完全不影响判据了。
       x13=380 那一帧静态 321 mm 是绿的，所以只要判据变成读静态值，
       「C25 红」这条就会失败，负控被抓住。 */
    /* 只把两侧的**数值**换成静态净距，pair/deg 保持原结构：
       负控要的是「判据读错东西」，不是「把页面弄崩」。弄崩会退 2，
       看起来像环境不可用，反而证明不了判据失效。 */
    patch: s => s.replace(
      '  return { min:inward.gap, pair:inward.pair, deg:inward.deg,',
      '  return { min:still.gap, pair:inward.pair, deg:inward.deg,')
      .replace(
        '    inner:inward.gap, innerPair:inward.pair, innerDeg:inward.deg, innerSide:inwardSide,',
        '    inner:still.gap, innerPair:inward.pair, innerDeg:inward.deg, innerSide:inwardSide,')
      .replace(
        '    outer:outward.gap, outerPair:outward.pair, outerDeg:outward.deg,',
        '    outer:still.gap, outerPair:outward.pair, outerDeg:outward.deg,')
  },
];

const run = file => new Promise(res => {
  const c = spawn(process.execPath, [runner, file], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  c.stdout.on('data', d => out += d);
  c.stderr.on('data', d => out += d);
  c.on('close', (code, sig) => res({ code, sig, out }));
});

let bad = 0;
for (const cs of CASES) {
  const patched = cs.patch(src);
  if (patched === src) {
    // 「补丁没打上」必须当成失败，不能当成「页面本来就坏」。
    console.error(`  ✗ ${cs.id}：补丁没匹配到任何东西 —— 这个负控实际上没跑`);
    bad++; continue;
  }
  const f = path.join(tmp, cs.id + '.html');
  writeFileSync(f, patched);
  const r = await run(f);
  const okCode = r.code === 1 && !r.sig;
  const okVerdict = /判定：FAIL/.test(r.out);
  const okNamed = r.out.includes(cs.want);
  if (okCode && okVerdict && okNamed) {
    console.log(`  ✓ ${cs.id}：${cs.desc} → exit 1 且点名「${cs.want}」`);
  } else {
    bad++;
    console.error(`  ✗ ${cs.id}：${cs.desc} → code=${r.code} sig=${r.sig || '-'} ` +
      `FAIL=${okVerdict} 点名=${okNamed}`);
    console.error(r.out.split('\n').filter(l => /✗|判定/.test(l)).slice(0, 6).join('\n'));
  }
}

rmSync(tmp, { recursive: true, force: true });
if (bad) { console.error(`判定：FAIL（${bad}/${CASES.length} 个负控没被抓住）`); process.exit(1); }
console.log(`判定：PASS —— ${CASES.length}/${CASES.length} 个负控都被门禁抓住。`);
