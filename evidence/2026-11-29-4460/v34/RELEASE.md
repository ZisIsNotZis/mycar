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

---

# 附：`fa35066` 这一版（证据图重生 + v33 就地更正）的交付回执

上面 1–7 节是 `cefbfcd…c888a29` 那一轮的回执，保留原样。本节是后一版，两个问题分开写：**A. 本版证据图与页面不一致**（§8.1–8.6）、**B. 已发布材料里的更正**（§8.7）。

## 8.1 A · 问题是什么

发布后复核发现：**同一个提交里，页面对、图错。**

- 页面 `assets/v34-exit.js:225` 的第 ⑥ 条已经写成「躺姿是**头朝车尾**……头端 x3950（真值 e.hi）……趾端在 x2204，离内衬 2176 mm」；
- 而 `evidence/2026-11-29-4460/v34/` 的六张截图里，第 ⑥ 条仍是旧句子「尾端净距：躺姿**趾端** x3950（v27 真值）……只有 430 mm」。

读者按 README 点进来是**先看图、后看字**，所以错的不是「历史对照图」，而是本版自己的证据。它不是 v33 那条（那是文字错、面向按计划页安排过夜的人），读者不同，所以分两块写。

## 8.2 A · 怎么修的

用**同一页面**重新出六张图（不手改像素），然后让「已提交的图 ≠ 现在渲出来的图」变成一条会红的判据。

| 图 | 旧 sha256（`3de8e64`，短） | 新 sha256（`fa35066`，短） | 字节 |
| --- | --- | --- | --- |
| `05-假设-默认.png` | `dcb46b95083e395a` | `d181cf27b89e6cdb` | 171589 → 183172 |
| `06-假设-侧围200尾壁300.png` | `8c11515604228cde` | `c54d24feb59b9741` | 174765 → 186680 |
| `desktop.png` | `b8e26f5a582a8913` | `491a2bc5988c485a` | 511619 → 768915 |
| `desktop-figure.png` | `9444db6f1d95d274` | `161dad6acd9648ec` | 171581 → 183175 |
| `phone.png` | `61d6605d7a3879a7` | `4d86d0c6cb66047a` | 511889 → 778159 |
| `phone-figure.png` | `f228fb11abb3997c` | `27d41fef51f5174d` | 168556 → 179740 |

`05`/`06` 以前没有生成脚本（是从别的图裁的），现在由门禁在**两种假设**下各截一次：
`05` = 全部滑块默认（侧围 70、尾壁 80）；`06` = 侧围 200、尾壁 300。截完立刻把滑块复位。

**第 ⑥ 条的原文（新图里逐字如此，从 `phone-figure.png` 与 `desktop-figure.png` 两处读出）**：

> ⑥尾端净距：躺姿是**头朝车尾**（v27 原话「头贴车尾、脚朝床头板」）：头端 x3950（真值 e.hi）到假设尾内衬 x4380 只有 430 mm；趾端在 x2204，离内衬 2176 mm。上一版把 e.hi 当趾端，方向搞反了。可翻件面 770 比床面只低 40 mm，之后没有任何台阶数字。

图里也同时改了两处标签：③ 那条点线仍标「宽未知」；⑥ 的数字从「趾端 3950」变成「头端 3950 / 趾端 2204」。

## 8.3 A · 新增的门为什么是像素层，不是 OCR

| 选项 | 为什么没选 |
| --- | --- |
| PNG + OCR | 这台机上**没有 OCR**：`which tesseract` → not found，`import pytesseract` → ModuleNotFoundError，`node_modules` 里也没有任何 OCR 包。为一个门禁引入一个外部二进制，等于把「能不能跑」绑在宿主机上，不可复现 |
| 只对页面源码断言 | 便宜，但**证明不了图里是什么**——本版栽的恰恰就是「源码对、图错」 |

选的是第三条：**已提交的六张 PNG 必须等于现在渲出来的 PNG**（逐字节 SHA-256）。理由是截图在本机是**确定性**的，这一点我实测过两轮：

```
# 同一页面、同一份导出，门禁连跑两遍（13:07:0x 与 13:08:3x）
161dad6a…cccc  /var/tmp/v38-out/desktop-figure.png
161dad6a…cccc  /var/tmp/v38-out2/desktop-figure.png
491a2bc5…aaaa  /var/tmp/v38-out/desktop.png
491a2bc5…aaaa  /var/tmp/v38-out2/desktop.png
27d41fef…0b00  /var/tmp/v38-out/phone-figure.png
27d41fef…0b00  /var/tmp/v38-out2/phone-figure.png
4d86d0c6…6710  /var/tmp/v38-out/phone.png
4d86d0c6…6710  /var/tmp/v38-out2/phone.png
```

既然图是确定的，那么「图 vs 现在渲出来的图」这一条比 OCR 更强：它不判断文字，它判断**这张图是不是这个页面画出来的**。图由页面注脚生成，注脚一改、图没跟着改，就必红。

同时在**源码层**另加一条便宜判据（没有浏览器也能跑）：第 ⑥ 条那行必须同时写头端与趾端、必须出现「头朝车尾」、不得把 `headEnd` 当趾端。源码层这条在回执里注明**只是源码层**，不能替代像素层。

## 8.4 A · 负控：四条都真的红了（原文）

| 负控 | 改法 | 门禁原文 | rc |
| --- | --- | --- | --- |
| 像素层（自然负控） | 不换图，直接用 `3de8e64` 的旧六张图跑 | `判定：FAIL —— 证据图与页面不一致（读者按 README 点进来先看图、后看字）：05-假设-默认.png（已提交 dcb46b95083e vs 现渲 d181cf27b89e）；06-假设-侧围200尾壁300.png（已提交 8c1151560422 vs 现渲 c54d24feb59b）；desktop.png（已提交 b8e26f5a582a vs 现渲 491a2bc5988c）；desktop-figure.png（已提交 9444db6f1d95 vs 现渲 161dad6acd96）；phone.png（已提交 61d6605d7a38 vs 现渲 4d86d0c6cb66）；phone-figure.png（已提交 f228fb11abb3 vs 现渲 27d41fef51f5）` | 1 |
| 去掉 v33 更正段 | 删 `## 更正（…` | `判定：FAIL —— v33 计划页没有更正段：读者看不到自己被改了什么` | 1 |
| 把 3950 又叫回趾端 | `头端 x3950 到尾内衬` → `趾端 x3950 到尾内衬` | `判定：FAIL —— 更正里仍把 3950 叫作趾端` | 1 |
| 正文把错话放回去 | `一处只能贴着躺姿的尾向一端` → `一处只能贴着躺姿脚端` | `判定：FAIL —— 正文结论里仍有「贴着躺姿脚端」，只该留在更正段内作原文` | 1 |
| 源码层 | 第 ⑥ 条改回旧写法 | `判定：FAIL —— 第 ⑥ 条源码没写「头朝车尾」` | 1 |

第一行是**自然的**负控：我没造错误，旧提交本身就该红。其余四条跑完都复原了源文件。

## 8.5 A · 干净导出里的门禁与读者路径

导出方式：`git archive fa35066` → `/var/tmp/v38-pub`（只含被跟踪文件，376 个文件 + 目录），再逐文件比 blob：

```
TREE_CHECK total=377 same=377 diff=0
```

（`git ls-tree -r fa35066` 数出来就是 **377** 个文件；上一轮回执里的 376 是 `cefbfcd` 那一版的数，两版差一个文件。导出目录 `find -type f` 也是 377，两边名字逐条相同。）

门禁（带 `PLAYWRIGHT_MODULE` 与可用的 headless-shell，**浏览器进程数在起之前为 0**）：

```sh
cd /var/tmp/v38-pub
TMPDIR=/var/tmp \
CHROME=/home/z/.cache/hypermaker-chrome/chrome-headless-shell-linux64/chrome-headless-shell \
PLAYWRIGHT_MODULE=/mnt/d/vibe/mycar/node_modules/playwright \
node scripts/check-exit-v34.mjs /var/tmp/v38-pubcheck
```

```
GATE_RC=0
[13:13:33] 读取已提交数据
[13:13:33] 重跑 v27 导出并与提交数据逐项比较
[13:13:35] 来源判据：假设不许画成门
[13:13:35] 输入判据：每个滑块都写明来源
[13:13:35] 滑块判据：改输入必须改结论
[13:13:35] 方向判据：躺姿是头朝车尾，不许再把 e.hi 当趾端
[13:13:35] 已发布 v33 的更正：原文保留、更正段可查、结论里不许再留错话
[13:13:35] 放物判据：两处试放的结果与 v27 真值一致
[13:13:35] 「侧门未知」的最小清单：只列缺什么，不给估值
[13:13:35] 打印判据：固有高宽比 = viewBox 比例
[13:13:35] 版面判据：文字不压图形、不互压、不出图幅
[13:13:35] 桌面截图
[13:13:36] 手机 320 px
[13:13:36] 宽度扫描：图始终装得下、始终 1:1、窄屏才叠放
[13:13:38] 证据图：六张已提交 PNG 必须与现在渲出来的一致
通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px；/var/tmp/v38-pubcheck
```

读者路径（同一导出里）：

```
检查 147 条相对链接（跳过外部/锚点 0 条；文件 15 个）
判定：PASS —— 所有相对链接都存在
```

## 8.6 A · 远端身份

推前两次（SSH，21:14:2x）：

```
=== READ 1 2026-11-30T21:14:21+08:00
3de8e64ffbe8444fab6b76d83b6975708ed87d3a	refs/heads/cand-v34-night-exit
3de8e64ffbe8444fab6b76d83b6975708ed87d3a	refs/heads/master
rc=0
=== READ 2 2026-11-30T21:14:29+08:00
3de8e64ffbe8444fab6b76d83b6975708ed87d3a	refs/heads/cand-v34-night-exit
3de8e64ffbe8444fab6b76d83b6975708ed87d3a	refs/heads/master
rc=0
```

推送（先分支，再 master；两次都是 `3de8e64..fa35066`，**fast-forward，没有 force**）：

```
To github.com:ZisIsNotZis/mycar.git
 	fa3506644c373b83f6251c915dd33b32dd35291c:refs/heads/cand-v34-night-exit	3de8e64..fa35066
Done
PUSH_RC=0
To github.com:ZisIsNotZis/mycar.git
 	fa3506644c373b83f6251c915dd33b32dd35291c:refs/heads/master	3de8e64..fa35066
Done
PUSH_MASTER_RC=0
```

推后两次（21:26:1x）：

```
=== READ 1 (post master push) 2026-11-30T21:26:12+08:00
47b68590074543aec9bb9cc9b5c94db994596041	refs/heads/cand-v30-floor-path
fa3506644c373b83f6251c915dd33b32dd35291c	refs/heads/cand-v34-night-exit
fa3506644c373b83f6251c915dd33b32dd35291c	refs/heads/master
rc=0
=== READ 2 (post master push) 2026-11-30T21:26:19+08:00
47b68590074543aec9bb9cc9b5c94db994596041	refs/heads/cand-v30-floor-path
fa3506644c373b83f6251c915dd33b32dd35291c	refs/heads/cand-v34-night-exit
fa3506644c373b83f6251c915dd33b32dd35291c	refs/heads/master
rc=0
```

旧分支 `cand-v30-floor-path` 仍是 `47b6859`，原样保留。

**这一版没能从公网取回来做第二次独立核验**，如实记：

- `git -c http.version=HTTP/1.1 fetch --no-tags https://github.com/ZisIsNotZis/mycar.git fa35066`（每次 `timeout 55`）→ 三次都是 rc=124（超时），`cat-file` 拿不到对象；
- `git fetch --depth=1 gh master`（SSH）→ rc=0 但 `.git/FETCH_HEAD` **0 字节**——这就是这台机上「空输出 + rc=0」的假阴性，不是「没有这个分支」。
- 因此内容核验用的是 `git archive fa35066` 的导出 + 逐文件 blob 比对；**提交身份**由远端两次 `ls-remote` 确认，**内容**由 SHA-1 逐文件绑定到该提交。两者合起来等价于核了远端内容，但「再从公网拉一遍」这一步没做成，不能写成做成了。

## 8.7 B · 已发布材料里的更正（v33）

`docs/plan/单人过夜.md` 原文一字未动留在原处，紧随一段「更正」，结论正文换成不含方向的写法。改动前后：

**改前（原文，逐字保留在文件里）**

> 一处要挪脚，一处只能贴着躺姿脚端。「先把散物清出脚坑」这句话背后目前没有收纳设计；这正是下一页要回答的事。

**改后（结论正文）**

> 一处要挪脚，一处只能贴着躺姿的尾向一端。「先把散物清出脚坑」这句话背后目前没有收纳设计；这正是下一页要回答的事。

**新增的更正段（全文）**

> ## 更正（2026-11-30：v34 核对 v27 真值时发现方向写反）
>
> 上面这一节的原文一字未动，留在原处可查；改的只是第二段那句方向。原文是：
>
> > 一处要挪脚，一处只能贴着躺姿脚端。
>
> 错在哪：v27 的躺姿是**头朝车尾**（`蓝图-v27.html:693` 原话「头贴车尾、脚朝床头板」），`bedFit.x[1]` 就是 `蓝图-v27.html:952` 里 `headMargin:d.bed.x1-e.hi` 用到的 **`e.hi`，是头端**。正确读法：头端 x3950 到尾内衬 x4380 是 **430 mm**；**趾端在 x2204**，到尾内衬 **2176 mm**。所以上面表里 `床尾 x4000–4300` 那一段贴着的是**头**，不是脚。读者若按原句去把东西挪到「脚端」，会挪到床尾、自己头旁。
>
> **只改这一句陈述**：几何与数据没动——`assets/v33-solo-data.js`、`一个人过夜-v33.html` 与三行剖图一个字都没换。同一种「方向搞反」的成对错误（哪些已发布材料里还有类似说法）另列在 [夜间出口计划页](夜间出口.md) 的「同类反向错」一节。

两条靠**位置**区分：同一句错词只许留在「更正」段里作原文，不得出现在结论正文。门禁按位置判，不按措辞强弱判。

## 8.8 B · 同类反向错（只列，不改）

清单与判词在 `docs/plan/夜间出口.md`「同类反向错」一节（11 条已发布材料）。结论：**真正方向搞反的只有两处**——v33 计划页那句（已就地更正），与 `docs/design/结构决策.md:960`「躺姿是『脚抵床头板』，**不是**『头贴车尾』」（字面与今天的实现冲突：`蓝图-v27.html:693` 与 `:704` 写的是同一具姿势）。后者属设计决策记录，改它要重写论证，**本版不改**，列为待改。

同时把那句老实话写进了计划页：「凡是引 v27 的一个数，同一句里要写明**哪一端 / 哪一侧**」（`bedFit.x[1]` = 头端、足胶囊 `b` = 趾端、内宽 1800 = 两侧对称、z=0 = 中轴……）。这版出错的根子就是「真值」两字被当成权威标记，而字段名只说明区间端点。

## 8.9 退出码：`rc=0` 不等于绿，`rc=2` 也不等于红

这一版的门禁有三档（`scripts/lib/browser.mjs:65`：`EXIT = { pass: 0, fail: 1, env: 2 }`）：

| rc | 含义 | 能不能当判据 |
| --- | --- | --- |
| 0 | **只有打印了最后一行「通过：…」才算**全绿 | 是（须看到那行） |
| 1 | 判据失败（断言红），已经在 stderr 打「判定：FAIL —— …」 | 是 |
| 2 | `ENV_UNAVAILABLE`：浏览器起不来 / 模块找不到 / 页面在跑的中途没了 | **不是**判据，要重跑 |

实测（在干净导出里、把 `PLAYWRIGHT_MODULE`/`CHROME` 都去掉）：

```
NO_MODULE_RC=2
  playwright-core: Cannot find package 'playwright-core' imported from /var/tmp/v38-pub/scripts/lib/playwright.mjs
需要本机有 Playwright（含 Chromium）。三选一：…
```

所以「没有模块 ⇒ rc=0」这条**我复现不出来**：这条路径在本机是 2。我不知道那条 0 是怎么跑出来的，若它来自别的入口请给我原文。但提醒本身成立并且已经写进本页：**判绿只看最后一行「通过」**，rc 非 0 也可能只是环境。

## 8.10 本地 `4728113` 是什么（回答「它和 `fa35066` 什么关系」）

`4728113` **不在** `fa35066` 里，也不是它的祖先，两条线**没有共同祖先**：

```
git merge-base --is-ancestor 571dd73… 4728113   → 1（不是祖先）
git merge-base --is-ancestor 09e4fec… fa35066   → 1（不是祖先）
git merge-base 4728113 fa35066                   → 无输出（rc=1，无共同祖先）
```

它是**本地未发布的 v21 工作线**的尖端：`09e4fec`（"Document inspected scope and project status"）→ `3c95fcd` → `5e20f30` → `1a42eeb`（v21 freeze）→ `fa4f643` → `89450f7` → `4728113`（"状态之间：切换时能读懂谁上下车…"）——7 个提交，只在本地分支 `rel-v21` 上。

而发布线是另一支：`571dd73`（远端原 master）→ `cefbfcd` → `238d7f6` → `c888a29` → `3de8e64` → `fa35066`。

按边界，**我没有把 `rel-v21` 那条线并进发布**：它从未发布过、与远端不共祖先，并进来会改写「已发布历史长什么样」，而且它带的是 v21 的判据与页面，与这一版的问题（证据图）无关。它继续保持本地、未动、未 push（`git branch --contains 4728113` 只有 `rel-v21`）。

## 8.11 仍未验（与上一轮相同）

承载、实车通行、抓稳一项都没有验。放物的判词仍是：**前脚坑不合格**（件压落定足/小腿），**床尾形状上放得下但那段空处在头旁、可达性未知** ⇒ 当前几何下没有一处合格落点。侧门那条仍只列「缺什么、从哪来」，不给估值。
