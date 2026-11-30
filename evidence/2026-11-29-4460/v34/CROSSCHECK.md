# 页面 ↔ 冻结数据 的交叉自检（零浏览器）

## 入口（先跑，再看结论）

在这一片落的那个提交上（`36924d8`，也就是 `master` 当时的尖端）的干净检出里：

```sh
git archive 36924d8 | tar -x -C /var/tmp/v34-verify && cd /var/tmp/v34-verify
node scripts/check-pose-anchor.mjs; echo RC=$?
# 0 = 脚端定位成立，且页面与冻结数据同一帧
# 1 = 判据红（会点名字段）
# 2 = 什么都没证明：文件缺、页面脚本语法错、或没挂上 MY
```

`9c84d5f` 是这一片的**上一版发布头**，也是 [夜里出口 v34](../../../夜里出口-v34.html) 那个页面的提交。
它**没有**这条门：那一版 `scripts/check-pose-anchor.mjs` 只判 A（只 import `assert`/`fs`/`path`），
`package.json` 里也没有 `check:pose`，`scripts/lib/v27-engine.mjs` 还不存在。
所以照上一版回执在 `9c84d5f` 上跑这一步会直接失败 —— 那是入口写错了，不是检出坏了。
真正引入这条门的是 `6ac2dfb`；`36924d8` 在它上面，只多改这份回执。

只看代码变没变，用这条现核（别信任何「尖端 == 某 sha」的说法）：

```sh
git diff --stat 6ac2dfb 36924d8 -- '*.mjs' '*.html' '*.js' package.json   # 应为空
```

---

这一片的交付物：`scripts/check-pose-anchor.mjs` 多了一段 **B**，与原有的 **A** 并列。
A 判「提交的躺姿是哪一端定住的」；B 判「这组数还是不是 `蓝图-v27.html` 现在算出来的」。

不碰几何、不碰已发布页面、不开浏览器。改动就三个文件（外加 `package.json` 一行）：

| 文件 | 改了什么 |
| --- | --- |
| `scripts/lib/v27-engine.mjs` | 新增。把 v27 那一个内联 `<script>` 放进 `node:vm`，配一个只认「谁是谁」的哑 DOM |
| `scripts/check-pose-anchor.mjs` | 增加 B 段；退出码把「页面跑不起来」从 1 挪到 2 |
| `docs/plan/夜间出口.md` | 新增「零浏览器的一条」，写分工、重叠、以及这张表 |
| `package.json` | 加 `check:pose` |

页面与数据文件逐字节未动（`sha256` 见下）。

## 1. 四行对照表（要求的那张）

入口：`node scripts/check-pose-anchor.mjs`（或 `npm run check:pose`），在含这条门的提交 `36924d8` 的干净检出上跑：

```
B 页面 ↔ 数据（蓝图-v27.html 现算 vs v34-exit-data.js 冻结）
  字段            数据里                 页面现算               相等
  bed [x0, x1]   [2150,4460]            [2150,4460]            是
  x   [lo, hi]   [2164.02,3949.75]      [2164.02,3949.75]      是
  used           1785.73                1785.73                是
  foot           14.02                  14.02                  是
  tail           510.25                 510.25                 是
  判定：PASS —— 五项与页面现算逐项相等（独立信息只有三份：两端余量 + 绝对位置；used 是 x 的重复项）
```

多出的一行 `bed [x0, x1]` 是必要的，理由见 §3 第二条变异。`used` 是唯一纯重复项。

**为什么不是直接调 `seedLie()`**：种子是初始猜测。拿 `seedLie()` 算出来的趾端在
`d.bed.x0` 上，减去半径 40 得 `foot = −40`；落定后才是 `+14.02`。比种子就是比另一具姿势。
B 调的是页面导出的 `derive()`，与 `capture-exit-v34.mjs` 用的是同一个函数、同一帧
（`紧凑 4460` 布局 + `小床` 预设，顺序写死在 `gotoExitFrame()`）。

## 2. 定性：改了页面但数据没重导出 → red 并指名字段

五次变异，全部在 `.tmp/` 的副本上做。仓库里的 `蓝图-v27.html` 与
`assets/v34-exit-data.js` 复原后与变异前同字节：

```
671933bac90da1dc8101ef57b79103036ad37bb5a3893d287020aa60b60787fc  蓝图-v27.html
1f4ce768d1ff777256ed4118d5410d7248b4a57160c4ec41abec05ecb8916455  assets/v34-exit-data.js
```

### 变异 ① 页面 `footX=d.bed.x0` → `+120`（只改页面）

```
  bed [x0, x1]   [2150,4460]            [2150,4460]            是
  x   [lo, hi]   [2164.02,3949.75]      [2232.2,4018.31]       否
  used           1785.73                1786.1                 否
  foot           14.02                  82.2                   否
  tail           510.25                 441.69                 否
判定：FAIL —— 页面算出的 bedFit 与已提交数据不一致：x   [lo, hi]、used、foot、tail。…
```
**rc=1**，四个字段点名。

### 变异 ② 页面 `bckT` 100 → 130（床位整体平移 30 mm）

```
  bed [x0, x1]   [2150,4460]            [2180,4460]            否
  x   [lo, hi]   [2164.02,3949.75]      [2194.02,3979.75]      否
  used           1785.73                1785.73                是
  foot           14.02                  14.02                  是
  tail           510.25                 480.25                 否
判定：FAIL —— 页面算出的 bedFit 与已提交数据不一致：bed [x0, x1]、x   [lo, hi]、tail。…
```
**rc=1**。这一条是 `bed` 那一行存在的理由：`foot` 与 `used` 在这一变异下**都是绿的**。
只看「两端余量」或「用掉多少」的判据，会把一个整体平移 30 mm 的床判成没变。

### 变异 ③ 只改措辞（种子旁那句注释写成「头贴车尾」，表达式一字不动）

**rc=0**，五项全绿。这条是本仓库反复强调的：措辞相冲不等于方向相反，所以没有措辞门。

### 变异 ④ 数据被自洽地手改（身体收窄 4 mm，四个字段同步重算、方向仍脚端）

```
A 数据（v34-data-coherent.js）
  床面 2150–4460（2310），身体 1782；脚端余 16、尾端余 512
  判定：PASS —— 躺姿由脚端（床头板 2150）定位；…
B 页面 ↔ 数据（蓝图-v27.html 现算 vs v34-data-coherent.js 冻结）
  foot           16.019999999999982     14.02                  否
判定：FAIL —— …：x   [lo, hi]、used、foot、tail。
```
**A 绿、B 红（rc=1）**。这是本片存在的理由：A 只看数据自己圆不圆；一份手改得完全自洽的
数据能骗过 A，骗不过 B。

### 变异 ⑤ 页面脚本多一个 `{`（语法错）

```
ENV_UNAVAILABLE：v27-broken.html 的脚本没能执行（第 117 行附近）：Unexpected end of input —— 这不是判据红，什么都没证明
```
**rc=2**。这一条不是判据，是诚实性：页面根本没跑起来时，不能让人把 `1` 读成「页面与数据不一致」。
仓库里 `neg-runner-selftest.mjs` 就是为了钉住「未捕获异常也退 1」这个坑；
「文件缺 / 没内联脚本 / 没挂 MY / 语法错」同样归 2。

## 3. 与 `check-exit-v34.mjs` 的分工，以及重叠在哪

| 门禁 | 管什么 | 浏览器 |
| --- | --- | --- |
| `check-pose-anchor.mjs` **A** | 数据内部自洽 + 余量分配指向哪一端 | 否 |
| `check-pose-anchor.mjs` **B** | **数据 ↔ 页面代码** | 否 |
| `check-exit-v34.mjs` 第 1 条 | 重跑导出并 `deepEqual`（**整份**导出） | 是 |
| `check-exit-v34.mjs` 证据图段 | 六张已提交 PNG 与现渲**逐字节**一致 | 是 |

**重叠**：B 与 `check-exit-v34` 的第 1 条都会在「页面改了、数据没重导出」时变红，且都拿
`bedFit` 这一类数。重叠是有意的 —— 浏览器那条贵、不常跑；B 便宜、每次改动都能跑。

**不等价**（三处，按风险排）：

1. **B 一个字都不看 DOM、不截图。** 页面→图 的错（上一版真栽过的那个）只有浏览器那条能抓。
2. **B 只比躺姿床位账的五个数**；`check-exit-v34` 比整份导出（车壳、座椅、两个假人的全部
   胶囊、`an` 全套）。所以「B 绿」不等于「整份数据没过期」—— 例如 `AN` 改了但躺姿没变，
   B 是绿的。这是已知的、有意留下的窄口：B 的目标是「读者手上那四个数与页面同源」。
3. **B 依赖哑 DOM。** `derive()` / `caps3()` 都不读屏幕尺寸，所以现在没问题；将来若有人让
   `derive()` 读 `getBoundingClientRect()`，B 会开始说谎。模块头注写了这一条，到那时该红不该绿。

## 4. 没做的事（别读成做了）

- 没改任何几何、没动 `蓝图-v27.html`、没动 `assets/v34-exit-data.js`、没重跑整轮、没起浏览器。
- 没把 B 并进 `check-exit-v34.mjs`。理由：那一条要起浏览器，把一段纯 Node 的判据挂进去，
  等于让「页面与数据同源」这件事必须付出起 Chromium 的代价；而它恰恰是改动后最该随手跑的一条。
  分开之后，`check:pose` 是可离线、秒级的那一层。
- 没改 `结构决策.md:960`。那一处的改判（假阳性）已经在上一个提交里，B 不改它的结论。
- 没碰主工作树里别人的脏改动（本轮用独立 worktree，见 §5）。

## 5. 环境

- 检出：`git worktree add .tmp/v34-consistency 9c84d5f`（detached），跑完 `git worktree remove`。
- Node v24.22.3，无 `node_modules` 依赖（`node:vm` 是内置）。全程零 Chromium。
- 唯一网络动作是 `git ls-remote`，原文见 §6。

## 6. 远端身份（原文照贴）

这次只有一个提交，所以「推前」与「推后」是同一个分支的两次读。

推前（`9c84d5f`，也就是上一版发布头）：
```
9c84d5ff5d68c74056a074f6c373803def8ee166	refs/heads/cand-v34-night-exit
9c84d5ff5d68c74056a074f6c373803def8ee166	refs/heads/master
```

推送（fast-forward，无 force）：
```
To ssh://github.com/ZisIsNotZis/mycar.git
   9c84d5f..6ac2dfb  HEAD -> cand-v34-night-exit
   9c84d5f..6ac2dfb  HEAD -> master
```

推后，连读两次（这台机上 `ls-remote` 有「空输出 + rc=0」的假阴性，所以每次至少两读）：
```
=== READ B
6ac2dfbd965b364d343c541599e8aaf1a61aa8a1	refs/heads/cand-v34-night-exit
6ac2dfbd965b364d343c541599e8aaf1a61aa8a1	refs/heads/master

=== READ C
6ac2dfbd965b364d343c541599e8aaf1a61aa8a1	refs/heads/cand-v34-night-exit
6ac2dfbd965b364d343c541599e8aaf1a61aa8a1	refs/heads/master
```

推前 `git merge-base --is-ancestor 9c84d5f HEAD` rc=0，`git rev-list --count 9c84d5f..HEAD` = 1，所以这是快进。

**`6ac2dfb` 是代码提交，不是 master 的尖端。** 它上面压着只改本文件的后续提交
（写这份回执时是 `f8bc450` 与 `da3c3cd`，但**个数会变**——每修一次这份文件就多一级）。
所以不要拿「尖端 == `6ac2dfb`」当断言。要看代码到底变没变，用这两条现核，别信这份文档：

```sh
git log --oneline 6ac2dfb..<尖端>            # 应全是回执/文档
git diff --stat 6ac2dfb <尖端> -- '*.mjs' '*.html' '*.js' package.json   # 应为空
```

## 7. 在**推送后的那个提交**上重跑（不是在工作树里）

工作树里跑绿不算数：那里面还有我没提交的 `.tmp` 副本。所以又把 `6ac2dfb` 用
`git archive` 导到 `/var/tmp/v34-verify`，在干净导出里跑：

```
$ cd /var/tmp/v34-verify && node scripts/check-pose-anchor.mjs; echo RC=$?
…（与 §1 同一张表，五项全绿）
判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
RC=0
```

然后只改导出里的页面（`footX=d.bed.x0` → `+120`，数据不动），同一个入口：

```
$ sed -i 's/const footX=d.bed.x0, ankleX/const footX=d.bed.x0+120, ankleX/' 蓝图-v27.html
$ node scripts/check-pose-anchor.mjs; echo RC=$?
  foot           14.02                  82.2                   否
判定：FAIL —— 页面算出的 bedFit 与已提交数据不一致：x   [lo, hi]、used、foot、tail。…
RC=1
```

两个方向都在发布提交本身上成立，不是只在我调脚本的那个工作树里成立。
在干净导出里它不需要 `node_modules`、不需要 Chromium、不需要网络。

临时目录 `/var/tmp/v34-verify`、`/var/tmp/v34-data-head.mjs`、`/var/tmp/v27-wording.html`
与工作树 `.tmp/v34-consistency` 都在跑完后删掉了；三个既有的 `.tmp/v28-path|v29-path|v30-path` 未动。

这一版（§8）的临时目录 `/var/tmp/v34-passage`、`/var/tmp/v34-final` 与工作树 `.tmp/v34-fix`
同样在跑完后删掉；三个既有 `.tmp/v28-path|v29-path|v30-path` 仍未动，主工作树的他人脏改动未碰。

## 8. 这一版的第二件交付：侧门那条的敏感性（`analyse:passage`）

### 8.1 为什么它属于同一片

§1 那条门判的是「页面还算不算出同一份数」。侧门这条是同一个毛病的另一面：**页面上写着
「侧门滑块 300 → 1200 结论都不变」，而那句话之所以成立，是因为那几个滑块根本没接到任何判据上**
（`sideDoor` / `sideSill` / `tailDoor` 只出现在 `lateral()` / `rearApproach()` 的返回对象里，
`verdicts()` 与 `check-exit-v34.mjs` 都不读它们）。也就是说，读者转动滑块看到「结论不变」，
读到的不是「门不是瓶颈」，而是「这个滑块什么也没接」。

所以这一版补的不是新几何，是把这件事**算成能翻的数**：`scripts/analysis/exit-passage.mjs`。

### 8.2 它算出的三件事

```
$ node scripts/analysis/exit-passage.mjs; echo RC=$?
侧门：同一面壁（内宽 1800 − 侧围 70 = 830），不同部位剩多少
  足外缘  半径    58 → 到壁    772 mm   ← 页面上那个 772 就是这一行（用的是踝宽，假设）
  小腿   半径    50 → 到壁    780 mm
  膝    半径    65 → 到壁    765 mm
  躯干   半径   115 → 到壁    715 mm
…
(c) 不依赖本车新数据就能定的阈值：
  过道（一侧）= W/2 − 侧围 − 床宽/2，要求 ≥ 人宽/2 + knG。
  解出：床宽 ≤ 1800 − 2×70 − 2×(230 + 50) = 1100 mm。
  代入核对：床宽 1100 时单侧过道 280 = 需要通道 280。
  若改成床靠一侧、只留另一边过人：床宽 ≤ 1800 − 70 − (230 + 50) = 1450 mm
    两者差 350 mm —— 写结论必须说清是哪一种摆法。
…
v27 的 solid 键只有 nm/x/y ⇒ 家具在 z 向占多宽**没有数据**。
判定：PASS —— 四条都成立（772 用踝宽、滑块全域追不平、过道宽是别一个量、床宽有上限）。
RC=0
```

三条硬结论：

1. **772 用的是踝宽（58），不是身体。** 同一面壁用躯干半径 115 是 715。差 57 mm 只由「用哪个半径」
   决定：侧围从 0 拉到 200，两条同时减，差值不变。
2. **过道门槛是 230 + 50 = 280 mm**，与「壁边还剩多少」不是同一个量。
3. **床宽有上限**：居中 1100、靠一侧 1450（差 350 mm）。脚本每次都把上限代回、核对过道正好等于 280。

### 8.3 它自己怎么被验的（五条负控，全部真红）

| 变异（在 `/var/tmp/v34-passage` 的干净副本里做） | 结果 |
| --- | --- |
| 页面 `AN.torsoW` 230 → 116 | **rc=1**：页面 AN 与导出 `V.an` 不一致；躯干半径不比踝宽大 |
| 模型 `DEFAULTS.ankleLat` 58 → 120 | **rc=1**：滑块初值与模型不一致；躯干半径不比踝宽大 |
| 页面滑块初值 `sideSkin` 70 → 90 | **rc=1**：点名两个初值不一致的滑块 |
| 阈值公式把 `−2×` 改成 `−×` | **rc=1**：上限代回过道 105 ≠ 280，指出公式写错 |
| 页面上删掉 `ankleLat` 滑块 | **rc=2** `ENV_UNAVAILABLE`（不是判据红） |

复原后 rc=0；`docs-numbers`、`check:pose`、`check:doc-links` 三条也都仍绿。

### 8.4 这一版自己抓到的两个缺陷（写出来，别当成没发生）

1. **阈值公式第一版少了一个 2。** 算出 1330 mm，而那时单侧过道只有 165 —— 差得离谱却没红，
   因为没有任何东西把「解出来的上限」代回去。现在脚本里有这条代回断言；上面第四行负控
   就是把公式改回那个错版本，它确实会红。
2. **负控第一版选错了比较基准。** 我拿「脚那条的全局最大值」和「肩那条的全局最大值」比，
   而那两个值来自不同的滑块位置 —— 两个负控都不会红。改成逐条同壁比之后才真红。

另有一条边界要一起读：`ankleLat` 的滑块上限是 120，**超过躯干半径 115 之后，壁边剩得更多的是
肩那条**。所以「772 偏窄」成立的范围是踝宽 < 115（页面默认 58 在范围内），脚本会把翻转点打出来。

### 8.5 公开对照（(a)）的口径

`docs/plan/夜间出口.md` 里那张表只收**我本机打开过正文**的页；搜索摘要里的数一条都没进表
（第一稿里混进过一条 Transit 装载高度，已删）。第一稿还把 Ducato 的「L1/L2 = 535」写成了
「L2–L4 = 550」，是读错，已按原文更正：**L1/L2 535，L3/L4 550**。
这些数只用来判断 772 处在什么位置 —— 最小的侧门洞宽 1030 是 280 的 3.7 倍，
所以「侧门够不够宽」不是这一页的问题。它们**不是**这辆车的规格。

### 8.6 远端身份（原文照贴）

推前（`36924d8`，上一版尖端）：

```
36924d81f724237009de62be3ec3c61669d54f6b	refs/heads/cand-v34-night-exit
36924d81f724237009de62be3ec3c61669d54f6b	refs/heads/master
```

推送（`36924d8..ed70786`，快进，无 force。`36924d8` 是 `ed70786` 的唯一父提交）：

```
To ssh://github.com/ZisIsNotZis/mycar.git
   36924d8..ed70786  HEAD -> cand-v34-night-exit
   36924d8..ed70786  HEAD -> master
```

推后连读两次（这台机上 `ls-remote` 有「空输出 + rc=0」的假阴性，所以每次至少两读）：

```
=== READ A
ed707868dc7cf1e8b735c8115f593a11f937efd9	refs/heads/cand-v34-night-exit
ed707868dc7cf1e8b735c8115f593a11f937efd9	refs/heads/master

=== READ B
ed707868dc7cf1e8b735c8115f593a11f937efd9	refs/heads/cand-v34-night-exit
ed707868dc7cf1e8b735c8115f593a11f937efd9	refs/heads/master
```

### 8.7 在**推送后的那个提交**上重跑（不是工作树）

```
$ git archive ed70786 | tar -x -C /var/tmp/v34-final
$ cd /var/tmp/v34-final
$ grep -c 'torsoW:230' 蓝图-v27.html          # 1（干净，没被变异过）
$ node scripts/analysis/exit-passage.mjs       # RC=0
$ node scripts/check-pose-anchor.mjs           # RC=0
$ node scripts/analysis/docs-numbers.mjs       # RC=0
$ node scripts/check-doc-links.mjs             # RC=0（147 条相对链接）

$ sed -i 's/torsoW:230, armW/torsoW:116, armW/' 蓝图-v27.html
$ node scripts/analysis/exit-passage.mjs; echo RC=$?
  · 页面 AN.torsoW=116 与导出 V.an.torsoW=230 不一致
  · 躯干半径 58 不比踝宽 58 大 —— 这一页的 772 就不再偏低
  · 踝宽 58 不小于躯干半径 58 —— 「772 用的是比身体窄的量」这句话不成立
RC=1

$ git show ed70786:蓝图-v27.html > 蓝图-v27.html      # 复原（从提交取，不用备份）
$ node scripts/analysis/exit-passage.mjs; echo RC=$?
RC=0
```

第一次在这个导出里做负控时，我把复原用的备份**在变异之后才做**，于是「复原」把变异留住了，
后面那条公式负控报出的 1564/166 就是这么来的。发现后删掉整个导出目录、用 `git archive` 重建、
并改成从 `git show <提交>:<文件>` 复原 —— 上表那组读数才是重做后的。这条写在这里，
因为「在污染过的副本上得出结论」正是这一季反复出现的那一类缺陷。

临时目录 `/var/tmp/v34-passage`、`/var/tmp/v34-final` 已在跑完后删掉；工作树 `.tmp/v34-fix` 也删了。
三个既有的 `.tmp/v28-path|v29-path|v30-path` 未动，主工作树里别人的脏改动未碰。

