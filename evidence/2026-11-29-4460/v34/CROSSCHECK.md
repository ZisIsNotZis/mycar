# 页面 ↔ 冻结数据 的交叉自检（零浏览器）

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

入口：`node scripts/check-pose-anchor.mjs`（或 `npm run check:pose`），在发布头 `9c84d5f` 的干净检出上跑：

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
