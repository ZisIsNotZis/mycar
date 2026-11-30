# 夜里出口 v34 · 发布与复验回执

这一页只放可复核的东西：远端身份、基线怎么接的、从哪个检出复验、门禁原始输出。结论本身在
[计划页](../../../docs/plan/夜间出口.md) 与 [页面](../../../夜里出口-v34.html)。

## 1. 发布身份

| 项 | 值 |
| --- | --- |
| 分支 | `cand-v34-night-exit`（本次新增） |
| 提交 | `cefbfcd006ea73167bae09bd16008baf9bc76e8b` |
| 父提交 | `571dd736b5e4645c586c6f32b83987153262f69e`（已发布的 master） |
| 发布后 master | `c888a290d80bb4d9fd3eadde73ab552f4738e970`（快进链 `571dd73..cefbfcd..238d7f6..c888a29`） |
| 后续两个提交 | `238d7f6`（本回执页 + 计划页链接，只加文档）· `c888a29`（页面顺序：结论排到「边界」之前） |

**这是一次快进，不是 force。** 推 master 前先用 `git merge-base --is-ancestor 571dd73 cefbfcd` 核过，
`git rev-list --count 571dd73..cefbfcd` = 1，因此发布历史没有被改写。旧分支 `cand-v30-floor-path`
（`47b6859`）**原样保留、未改未删**：它的父是本地 `97035a2`，与新提交不共祖先，所以那次 push 被
rejected（non-fast-forward），我没有 force，而是把修正后的提交放到新分支上。

## 2. 两次 `ls-remote` 原文（推前 / 推后各两次）

推前（HTTPS，19:5x）：
```
571dd736b5e4645c586c6f32b83987153262f69e	refs/heads/master
```

首次推送后（SSH，两次，相隔约 10 s；原文照贴）：
```
=== READ A
cefbfcd006ea73167bae09bd16008baf9bc76e8b	refs/heads/cand-v34-night-exit
cefbfcd006ea73167bae09bd16008baf9bc76e8b	refs/heads/master
RC_A=0

=== READ B
cefbfcd006ea73167bae09bd16008baf9bc76e8b	refs/heads/cand-v34-night-exit
cefbfcd006ea73167bae09bd16008baf9bc76e8b	refs/heads/master
RC_B=0
```

两次读到同一个值。后续两次提交（回执页、页面顺序）也是同样的快进与双读；最终两次读数：
```
=== READ E
c888a290d80bb4d9fd3eadde73ab552f4738e970	refs/heads/cand-v34-night-exit
c888a290d80bb4d9fd3eadde73ab552f4738e970	refs/heads/master
RC_E=0
=== READ F
c888a290d80bb4d9fd3eadde73ab552f4738e970	refs/heads/cand-v34-night-exit
c888a290d80bb4d9fd3eadde73ab552f4738e970	refs/heads/master
RC_F=0
```
这台机上 `ls-remote` 有「空输出 + rc=0」的假阴性，所以每次都跑两遍再采信。

## 3. 基线怎么接的（以及为什么不是 cherry-pick）

`571dd73` 原来不在这棵树上。取回过程（每次限时，失败记失败）：

1. `timeout 60 git -c protocol.version=0 -c http.version=HTTP/1.1 fetch --depth=1 --filter=blob:none origin 571dd73…`
   → 19:13:49 起，19:14:49 归，rc=0，`git cat-file -e 571dd73^{commit}` 成功。
2. 树的其余对象用一次批量取回补齐：`git rev-list --objects --missing=print cefbfcd | grep -c '^?'` 从 **15** 降到 **0**
   （`git -c http.version=HTTP/1.1 fetch --no-tags --no-write-fetch-head https://… <15 个 OID>`，第 4 次尝试才在 55 s 内成功）。

**为什么用 `git read-tree` + `git mktree --missing` 而不是 cherry-pick**：`47b6859` 的树里
v31–v33 是**未跟踪**副本（与发布版内容不同），cherry-pick 会把那些副本的差异一并带进来。
改成从发布版的树出发、只替换本片文件，得到的树与发布版只差 17 个条目，且其余 361 个条目 sha 完全不变。

## 4. 从哪个检出复验（这是关键）

复验**不使用工作树**。工作树里有 24 项别人的未跟踪切片，读过它的副本就等于验了没提交的东西。
做法：按提交的路径清单，用 `git cat-file -p <blob>` 把 376 个文件写成只含被跟踪文件的检出，
再逐文件核 sha：

```
FROM_BLOBS total=376 ok=376 failed=0
TREE_CHECK total=376 same=376 diff=0
```

（第一次我用工作树副本拼这个检出，`TREE_CHECK` 报 22 处 DIFF —— 那正是 v31/v32/v33 的未跟踪副本。
那份检出被丢弃，没拿来出结论。）

读者路径也在这个检出里核过：

```
README.md: link=夜里出口-v34.html ok; deps=5 missing=none
README.zh-CN.md: link=夜里出口-v34.html ok; deps=5 missing=none
LINKCHECK PASS
```

## 5. 门禁原始输出

```
GATE_RC=0
[12:23:08] 读取已提交数据
[12:23:08] 重跑 v27 导出并与提交数据逐项比较
[12:23:10] 来源判据：假设不许画成门
[12:23:10] 输入判据：每个滑块都写明来源
[12:23:10] 滑块判据：改输入必须改结论
[12:23:11] 方向判据：躺姿是头朝车尾，不许再把 e.hi 当趾端
[12:23:11] 放物判据：两处试放的结果与 v27 真值一致
[12:23:11] 「侧门未知」的最小清单：只列缺什么，不给估值
[12:23:11] 打印判据：固有高宽比 = viewBox 比例
[12:23:11] 版面判据：文字不压图形、不互压、不出图幅
[12:23:11] 桌面截图
[12:23:11] 手机 320 px
[12:23:11] 宽度扫描：图始终装得下、始终 1:1、窄屏才叠放
通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px
```

跑法（干净检出里没有 `node_modules`，所以要指模块路径）：

```sh
cd /var/tmp/v34clean2
TMPDIR=/var/tmp \
CHROME=~/.cache/hypermaker-chrome/chrome-headless-shell-linux64/chrome-headless-shell \
PLAYWRIGHT_MODULE=/mnt/d/vibe/mycar/node_modules/playwright \
node scripts/check-exit-v34.mjs /var/tmp/v34-pub-check
```

## 6. 新增三组判据都做过负控

「能过」不等于「会红」。三组新判据各改坏一处再跑，都真的红了，然后复原：

| 负控 | 改法 | 结果 |
| --- | --- | --- |
| 方向 | 把趾端改回 `bedFit.x[1]`（还原旧 bug） | `FAIL —— 趾端没有取足胶囊的 b 端` |
| 放物 | 把前脚坑判定直接写成 `ok: true` | `FAIL —— 前脚坑居然判合格了——v33 的负结果被丢掉` |
| 缺数清单 | 塞一个「约 380 mm」估值进去 | `FAIL —— 缺失清单里出现了具体毫米估值：[["380 mm"],…]` |

## 7. 仍未验

承载、实车通行、抓稳一项都没有验；页面上写着未验，这里也一样。放物的结论只是**静态几何**：
两个落点都不合格，或者「形状上放得下但可达性未知」，都不是「可以放东西了」。
