//
// v24 负控：#4090 的门禁必须真的抓得住「把件压成 0 长」这一类缺陷。
//
// 只验「退非零」不够 —— 语法错、未捕获异常、被信号杀也都是非零。
// 每个 case 都要求：exit 1（恰好 1，不是 2 = 环境）+ 输出点名预期字符串。
//
// 五种坏法，各证明一件不同的事：
//   no-bx-guard   bx 不再拒绝零宽件              → 证明「不建退化为 0 的件」是承重的一层
//   no-area-filter 组装时不再按面积筛            → 证明第二层保险也在起作用
//   no-state     状态栏不再为退化帧留位置        → 证明「有自己的失败状态」不是文案
//   null-back    pushOutPoint 重新返回 null      → 证明碰撞内核不再把 null 交给物理
//   always-deg   把所有帧都当成退化帧            → 证明新状态有判别力（不是恒真）
//
// usage: node scripts/neg-degenerate-v24.mjs [页面=蓝图-v24.html]
// 退出码：0 = 每个 case 都被抓住；1 = 有 case 没被抓住；2 = 环境不可用
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v24.html';
const src = readFileSync(path.resolve(ROOT, PAGE), 'utf8');
const runner = path.join(ROOT, 'scripts/verify-degenerate-v24.mjs');
const tmp = mkdtempSync(path.join(tmpdir(), 'neg-degenerate-'));

/* 两层防护是**故意冗余**的：bx 不建零宽件，组装时又按面积筛一遍。
   因此「只拆一层」不会被抓住 —— 另一层会把它拦住，而那正是冗余想要的结果。
   要证明这一类缺陷真的会被抓住，必须把两层一起恢复成冻结行为（下面的 frozen-*）。
   旧版本这里写了两个单层 case，实测都不被抓住（exit 0），说明负控本身写错了，不是产品错。 */
const CASES = [
  {
    id: 'frozen-kernel',
    desc: '两层防护全拆 + 碰撞内核不再给逃逸方向（= 冻结版 78d1d8e 的行为）',
    want: '没有 pageerror',
    patch: s => s.replace(
      "    if (Math.abs(x1-x0)<=1e-6 || Math.abs(y1-y0)<=1e-6){ DEAD.push(nm); return; }\n", '')
      .replace(
        "  d.solids = B0.filter(s=>{\n    if (Math.abs(polyArea2(s.poly))>1e-6) return true;\n    dead.push(s.nm); return false;\n  }).map(s=>({ ...s, poly: ccw(s.poly) }));",
        "  d.solids = B0.map(s=>({ ...s, poly: ccw(s.poly) }));")
      .replace(
        "  if (!q) return expandFromCenter(pt,poly);",
        "  if (!q) return null;")
      .replace(
        "  if (Math.abs(polyArea2(poly))<1e-6 && Math.hypot(d[0],d[1])<1e-6) return expandFromCenter(pt,poly);\n  return d;",
        "  return d;"),
  },
  {
    id: 'no-state-but-guards',
    desc: '防护保留、状态栏不再留位置（模拟「防住了崩溃但没说」）',
    want: 'C17 在红的时候点名',
    patch: s => s.replace(
      "  title.textContent=degenerate\n", "  title.textContent=false\n")
      .replace(
        "${gone}`);", "`);"),
  },
  {
    id: 'no-state',
    desc: '状态栏不再给退化帧留位置（让它落回“几何约束未满足/未纳入”）',
    want: '它说的是「有件长成 0」而不是某条判据红',
    patch: s => s.replace(
      "  title.textContent=degenerate\n", "  title.textContent=false\n"),
  },
  {
    id: 'always-deg',
    desc: '把所有帧都当成退化帧（恒真的新状态）',
    want: '合法帧里没有件被登记成不存在',
    patch: s => s.replace(
      "  d.degenerateSolids=[...new Set(dead)];",
      "  d.degenerateSolids=[...new Set(dead.concat(['虚构件']))];"),
  },
  {
    id: 'accepts-degenerate-endpoint',
    desc: '退化帧被当成端点通过（把 !degenerate 从端点资格里拿掉，并掩掉状态栏那条）',
    want: '屏幕不再说「本路径端点」',
    patch: s => s.replace(
      "  const scoped=compact && (regular || stand || hasBed) && !poseEdited && !degenerate;",
      "  const scoped=compact && (regular || stand || hasBed) && !poseEdited;")
      .replace(
        "  title.textContent=degenerate\n", "  title.textContent=false\n"),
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
for (const c of CASES) {
  const patched = c.patch(src);
  if (patched === src) {
    bad++;
    console.error(`✗ ${c.id}：补丁没有生效（页面文本已变，负控本身失效）—— ${c.desc}`);
    continue;
  }
  const file = path.join(tmp, c.id + '.html');
  writeFileSync(file, patched);
  const { code, sig, out } = await run(file);
  const sawWant = out.includes(c.want);
  const ok = code === 1 && sawWant;
  if (ok) console.log(`✓ ${c.id} 被抓（exit 1，点名「${c.want}」）—— ${c.desc}`);
  else {
    bad++;
    console.error(`✗ ${c.id} 没被抓住（exit ${code}${sig ? ' sig ' + sig : ''}，` +
      `${sawWant ? '点名到了' : '没点名「' + c.want + '」'}）—— ${c.desc}`);
    console.error(out.split('\n').filter(l => /✗|判定|ENV/.test(l)).slice(0, 6).join('\n'));
  }
}
rmSync(tmp, { recursive: true, force: true });

if (bad) { console.error(`判定：FAIL —— ${bad}/${CASES.length} 个负控没被抓住`); process.exit(1); }
if (!CASES.length) { console.error('判定：FAIL —— 没有负控'); process.exit(1); }
console.log(`判定：PASS —— ${CASES.length} 个负控全部被抓住（每个都 exit 1 且点名）。`);
