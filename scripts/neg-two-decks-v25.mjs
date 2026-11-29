// v25 负控：把 C26·两层 弄坏/掏空，verify-two-decks-v25 必须 exit 1 并点名。
//
// 每个 case 要求：exit 1（恰好 1，不是 2 = 环境）+ 输出含「判定：FAIL」+ 点名预期字符串。
// 只验「退非零」不够 —— 语法错、未捕获异常、被信号杀也都是非零，看起来都像「抓住了」。
//
// 六种坏法，各自证明一件不同的事：
//   drop      把 C26 整条删掉            → 「两层必须有一条判据」不是口号
//   always    门槛改成永真                → 恒绿判据会被抓住
//   param     改回读参数 P.y3−40 而非实体 → 读数必须来自 solids（v22 踩过的同一个坑）
//   one       只报一个人                 → 板下有两个人时只量一个等于漏掉较紧的那个
//   gate      把「够站」当成及格线        → 那会把双层判死，也会把 1050 说成不合格
//   i6        让 I6 退回无条件打印        → 监督者读到的那句假话必须回不去
//
// usage: node scripts/neg-two-decks-v25.mjs [页面=蓝图-v25.html]
// 退出码：0 = 每个 case 都被抓住；1 = 有 case 没被抓住；2 = 环境不可用
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v25.html';
const src = readFileSync(path.resolve(ROOT, PAGE), 'utf8');
const runner = path.join(ROOT, 'scripts/verify-two-decks-v25.mjs');
const tmp = mkdtempSync(path.join(tmpdir(), 'neg-decks-'));

const CASES = [
  {
    id: 'drop',
    desc: '把 C26·两层 整条判据删掉',
    want: '必须有 C26·两层',
    patch: s => s.replace(
      /    H\('C26·两层', df\.lowest>=P\.knG-0\.5,[\s\S]*?\)\);\n/,
      ''),
  },
  {
    id: 'always',
    desc: '把 C26 的门槛改成永真（恒绿判据）',
    want: 'y3=1840 应只有 C26·两层 红',
    patch: s => s.replace("    H('C26·两层', df.lowest>=P.knG-0.5,",
                          "    H('C26·两层', true,"),
  },
  {
    /* 读**上**表面而不是下表面：多算一个板厚（40 mm），是「偏乐观」的方向。
       这也是本模型里唯一能证明的「读错了面」—— 因为板下表面恒等于 y3−40，
       与「读参数」在页面层面无法区分（见 docs/plan/两层露营.md，不许把没证明的写成证明）。 */
    id: 'topface',
    desc: '把 C26 改成读板上表面而不是下表面（多算 40 mm 余量）',
    /* 先撞上状态栏那条断言（A 组比 C 组先跑）：读上表面会把板下净高报成 1090。
       值得注意的是这个错法在 y3=1840 上会给出 53.6 ≥ 50 的**假绿** ——
       所以它不是“读数差一点”，而是会把一帧过不了的几何说成能过。 */
    want: '板下净高 1050 mm',
    patch: s => s.replace('      const under=Math.min(...board.poly.map(q=>q[1]));      // 板的下表面（实体，不是参数）',
      '      const under=Math.max(...board.poly.map(q=>q[1]));      // 故意：读上表面（多算一个板厚）'),
  },
  {
    id: 'one',
    desc: '只量板下的第一个人（漏掉较紧的那个）',
    want: '板下应有两个乘客的读数',
    patch: s => s.replace(
      "    const low=d.dolls.filter(j=>!j.bunk && j.who!=='床面' && j.who!=='站立');",
      "    const low=d.dolls.filter(j=>!j.bunk && j.who==='前排');"),
  },
  {
    id: 'gate',
    desc: '把「站得起来」当成及格线（会把双层判死）',
    want: '板下净高 1050 mm',
    patch: s => s.replace("    H('C26·两层', df.lowest>=P.knG-0.5,",
                          "    H('C26·两层', df.under-P.y2>=AN.top,"),
  },
  {
    /* 上铺那条（C27）：监督者用手机试出来的缺口 —— 躺着的头穿过升顶顶棚而零红。 */
    id: 'upper-drop',
    desc: '把 C27·上铺（躺着的人头顶到升顶顶棚）整条删掉',
    want: '升顶帧必须有 C27·上铺',
    patch: s => s.replace(
      /      H\('C27·上铺', u\.clear>=P\.knG-0\.5,[\s\S]*?\)\);\n/,
      ''),
  },
  {
    id: 'upper-always',
    desc: '把 C27 的门槛改成永真',
    want: 'y3=2410/y4=2620/x30=1800 这一帧应**只有** C27 红',
    patch: s => s.replace("      H('C27·上铺', u.clear>=P.knG-0.5,", "      H('C27·上铺', true,"),
  },
  {
    id: 'i6',
    desc: '让 I6 退回无条件打印「上铺面 = 顶棚 … 净空 740」',
    want: 'I6 不许再打印',
    /* 把 I6 三个分支整个退回旧的无条件打印，**不**碰前面的 C27 ——
       早先的正则从 `const bS=` 一直吞到 else，把 C27 一起删了，
       于是它先撞在「必须有 C27」上，看起来像抓住了，其实没证明 I6 那条。 */
    patch: s => s.replace(
      /    if \(bS && bk && d\.deckFit\?\.upper\)\{[\s\S]*?不能睡）`\);/, "/PLACEHOLDER_I6/",
    ).replace('/PLACEHOLDER_I6/',
      "    I('I6', `上铺面 = 顶棚 ${R(P.y3)} → 升顶 ${R(P.y4)}，净空 ${R(P.y4-P.y3)}`);")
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
    console.error(`  ✗ ${cs.id}：${cs.desc} → code=${r.code} sig=${r.sig || '-'} FAIL=${okVerdict} 点名=${okNamed}`);
    console.error(r.out.split('\n').filter(l => /✗|判定|AssertionError|message/.test(l)).slice(0, 8).join('\n'));
  }
}

rmSync(tmp, { recursive: true, force: true });
if (bad) { console.error(`判定：FAIL（${bad}/${CASES.length} 个负控没被抓住）`); process.exit(1); }
console.log(`判定：PASS —— ${CASES.length}/${CASES.length} 个负控都被门禁抓住。`);
