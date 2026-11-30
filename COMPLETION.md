# 收口清单 · 片 #4576（读者入口第二轮）

**这不是整车完成声明。** 本文件只登记这一片（撤掉一条不可复现的判据、修两处「照抄就撞墙」的入口、
让入口自检不再假绿）交了什么、读者怎么验、以及明确**未验**的东西。

- 范围回执（详细读数、逐份 rc 表、四条红臂原文）：`.scratch/4537c-entries-2/RESULT.md`
- 分支：`cand-4537c-entries`（**master 未动**，仍是 `38ffc32`）

## 1. 读者从哪儿开始

```
git fetch origin cand-4537c-entries
export E=/var/tmp/mycar-8708c74 && rm -rf "$E" && mkdir -p "$E"   # 先建目录：`tar -x -C` 到不存在的目录会 Cannot open，rc=2
git archive 8708c74 | tar -x -C "$E"                              # RELEASE §8.5 的入口钉这个提交
cd "$E"
npm ci                                                            # 不装依赖 → rc=2（页面已写明）
node scripts/check-exit-v34.mjs /var/tmp/mycar-out
```

`8708c74` **只在分支上**，不在发布头。这是已知不一致，见 §4。

自检入口（整片的总检查，跑在本分支上）：

```
export CHROME="$HOME/.cache/hypermaker-chrome/chrome-headless-shell-linux64/chrome-headless-shell"
export PLAYWRIGHT_MODULE=<你自己的>/playwright/index.mjs     # 必须指文件，指目录报 ERR_UNSUPPORTED_DIR_IMPORT
node scripts/check-reader-entries.mjs
```

期望 `TOTAL PASS：7/7`、`rc=0`，且首行打印导出位置「上层无 node_modules / .git」。
不给依赖：4/6 PASS + 2 `UNKNOWN`、`rc=1` —— **非绿是设计**，不是待修的缺口。
导出目录指回仓库内：全 `UNKNOWN`（Node 会向上越界解析 `node_modules`，读者在别处得不到）。

## 2. 这一片改了什么（都实测）

1. `check-exit-v34.mjs`：撤「已提交 PNG 必须等于现渲」这条**断言** → 报告项。接替它的是两条可复现的：
   图内文字（读 `#draw` 的 `<text>` 与 `#drawNotes`）、仓库 PNG 与 §8.2 账目相等。
   依据：同提交同浏览器连跑 5 次 `desktop.png` 得到三种 SHA-256，0/5 等于已提交；
   且同一次生成的两张图（`05-假设-默认.png` 与 `desktop-figure.png`）同元素同状态差 1526 px。
2. `check-reader-entries.mjs`：导出默认 `/var/tmp`；从导出目录向上能到 `node_modules`/`.git` → `UNKNOWN`；
   每条入口先做依赖来源探针；`pinnedShas` 只认该节第一条 `git archive`。
   动机：上一版的 6/6 是嵌套目录造成的假绿（`require.resolve('playwright')` 越界找到父仓）。
3. 页面：`RELEASE.md` §8.5 改指 `8708c74`（`fa35066` 留作历史并标明哪一行已撤）、§5 说明
   `c888a29` 没有像素判据所以稳定绿、新增 §10；`docs/plan/4460-端点复验.md` v17/v18 各钉提交；
   `docs/project-status.md` 两处补「不装 `npm ci` 会得 rc=2」。

未动：`check-pose-anchor.mjs` 判据、六张已发布 PNG（一字节未改）、任何几何结论、任何放物/侧门/承载读数。

## 3. 这一片建立的判断

- **一条不可执行的断言不如两条可执行的。** 像素相等在本机不可能成立，所以它从来不是门；
  换成「图里写的字」与「图与账相符」之后，它才真的能拦住「换了图没改账」。
- **自检工具必须能说「我用了我拿不到的依赖」。** `UNKNOWN` 的存在就是这一片的交付物；
  把它改成默认绿，等于把假绿重新装回去。

## 4. 仍然开着的墙（不属本片）

1. 「图比页面旧」抓不住 —— 本机没有确定性截图环境，**不宣称抓住了**。
2. 图内只画头端 `◇头`，趾端只在注脚，与 `assets/v34-exit.js:126` 注释不符；改它要重出已发布 PNG（**用户口子**）。
3. `8708c74` 只在 `cand-4537c-entries`，索引 pin 仍指 `38ffc32`；待门禁语义稳定后一次 fast-forward。
4. 两份页面仍用本机绝对路径，本片只在旁边写「换成你自己那份」，未改成可移植发现逻辑。
5. `docs/plan/` 其它 `render.mjs` 入口未逐条跑过。
6. `docs/design/结构决策.md:960` 与今天实现的字面冲突（§8.8 已列，未改）。
7. `check-exit-v34.mjs` 打印的「见 RELEASE §8.8」是旧编号（应在 §10.1）；§8.5 钉的是 `8708c74` 那份导出，
   改 HEAD 修不到读者手里的字符串，故只在页面就地说明。

## 5. 未验（用户口子，本片一律未碰）

侧门开口 x 区间、门槛离地高度、座椅靠背横向宽度；承载、实车通行、抓稳；360×640 资产行在折下；
两条平局无实拍。
