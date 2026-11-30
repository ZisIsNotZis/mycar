# #4576 · 读者入口第二轮：撤掉一条不可复现的判据、修两处「照抄就撞墙」、自检不再假绿

范围：只处理「页面写的复验入口跑不通」与「自检工具假绿」。放物落点、侧门开口、承载、
实车通行、抓稳一律未碰；v33/v34 几何结论未重做；`check-pose-anchor.mjs` 判据未动；
**六张已发布 PNG 一字节未动**。

## 0. 远端身份（`ls-remote` 原文，不读 `refs/remotes/*`）

推前（2026-12-01，SSH）：

```
38ffc3208df60b813b30ba14076ceda6a5a54ec4	refs/heads/master
rc=0
```

推送（**只推分支，不推 master，不 force**）：

```
To github.com:ZisIsNotZis/mycar.git
 * [new branch]      HEAD -> cand-4537c-entries
push_rc=0
   ea9f82b..b62cf16  HEAD -> cand-4537c-entries
push_rc=0
```

推后：

```
b62cf16ec2ae1b924025ed1756f0d87ae44964d3	refs/heads/cand-4537c-entries
38ffc3208df60b813b30ba14076ceda6a5a54ec4	refs/heads/master
rc=0
```

**所以这一片推的是 `cand-4537c-entries`，不是 master。** 发布头仍是 `38ffc32`。
理由（也写进了 RELEASE §10.8）：这一片改的是门禁自己的语义，位点还在变；把索引 pin
指向语义还在变的提交，会让「哪个提交上的读数是权威」重新变成不确定的事。

七个提交，**全部单亲、无 merge**（`git rev-list --parents 38ffc32..HEAD | awk '{print $1, NF-1}'`
输出每行末尾都是 `1`）：

```
8708c74  ← 38ffc32   门禁：像素层降级为报告项，换成两条可复现判据；入口自检不再假绿
d2bca4c  ← 8708c74   入口：§8.5 改指 8708c74；修 v18/v17 两行会撞墙的入口；补「不装依赖 rc=2」
ea9f82b  ← d2bca4c   页面：补 8708c74 在分支上、为何不推 master；去掉重复标题
b62cf16  ← ea9f82b   页面：说明报告项里「见 RELEASE §8.8」是旧编号，实际在本页 §10.1
66d15fe  ← b62cf16   回执 #4576
189331a  ← 66d15fe   回执：说明它自身提交会改分支头
a4a6ee8  ← 189331a   纠正：c888a29 没有像素判据，撤销不该有的宽容
```

## 1. 逐份入口的「命令 / rc / 成败」表

`node scripts/check-reader-entries.mjs`（页面写法：显式给 `PLAYWRIGHT_MODULE` 与 `CHROME`），
在本分支上：

```
PASS  CROSSCHECK §入口              rc=0   判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
PASS  CROSSCHECK §7 重跑            rc=0   同上
PASS  CROSSCHECK §8.7 重跑          rc=0   判定：PASS —— 四条都成立（772 用踝宽、滑块全域追不平、…）
PASS  CROSSCHECK §8.7 同屏另外两条   rc=0   判定：PASS —— 所有相对链接都存在
PASS  端点复验 §重跑 v18            rc=0   errors: none（本片新增条目，钉 3c95fcd）
PASS  RELEASE §5                    rc=0   通过：…（这一版钉 c888a29；它没有像素层判据）
PASS  RELEASE §8.5                  rc=0   像素层：报告项（2/6 张与现渲不同），不代表可复现性
TOTAL PASS：7/7 条入口都在各自提交上按页面写的码退出
```

注意 §8.5 那行：**同一提交、同一浏览器，那一次有 2/6 张与现渲不同，仍然 PASS** ——
这就是这次改判据的直接效果。上一版在这一行上会 FAIL，且每次跑 FAIL 的张数不一样。

单条读数（逐份入口命令本身，非汇总）：

| 页面 / 节 | 命令（原样） | 提交 | rc | 成败 |
| --- | --- | --- | --- | --- |
| CROSSCHECK §入口 | `node scripts/check-pose-anchor.mjs` | `36924d8` | 0 | PASS |
| CROSSCHECK §7 | `node scripts/check-pose-anchor.mjs` | `6ac2dfb` | 0 | PASS |
| CROSSCHECK §8.7 | `node scripts/analysis/exit-passage.mjs` | `ed70786` | 0 | PASS |
| CROSSCHECK §8.7 另两条 | `check-pose-anchor && docs-numbers && check-doc-links` | `ed70786` | 0 | PASS |
| RELEASE §5 | `node scripts/check-exit-v34.mjs <out>` | `c888a29` | 0（严格，不放宽） | PASS |
| RELEASE §8.5 | `node scripts/check-exit-v34.mjs <out>` | **`8708c74`（改指）** | 0 | PASS |
| 4460-端点复验 §重跑 v18 | `node scripts/render.mjs 蓝图-v18.html <out>` | **`3c95fcd`（改指）** | 0 | PASS |

改指前的失败原文（每一份都先复现过，不是推测）：

```
RELEASE §8.5  @ fa35066   rc=1  判定：FAIL —— 证据图与页面不一致…：desktop.png（已提交 491a2bc5988c vs 现渲 d0f68aab…）
4460-端点复验 v18 @ 38ffc32 rc=1 判定：FAIL —— The input did not match the regular expression /本路径端点：大床/
4460-端点复验 v17 @ 3c95fcd rc=1 Cannot find module './render-endpoints.mjs'
```

## 2. 改了什么（三处代码、四处页面）

**代码**

1. `scripts/check-exit-v34.mjs` —— 撤掉「已提交 PNG 必须等于现渲」这条**断言**，降级为报告项。
   接替它的两条都可复现：① 图内文字（第 ⑥ 条的方向与两个端点，读 `#draw` 的 `<text>` 与
   `#drawNotes`，不读像素）；② 图与文档的账（仓库六张 PNG 的 SHA-256 等于 RELEASE §8.2 表；
   旧提交没有 §8.2 表时报「这一版还没有账」，**不判红**，免得给 `c888a29` 造一堵新墙）。
   另打印一条报告项：图内只有 `◇头`，趾端只在注脚 —— 与 `assets/v34-exit.js:126` 的注释
   「两头都画出来」不一致。
2. `scripts/check-reader-entries.mjs` —— 导出默认落到 `/var/tmp`；**若从导出目录能向上走到
   `node_modules` 或 `.git`，直接 UNKNOWN**；每条门禁入口先做依赖来源探针（尊重
   `PLAYWRIGHT_MODULE`，与 `scripts/lib/playwright.mjs` 同一约定），解析不到或来自导出目录之外
   → UNKNOWN。`pinnedShas` 改成**只认该节第一条 `git archive`**。
3. 未动 `check-pose-anchor.mjs`、未动六张 PNG、未改任何几何判据。

**页面**

- `evidence/…/v34/RELEASE.md`：§8.5 改指 `8708c74`（`fa35066` 的原始输出留作历史并标明其中
  哪一行已被撤掉）；补「不装依赖 → rc=2」「`PLAYWRIGHT_MODULE` 必须指文件」「`8708c74` 在分支上，
  不在发布头，要先 `git fetch origin cand-4537c-entries`」；§5 补明「`c888a29` 没有像素层判据（那条是 `fa35066` 才加的），所以它稳定绿」；
  新增 §10（判据变更、三组负控、假绿根因、读者会得到什么、改指理由、v18 实测、仍未验、为何不推 master）。
- `docs/plan/4460-端点复验.md`：v17/v18 两行入口各钉自己的提交，附实测表；补依赖与 rc=2。
- `docs/project-status.md`：两处入口补「跳过 `npm ci` 直接 `npm run` 得 rc=2」（实测 `npm run verify` = 2）。

## 3. 红臂原文（每条都真的红了，跑完 `md5sum` 回到原值）

**红臂 1 · 图内文字判据**（把图内 `⑥ 430` 换成趾端的数 `2176`，`assets/v34-exit.js` 复原到 `bbea9014`）：

```
判定：FAIL —— 图内没有出现头端净距 430 的读数
arm_rc=1
```

第一次做这条时脚本用 `sed` 匹配失败、**根本没改到文件**，于是「通过」——那次不算红臂。
换成 python 精确替换并在改动前 `assert` 原文存在、改后 `git diff --stat` 确认变了 1 行，才真正触发。

**红臂 2 · 图与账**（把 §8.2 表里 `desktop.png` 的 `491a2bc5988c485a` 改成 `…485b`）：

```
判定：FAIL —— §8.2 的账与仓库里的图对不上：desktop.png（表里 491a2bc5988c485b vs 仓库 491a2bc5988c）
arm2_rc=1
```

**红臂 3 · 入口指错一个 sha**（只把 §8.5 **第一条** `git archive` 改成 `fa35066`，历史段仍保留它）：

```
FAIL  RELEASE §8.5  rc=-  页面这节第一条 `git archive` 钉的是 fa35066（全节出现的提交：fa35066,8708c74），
                          入口该在 8708c74 上成立 —— 页面这节指错了提交
arm_rc=1   TOTAL FAIL：6/7
```

第三条红臂是这一片补的**最小机械检查**：给定页面里该节第一条 `git archive <sha>` 与命令，
在临时目录真跑一遍，rc 不等于预期即红。它先把「页面钉的 sha ≠ 该节应成立的提交」判红，
再真导出让命令跑 —— 两关都会点名。

**红臂 4 · 依赖来自导出目录之外**（把导出目录指回仓库内）：

```
UNKNOWN  无法判定：导出目录 /mnt/d/vibe/mycar/.tmp/reader-entries-in-repo 的上层有可爬到的依赖/仓库：
           /mnt/d/vibe/mycar/node_modules
           /mnt/d/vibe/mycar/.git
           /mnt/d/vibe/.git
          Node 会从导出目录逐级向上解析 node_modules —— 在这里跑出的绿，读者在别处得不到。
TOTAL UNKNOWN：0 条得到判定 —— 这不是绿
```

## 4. 「现在一个读者在 `/var/tmp` 里照页面跑，他会得到什么」

**`rc=2`，除非他先做一件事。** 从公网只取回这条分支、按页面 §8.5 原样在 `/var/tmp/pub2` 跑：

| 情形 | rc | 原文 |
| --- | --- | --- |
| 不装依赖、不给 `PLAYWRIGHT_MODULE` | **2** | `ENV_UNAVAILABLE：找不到可用的 Playwright。` |
| 页面写法（给 `CHROME` + `PLAYWRIGHT_MODULE=…/playwright/index.mjs`） | **0** | `通过：…图内文字与 §8.2 账目；/var/tmp/pub2-out` |

页面**已经写了** `rc=2` 这句（§8.5 与两份 docs 的入口旁都写了），也写了要做什么：
`npm ci`（本机实测可离线装成，2 个包）或把 `PLAYWRIGHT_MODULE` 指到自己那份 —— 且必须指**文件**。

顺带纠正一条读者会撞上的、我自己造的假限制：我用 `--depth=1` 取回时 `git archive 8708c74`
报 `not a valid object name`。按页面写的 `git fetch origin cand-4537c-entries`（不限制深度）
取回后 `8708c74 present`、`git archive 8708c74 | tar -x` = **rc=0，385 个文件**。页面现在把
这条取回命令写进了 §8.5。

## 5. 这一片之后，读者照页面复现时撞到的第一堵墙

**第一堵墙是环境，不是页面：`rc=2 ENV_UNAVAILABLE`。** 干净导出里没有 `node_modules`，
读者必须先 `npm ci` 或给 `PLAYWRIGHT_MODULE`。这一句现在写了三处，且写明了「指目录会
`ERR_UNSUPPORTED_DIR_IMPORT`」。它不再是意外，是**有说明的、可预期的第一步**。

**还剩哪些墙**（都没有在这一片修，按范围留给下一片）：

1. **「图比页面旧」抓不住。** 新判据读的是图元素自己的文字（那是页面生成的），所以页面改了、
   PNG 没重出，像素层只会报「报告项：对不上」，不会红。要真抓住，需要一个确定性截图环境
   （固定字体/DPR、等排版稳定再截）；本机没有，**不宣称抓住了**。
2. **图内只画了头端 `◇头`，趾端只在注脚** —— 与代码注释「两头都画出来」不一致。改它要重出六张
   已发布 PNG，那是用户口子。
3. **`8708c74` 只在 `cand-4537c-entries` 分支上。** 刚克隆的读者得先 `git fetch` 那条分支；
   页面写了命令，但「索引 pin 仍指 `38ffc32`」这个不一致还在，要等语义稳定后一次 fast-forward 进 master。
4. **两份页面还用本机绝对路径**（`~/.cache/hypermaker-chrome/…`、`/mnt/d/vibe/mycar/node_modules/…`）。
   本片只在旁边写明了「换成你自己那份」，没有改写成可移植的发现逻辑。
5. **`docs/plan/` 里其它几条 `render.mjs` 入口没有逐条跑过。**
6. 既有的：`docs/design/结构决策.md:960` 与今天实现的字面冲突（§8.8 已列，未改）；
   承载 / 实车通行 / 抓稳未验。

## 6. 一处我要说清的自我推翻

**第三处**：我一度写下「`c888a29` 的 rc=0 依赖巧合」，还把这个「时灵时不灵」写成了 INDEX 里一条
宽容判定（`expect: [0,1]`）。后来去核才发现：**`c888a29` 的门禁里根本没有像素判据**
（`git show c888a29:scripts/check-exit-v34.mjs` 里 grep 不到 `sha256` / `已提交` / `stale`），
那条是 `fa35066` 才加的。所以它一直稳定绿，不需要宽容。两处都已改回：INDEX 用严格的
`expect: 0`，页面 §5 改写为「这一版没有像素判据，所以稳定绿」。宽容一个本来不抖的东西，
和默认绿是同一类错。

上一份回执写 `check:entries` 6/6 PASS。**那是假绿**：导出目录嵌在仓库里，
`require.resolve('playwright')` 越过导出目录找到了父仓 `node_modules`；真读者在 `/var/tmp`
得到的是 `MODULE_NOT_FOUND` → `rc=2`。这一片的第 2 条改动就是修它，红臂 4 是它的证据。

另外，我中途有一个读数一度像是「master 与 v34 分支是两条不共祖先的历史」。**那是本机 shallow
克隆造成的**（`git rev-list --count 38ffc32` = 2，`merge-base` 无输出）。用一次全历史、
`--filter=blob:none` 的克隆（159 个提交）重核，`c888a29 / fa35066 / c7c2397 / 9c84d5f / 3de8e64 /
36924d8 / ed70786` **全部是 master 的祖先**。以这次重核为准，旧的那个读数作废。

## 7. 环境与清理

主工作树仍是 detached `4728113`，别人的脏改动一项未碰。这一片全部在
`.tmp/v4537c-wt`（分支 `cand-4537c-entries`）里做。

`/var/tmp` 下本片产生的目录（`e38`、`e3c9`、`e8708`、`pub`、`pub2`、`pub-a`/`pub-b`/`p8708-1`/`2`、
`chk-*`、`arm1`/`arm1b`/`arm2`、`o38-*`、`o3c9-*`、`out-*`、`verify-branch`、`verify-full`、
`r4537b-*`、`npmci-probe`）与 `/tmp/*.bak`、`/tmp/*.log` 在本回执写完后清理。

## 8. 回执自身提交后的读数（避免又把尖端钉死）

上面 §0 的 `ls-remote` 是在**那一刻**读的，照原文贴。这份回执自己也是一个提交，
推上去之后 `refs/heads/cand-4537c-entries` 会变成它的 sha —— 所以**别拿「分支头 == 某个 sha」
当断言**（这个项目反复在同一个地方摔倒：把尖端钉在一个会被自己追加变假的 sha 上）。

上表中最后一个提交（`a4a6ee8`）推送后的读数（照原文）：

```
a4a6ee835022faf070b3f1c699e0e473f26b4c65	refs/heads/cand-4537c-entries
38ffc3208df60b813b30ba14076ceda6a5a54ec4	refs/heads/master
rc=0
```

写完回执后还有**一个**只改本文件、移动本文件的提交。此后又追加了一个收口提交 `c20db5d`
（新增根目录 `COMPLETION.md`，范围明写只限这一片）—— 所以**最后一个提交不是本文件**，
本段是它在回执里的最后一段。
所以**可断言的是上面的链与这一行 master 读法，不是分支头 sha**。

**master 从头到尾没动过**：推前 `38ffc32`，推后 `38ffc32`。
