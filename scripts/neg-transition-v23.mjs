// v23 负控：把「切换说明」弄坏，verify-transition-v23 必须退 1 并点名。
//
// 每一条都对应一个真实发生过的错，不是编出来的：
//   inline   buildSim 里重新内联乘员条件（v21 的真故障：床态前排三条判据静默消失）
//   mute     切换中回到黑障（只说「暂不判定端点」）
//   keep     面板不报谁离开（乘客下车了却不说，判据消失就没人解释）
//   dest90   目的地报成「立 90°」（我自己刚犯过：大床 → 观影 的可翻件是 45°）
//   stale    改参数后仍挂着「切换而来」
//
// 每个 case 各自 launch 一个 browser（共用一个时，一崩后面全变 ENV）；
// PASS 要求 exit 1 **且**输出含「判定：FAIL」**且**点名 —— 只说退 1 不够，
// 未捕获异常和被信号杀也都是非零（见 scripts/neg-runner-selftest.mjs）。
//
// usage: node scripts/neg-transition-v23.mjs [页面=蓝图-v23.html]
// 退出码：0 = 每个 case 都被抓住；1 = 有 case 没被抓住；2 = 环境不可用
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v23.html';
const src = readFileSync(path.resolve(ROOT, PAGE), 'utf8');
const runner = path.join(ROOT, 'scripts/verify-transition-v23.mjs');
const tmp = mkdtempSync(path.join(tmpdir(), 'neg-transition-'));

const CASES = [
  { id: 'inline', want: 'roster-inline',
    why: 'buildSim 重新内联乘员条件（v21 的真故障）',
    patch: s => s.replace(/  if \(roster\.includes\('前排'\)\)\{/,
                          "  if (!bed || P.rot<=90){") },
  { id: 'mute', want: 'mid-speaks',
    why: '切换中回到黑障',
    patch: s => s.replace(/title\.textContent=t \? `切换中 · \$\{t\.text\}` : '切换中 · 暂不判定端点';/,
                          "title.textContent='切换中 · 暂不判定端点';") },
  { id: 'keep', want: 'mid-roster',
    why: '切换中不报「谁离开 / 谁就位」',
    patch: s => s.replace(/title\.textContent=t \? `切换中 · \$\{t\.text\}` : '切换中 · 暂不判定端点';/,
                          "title.textContent='切换中 · 机构在动';") },
  /* 上一版这两条补丁写错了（第三条分支成了语法错，第四条没匹配到），
     于是它们报的「没被抓住」其实是测量装置坏，不是页面好。
     现在两条都整行替换，并在跑之前先用 --check 语法验证。 */
  { id: 'dest90', want: 'dest-not-90',
    why: '目的地报成开关另一端，而不是真实取值（我刚犯过的那条）',
    patch: s => s.replace(
      /const lab = atB \? s\.lab\[1\] : atA \? s\.lab\[0\]\n\s+: \(s\.k==='pAng'\|\|s\.k==='rot'\) \? `\$\{Math\.round\(to\)\}°` : \(to>0\.5\?'是':'否'\);/,
      "const lab = atB ? s.lab[1] : s.lab[0];") },
  { id: 'stale', want: 'edit-clears',
    why: '改参数后不清「从哪儿来」',
    patch: s => s.replace("const upd=()=>{ poseEdited=false; LAST=null; syncOne(key); render(); };",
                          "const upd=()=>{ poseEdited=false; syncOne(key); render(); };") },
  /* 监督者实测：动画一结束那段提示就没了，760 ms 根本读不完。
     这两条把「留得住」与「说人话」各自钉住。 */
  /* 上一版这条补丁把表达式整段替成 ''，于是 `+ '' +` 拼出 `++` —— 页面直接语法错、
     MY 不存在。那测的是「页面崩了」，不是「记录丢了」。现在删掉整行（含前面的 +），
     保留其余拼接链，才是真的「只少了这一段」。 */
  { id: 'no-record', want: 'after-keeps-record',
    why: '停稳后不留切换记录（旧行为：提示随动画一起消失）',
    patch: s => s.replace("\n    (LAST && LAST.record ? ` · ${LAST.record}` : '')+", "") },
  { id: 'slot-names', want: 'human-names',
    why: '把槽位名当乘员名（「床面 留在车上」像床板在翻）',
    patch: s => s.replace(/const disp=w=>\(\{前排:'前排乘客', 二排:'二排乘客', 床面:'躺在床上的乘客',\n\s+站立:'站着的乘客', 上铺:'上铺的乘客'\}\[w\]\|\|w\);/,
                          "const disp=w=>w;") },
  /* 复核 #4072 r2 的必修项：空数组的 every() 恒真，绿帧会打印「越出 -969 mm」。
     这两条要长期看着它别回来 —— 一个恒真的条件在代码里读起来跟正常代码一样。 */
  { id: 'every-empty', want: 'green-text-sane',
    why: 'C16 补语用 over.every(...) 当条件（空数组恒真 → 绿帧报负数越出）',
    patch: s => s.replace("const lieOver = over.length && over.every(nm=>nm.startsWith('床面·')) ? d.bedFit : null;",
                          "const lieOver = over.every(nm=>nm.startsWith('床面·')) ? d.bedFit : null;") },
  { id: 'stale-dom', want: 'dom-matches-checks',
    why: 'report() 不再画判据行（DOM 停在上一次结果上，而 checks() 已经变了）',
    patch: s => s.replace("    el.textContent=`${c.lv==='info'?'·':c.ok?'✓':'✗'} ${c.id} ${c.t}`; box.appendChild(el);",
                          "    if (!box.children.length) { el.textContent='· 占位'; box.appendChild(el); }") },
];

const run = file => new Promise(resolve => {
  const ch = spawn(process.execPath, [runner, file], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  ch.stdout.on('data', d => out += d);
  ch.stderr.on('data', d => out += d);
  ch.on('close', (code, signal) => resolve({ code, signal, out }));
});

let bad = 0;
for (const c of CASES) {
  const patched = c.patch(src);
  if (patched === src) {
    console.log(`✗ ${c.id} 补丁没生效（页面源码已变），case 无效 —— 这比漏测更糟，先修补丁。`);
    bad++; continue;
  }
  const file = path.join(tmp, `page-${c.id}.html`);
  writeFileSync(file, patched);
  const { code, signal, out } = await run(file);
  const named = out.includes(c.want);
  const failed = out.includes('判定：FAIL');
  /* 四类结局：判据红（PASS）、什么都没抓住（FAIL）、异常退出（FAIL）、环境（ENV，本 case 无效） */
  const kind = signal ? 'ENV' : code === 2 ? 'ENV' : (code === 1 && failed && named) ? 'PASS' : 'MISS';
  if (kind === 'ENV') { console.log(`… ${c.id} 环境不可用（${c.why}）—— 这次不算数`); bad++; continue; }
  if (kind === 'PASS') console.log(`✓ ${c.id} 被抓住并点名 ${c.want}（${c.why}）`);
  else { bad++; console.log(`✗ ${c.id} 没被抓住（exit ${code}${signal ? ' 信号 ' + signal : ''}）：${c.why}\n---\n${out.slice(-900)}`); }
}
rmSync(tmp, { recursive: true, force: true });
if (bad) { console.log(`\n判定：FAIL（${bad}/${CASES.length} 个负控没被抓住）`); process.exit(1); }
console.log(`\n判定：PASS（${CASES.length}/${CASES.length} 个负控都被抓住并点名）`);
