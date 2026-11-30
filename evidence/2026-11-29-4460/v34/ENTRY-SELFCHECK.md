# 读者入口自检（`npm run check:entries`）

这一页只说一件事：**本目录两份回执里，凡是教读者「在某提交上跑某命令」的地方，现在逐条在真导出里跑过一遍。**
它不重算任何几何、不评价任何结论，也不替代 [CROSSCHECK](CROSSCHECK.md) 与 [RELEASE](RELEASE.md) 里的门禁。

脚本：`scripts/check-reader-entries.mjs`。提交号是**从页面正文里读出来的**，不是从脚本里读的 ——
所以在页面里把 `git archive <sha>` 改错一个提交，这条检查就会红。

## 1. 逐条读数（终端原文，`TMPDIR=/var/tmp node scripts/check-reader-entries.mjs`）

```
PASS     CROSSCHECK §入口          rc=0     判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
PASS     CROSSCHECK §7 重跑        rc=0     判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
PASS     CROSSCHECK §8.7 重跑      rc=0     判定：PASS —— 四条都成立（772 用踝宽、滑块全域追不平、过道宽是别一个量、床宽有上限）。
PASS     CROSSCHECK §8.7 同屏另外两条  rc=0     判定：PASS —— 所有相对链接都存在
PASS     RELEASE §5              rc=0     通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px
PASS     RELEASE §8.5            rc=0     通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px
TOTAL PASS：6/6 条入口都在各自提交上按页面写的码退出
```

逐条对应的是：`@36924d8`（CROSSCHECK §入口）、`@6ac2dfb`（§7）、`@ed70786`（§8.7 四条）、
`@c888a29`（RELEASE §5）、`@fa35066`（§8.5）。每条都先 `git archive` 解包到 `.tmp/reader-entries/<提交>` 再跑。

## 2. 这一片修了什么（只修「入口指错」这一类）

| 位置 | 改前 | 改后 | 为什么（都是亲测的） |
| --- | --- | --- | --- |
| CROSSCHECK §入口 | `git archive 36924d8 \| tar -x -C /var/tmp/v34-verify && cd …` | 先 `mkdir -p`、`cd "$(git rev-parse --show-toplevel)"`，再解包、再 `cd` | 目标目录不存在时 `tar` 报 `Cannot open: No such file or directory`，`&&` 短路，读者第一句就撞墙 |
| CROSSCHECK §7 | 正文说「又把 `6ac2dfb` 导到 `/var/tmp/v34-verify`」，但块里只有 `cd` 与命令 | 补上 `mkdir -p` + `git archive 6ac2dfb \| tar -x` 两行 | 读者复现那四条读数时不只要 `cd`，还要先有那个目录 |
| CROSSCHECK §入口 那句「在 `9c84d5f` 上跑会直接失败」 | 一句话把两种情况混在一起 | 改成三行小表：`node …/check-pose-anchor.mjs` 在 `9c84d5f` 上**rc=0**（只判 A）；`npm run check:pose` **rc=1** `Missing script`；B 段不存在 | 原句不假但不精确。读者按「会失败」去跑 `node` 入口，会看到一个 rc=0 然后以为页面在骗人——两件不同的事必须分开写 |
| RELEASE §5 跑法 | `cd /var/tmp/v34clean2`（该目录早已不存在，我 `cd` 过：`No such file or directory`） | 自包含四步：`cd` 到仓库根 → `mkdir -p` → `git archive c888a29 \| tar -x` → `cd` 后跑门禁；并声明「本节没有钉死提交，`c888a29` 是本轮收尾提交」 | 照抄第一句就失败。原页又没写这段该在哪个提交上跑，读者无从选择 |
| RELEASE §5/§8.5 浏览器 | 没写「换浏览器会红」 | 写明：`CHROME` 指哪份像素就按哪份算，用 puppeteer 那份跑 §8.5 会让「六张 PNG 必须等于现渲」报 `FAIL`，错的不是图 | 这一条是这一片真踩到的：同一提交、同一脚本，只换 `CHROME`，六张图全报「已提交 X vs 现渲 Y」 |
| RELEASE §8.5 导出行 | `导出方式：git archive fa35066 → /var/tmp/v38-pub`（无 `mkdir`） | 两行可粘贴的 `mkdir -p` + `git archive`；门禁块前面再写一遍同样两句 | 同一类：`tar` 不建目录 |

**没有动的**：任何判据、任何几何数字、六张已发布 PNG、`check-pose-anchor.mjs`、`exit-passage.mjs` 的判定；
`9c84d5f`、`47b6859` 作为历史对照的引用全部保留（删掉入口也是一种「让它消失」，这里不删）。

## 3. 红臂

**红臂 1（把某页的提交改错一个 sha）** —— 把 CROSSCHECK §8.7 的 `git archive ed70786` 改成 `36924d8`：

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

复原（`cp` 回原文）后再跑：`TOTAL PASS：6/6`，`RC=0`。

**红臂 2（不确定时报「无法判定」，不报绿）** —— 拿掉页面写的那份 headless-shell：

```
$ env -u CHROME HOME=/tmp/nohome TMPDIR=/var/tmp node scripts/check-reader-entries.mjs
…
UNKNOWN  RELEASE §5              rc=-     找不到本页写的 headless-shell：设 CHROME，或装 ~/.cache/hypermaker-chrome/
UNKNOWN  RELEASE §8.5            rc=-     找不到本页写的 headless-shell：设 CHROME，或装 ~/.cache/hypermaker-chrome/
TOTAL UNKNOWN：4/6 按预期；2 条无法判定（缺浏览器或依赖）—— 这不是绿
RED2_RC=1
```

**红臂 3（在一个 `git archive` 导出目录里跑它）** —— 它需要 `.git`，不能说绿：

```
$ cd <某个 git archive 导出目录> && node scripts/check-reader-entries.mjs
UNKNOWN  无法判定：/…/new 不是 git 仓库（或没有 git）。
         这条检查要用 `git archive <提交>` 取历史版本；在导出目录里跑它证明不了任何事。
         请在仓库里跑：npm run check:entries（它需要 .git，不适用于 git archive 导出目录）
TOTAL UNKNOWN：0 条得到判定 —— 这不是绿
```

这一条是写完脚本才发现的：第一版用 `git -C <ROOT> rev-parse --git-dir` 判断「有没有仓库」，
而它**会一路往上找到外层仓库** —— 在一个嵌在仓库里的导出目录中会自称「有 .git」，
然后拿外层的历史去填内层，报出 6 条看似经过验证的读数。现在只认本目录自己的 `.git`。

**这说明检查本身的盲区在哪**：它只判「页面写的入口在页面写的提交上能不能跑」。
页面若两处**一起**写错（提交与命令都改），它只能判到「跑不通」或「跑通了但不是这一片要的门」——
`36924d8` 上 `node scripts/check-pose-anchor.mjs` 也是 rc=0，因为那版也有这条门。
所以「绿」在这里的含义是**入口自洽**，不是「结论正确」。

## 4. 页面块整段粘贴的实测

不是只按命令跑，是把页面那段**原样整段**贴进 `bash`（含注释）：

```
$ bash -e -c '<CROSSCHECK §入口 那 5 行>'
判定：PASS —— A（脚端定位）与 B（页面↔数据同一帧）都成立。
RC=0

$ bash -c '<RELEASE §5 那 7 行>'
通过：v27 导出逐项一致、假设全为虚线+斜线、图上无门、输入全标来源、滑块真改结论、打印比例不变形、文字不压不叠、320 与 661–900 px；/var/tmp/v34-pub-check
PASTE_RC=0
```

## 5. 这一片之后，读者照页面复现时不会撞到的第一堵墙

**不会撞到的第一堵墙**：`/var/tmp/*` 目标目录不存在导致解包当场失败。
`CROSSCHECK` §入口、§7、§8.7 与 `RELEASE` §5、§8.5 五处入口，现在每一处都自带 `mkdir -p`，
且都先 `cd` 到仓库根（`git archive` 要能看见那个提交）。

**还剩的墙（按读者会先撞到的顺序）**：

1. **`RELEASE` §5 与 §8.5 需要浏览器**。干净检出里没有 `node_modules`，页面给了 `PLAYWRIGHT_MODULE`/`CHROME` 的指法，
   但那两个路径是**这台机器上的**（`/mnt/d/vibe/mycar/node_modules/playwright`、`~/.cache/hypermaker-chrome/…`）。
   别人照抄会 `ENV_UNAVAILABLE`（rc=2）。页面现在写明 rc=2 不是红也不是绿，但「换一台机器怎么跑」仍要自己想办法。
2. **`RELEASE` §8.5 的绿绑在那份 headless-shell 上**。换浏览器像素就换一套，六张 PNG 那条会报红。
   这是判据本身的性质（像素层比较），不是入口问题；页面已把它写成已知坑，但没消除它。
3. **`docs/project-status.md:38-44` 那组 `npm run …`** 需要先 `npm ci && npx playwright install chromium`。
   本机是拿工作树的 `node_modules` 跑的，干净检出里直接跑是 rc=2。那一页写了安装那一步，但没写「不装会得到 rc=2 而不是红」。
4. **`docs/plan/` 里几条 `node scripts/render.mjs …` 与 `node scripts/check-*.mjs`** 会往 `.tmp/…` 写；
   它们不建目录的行为与本次修的不是同一类（脚本自己 `mkdir`），这一片没有逐条跑过——**没跑过的不许写成通过**。

## 6. 这片没做的

- 没有重跑 v33/v34 的几何结论，没有动承载/实车通行/侧门宽度那三条用户口子。
- 没有动 `check-pose-anchor.mjs` 的判据，没有动六张 PNG。
- 没有 force，没有改写任何已发布历史；`4728113` 那条本地 `rel-v21` 线仍未动、未 push。
