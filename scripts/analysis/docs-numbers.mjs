#!/usr/bin/env node
/* 文档里的数必须等于脚本跑出来的数 —— 把「文档与读数不一致」变成门禁。

   这一轮被抓到三次同类失败：
     · 读数说 325、画面里腿穿在一起（v20）；
     · 图注写死 434、门槛改了仍印 434；
     · 正文开头说 434、改一行到 430，检查仍 PASS —— 因为另一处还留着 434。
   三次都是「同一个人写了两份真值」。所以这段检查不是「文档里出现过这个数」，
   而是「**这一段**必须逐字等于生成出来的那一段」。

   做法：文档用 <!-- GATE:名字 --> … <!-- /GATE:名字 --> 圈住结论段，
   门禁把圈内文字与期望串**逐字**比对。改任何一个字都会红，且报出第一处差异。
   不做全文数字解析 —— 那会把「旧值错在哪」的叙述也当成断言，反而逼人删掉教训。

用法：node scripts/analysis/docs-numbers.mjs
退出码：0 = 所有圈定段落与输出一致；1 = 不一致；2 = 取不到输出 / 找不到圈。
*/
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root = path.resolve(import.meta.dirname, '../..');

let out;
try {
  out = JSON.parse(execFileSync(process.execPath,
    [path.join(root, 'scripts/analysis/swivel.mjs'), '--json'],
    { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }));
} catch (e) {
  console.error('ENV_UNAVAILABLE：跑不出 swivel.mjs --json。');
  console.error(String(e.stderr || e.message).slice(0, 600));
  process.exit(2);
}

const N = v => String(Math.round(v * 100) / 100);
const sep = 2 * out.faceL;
const K = out.knG;
const firstPass = out.need.sep, lastFail = out.need.prevFailing.sep;
const perSeat = out.need.perSeatInward, total = out.need.totalInward;
const slip = out.slip.maxSlipEach.lastPass.slip, slipGap = out.slip.maxSlipEach.lastPass.gap;
const slipFail = out.slip.maxSlipEach.firstFail;
const lift = out.levers.liftFeet.sep;
const minGap = N(out.atDesign.gap), slack = N(out.atDesign.gap - K);

/* 期望段落：由运行结果**拼出来**，文档必须逐字等于它。 */
/* v22（D70）大床读数：先把证据读进来，GATE:status-bed 这一块要由它**拼出来**，
   不是手写（手写就又成了第二份真值）。 */
let BED;
try { BED = JSON.parse(readFileSync(path.join(root, 'evidence/2026-11-29-4460/v22/pose.json'), 'utf8')); }
catch (e) { console.error('ENV_UNAVAILABLE：读不到 v22 的 pose.json。'); process.exit(2); }
const bedBig = BED.states['大床'], bedMov = BED.states['大床观影'];
const bedRow = (nm, st, bf) => {
  const pct = Math.round(bf.used / st.bedLen * 100);
  return `| ${nm} | ${Math.round(st.bedLen)} | **${Math.round(bf.env.span)} mm** | ` +
    `**${Math.round(bf.used)} mm**（${pct}%） | **${Math.round(bf.headroom)} mm** | ` +
    `${bf.jam.what}（余 ${Math.round(bf.jam.slack)}） |`;
};
const BED_BLOCK = bedRow('大床（可翻件放平）', bedBig, bedBig.bedFit) + '\n' +
                  bedRow('大床观影（45°）', bedMov, bedMov.bedFit);

const blocks = [
  ['docs/plan/转身运动空间.md', 'plan-boundary',
    `边界必须说清口径：1 mm 间隔网格上，**${lastFail} mm 是最后一个过不去的点，${firstPass} mm 是首个过线点** —— ` +
    `真实边界落在这两格之间，不是一个精确值。相对现布置 ${sep}，两侧合计只容许收窄 **${total} mm**；` +
    `对称布置时**每席向内 ${perSeat} mm**。`],
  ['docs/project-status.md', 'status-boundary',
    `| 干净转身的边界 | **${lastFail} mm 过不去、${firstPass} mm 首个过线**（1 mm 间隔网格）；` +
    `对称时每席只容许向内 **${perSeat} mm**，两侧合计 ${total} mm |`],
  ['docs/project-status.md', 'status-bed', BED_BLOCK],
  ['docs/project-status.md', 'status-bottomline',
    `**最具体的一条结论**：布置 ${sep} 本身是对的；冲突在 \`LANE_SLIP = ±80\` 这个自由度上 —— ` +
    `人可以在座垫上随便挪，但转身只容得下**每人** ${slip} mm。`],
];

const problems = [];
const note = (file, msg) => problems.push(`${path.relative(root, file)}：${msg}`);

function grabBlock(file, name) {
  const src = readFileSync(file, 'utf8');
  const open = `<!-- GATE:${name} -->`, close = `<!-- /GATE:${name} -->`;
  const i = src.indexOf(open), j = src.indexOf(close);
  if (i < 0 || j < 0 || j < i) return null;
  return { body: src.slice(i + open.length, j).replace(/^\n/, '').replace(/\n$/, ''), src, i, j };
}

for (const [rel, name, want] of blocks) {
  const file = path.join(root, rel);
  if (!existsSync(file)) { problems.push(`缺文件：${rel}`); continue; }
  const got = grabBlock(file, name);
  if (!got) { note(file, `找不到圈定段 GATE:${name}（结论必须被圈住才查得到）`); continue; }
  if (got.body !== want) {
    /* 报第一处差异，而不是只说「不等」——否则下一个人得自己逐字比对。 */
    let k = 0;
    while (k < got.body.length && k < want.length && got.body[k] === want[k]) k++;
    const ctx = (s, at) => JSON.stringify(s.slice(Math.max(0, at - 24), at + 30));
    note(file, `圈定段「${name}」与生成结果不一致（第 ${k + 1} 字）\n` +
      `      文档：${ctx(got.body, k)}\n      应为：${ctx(want, k)}`);
  }
}

/* 读数一致性：同一句话里的关键数字必须等于脚本/证据跑出来的数。
   为什么另加这一条：圈定段只覆盖 3 处，`.review-final` 把 README 里的 325 改成 999，
   docs-numbers 仍 exit 0 —— 「没被圈住就等于没有门禁」。这里不逐字比整段（那会把
   叙述性文字也钉死），只把**附在读数标签后面**的那个数抠出来比对，改成 999 就会红。 */
let POSE;
try { POSE = JSON.parse(readFileSync(path.join(root, 'evidence/2026-11-29-4460/v21/pose.json'), 'utf8')); }
catch (e) { console.error('ENV_UNAVAILABLE：读不到 pose.json。'); process.exit(2); }
const people = POSE.states['对坐'].people;
const READOUT = [
  // [文件, 标签正则（第 1 组是数字）, 期望值, 人话]
  ['README.zh-CN.md', /三维净距（(\d+(?:\.\d+)?) mm/, Math.round(people.gap), '对坐三维净距'],
  ['README.md', /reads the settled 3-D gap \((\d+(?:\.\d+)?) mm\)/, Math.round(people.gap), '对坐三维净距'],
  ['docs/project-status.md', /对坐（各自让开） \| −225 \/ \+225 \| \*\*(\d+(?:\.\d+)?) mm\*\*/, Math.round(people.gap), '对坐三维净距'],
];
for (const [rel, re, want, what] of READOUT) {
  const file = path.join(root, rel);
  if (!existsSync(file)) continue;
  const m = readFileSync(file, 'utf8').match(re);
  if (!m) { note(file, `找不到读数字串「${what}」—— 标签被改写则这条检查形同不存在，先修标签`); continue; }
  if (Number(m[1]) !== want) note(file, `${what}写的是 ${m[1]}，实际跑出来是 ${want}`);
}

/* v22（D70）大床读数：与上面同一套做法 —— 文档里写下的数必须等于证据里跑出来的数。
   为什么大床也要这一条：它这一轮才第一次有判据，正是最容易「文档说 860、页面量的是别的」的时候。 */
{
  const big = bedBig, mov = bedMov;
  const BED_READOUT = [
    ['docs/project-status.md', /大床头顶到顶棚 \*\*(\d+(?:\.\d+)?) mm\*\*/, Math.round(big.bedFit.headroom), '大床头顶余量'],
    ['docs/project-status.md', /观影态头顶到顶棚 \*\*(\d+(?:\.\d+)?) mm\*\*/, Math.round(mov.bedFit.headroom), '观影态头顶余量'],
    ['docs/project-status.md', /躺姿身体包络 \*\*(\d+(?:\.\d+)?) mm\*\*/, Math.round(big.bedFit.env.span), '躺姿包络'],
    ['docs/project-status.md', /床面用掉 \*\*(\d+(?:\.\d+)?) mm\*\*/, Math.round(big.bedFit.used), '床位占用'],
    ['README.zh-CN.md', /头顶余量 (\d+(?:\.\d+)?) mm/, Math.round(big.bedFit.headroom), '大床头顶余量'],
    ['README.md', /headroom (\d+(?:\.\d+)?) mm/, Math.round(big.bedFit.headroom), '大床头顶余量'],
  ];
  for (const [rel, re, want, what] of BED_READOUT) {
    const file = path.join(root, rel);
    if (!existsSync(file)) continue;
    const m = readFileSync(file, 'utf8').match(re);
    if (!m) { note(file, `找不到读数字串「${what}」—— 标签被改写则这条检查形同不存在，先修标签`); continue; }
    if (Number(m[1]) !== want) note(file, `${what}写的是 ${m[1]}，证据里是 ${want}`);
  }
  /* 图注/正文里若写死这两个关键量，必须与证据一致；写成别的数说明图成了第二份真值。 */
  if (mov.bedFit.headroom >= big.bedFit.headroom) {
    note(path.join(root, 'evidence/2026-11-29-4460/v22/pose.json'),
      `观影态头顶余量 ${Math.round(mov.bedFit.headroom)} 不小于平躺 ${Math.round(big.bedFit.headroom)} —— ` +
      `按设计抬起可翻件应该更紧，怀疑躺姿种子或顶棚实体没生效`);
  }
}

/* 引用的文件指纹：`xxxxxxxx…xxxxxx` 形式的短 SHA 必须真的是**那个文件**当前的前 8 / 后 6。
   为什么要有这一条：上一轮 `docs/project-status.md` 把 pose.json 标成 `bc167036…`（那是修前
   的页面字节），紧接着上一段又写「已从修正后的入口重新导出」—— 自相矛盾而门禁一声不响。
   短 SHA 是给人对账用的，写错了比不写更坏：它看起来像验证过。
   只看「文件链接 + 短 SHA」邻近的写法，不全文捞 16 进制串（哈希里的十进制数会被误伤）。
   两种写法都要认：``[`pose.json`](…)`` 与裸的 `[pose.json](…)`。
   第一版只认前者，于是 `docs/project-status.md:93`（裸链接、而且写的就是上一轮那个错 SHA）
   根本没被扫到 —— 负控 NC2 揭的正是这个漏。要读中间的说明文字，因为有的行写的是
   「证据 pose.json（页面 SHA `…`）」，那个 SHA 属于**页面**而不是那个文件。 */
const SHA_RE = /\[`?([^`\]]+)`?\]\(([^)]+)\)([^\n]{0,140}?)`([0-9a-f]{8})…([0-9a-f]{4,8})`/g;
let shaChecked = 0;
for (const rel of ['docs/plan/转身运动空间.md', 'docs/project-status.md']) {
  const file = path.join(root, rel);
  if (!existsSync(file)) continue;
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(SHA_RE)) {
    /* 「页面 SHA」说的是页面字节，不是旁边那个证据文件自己的哈希。
       注意页面在**仓库根**，不在 docs/ 下 —— 按文档目录解析会得到 docs/蓝图-v21.html，
       不存在，于是整条被 `existsSync` 默默跳过。第一版就是这么漏的（NC2 实测 exit 0）。 */
    const near = m[3];
    const isPage = /页面|蓝图-v2\d/.test(near);
    const target = isPage ? path.join(root, '蓝图-v21.html')
                          : path.resolve(path.dirname(file), m[2].split('#')[0]);
    const label = isPage ? '蓝图-v21.html' : m[1];
    if (!existsSync(target)) continue;          // 链接本身由 check-doc-links 管
    const h = createHash('sha256').update(readFileSync(target)).digest('hex');
    const [pre, post, wantPre, wantPost] = [h.slice(0, 8), h.slice(-6), m[4], m[5]];
    shaChecked++;
    if (pre !== wantPre || !post.endsWith(wantPost) || wantPost.length < 4) {
      note(file, `${m[1]}${isPage ? '（页面 SHA）' : ''} 的短 SHA 写的是 \`${wantPre}…${wantPost}\`，` +
        `${path.relative(root, target)} 实际是 \`${pre}…${post}\``);
    }
  }
}

/* 一条只匹配 0 次的检查也是绿的。上面那两个文件里现在有 6 处短 SHA，若某天它们都被
   改成了别的写法（例如把链接写成裸文本），这条检查就会静默变成空转。所以钉一个下限。 */
if (shaChecked < 5) note(path.join(root, 'scripts/analysis/docs-numbers.mjs'),
  `只匹配到 ${shaChecked} 处「链接 + 短 SHA」写法（应 ≥5）。要么文档改写了写法，要么这条检查变空转了 ——\n` +
  '      两种都请先处理，否则「文档引用的文件指纹对不对」这件事又没人看。');

/* 反向：这些**旧值**不许留在断言位置（只允许出现在「旧值错在哪」的叙述里）。 */
const banned = [
  ['docs/project-status.md', /干净转身所需间隔[^|\n]*\*\*420 mm\*\*/],
  ['docs/project-status.md', /需求降到 \*\*270 mm\*\*/],
  ['docs/plan/转身运动空间.md', /需求 420 ≈ 现布置 450/],
  /* 432 是 2 mm 间隔网格上的读数。改用真的 1 mm 间隔后它是错的，不许再当成边界。 */
  ['README.md', /boundary[^|\n]{0,40}\b432 mm\b/],
  ['README.zh-CN.md', /边界[^|\n]{0,20}\b432 mm\b/],
  ['docs/project-status.md', /\b432 mm\b/],
  ['docs/plan/转身运动空间.md', /\b432 mm\b/],
];
for (const [rel, re] of banned) {
  const file = path.join(root, rel);
  if (!existsSync(file)) continue;
  const m = readFileSync(file, 'utf8').match(re);
  if (m) note(file, `仍把旧值当结论：「${m[0]}」`);
}

if (problems.length) {
  console.error('文档与脚本输出不一致：');
  for (const p of problems) console.error('  - ' + p);
  console.error('\n脚本现在是：' + JSON.stringify({
    现布置间隔: sep, 现状净距: minGap, 余量: slack, 门槛: K,
    最后一个过不去的点: lastFail, 首个过线点: firstPass,
    每席向内: perSeat, 两侧合计: total, 收脚: lift, 内滑每人: slip,
  }, null, 1));
  process.exit(1);
}
console.log(`文档数字 PASS：${blocks.length} 个圈定段逐字等于生成结果，旧值没有残留。`);
console.log(`  现布置 ${sep} · 净距 ${minGap}（余量 ${slack}）· 边界 ${lastFail}/${firstPass}` +
            ` · 每席向内 ${perSeat}（合计 ${total}）· 收脚 ${lift} · 内滑每人 ${slip}`);
