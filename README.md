**English** | [简体中文](README.zh-CN.md)

<img src="assets/logo.svg" alt="my car" width="200">

# my car

**Small outside, big inside** — a camper concept that makes different uses of the same cabin when parked.

**Local status:** the 4460 mm layout passed the side-section checks for two settled configurations: regular seating and pop-top standing. Other presets remain exploratory. This is not a vehicle prototype, motion-clearance test, road-safety assessment or manufacturing validation. [Project status](docs/project-status.md) · [Screenshots and reproduction](docs/plan/4460-端点复验.md)

## Quick start

No install, no dependencies, no build step — the whole tool is one HTML file:

```bash
git clone https://github.com/ZisIsNotZis/mycar.git
cd mycar
xdg-open 蓝图-v18.html        # macOS: open 蓝图-v18.html
```

Select `紧凑 4460` → `常规` (regular seating) → `升顶站立` (pop-top standing) → `常规`. Wait until `切换中` (transitioning) disappears. The status below the buttons distinguishes a verified endpoint, a failed check, and an out-of-scope configuration. Expand `查看各项几何判据` to see the measurements behind the result.

## What it can do now

- **One geometry, two consumers.** `derive()` produces the parts; `draw()` renders them and `checks()` validates the same objects — there is no second copy of the math. This is enforced as a project rule after an earlier engine accumulated 30+ geometry/validation mismatches.
- **Three-layer zero-coordinate chains.** Chassis (layer A), cabin (layer B) and pop-top (layer C) are each a head-to-tail chain, so the car length `L` is derived; moving parts and cross-layer intersections still need checks.
- **Mechanism states are switches, not parameters.** Front-seat rotation, rear-bench fold, flip-panel angle and pop-top height combine into 8 presets with 760 ms eased transitions.
- **5 layout snapshots** load the full parameter set without changing the mechanism state. The default length is derived from the chassis chain; 4350 and 4080 are experimental.
- **Physical people, not drawn poses.** A 6-particle PBD ragdoll (ankle, knee, hip, shoulder, head, toe) settles under gravity against hard bodies and soft cushions; joints can be dragged. Checks and physics share one collision kernel.
- **C1–C22 hard checks**, covering chain integrity, height stacking, bed continuity, leg-rest contact, bed length, standing headroom, crash-structure rows, knee clearance, skeleton consistency and battery volume.
- **Size-reduction optimizer.** `scripts/shrink.mjs` searches the parameter domain for the shortest car that passes all eight presets, and reports which check blocks each further 10 mm.
- **3D out.** `scripts/export-glb17.mjs` extrudes the derived geometry to glTF; Blender scripts render stills and a 99.5 s narrated film with bilingual burned-in subtitles.

## Architecture

```
蓝图-v18.html            current verification entry: single file, no dependencies (side section + physics)
蓝图-*.html              archived v1–v17 iterations, kept for archaeology, never edited
scripts/                 headless verification, optimizer, GLB export, Blender stills and film
docs/design/             design SSOT (Chinese): vehicle design, decisions, tool spec, film script
docs/plan/               open verification work
.scratch/                work records and evidence: renders, film frames, subtitles, audio
assets/logo.svg
```

The HTML page implements the blueprint; the vehicle design source of truth is under `docs/design/`. It exposes `window.MY` (`derive`, `checks`, `draw`, `settle`, `PRESETS`, `LAYOUTS`, …) so headless scripts can drive it: Playwright opens the file, calls the same functions the UI calls, exports measurements or glTF, and Blender consumes the baked frames. Nothing re-implements the geometry outside the page.

- `docs/design/整车设计.md` — vehicle design SSOT: envelope, dimensions, mechanism states, storage, criteria.
- `docs/design/结构决策.md` — decided boundaries and the reason for each (`D1`–`D68`), including rejected branches.
- `docs/design/蓝图工具.md` — engine conventions and the headless verification recipe.
- `docs/design/介绍视频脚本.md` — the film: 11 shots, narration and toolchain.

## Develop

Rendering requires Node and local Playwright with Chromium. Set `PLAYWRIGHT_MODULE` and `CHROME` to use existing installations. The optimizer, export and Blender commands below are historical v17 tooling, not v18 verification gates.

```bash
# Verify v18 through the UI; write screenshots and measurements.json
node scripts/render.mjs 蓝图-v18.html /var/tmp/mycar-4460-v18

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
