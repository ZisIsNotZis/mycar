[English](README.md) | **简体中文**

<img src="assets/logo.svg" alt="my car" width="200">

# my car

**外面小，里面大** —— 一辆会在通勤、会客、观影、露营和睡觉之间变形的跨界房车。

**当前进度：4460 mm 的「常规 / 升顶站立 / 对坐」三个停稳状态通过侧剖几何端点复验。** 对坐的横向位是真的：两个人的横坐标参与落定，并有**人×人的碰撞约束**；判据 C3·人人 读落定后的三维净距（325 mm），并能因「人」报红。横位本身是**座位布置**（一人一座 450 → 各偏 225），不是碰撞算出来的 —— 端点态碰撞位移为 0，碰撞管的是「不许叠、挤了就报红」。侧剖里两具身体前后相叠是中剖投影，三维逐对无重叠。**大床现在是端点**（v22）：顶棚成了实心体，躺姿头顶余量 860 mm（观影态 340 mm），判据 C3·躺姿 能因「头撞顶」报红。躺着的身体包络 1786 mm，床面空着 984 mm —— 最先卡住的是头顶，不是床长。其它预设仍可探索，未纳入验收。这是概念蓝图，不是实车、运动避碰、道路安全或可制造性验证。[项目状态](docs/project-status.md) · [对坐横向实证与复跑](docs/plan/4460-端点复验.md#对坐v21-横向位进模型)

## 快速开始

**试走上铺：** 打开 [上铺通路 v28](上铺通路-v28.html)，点「足先返回顶踏」，逐步看左脚找踏点、双脚到位和移髋。手机上滚到动作图，「上个阶段／下个阶段」就在图下；可切换侧视与俯视，不会重置动作。切换「没有顶踏」可以复现停在哪里。只核对顶踏到铺边的局部动作，没有接通地板或躺位。

不用安装或构建。解压仓库后可直接打开整车蓝图，也可单独试走下面的通路页（保留仓库文件结构）：

```bash
git clone https://github.com/ZisIsNotZis/mycar.git
cd mycar
xdg-open 蓝图-v27.html        # macOS 用：open 蓝图-v27.html
```

> 打开 **`蓝图-v27.html`**，点「紧凑 4460 → 升顶」。在图上方切换上铺参考身高，展开「上下铺入口」看现有铺板为何挡住去路和回路；再点「升顶站立」核对收板后为何也不能登铺。[身高对照、入口读图和复验](docs/plan/上铺身高与入口.md)

选「紧凑 4460」，再在「预设」里依次走：**常规 → 升顶站立 → 对坐 → 大床 → 大床观影**。
按钮下写着「切换中」时先不要读判据；停稳后状态栏会明确区分：**本路径端点**（全过）、
**几何约束未满足**（点名哪几条）、**本布局未纳入** / **几何已改**（参数不是本轮验收那组），以及**有件长成 0**（参数使一个部件退化消失）。
对坐时状态栏还会给一行转身读数；想看它报红，把「后脚坑加长」`x13` 从 410 改到 380 ——
同一帧静态净距仍有 321 mm，但转身只余 46 mm，`C25·转身` 会点名。
展开「查看各项几何判据」可核对尺寸。右栏仍可修改参数和机构状态。

## 现在能做什么

- **一份几何，两处使用。** `derive()` 产出零件；`draw()` 画它，`checks()` 校验同一批对象——没有第二份数学。这是项目的一条硬规矩，起因是旧引擎积累过 30 多处几何与校验不一致。
- **三层零坐标链。** 底盘（层A）、座舱（层B）、升顶（层C）各自是一条首尾相接的链，所以车长 `L` 是派生量；不同层和活动件仍要做相交检查。
- **机构状态是开关，不是参数。** 前排旋转、二排放平、可翻件角度、升顶高度组合成 8 个预设，切换走 760ms 缓动。
- **5 个布局快照**一键套用整套参数，保留机构状态。默认长度来自底盘链；4350、4080 仍是实验布局。
- **人是物理算出来的，不是画出来的。** 6 个带半径粒子的 PBD 布偶（踝/膝/髋/肩/头/趾）在重力下落定，压得动软垫、压不进硬实心体；关节可以用鼠标拖。判据和物理共用同一个碰撞内核。
- **C1–C22 硬判据 + C3·人人**：链完整性、高度栈、床面连续、腿托顶住前排、床长、站立净空、溃缩结构上下两排、膝前净空、骨架自洽、电池体积……；C3·人人 查对坐两人的三维净距（能因「人」报红）；C3·躺姿 查躺姿头顶 × 顶棚实体（能因「头撞顶」报红）；**C25·转身** 让前排原地转 180°，量**途中**最紧的一瞬（v24，能在静态仍绿时单独报红）。
- **缩小优化器。** `scripts/shrink.mjs` 在参数域里找"八个预设全部判据通过"的最短车长，并报出"每个参数再缩 10mm 会死在哪条判据"。
- **能出 3D。** `scripts/export-glb17.mjs` 把派生几何挤成 glTF；Blender 脚本负责静帧出图和 99.5 秒、带双语烧字幕的旁白影片。

## 架构

```
蓝图-v27.html            当前入口：上铺参考身高与上下铺入口核对
蓝图-v26.html            上铺参考人体的纵向躺姿包络
蓝图-v25.html            上铺躺姿与板下坐姿的两层净空
蓝图-v24.html            「坐着转身」判据 C25·转身、零长度几何处理
蓝图-v23.html            切换途中能读懂谁上下车（D71），保留以便它的证据仍可复跑
蓝图-v22.html            大床成为端点：顶棚进碰撞，C3·躺姿 能因「头撞顶」报红
蓝图-v21.html            已发布基线：三个端点在这里冻结（不要改它的字节，门禁拿它比读数）
蓝图-v18.html            上一版入口：保留作对照（无横向自由度，对坐不作端点）—— 必须是发布字节 c7ac29dd
蓝图-*.html              v1–v17 历史版本，只作考古，不修改
scripts/                 无头校验、优化器、glTF 导出、Blender 静帧与影片
docs/design/             设计 SSOT：整车设计、决策记录、工具设计、影片脚本
docs/plan/               待执行的验收工作
scripts/analysis/        离线几何分析（共面可行性、所需横向偏移）
.scratch/                历史工作记录；部分已入库，本轮的临时探针没有
assets/logo.svg
```

这张页面是蓝图工具的几何实现；整车设计真值在 `docs/design/`。它暴露 `window.MY`（`derive`、`checks`、`draw`、`settle`、`PRESETS`、`LAYOUTS` 等），无头脚本据此驱动它：Playwright 打开文件，调用和界面同一批函数，导出测量数据或 glTF，Blender 再消费烘焙好的帧。页面之外没有任何地方重新实现一遍几何。

- `docs/design/整车设计.md` —— 整车设计 SSOT：尺寸包络、机构状态、座舱、储物、判据。
- `docs/design/结构决策.md` —— 已拍板的边界及理由（`D1`–`D70`），含被否掉的分支。
- `docs/design/蓝图工具.md` —— 引擎约定与无头验证配方。
- `docs/design/介绍视频脚本.md` —— 影片：11 镜分镜、旁白与工具链。

## 开发

HTML 页面本身零依赖，双击就能看。无头复验需要 Node 20+ 与 Playwright（带一份 Chromium）。

```bash
npm ci                          # 按 package-lock.json 安装钉住的 Playwright（1.65.1）
npx playwright install chromium # 下载配套的 Chromium（已有可跳过）
npm run env                     # 打印发现了什么，不启动浏览器
npm run verify                  # 对坐门禁：退出 0 通过 / 1 判据失败 / 2 环境不可用
npm run verify:bed              # 大床端点 + 两条界面可达红（压低顶棚、压短床面）
npm run neg:bed                 # 五条负控：把判据弄坏，每条都必须退 1
node scripts/neg-runner-selftest.mjs   # 负控分类器自测（判据红 / 异常退出 / 被杀 / 环境）
npm run render                  # 三个端点：13 个状态、7 组断言
npm run check:docs              # 交付文档里的相对链接都存在
npm run check:analysis          # 离线几何：共面可行性、所需横向偏移、大床床位账
```

`package.json` 里 `playwright` 是不带 `^` 的确切版本，锁文件把它钉到具体 tarball，所以新克隆装到的是**产出这批证据的同一份构建**。`npm install` 也能用，但可能改锁文件；`npm ci` 遇到不一致会直接报错，而不是悄悄漂移。

依赖位置不写死。`scripts/lib/playwright.mjs` 找模块的顺序是 `PLAYWRIGHT_MODULE` → `playwright` → `playwright-core`；找浏览器的顺序是 `CHROME` → Playwright 自带下载 → `~/.cache/ms-playwright` / `~/.cache/puppeteer` → `PATH` 里的 `chrome`/`chromium`。要用别处的安装就指过去：

```bash
PLAYWRIGHT_MODULE=/abs/path/node_modules/playwright \
CHROME=/abs/path/chrome \
  npm run verify
```

**退出码是契约的一部分**：`0` 全部通过，`1` 判据失败（或页面报错），`2` 环境不可用 —— 没装 Playwright、没浏览器、或浏览器死了（启动阶段**或运行中**：`Target closed`、`browser has crashed`、SIGABRT）。`2` 永远不是几何结论，也不代表测到了数：宿主吃紧时 Chromium 会被杀，重跑才对。断言失败仍然是 `1` —— 分类器只匹配「浏览器死亡」这类信息，不会把真的判据失败吞掉。

下面的优化、导出和 Blender 命令是历史 v17 工具链，不是 v18/v21 门禁。

```bash
# 从按钮复验三个端点，输出截图与 measurements.json
node scripts/render.mjs 蓝图-v22.html /var/tmp/mycar-4460-v22

# 对坐：一条命令判定（对坐绿 / 同中线红 / 碰撞自证真的推开 / 无回归），退出码即结论
node scripts/verify-face-v21.mjs

# 历史 v17 最小车长搜索（确定性；八个预设必须全绿）
node scripts/shrink.mjs

# 派生几何 → glTF
node scripts/export-glb17.mjs /tmp/mycar-glb17/4460.glb --layout=紧凑 --mode=大床

# 静帧：glb → Blender（Cycles）→ 拼图
blender -b -P scripts/blender-render.py -- /tmp/mycar-glb /tmp/mycar-glb/png 2 1000
python3 scripts/contact-sheet.py /tmp/mycar-glb/png /tmp/mycar-glb/sheet.png

# 影片：烘焙帧 → Blender 渲染 → 旁白/配乐/音效 → 字幕
node scripts/bake-frames17.mjs /tmp/mycar-film/frames.json
bash scripts/film-finish.sh
```

当前门禁和限制见 [4460 端点复验](docs/plan/4460-端点复验.md)。跑完要实际看图。`check.mjs`、`audit.mjs` 和 `bake-frames.mjs` 仍面向旧接口。

## 参与

先读 [CONTRIBUTING.md](CONTRIBUTING.md)。设计改动需要项目所有者拍板；代码和工具修复欢迎提交，但要带证据（一张渲染图、一个实测数字、一条失败的判据）。

## 路线图

**已实现**

- v18 端点复验基于 v17 引擎：零坐标链、派生尺寸、机构预设、布局快照。
- PBD 布偶（可拖、可丢），绘制、判据和 3D 导出共用同一份状态。
- C1–C22 判据，含溃缩结构上下两排与膝前净空——正是挡住"擦边"取巧的那两条规则。
- 确定性的缩小实验及其布局（紧凑 4460 / 更紧 4350 / 无下限 4080）。
- glTF 导出、Blender 静帧，以及带旁白和双语字幕的 99.5 秒介绍片。

**计划中**

- 真实车身曲面与轮包造型；现在还是盒子拼出来的。
- 更好的座椅几何（现在是带坐垫的木板）和影片景深。
- 正视与俯视图——侧视剖面表达不了车宽、吊柜和幕布这些横向信息。
- 三维工程图、样车与供应链：尚未开始。

远期愿景：这个单文件引擎长成真车建造的尺寸权威——每个零件、每条判据、每个机位都读同一份几何，设计一改，图纸、校验和影片同时跟着变。

## 许可

[GNU Affero General Public License v3.0](LICENSE.md) —— Copyright © ZisIsNotZis。
