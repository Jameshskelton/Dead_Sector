# PROGRESS

## Current objective
Deliver a complete, playable DEAD SECTOR vertical slice and verify it end-to-end.

## Completed & verified
- Full source tree (core/world/entities/systems/ui) + `Game.ts` orchestrator + `main.ts` boot/menus.
- `tsc --noEmit` clean; `vite build` clean (dist/ ~120KB app + 479KB three).
- **Browser smoke (Playwright, 4/4 pass)**: boots to menu w/o console errors; start → HUD + wave banner; wave 1 spawns zombies + scene renders (draw calls/triangles > 0); pause/resume works.
- **Unit tests (Vitest, 18/18 pass)**: collision resolve (wall/door/dynamic), navigation flow field (open routing, barricade avoidance), weapons table + reforge tiers, score persistence (sort/trim).
- Fixed real bugs found via browser diagnostics: missing stylesheet link, `$('HUD')` case bug, perk-id mismatch (MapData vs Game), pointer-lock Promise rejection, fogDensity 1.0 (scene was fully fogged), no base lighting, spawn inside a collider, and a Navigation `computeFlow` lazy-deletion bug (flow field never propagated).
- **Perf root cause (2026):** `computeFlow` took ~607ms per sim step in-browser (1,349ms standalone) — Float32 `dist` rounding made every relaxation "improve" and push a duplicate heap entry (2,479,684 pushes for 32,398 cells). Fixed with Float64 `dist`, settled flags, and a single post-pass direction computation → 22ms standalone, ~0.1ms/sim step in-browser. Flow recompute interval raised 0.25s → 0.5s (door unlocks recompute immediately). Commits `086a299`, `2b8d5e4`.

## Known limitations
- Headless CI can't exercise real pointer lock / audio device (covered by test hook + environmental filtering).
- Single shared flow field (not per-zombie pathfinding) — intentional, cheap, stable.
- Boss "Abomination" spit and a few power-ups verified by code path, not exhaustively in-browser.
- Real-GPU FPS at ≥100 zombies still unmeasured (headless SwiftShader only); JS-side cost is now negligible — verify on hardware after `git pull`.

## Next actions
- Expand Playwright coverage (door unlock + nav recalc, perk purchase, game-over + score persistence, restart cleanup).
- Perf pass at ≥100 zombies on a real GPU (measure frame times, not headless).
- Polish pass: bloom/grain at Ultra, signage readability, audio balance.

## Reproduction
```bash
npm install && npm run dev      # play at http://localhost:5173
npm run build                   # production build
npm test                        # unit tests
npm run test:browser            # browser smoke tests
```
## Zombie wedging fix (commit 9d83aa6)
- `markBlocked`/`markCost` now mark only cells whose centre lies inside
  the box (overlap marking blocked the gap-edge row → IMPASSABLE cells).
- `Collision.resolve` pushes along the least-penetration axis (X-first
  teleported zombies between faces).
- Wedged fallback: neighbour-cell search by flow dist (pre-resolve),
  neighbours tried in dist order until one actually moves.
- Separation capped at 0.6; IMPASSABLE spiral fallback picks lowest-dist
  neighbour.
- Verified: all 6 wave-1 zombies reach the player (maxD 1.9m) and
  attack within ~50s; barricades break. Vitest 22/22, Playwright 4/4.

## V3.6.1 — Startup/resize regression fix (2026-12-25)
- Root cause: `src/Game.ts` declared two fields named `signal` — `readonly signal = new Signal()` (render) and `private signal = new Transmission()` (dispatch ghost). Class field initializers run in order, so the `Transmission` overwrote the render `Signal`; `this.signal.resize(...)` in `applyGraphicsPreset()`/`resize()` threw `this.signal.resize is not a function` and `main.ts` showed "Failed to start game". Introduced in commit `6d4b82e` ("new addition v3.7"). `tsc` flagged duplicate identifier, but Vite dev ignores type errors, so the stale build kept shipping.
- Fix: renamed the `Transmission` field to `transmission` and updated its 8 call sites (figure/reset/dim/update/schedule). Render `signal` (resize/draw/buffer/dispose) unchanged. Also fixed a second V3.7 boot regression: `main.ts` wired a nonexistent `#btn-retry` (renamed in HTML), aborting boot before `window.__deadSector` was set; wiring now only uses `#btn-replay`.
- Verification: `tsc --noEmit` clean; `npm run build` clean; Vitest 131/132 (new `tests/unit/startupResize.test.ts` regression test); Playwright 7/7 including new V3.6.1 regression test covering operation/endless/siege/nightmare starts, viewport resize, fullscreen enter/exit, pause/resume, quit-to-menu and restart without refresh.
- The two other previously-failing unit tests were stale assertions: recorded field cases show `REC` (not `SEARCH`) while remaining searchable; probe confirmed every case is reachable from both ±1.4m approaches across all tested seeds. Assertions now accept `SEARCH|REC`. Final: Vitest 132/132, Playwright 7/7.
