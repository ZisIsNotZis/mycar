**English** | [简体中文](README.zh-CN.md)

<img src="assets/logo.svg" alt="my car" width="200">

# my car?
?
**Delivered scope (digital concept)**: blueprint v21–v27 and scenario pages v28–v34, the hosted evening-changeover v32 demo, and the concept demo / verification status page are done; the three 4460 mm settled endpoints pass side-section geometry re-checks. Physical verification (load-bearing, real vehicle, handholds, upper bunk) is not done. Itemized list and evidence: [COMPLETION.md](COMPLETION.md).?
?
**Small outside, big inside** — a camper concept that makes different uses of the same cabin when parked.

**Demo and what is verified** · [概念演示与验证状态](https://github.com/ZisIsNotZis/mycar/blob/cand-4537c-entries/docs/plan/%E6%A6%82%E5%BF%B5%E6%BC%94%E7%A4%BA.md) — one page with still pictures (no browser, no install): which cabin uses are *measured against a check that can go red* (green rows, each with its number and its evidence file), which are still *assumptions* (amber rows, each naming the missing input), and which are untested (grey rows).

**Verified so far.** the 4460 mm layout passed the side-section checks for three settled configurations: regular seating, pop-top standing, and face-to-face seating. Face-to-face is now a real lateral model: each person's depth coordinate takes part in the settle, person-vs-person collision is enforced, and the hard check `C3·人人` reads the settled 3-D gap (325 mm) and can turn red on a degenerate input. Big bed is an endpoint as of v22: the roof slab is a real solid, and `C3·躺姿` reads the lying head-to-roof headroom 860 mm
from it and can turn red. Note what the offset *is*: ±225 mm is the seating layout (a 450 mm seat each), not something collision produced — the collision displacement in the endpoint pose is 0. Collision's job is to forbid overlap and to go red when the two are forced together. The two bodies still overlap in the side view because it is a mid-plane projection; the 3-D pair check has no overlaps. **One more state exists and is not a pass:** a parameter can squeeze a body to zero length (e.g. `x10` = 0 leaves no high frunk section). That frame used to keep the previous "passed" title and throw inside the physics step; it now says which body vanished and why the numbers below are missing a part, and the page recovers when the number goes back. Other presets remain exploratory. This is not a vehicle prototype, motion-clearance test, road-safety assessment or manufacturing validation. [Project status](docs/project-status.md) · [Screenshots and reproduction](docs/plan/4460-端点复验.md)

## Quick start

**Walk through the evening changeover:** Open [v32 · Evening changeover](https://zisisnotzis.github.io/mycar/%E5%A4%9C%E9%97%B4%E8%BD%AC%E5%9C%BA-v32.html). Compare making the lower bed first with keeping the shared rear footwell available for the proposed upper bunk. See what has to move, where the lower bed blocks the route, and why the fold-out step is still a mock-up candidate rather than a second verified berth.

**One person, after parking:** Open [v33 · Solo overnight](一个人过夜-v33.html). Compare the small bed (keeps the forward-facing front seat, 2310 mm) with the big bed (2770 mm, front seat first turned aft), then the same small bed with the top raised but no upper deck. Two placements of one 300 × 200 × 120 mm bag are alternatives, not extra storage: one needs a foot moved, the other only fits beside the lying body. Door, threshold, night retrieval and bed-to-seat paths are still missing.

**Leaving at night:** Open [v34 · Night exit](夜里出口-v34.html). In v27 the sleeper lies head-to-tailgate, so leaving through the tail means passing your own head; head to rear trim is only 430 mm. Then move the sliders: every door opening, sill height and wall thickness is marked as an assumption. Two more blocks cover placing objects (neither v33 trial fits in this geometry) and list exactly which numbers are still missing before the side-door question can be answered at all. Load-bearing, real-vehicle passage and handholds remain untested.

**Compare access inside the vehicle:** Open [v31 · 上铺入口](上铺入口-v31.html) to compare the existing deck (`原布局`), side-folding steps (`靠边折踏`) and a freestanding lean-to ladder (`独立斜梯`). Change reference stature or position to inspect the first hold, first shoe placement and floor-space footprint. This is a parked envelope study, not a validated ascent or load assessment.

**From floor to top tread (local study):** Open [v30 · 地板到顶踏](上铺通路-v30.html) and use `下一步` (next) to see each foot and hand contact. Choose `缺少中继抓点` (missing intermediate handhold) to see where the model stops. This is a parked concept study, not a real-vehicle climbing guide.

**From bunk edge to lying down:** Open [v29 · 铺边进躺位](上铺通路-v29.html) to inspect the hand changes, shoes passing the deck edge, and each heel landing in order. The flat-shoe comparison stops at the deck edge. This page starts at the v28 seated endpoint and does not establish real-vehicle safety.

**Try the upper-bunk route:** Open [v28 upper-bunk route](上铺通路-v28.html), choose `足先返回顶踏` (feet-first return), and step through the first foothold and hip transfer. Choose `没有顶踏` to see where it stops with the tread missing. This checks the top tread to the bunk edge only, not a complete floor-to-berth route.

No install or build step. Open the full vehicle blueprint or the separate route page from a local copy (keep the repository files together):

```bash
git clone https://github.com/ZisIsNotZis/mycar.git
cd mycar
xdg-open 蓝图-v27.html        # macOS: open 蓝图-v27.html
```

> Open **`蓝图-v27.html`** and select `紧凑 4460` → `升顶`. Change the upper-bunk reference stature above the drawing and expand `上下铺入口` to see why the fitted deck blocks access in both directions. `升顶站立` stows the deck but leaves no upper berth to climb onto. [Stature comparisons, access limits, and checks](docs/plan/上铺身高与入口.md)

That is the whole product; nothing to install. The headless verification gates in **Develop** additionally need Node and Playwright.

Select `紧凑 4460` → `常规` (regular seating) → `升顶站立` (pop-top standing) → `常规` → `对坐` (face-to-face). Wait until `切换中` (transitioning) disappears. The status below the buttons distinguishes a verified endpoint, a failed check, an out-of-scope configuration, and a configuration where a part has been reduced to zero length. Expand `查看各项几何判据` to see the measurements behind the result.

## What it can do now

- **One geometry, two consumers.** `derive()` produces the parts; `draw()` renders them and `checks()` validates the same objects — there is no second copy of the math. This is enforced as a project rule after an earlier engine accumulated 30+ geometry/validation mismatches.
- **Three-layer zero-coordinate chains.** Chassis (layer A), cabin (layer B) and pop-top (layer C) are each a head-to-tail chain, so the car length `L` is derived; moving parts and cross-layer intersections still need checks.
- **Mechanism states are switches, not parameters.** Front-seat rotation, rear-bench fold, flip-panel angle and pop-top height combine into 8 presets with 760 ms eased transitions.
- **5 layout snapshots** load the full parameter set without changing the mechanism state. The default length is derived from the chassis chain; 4350 and 4080 are experimental.
- **Physical people, not drawn poses.** A 6-particle PBD ragdoll (ankle, knee, hip, shoulder, head, toe) settles under gravity against hard bodies and soft cushions; joints can be dragged. Checks and physics share one collision kernel.
- **C1–C22 hard checks plus `C3·人人`**, covering chain integrity, height stacking, bed continuity, leg-rest contact, bed length, standing headroom, crash-structure rows, knee clearance, skeleton consistency and battery volume; `C3·人人` is the person-vs-person 3-D gap in face-to-face seating and can fail on a degenerate input.
- **Size-reduction optimizer.** `scripts/shrink.mjs` searches the parameter domain for the shortest car that passes all eight presets, and reports which check blocks each further 10 mm.
- **3D out.** `scripts/export-glb17.mjs` extrudes the derived geometry to glTF; Blender scripts render stills and a 99.5 s narrated film with bilingual burned-in subtitles.

## Architecture

```
蓝图-v27.html            current entry: upper-bunk stature and access study
蓝图-v26.html            drawn longitudinal body envelope for the upper bunk
蓝图-v25.html            upper bunk and seated clearance below the bunk
蓝图-v24.html            seated-turn check C25·转身 and zero-length-body handling
蓝图-v23.html            readable transitions (D71), kept so its evidence stays reproducible
蓝图-v22.html            big bed becomes an endpoint; C3·躺姿 can go red
蓝图-v21.html            published baseline: the three endpoints are frozen here (do not edit; gates compare against it)
蓝图-v18.html            previous entry, kept for comparison (no lateral freedom; face-to-face was out of scope)
蓝图-*.html              archived v1–v17 iterations, kept for archaeology, never edited
scripts/                 headless verification, optimizer, GLB export, Blender stills and film
docs/design/             design SSOT (Chinese): vehicle design, decisions, tool spec, film script
docs/plan/               open verification work
scripts/analysis/        offline geometry analysis (coplanar feasibility, needed lateral offset)
.scratch/                historical work records; part is tracked, this round's probes are not
assets/logo.svg
```

The HTML page implements the blueprint; the vehicle design source of truth is under `docs/design/`. It exposes `window.MY` (`derive`, `checks`, `draw`, `settle`, `PRESETS`, `LAYOUTS`, …) so headless scripts can drive it: Playwright opens the file, calls the same functions the UI calls, exports measurements or glTF, and Blender consumes the baked frames. Nothing re-implements the geometry outside the page.

- `docs/design/整车设计.md` — vehicle design SSOT: envelope, dimensions, mechanism states, storage, criteria.
- `docs/design/结构决策.md` — decided boundaries and the reason for each (`D1`–`D68`), including rejected branches.
- `docs/design/蓝图工具.md` — engine conventions and the headless verification recipe.
- `docs/design/介绍视频脚本.md` — the film: 11 shots, narration and toolchain.

## Develop

The HTML pages need nothing at all — open the file. Headless scripts need Node 20+ and Playwright with a Chromium build.

```bash
npm ci                          # installs the exact pinned Playwright (1.65.1, from package-lock.json)
npx playwright install chromium # downloads the matching Chromium build (skip if you have one)
npm run env                     # prints what was found, without launching a browser
npm run verify                  # the face-to-face gate: exit 0 = pass, 1 = check failed, 2 = no environment
npm run verify:bed              # big-bed endpoint + two interface-reachable reds
npm run neg:bed                 # five negative controls: break the check, each must exit 1
npm run verify:swivel           # seated turn C25·转身: both directions, and it goes red on x13=380
npm run verify:degenerate       # a parameter that squeezes a body to zero length gets its own state, and recovers
npm run neg:degenerate          # five negative controls for that gate
node scripts/neg-runner-selftest.mjs   # classifier self-test: red / crash / killed / env
npm run render                  # the three endpoints: 13 states, 7 assertion groups
npm run check:docs              # every relative link in the shipped docs resolves
npm run check:analysis          # offline geometry: coplanar feasibility, needed lateral offset
```

`package.json` pins `playwright` to an exact version and the lockfile resolves it to a specific tarball, so a fresh clone installs the same build that produced the recorded evidence. `npm install` also works but may update the lockfile; `npm ci` fails loudly instead of silently drifting.

Nothing is hardcoded to one machine. `scripts/lib/playwright.mjs` looks for Playwright as `PLAYWRIGHT_MODULE` → `playwright` → `playwright-core`, and for a browser as `CHROME` → Playwright's own download → `~/.cache/ms-playwright` / `~/.cache/puppeteer` → `chrome`/`chromium` on `PATH`. To reuse an install elsewhere, point at it:

```bash
PLAYWRIGHT_MODULE=/abs/path/node_modules/playwright \
CHROME=/abs/path/chrome \
  npm run verify
```

**Exit codes are part of the contract:** `0` every check passed, `1` a check failed (or the page threw), `2` the environment is unusable — no Playwright, no browser, or the browser died (at launch, or mid-run: `Target closed`, `browser has crashed`, SIGABRT). `2` is never a geometry verdict and never means a measurement was taken: on a loaded host Chromium gets killed at startup or during a run, and retrying is the right response. A failed assertion stays `1` — the classifier matches browser-death messages only, and `node --test`-style failures are not swallowed.

The optimizer, export and Blender commands below are historical v17 tooling, not v18/v21 verification gates.

```bash
# Verify the endpoints through the UI; write screenshots and measurements.json
node scripts/render.mjs 蓝图-v22.html /var/tmp/mycar-4460-v22

# Face-to-face: one command, exit code is the verdict (green, degenerate-red, collision self-proof, no regression)
node scripts/verify-face-v21.mjs

# Historical v17 shortest-car search (deterministic; all eight presets must stay green)
node scripts/shrink.mjs

# derived geometry → glTF
node scripts/export-glb17.mjs /tmp/mycar-glb17/4460.glb --layout=紧凑 --mode=大床

# stills: GLB → Blender (Cycles) → contact sheet
blender -b -P scripts/blender-render.py -- /tmp/mycar-glb /tmp/mycar-glb/png 2 1000
python3 scripts/contact-sheet.py /tmp/mycar-glb/png /tmp/mycar-glb/sheet.png

# film: bake frames → Blender render → narration/music/SFX → subtitles
node scripts/bake-frames17.mjs /tmp/mycar-film/frames.json
bash scripts/film-finish.sh
```

See the [4460 endpoint review](docs/plan/4460-端点复验.md) for the scoped gate. Inspect the rendered images as well as the measurements. `check.mjs`, `audit.mjs` and `bake-frames.mjs` still target older interfaces.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Design changes need the owner's sign-off; code and tooling fixes are welcome with evidence (a render, a measurement, a failing check).

## Roadmap

**Implemented**

- v18 endpoint review built on the v17 engine: zero-coordinate chains, derived dimensions, mechanism presets, layout snapshots.
- PBD ragdoll with drag and drop, shared by drawing, checks and 3D export.
- C1–C22 checks, including crash-structure rows and knee clearance (the rules that stopped the "cheat the limit" shortcuts).
- Deterministic size-reduction experiment and its published layouts (4460 compact / 4350 tighter / 4080 without interior floors).
- glTF export, Blender stills, and the 99.5 s intro film with narration and bilingual subtitles.

**Planned**

- Real body surfaces and wheel arches; the current model is boxes and a skeleton.
- Better seat geometry (currently boards with a cushion) and depth of field in the film.
- Front and top views — the side section cannot express width, overhead cabinets or screens.
- 3D engineering drawings, a prototype and supply chain: not started.

Future vision: the same single-file engine grows into the dimensioning authority for a real build — every part, every check and every camera move reading one geometry, so a change in the design shows up in the drawing, the validation and the film at once.

## License

[GNU Affero General Public License v3.0](LICENSE.md) — Copyright © ZisIsNotZis.
