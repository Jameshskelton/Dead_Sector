# PROGRESS

## Current objective
Deliver a complete, playable DEAD SECTOR vertical slice and verify it end-to-end.

## Completed & verified
- Full source tree (core/world/entities/systems/ui) + `Game.ts` orchestrator + `main.ts` boot/menus.
- `tsc --noEmit` clean; `vite build` clean (dist/ ~120KB app + 479KB three).
- **Browser smoke (Playwright, 4/4 pass)**: boots to menu w/o console errors; start → HUD + wave banner; wave 1 spawns zombies + scene renders (draw calls/triangles > 0); pause/resume works.
- **Unit tests (Vitest, 18/18 pass)**: collision resolve (wall/door/dynamic), navigation flow field (open routing, barricade avoidance), weapons table + reforge tiers, score persistence (sort/trim).
- Fixed real bugs found via browser diagnostics: missing stylesheet link, `$('HUD')` case bug, perk-id mismatch (MapData vs Game), pointer-lock Promise rejection, fogDensity 1.0 (scene was fully fogged), no base lighting, spawn inside a collider, and a Navigation `computeFlow` lazy-deletion bug (flow field never propagated).

## Known limitations
- Headless CI can't exercise real pointer lock / audio device (covered by test hook + environmental filtering).
- Single shared flow field (not per-zombie pathfinding) — intentional, cheap, stable.
- Boss "Abomination" spit and a few power-ups verified by code path, not exhaustively in-browser.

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