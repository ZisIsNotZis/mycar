// 检查文档里的相对链接都指向真实存在的文件。
//
// 为什么需要它：这一轮之前，复验页和状态页引用过 `.scratch/` 下没有随仓库交付的
// 脚本，读者顺着链接会撞 404；而 `.scratch` 里另有一批文件其实早就入库了，被我说反。
// 链接和路径是给读者用的，坏了就该在提交前发现，不该等读者撞上。
//
// 用法: node scripts/check-doc-links.mjs [文件…]     （默认检查下面这组）
// 退出码: 0 = 全部存在，1 = 有指向不存在文件的链接。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEFAULTS = [
  'docs/plan/单人过夜.md',
  'README.md', 'README.zh-CN.md',
  'docs/project-status.md',
  'docs/plan/4460-端点复验.md',
  'docs/plan/对坐-横向实证.md',
  'docs/plan/大床-端点.md',
  'docs/plan/上铺入口整车取舍.md', 'docs/plan/夜间转场.md',
  'docs/plan/地板到顶踏.md', 'docs/plan/上铺顶端通路.md', 'docs/plan/铺边进躺位.md',
  'docs/design/整车设计.md', 'docs/design/结构决策.md', 'docs/design/蓝图工具.md',
  // 回执页也算文档：读者顺着里面的相对链接走，404 同样是一堵墙。
  'evidence/2026-11-29-4460/v34/CROSSCHECK.md',
  'evidence/2026-11-29-4460/v34/RELEASE.md',
  'evidence/2026-11-29-4460/v34/ENTRY-SELFCHECK.md',
];

const files = process.argv.length > 2 ? process.argv.slice(2) : DEFAULTS;
let checked = 0, bad = 0, skipped = 0;

for (const rel of files) {
  const f = path.resolve(ROOT, rel);
  if (!fs.existsSync(f)) { bad++; console.log(`MISS  ${rel}（文档本身不存在）`); continue; }
  const text = fs.readFileSync(f, 'utf8');
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1];
    // 外链、锚点、邮件不查；带变量的占位不查。
    if (/^(https?:|mailto:|#)/.test(target) || target.includes('${')) { skipped++; continue; }
    checked++;
    const p = path.resolve(path.dirname(f), decodeURIComponent(target.replace(/#.*$/, '')));
    if (!fs.existsSync(p)) { bad++; console.log(`MISS  ${rel} → ${target}`); }
  }
}

console.log(`检查 ${checked} 条相对链接（跳过外部/锚点 ${skipped} 条；文件 ${files.length} 个）`);
if (bad) { console.log(`判定：FAIL —— ${bad} 条链接指向不存在的文件`); process.exit(1); }
console.log('判定：PASS —— 所有相对链接都存在');
