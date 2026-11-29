#!/usr/bin/env node
/* neg-bed-v22.mjs 的分类器自测（不启动浏览器，所以很快）。
 *
 * 为什么需要它：监督者用独立夹具让验证进程吃到 SIGTERM，而外层照样报「exit 1，PASS」。
 * 根因是 `e.status ?? 1` —— 被信号杀死的子进程 status 是 null，于是落到 1。
 * 还有第二个更隐蔽的口子：node 的**未捕获异常也退 1**，所以「退 1」本身不足以说明判据红。
 *
 * 这里用一个假的「验证器」注入五种结局，要求分类器逐一分对：
 *   ① 判据红       → PASS
 *   ② 判据红但红在别处 → FAIL
 *   ③ 未捕获异常   → FAIL（不是判据红）
 *   ④ SIGTERM      → ENV（什么都没证明）
 *   ⑤ 环境不可用   → ENV
 *
 * usage: node scripts/neg-runner-selftest.mjs
 * 退出码：0 = 分类器分得对；1 = 分错了
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mycar-cls-'));

/* 五种结局的假验证器。③ 故意用未捕获异常，因为它的退出码与 ① 完全相同。 */
const mk = (name, body) => {
  const f = path.join(tmp, name + '.mjs');
  fs.writeFileSync(f, body);
  return f;
};
const fake = {
  'red':       mk('red',       "console.error('判定：FAIL（1 条）\\n  - C3·躺姿 红');process.exit(1);\n"),
  'wrongred':  mk('wrongred',  "console.error('判定：FAIL（1 条）\\n  - C6 红');process.exit(1);\n"),
  'throw':     mk('throw',     "throw new TypeError('x is not a function');\n"),
  'killed':    mk('killed',    "process.kill(process.pid, 'SIGTERM');\n"),
  'env':       mk('env',       "console.error('ENV_UNAVAILABLE：浏览器起不来');process.exit(2);\n"),
};

/* 与 neg-bed-v22.mjs 同一套分类规则（这份自测就是为了钉住它）。 */
function classify({ code, signal, out, want }) {
  const judged = code === 1 && /判定：FAIL/.test(out);
  const named = !want || want.test(out);
  if (signal) return 'ENV';
  if (code === 2) return 'ENV';
  return judged && named ? 'PASS' : 'FAIL';
}

const cases = [
  { f: fake.red, want: /C3·躺姿/, expect: 'PASS', why: '判据红且点名' },
  { f: fake.red, want: /C6/, expect: 'FAIL', why: '红在别处（没点名 C6）' },
  { f: fake.throw, want: /C3·躺姿/, expect: 'FAIL', why: '未捕获异常（退出码同为 1）' },
  { f: fake.killed, want: /C3·躺姿/, expect: 'ENV', why: 'SIGTERM（status=null）' },
  { f: fake.env, want: /C3·躺姿/, expect: 'ENV', why: '环境不可用' },
];

let bad = 0;
for (const c of cases) {
  let code = null, signal = null, out = '';
  try {
    out = execFileSync(process.execPath, [c.f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { code = e.status; signal = e.signal || null; out = (e.stdout || '') + (e.stderr || ''); }
  const got = classify({ code, signal, out, want: c.want });
  const ok = got === c.expect;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  期望 ${c.expect} / 实得 ${got} —— ${c.why}` +
    `（status=${code} signal=${signal}）`);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `判定：FAIL（${bad} 条分类错）` : '判定：PASS —— 五种结局都分得对。');
process.exit(bad ? 1 : 0);
