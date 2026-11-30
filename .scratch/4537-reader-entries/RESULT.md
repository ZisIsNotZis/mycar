# #4537 回执：读者入口指错（这一片只修这一类）

## 0. 远端身份（`ls-remote` 原文，不读 `refs/remotes/*`）

推前：

```
09ccf26fcc8a296ac3f6abe116121056499fb885	refs/heads/master
c7c2397b6d4bb2ed53c8eda53b9ba9cace6ff332	refs/heads/cand-v34-night-exit
```

推送（fast-forward，无 force）：`09ccf26..ad6fb2f  HEAD -> master`

推后连读两次：

```
=== READ 1
c7c2397b6d4bb2ed53c8eda53b9ba9cace6ff332	refs/heads/cand-v34-night-exit
ad6fb2fbb68ae1f32f2f9aca55ef5af9ca67f8e3	refs/heads/master
=== READ 2
c7c2397b6d4bb2ed53c8eda53b9ba9cace6ff332	refs/heads/cand-v34-night-exit
ad6fb2fbb68ae1f32f2f9aca55ef5af9ca67f8e3	refs/heads/master
```

`ad6fb2f` 单父，父是 `09ccf26`（`git log -1 --format='%h %p'` → `ad6fb2f 09ccf26`）。

**上面两次读数是在那一刻读的，照原文贴。** 这份回执自己也是一个提交，推上去之后 `refs/heads/master` 会变成它的 sha ——
所以别拿「master == `ad6fb2f`」当断言（这正是这个项目反复在同一个地方摔倒：把尖端钉死在会被自己追加变假的 sha 上）。
要看代码到底变没变，用这两条现核：

```sh
git log --oneline ad6fb2f..<尖端>                          # 应只有回执/文档
git diff --stat ad6fb2f <尖端> -- '*.mjs' '*.html' '*.js' package.json   # 应为空
```

`ad6fb2f` 是**唯一的代码提交**；它之后的提交只改 `.scratch/` 下的这份回执。
推的是 **`master`**；`cand-v34-night-exit` 仍停在 `c7c2397`，未推、未动。
推完从公网 `fetch --depth=1 origin ad6fb2f` 取回，`cat-file -e` 成功 —— 下面所有测试都是在**取回来的那份**上做的。

## 1. 逐份入口的「命令 / rc / 成败」

先报我先查到的现状，不拿旧结论开工：**本地 HEAD 是 `4728113`（detached，`rel-v21` 线），不是发布头。**
发布头是远端 `master = 09ccf26`。我在 `09ccf26` 的干净 `git archive` 导出里逐条跑过页面入口。

### 1.1 改之前，哪些指错、哪些没指错

| 页 / 节 | 页面写的入口 | 在它指的提交上的真实结果 | 判定 |
| --- | --- | --- | --- |
| CROSSCHECK §入口 | `git archive 36924d8 \| tar -x -C /var/tmp/v34-verify && cd …` + `node scripts/check-pose-anchor.mjs` | `tar: /var/tmp/v34-verify: Cannot open: No such file or directory`，`&&` 短路，**rc=2**，脚本根本没跑 | **指错（撞墙）** |
| CROSSCHECK §入口 正文 | 「照上一版回执在 `9c84d5f` 上跑这一步会直接失败」 | 我在 `9c84d5f` 导出里实测：`node scripts/check-pose-anchor.mjs` → **rc=0**（那一版有这脚本，只判 A）；`npm run check:pose` → **rc=1** `Missing script` | **说法不完整**（会把读者引到「我的检出坏了」） |
| CROSSCHECK §7 | 正文说「又把 `6ac2dfb` 导到 `/var/tmp/v34-verify`」，块里只有 `$ cd … && node …` | 命令本身在 `@6ac2dfb` 上 **rc=0**；但没有解包步骤，且 `/var/tmp/v34-verify` 已被删 | 命令对、**步骤不全** |
| CROSSCHECK §8.7 | `git archive ed70786 \| tar -x -C /var/tmp/v34-final` + 四条 `node …` | 四条在 `@ed70786` 上全 **rc=0**；`tar -x -C` 因目录不存在而失败 | 命令对、**解包行撞墙** |
| RELEASE §5 | `cd /var/tmp/v34clean2` + 带 `CHROME`/`PLAYWRIGHT_MODULE` 的门禁 | `cd: No such file or directory`；且**这一节没写该在哪个提交上跑** | **指错（撞墙）** |
| RELEASE §8.5 | `导出方式：git archive fa35066 → /var/tmp/v38-pub` | 门禁在 `@fa35066` 上 **rc=0**（`通过：…` 那行真的打印了）；但没写 `mkdir`，照抄解包会失败 | 命令对、**解包行撞墙** |
| RELEASE §8.7 正文 | `[夜间出口计划页](夜间出口.md)` | 该路径不存在，真实文件是 `docs/plan/夜间出口.md`（**404**） | **指错（链接）** |
| `docs/project-status.md:38-44` | `npm run verify` 等一组 | 在**有 `node_modules`** 的树里全 **rc=0**；干净检出里 **rc=2**（`ENV_UNAVAILABLE`，不是红） | 页面写了 `npm ci` 前置，**不算指错**，但「不装会得 rc=2」没写，见 §4 |

另外查了：页面里所有 `node scripts/*.mjs` 与 `npm run *` 引用的脚本/script 在 `09ccf26` 上**全部存在**（机械扫过，0 处缺失）。所以这一片的病只有「解包 / 路径 / 提交」这几类，没有「引用了不存在的脚本」。

### 1.2 改之后（`npm run check:entries` 终端原文，`@ad6fb2f`）

```
PASS     CROSSCHECK §入口          rc=0     判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
PASS     CROSSCHECK §7 重跑        rc=0     判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
PASS     CROSSCHECK §8.7 重跑      rc=0     判定：PASS —— 四条都成立（772 用踝宽、滑块全域追不平、过道宽是别一个量、床宽有上限）。
PASS     CROSSCHECK §8.7 同屏另外两条  rc=0     判定：PASS —— 所有相对链接都存在
PASS     RELEASE §5              rc=0     通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px
PASS     RELEASE §8.5            rc=0     通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px
TOTAL PASS：6/6 条入口都在各自提交上按页面写的码退出
```

逐条对应的提交：`36924d8`（§入口）、`6ac2dfb`（§7）、`ed70786`（§8.7）、`c888a29`（RELEASE §5）、`fa35066`（§8.5）。

**注意 `6ac2dfb` 不是 `ed70786`。** 这一点是我自己的表先写错、被检查抓出来的：CROSSCHECK §7 钉的是 `6ac2dfb`，
`ed70786` 是 §8.7 那一节。检查报 `该节正文没写 git archive <提交>` 之后我才分清了这两节。

## 2. 改了什么（6 个文件，368 行）

| 文件 | 改动 |
| --- | --- |
| `evidence/.../v34/CROSSCHECK.md` | §入口 / §7 / §8.7 三处解包行都改成「`mkdir -p` → `git archive \| tar -x` → `cd`」；`9c84d5f` 那句拆成三行表（`node` 入口 rc=0 / `npm run check:pose` rc=1 / B 段不存在）；顶部指向新的自检入口 |
| `evidence/.../v34/RELEASE.md` | §5 换成自包含四步并声明 `c888a29` 是本轮收尾提交；§8.5 补 `mkdir -p`；写清「换 Chromium 会让像素门报红」；修 404 链接 |
| `evidence/.../v34/ENTRY-SELFCHECK.md` | 新增。逐条读数、改前改后对照、三条红臂原文、粘贴实测、剩下的墙 |
| `scripts/check-reader-entries.mjs` | 新增。`npm run check:entries` |
| `scripts/check-doc-links.mjs` | 把三份回执页加进默认清单（原来只查 15 个 docs 文件，回执里的链接从来没被查过） |
| `package.json` | 加 `check:entries` |

**没动的**：任何判据、任何几何数字、六张已发布 PNG、`check-pose-anchor.mjs`、`exit-passage.mjs` 的判定、
`4728113` 那条本地 `rel-v21` 线、`cand-v34-night-exit` 分支。`9c84d5f` / `47b6859` 作为历史对照的引用全部保留 ——
删掉入口也算「让它消失」，这里不删。

## 3. 那条机械检查，与它的红臂

`scripts/check-reader-entries.mjs`：**提交号从页面正文里读**（`git archive <sha>`），不是从脚本的表里读；
解包到 `.tmp/reader-entries/<提交>`，按页面写的命令原样跑，逐节报 PASS / FAIL / UNKNOWN。
表里的 `commit` 只用来判「这节该在哪个提交上成立」，执行目录永远是**页面那个 sha**。

三档的含义写死在输出里：`PASS` 按预期退出；`FAIL` 跑不通或页面钉错提交；**`UNKNOWN` 一律让总退出码变 1**。

### 红臂 1 · 把某页的入口改错一个 sha

```
$ sed -i 's/git archive ed70786/git archive 36924d8/' evidence/2026-11-29-4460/v34/CROSSCHECK.md
$ TMPDIR=/var/tmp node scripts/check-reader-entries.mjs
PASS     CROSSCHECK §入口          rc=0     …
PASS     CROSSCHECK §7 重跑        rc=0     …
FAIL     CROSSCHECK §8.7 重跑      rc=-     页面钉 36924d8，入口该在 ed70786 上成立 —— 页面这节指错了提交
FAIL     CROSSCHECK §8.7 同屏另外两条  rc=-     页面钉 36924d8，入口该在 ed70786 上成立 —— 页面这节指错了提交
PASS     RELEASE §5              rc=0     …
PASS     RELEASE §8.5            rc=0     …
TOTAL FAIL：4/6 按预期；2 条入口在它指的提交上跑不通
RED1_RC=1
```

复原后再跑：`TOTAL PASS：6/6`，`RC=0`。

### 红臂 2 · 缺浏览器时不许报绿

```
$ env -u CHROME HOME=/tmp/nohome TMPDIR=/var/tmp node scripts/check-reader-entries.mjs
…
UNKNOWN  RELEASE §5              rc=-     找不到本页写的 headless-shell：设 CHROME，或装 ~/.cache/hypermaker-chrome/
UNKNOWN  RELEASE §8.5            rc=-     找不到本页写的 headless-shell：设 CHROME，或装 ~/.cache/hypermaker-chrome/
TOTAL UNKNOWN：4/6 按预期；2 条无法判定（缺浏览器或依赖）—— 这不是绿
RED2_RC=1
```

### 红臂 3 · 在一个导出目录里跑它

```
$ cd <git archive 导出目录> && node scripts/check-reader-entries.mjs
UNKNOWN  无法判定：/…/new 不是 git 仓库（或没有 git）。
         这条检查要用 `git archive <提交>` 取历史版本；在导出目录里跑它证明不了任何事。
         请在仓库里跑：npm run check:entries（它需要 .git，不适用于 git archive 导出目录）
TOTAL UNKNOWN：0 条得到判定 —— 这不是绿
RED3_RC=1
```

这条是写完才发现的：第一版用 `git -C <ROOT> rev-parse --git-dir` 判「有没有仓库」，而它会**往上找到外层仓库**，
于是在一个嵌在仓库里的导出目录里自称「有 .git」，拿外层的历史填内层，报出 6 条看似验证过的读数。
现在是 `fs.existsSync(path.join(ROOT,'.git'))`，只认本目录自己的仓库。

### 假阳性怎么处理

不确定就报 `UNKNOWN` + 退出码 1，让它**不可能**被当成绿。宁可让 CI 红着要人看，不默认绿。

## 4. 页面块整段粘贴的实测（在取回来的那份 `ad6fb2f` 上）

不是只按命令跑，是把页面那段**原样整段**贴进 `bash`（连注释一起）：

```
$ bash -e -c '<CROSSCHECK §入口 那 5 行>'
判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
RC=0

$ bash -c '<RELEASE §5 那 7 行>'
通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px；/var/tmp/rv-pub-check
PASTE_RC=0
```

## 5. 这一片之后，读者照页面复现不会撞到的第一堵墙

**不会撞到的那一堵**：`/var/tmp/*` 目标目录不存在导致解包当场失败。
五处解包入口（CROSSCHECK §入口 / §7 / §8.7，RELEASE §5 / §8.5）现在每处都自带 `mkdir -p`，
且都先 `cd "$(git rev-parse --show-toplevel)"`（`git archive` 要能看见那个提交）。
`RELEASE` §8.7 那条 404 链接也修了，三份回执页的链接现在纳入 `check-doc-links`。

**还剩的墙，按读者会先撞到的顺序**：

1. **`RELEASE` §5 与 §8.5 要浏览器，页面给的是这台机器的路径**（`/mnt/d/vibe/mycar/node_modules/playwright`、
   `~/.cache/hypermaker-chrome/…`）。别人照抄会 `ENV_UNAVAILABLE`（rc=2）。页面已写明 rc=2 既不是红也不是绿，
   但「换一台机器怎么跑」仍要自己想办法 —— 这一片没解决。
2. **§8.5 的绿绑在那份 headless-shell 上**。换 `~/.cache/puppeteer/…` 那份跑，六张 PNG 全报
   「已提交 X vs 现渲 Y」`FAIL`。这是像素层判据本身的性质（我这片真踩到了），页面现在把它写成已知坑，但没消除。
3. **`docs/project-status.md:38-44` 那组 `npm run …`** 需要先 `npm ci && npx playwright install chromium`。
   干净检出里直接跑是 rc=2 而不是红；页面写了安装那一步，没写「不装会得到 rc=2」。
4. **`docs/plan/` 里几条 `node scripts/render.mjs …`** 这类会写 `.tmp/…` 的入口，这一片**没有逐条跑过**。
   没跑过的不写成通过 —— 这是下一步能继续的活。

## 6. 我那两处自己犯的错（都记在这里）

- 表里把 CROSSCHECK §7 的提交写成 `ed70786`，实际页面钉的是 `6ac2dfb`。是检查自己报出来的。
  说明这条检查对我这张表也有约束力，不只是对页面。
- 第一版用 `rev-parse --git-dir` 判仓库存在性，在外层仓库里的导出目录上会假阴/假阳。已改成只认 `ROOT/.git`。

## 7. 边界

只处理「入口指错」这一类。放物落点、侧门开口宽度、承载、实车通行、抓稳——全部没碰（那是用户口子）。
没重做 v33/v34 几何结论；没动 `check-pose-anchor.mjs` 的判据与六张 PNG；没有 force。

用户口子仍是那三条：本车侧门开口 x 区间、门槛离地高度、座椅靠背横向宽度。
