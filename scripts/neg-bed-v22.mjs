#!/usr/bin/env node
/* 大床 v22 的**可达负控**：把门禁守护的每一件事各破坏一次，要求 verify-bed-v22.mjs 退 1 并点名。
 *
 * 为什么必须随仓库交付：文档写着「四条界面可达的负控全部实测退 1」，而这四条原本只活在
 * 本机 .scratch/ 里 —— 外部读者拿不到，等于没有复跑路径。判据的可信度不在「它绿」，
 * 在「它红得出来，而且红在它声称在管的那件事上」。
 *
 * 破坏点必须落在**判据真正读取的那条链**上，且不能顺带把页面弄崩：
 * 否则「红」可能来自语法错或别的判据，证明不了这一条。
 *
 * usage: node scripts/neg-bed-v22.mjs [页面=蓝图-v22.html]
 * 退出码：0 = 四条负控都按预期退 1（脚本通过）；1 = 有负控没红/红错了（判据失效）；2 = 环境不可用
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = process.argv[2] || '蓝图-v22.html';
const src = fs.readFileSync(path.isAbsolute(PAGE) ? PAGE : path.join(ROOT, PAGE), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mycar-neg-'));

const ROOF = "const put=(a,b2)=>fullWide('顶棚', a, b2, y0, y1);";
const ROOF_ELSE = "const put=(a,b2)=>fullWide('顶棚', 0, Math.min(600, d.C.opening.x0), y0, y1);";
const CEIL_SOLID = 'const ceilUnder=over.length ? Math.min(...over.map(s=>s.box.y0)) : -Infinity;';
const CEIL_Y3 = 'const ceilUnder=P.y3;';

const cases = [
  /* 顶棚仍在 [0,L] 内、只是不在人上方。其余判据照旧绿 → 这条红只可能来自 C3·躺姿 真读了实体。 */
  { name: 'roof-elsewhere', desc: '顶棚挪到车头段（人上方没有顶棚实体）', patches: [[ROOF, ROOF_ELSE]], want: /C3·躺姿/ },
  /* 把信息项改回硬判据。它不是「恒绿」而是「永不先红」（红线总跟着 C16 一起出现），
     两种都不改变任何结论 —— 所以门禁必须专门拦它。 */
  { name: 'c24-hard', desc: '把 I13 改回硬判据 C24', patches: [["I('I13', `躺姿余量", "H('C24', true, `躺姿余量"]] },
  /* 硬判据消失：端点还会绿，但已经没有东西在测躺姿了。 */
  { name: 'no-lie', desc: '把 C3·躺姿 降为信息项', patches: [["H('C3·躺姿', bf.roofUnder", "I('C3·躺姿', "]] },
  /* 「读数其实来自参数、不来自实体」必须**两个改动一起做**：顶棚在位时 P.y3 与实体下表面恰好相等。
     若判据真读实体，这样改就必须红；若它读 P.y3，就会假绿。 */
  { name: 'lie-uses-y3', desc: '把头顶余量算回 P.y3 + 顶棚挪走（第二份数学）',
    patches: [[ROOF, ROOF_ELSE], [CEIL_SOLID, CEIL_Y3]], want: /C3·躺姿/ },
  /* 第 5 条。端点资格比判据活得久（独立复核 #4068 的阻塞项）：把 hasBed 改回 bedM()，
     「大床 + 升顶」就又会顶着端点名、而躺姿判据已经不在了。 */
  { name: 'endpoint-scope', desc: '把端点资格改回 bedM()（不看这一帧有没有床）',
    patches: [['const hasBed = bedM() && !!d.bedFit;', 'const hasBed = bedM();']],
    want: /端点名也不许在/ },
];

const results = [];
for (const c of cases) {
  let html = src, skipped = null;
  for (const [from, to] of c.patches) {
    const n = html.split(from).length - 1;
    if (n !== 1) { skipped = `锚点出现 ${n} 次（页面改了，本脚本需同步）`; break; }
    html = html.replace(from, to);
  }
  if (skipped) { results.push({ ...c, code: null, why: skipped }); continue; }
  const file = path.join(tmp, c.name + '.html');
  fs.writeFileSync(file, html);
  /* 每个 case 一个独立子进程（因此也是独立 browser），ENV 再给一次全新机会。
     复核实测：四个 case 共用一个 browser 时，一崩就后面全变 ENV，
     "四条一次跑全绿"在这台宿主上不可复现。隔离 + 重试不掩盖真失败：
     重试只在**环境**结局上发生，判据红/异常退出不会重试。 */
  let code = null, signal = null, out = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    code = null; signal = null; out = '';
  try {
    out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/verify-bed-v22.mjs'), file],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env }, timeout: 300000 });
  } catch (e) {
    /* 三种完全不同的失败从同一个 catch 里出来，必须分开：
         · e.status = 1      → 子进程自己退的 1（**可能是判据红，也可能是未捕获异常**）
         · e.signal 非空     → 被执行环境杀掉（SIGTERM/SIGKILL），**什么都没证明**
         · e.status = 2      → 环境不可用
       早先这里写的是 `code = e.status ?? 1`，于是被 SIGTERM 的子进程（status=null）
       落到 1、被记成 PASS —— 监督者用独立夹具让验证进程吃 SIGTERM，四条里两条照样报 PASS。
       那是把「没跑完」当成「判据红」，和把宿主抖动记成判据失败是同一类假信号。 */
    code = e.status; signal = e.signal || null; out = (e.stdout || '') + (e.stderr || '');
    if (e.code === 'ETIMEDOUT') { code = null; signal = 'TIMEOUT'; }
  }
    if (!(signal || code === 2)) break;   // 只有环境结局才重试
  }
  results.push({ ...c, code, signal, out: String(out).trim() });
}

/* 判据：每一条都必须**被判据自身的结论**退 1。四类结果要分开，不能混：
     · PASS   子进程退 1，输出里确有「判定：FAIL」，且（给了 want 时）点名了那条判据
     · WRONG  子进程退 1，但没有「判定：FAIL」—— 那是未捕获异常/语法错，不是判据红
     · WRONG  子进程退了别的码 —— 判据没按约定退 1
     · ENV    退 2 或被执行环境杀掉 —— 没测到，重跑，不是结论
   为什么非要匹配「判定：FAIL」：node 的未捕获异常也退 1。只看退出码，一个
   `TypeError: x is not a function` 会被当成「判据成功报红」。 */
const VERDICT_FAIL = /判定：FAIL/;
let bad = 0, env = 0;
for (const r of results) {
  const killed = !!r.signal;
  const judged = r.code === 1 && VERDICT_FAIL.test(r.out);
  const named = !r.want || r.want.test(r.out);
  let tag, verdict;
  if (r.why) { tag = 'SKIP'; }
  else if (killed) { tag = 'ENV'; env++; verdict = `被执行环境中断（${r.signal}），这条什么都没证明`; }
  else if (r.code === 2) { tag = 'ENV'; env++; verdict = '浏览器不可用'; }
  else if (judged && named) { tag = 'PASS'; verdict = '退 1，且点名了它该红的那条判据'; }
  else { tag = 'FAIL'; bad++; verdict = judged
    ? `退 1，但没点名 ${r.want} —— 红在别处`
    : r.code === 1 ? '退 1 但输出里没有「判定：FAIL」—— 这是异常退出，不是判据红'
    : `退了 ${r.code}，没按约定退 1`; }
  console.log(`${tag.padEnd(5)} ${r.name}（${r.desc}）→ ${verdict}`);
  if (tag !== 'PASS' && r.out) console.log('  ' + r.out.split('\n').slice(0, 4).join('\n  '));
}
fs.rmSync(tmp, { recursive: true, force: true });
if (env) console.log(`判定：ENV_UNAVAILABLE（${env} 条没测到）—— 不是判据结论，重跑。`);
else console.log(bad ? `判定：FAIL（${bad} 条负控没红或红错了）` :
  `判定：PASS —— ${cases.length} 条负控都退 1，且各在它该红的那条断言上被点名。`);
process.exit(env ? 2 : bad ? 1 : 0);
