# v24 发布文件清单

页面 `蓝图-v24.html` 的冻结哈希：`f37eef6e6fdf88729b99e20041bfb42e815144658f93d5b59a23ba2aeb4f050a`

## 证据对应的页面

- shots.json（转身）：`sha256` = `f37eef6e6fdf88729b99e20041bfb42e815144658f93d5b59a23ba2aeb4f050a`，页面 = 蓝图-v24.html，7 帧，**与当前页面相等**
- degenerate.json（零长度）：`sha256` = `f37eef6e6fdf88729b99e20041bfb42e815144658f93d5b59a23ba2aeb4f050a`，页面 = 蓝图-v24.html，8 帧，**与当前页面相等**

## 页面、脚本和文档

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| `蓝图-v24.html` | 155703 | `f37eef6e6fdf88729b99e20041bfb42e815144658f93d5b59a23ba2aeb4f050a` |
| `scripts/verify-degenerate-v24.mjs` | 12529 | `2ef1cc3ad8fd3c741959f1c86b9d25b625998f7d869ea4f290e818649dbaee1d` |
| `scripts/neg-degenerate-v24.mjs` | 5797 | `ec73bae1cd6e313b7d6f2f742534658fe38b2a496529c862704db74a7eaf352d` |
| `scripts/evidence-degenerate-v24.mjs` | 4174 | `c149f8aeb2d1a6fdefa648a20cc36e739273eaab043da7918d592f96c2bd51d7` |
| `scripts/verify-swivel-v24.mjs` | 20901 | `21a799684a84a823f920e35f34d5a83773d4ad59928d831b1e8aa51f4f7202dd` |
| `scripts/neg-swivel-v24.mjs` | 4957 | `b61b9c5bda32fcafb32edafd6e72100a1185aed11cee7a2b2309baf32dad073b` |
| `scripts/verify-transition-fixes-v24.mjs` | 4964 | `d87b333aa86abb51ef25febd8b66c01add1bf2bb97639eebe3a437688c59f868` |
| `scripts/evidence-v24.mjs` | 5076 | `30ca9ed047f744dc7f4c452ddd5857a5f85f633a97bf985baeeeceeb85a9a83b` |
| `scripts/lib/browser.mjs` | 6500 | `ff968fd8351a46ee37d294499992d65c773ca7cf0d8c3f6dc10e3e970d3e2b6c` |
| `scripts/analysis/swivel.mjs` | 32344 | `fadf785bcf4c765ed47bb8e319b46ff4dab1bf06eff38b4830ffd2bddd24c875` |
| `scripts/verify-bed-v22.mjs` | 11754 | `743ccb48cedbfe74565a216a2ab9ec5b4377030a40ed63063d5f03ff01d1eceb` |
| `scripts/lib/playwright.mjs` | 8155 | `2fdb96fba1c869ab0a4d0ba7d98098eba626e18d0a42d3d2086dc2d7cdbbc86b` |
| `evidence/2026-11-29-4460/v24/shots.json` | 14272 | `462ad7f49c140b1cdf3b17d7c41c33038bb017bcd113ec3c2f3e9ead11c74199` |
| `evidence/2026-11-29-4460/v24/degenerate.json` | 5905 | `bf1ca034e7a474803a1536579951a9046de26c0460649b5d784d0baf0589e2e5` |
| `package.json` | 1755 | `fb8266cb1dcf0047e16e656bd1a92e24bc95d86b2c9c48df4738ba4e52b43d7b` |
| `README.md` | 12078 | `dd8fe66309b33fec4ba08d20a75ba9943f86faa46911fba1e6f7072b02c8c8f4` |
| `README.zh-CN.md` | 11199 | `c718bc2e438e1889f47649322bb8778d9e7e96f8c842dcd92c9b31a7193c24ac` |
| `docs/project-status.md` | 38754 | `d41993125ba36a310991e51a85fd4b6ea7919f1b88de1783464f8ed5d1efe5df` |

## 截图（同一页面）

- `evidence/2026-11-29-4460/v24/desktop-01-endpoint.png` — desktop/01-endpoint：本路径端点：对坐 · 两人三维净距 325 mm（大腿×大腿）≥ 50 mm
- `evidence/2026-11-29-4460/v24/desktop-02-turn-red.png` — desktop/02-turn-red：停稳 · 几何约束未满足（C25·转身）
- `evidence/2026-11-29-4460/v24/desktop-03-independent.png` — desktop/03-independent：停稳 · 几何约束未满足（C25·转身）
- `evidence/2026-11-29-4460/v24/desktop-04-bed.png` — desktop/04-bed：本路径端点：大床 · 侧剖几何检查通过
- `evidence/2026-11-29-4460/v24/phone-01-endpoint.png` — phone/01-endpoint：本路径端点：对坐 · 两人三维净距 325 mm（大腿×大腿）≥ 50 mm
- `evidence/2026-11-29-4460/v24/phone-02-turn-red.png` — phone/02-turn-red：停稳 · 几何约束未满足（C25·转身）
- `evidence/2026-11-29-4460/v24/phone-03-independent.png` — phone/03-independent：停稳 · 几何约束未满足（C25·转身）
- `evidence/2026-11-29-4460/v24/desktop-degenerate-00-baseline.png` — desktop/00-baseline：本路径端点：大床 · 侧剖几何检查通过
- `evidence/2026-11-29-4460/v24/desktop-degenerate-01-x10-zero.png` — desktop/01-x10-zero：停稳 · 有件长成 0（前备箱高段）：参数把它们压没了，这一帧不能当通过
- `evidence/2026-11-29-4460/v24/desktop-degenerate-02-recovered.png` — desktop/02-recovered：本路径端点：大床 · 侧剖几何检查通过
- `evidence/2026-11-29-4460/v24/desktop-degenerate-03-quiet-red-free.png` — desktop/03-quiet-red-free：停稳 · 有件长成 0（尾仓高段）：参数把它们压没了，这一帧不能当通过
- `evidence/2026-11-29-4460/v24/phone-degenerate-00-baseline.png` — phone/00-baseline：本路径端点：大床 · 侧剖几何检查通过
- `evidence/2026-11-29-4460/v24/phone-degenerate-01-x10-zero.png` — phone/01-x10-zero：停稳 · 有件长成 0（前备箱高段）：参数把它们压没了，这一帧不能当通过
- `evidence/2026-11-29-4460/v24/phone-degenerate-02-recovered.png` — phone/02-recovered：本路径端点：大床 · 侧剖几何检查通过
- `evidence/2026-11-29-4460/v24/phone-degenerate-03-quiet-red-free.png` — phone/03-quiet-red-free：停稳 · 有件长成 0（尾仓高段）：参数把它们压没了，这一帧不能当通过

## 复跑结果

| 命令 | 结果 |
| --- | --- |
| `npm run verify:degenerate` | PASS，30 条断言 |
| `npm run neg:degenerate` | PASS，5 条负控都被抓住 |
| `npm run verify:swivel` | PASS |
| `npm run neg:swivel` | PASS，4/4 |
| `npm run verify:bed` 和 `npm run verify:bed -- 蓝图-v24.html` | v22 与 v24 均通过 |
| `npm run neg:bed` | PASS，5/5 |
| `npm run verify` | PASS |
| `npm run verify:transition-fixes` | PASS |
| `npm run check:docs` | PASS |

> 本文件自己的 SHA-256 不在表里：把它写进去会改本文件，哈希就变。
> 校对时用 `sha256sum` 核对表中各行，再运行 `npm run check:docs` 检查相对链接。
