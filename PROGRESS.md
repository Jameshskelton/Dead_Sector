# PROGRESS

## V5.6.2 — Audit of the six commits from 5292852 through 2e00f65

The initial 346 tests passed, but release packaging failed on a stale lockfile. The revised build passed 365 tests, type checking and production packaging. The new tests cover live input, checkpoint restoration, cooldowns, collision indexing, all 24 encounter lifecycles under both motion settings, terminal controls, map placement and 24 seeded deployments. Forced encounter tests check setup and cleanup. They do not measure how often players notice naturally triggered events.

The most important gameplay fixes were the stalled anomaly timer, hospital coordinate offset, radio shortcut conflicts, stale acoustic paths, furniture leaking between runs, overlapping controls and doors bypassing progression. Orbit breakers now switch instanced fixtures and floor lighting. The portable extinguisher can reach fires away from its station. Camera controls select a real monitor feed.

### Local performance sample

Node CPU microbenchmark against 2e00f65 with one warm-up and seven measured batches of 1,000 ticks each. Simulation step 1/60 second. Medians rounded to tenths of a microsecond.

| Work per tick | Before | After |
| --- | ---: | ---: |
| 60 repeated clear path queries and 16 simulated doors | 28.1 µs | 6.1 µs |
| 16 stationary props, 70 nearby actors outside contact range and barricade list | 7.4 µs | 1.0 µs |
| Mesh count for that scene, including debris | 73 | 17 |

The synthetic acoustic probe uses a clear segment stub. These figures exclude full scene collision, active pushing, rendering and GPU frame times.

### Remaining release check

Chromium failed to start in the managed macOS environment before loading the game. Run `npm run test:release` after `npm run release`. Check the receiver pose and preset controls, glass impacts, hospital floor alignment, moving furniture, shutter clearance and the Orbit light banks in a real playthrough. Compare F3 frame times at the same seed, graphics quality, viewport and wave before publishing.

## V5.6.1 — Audit remediation (P1 fixes)

Audited V5.6.0 against its README promises and found five P1 defects, all fixed:
1. **Shutters never blocked the player** — `setDynamicActive` was called with the bare def id while shutter boxes are registered as `'shutter:' + id` (3 call sites: activate, reset, campaign restore). Fixed.
2. **Outpost props/terminals embedded in walls** — chairs, desks and cabinets spawned on the z = −21 wall line, a bed duplicated a static bed, a cabinet overlapped a locker; lab/breaker terminals floated in doorway gaps and the north shutter sealed nothing. Re-planned to verified open floor (barracks gaps, lab, armory, courtyard, bunker); north shutter now covers the −6.25 barricade window.
3. **Unbreakable furniture destroyed by one huge hit** — the scuff special case only applied below 50% of hp, so a 200-dmg hit destroyed a 160-hp cabinet. Scuff scaling now applies always, with no hp floor, so repeated attacks wear furniture down.
4. **Dynamic-box leak on restart** — `PhysicalProps.reset()` deactivated old boxes but never removed them, growing `world.dynamics` by ~23 per restart. Added `CollisionWorld.removeDynamic()`/`dynamicCount()`; reset removes before respawning.
5. **Breakers dead in Saint Mercy / Office** — both builders return `flickerLights: []`, so breaker toggles only captioned. Mercy breakers now bind to `expansion.lamps` PointLights (dimmed in `updateVisuals`); terminal LEDs reflect state everywhere.

Also: prop candidates no longer shadow supply-case prompts (priority tiers in `getNearestInteraction`, plus props are filtered off rolled case positions after `rollCases`); throw only consumes the mouse click when the throw succeeds; dead `Terminals.markDestroyed` removed. Regression tests added (unbreakable wear-down, reset leak, exact-id activation). Verified: `npm test` **346/346** (38 files), `npm run build` clean, `npm run test:browser` 7/10 (same 3 pre-existing failures). Known partials: camera feeds and ventilation machinery are caption/state toggles without a rendered feed or mechanical effect; hazards warn only, per README. Visual check still pending a real-GPU run.

## V5.6.0 — Improvised Survival (implemented, verified)

New systems: `src/systems/PhysicalProps.ts` (13 prop kinds with weight, friction, durability, material, push resistance, carry/throw, toppling, sleeping, distance gating, MAX_PROPS 40 / MAX_ACTIVE 24, instanced debris), `src/systems/Terminals.ts` (breakers, intercoms, cameras, extinguishers, shutters, machinery; hazard warnings; 8 terminals per location). Props reuse the existing `CollisionWorld` dynamic boxes — no new physics dependency. `Game.spawnPhysicalProps()` seeds 13–23 props per location; `refreshGeometry()` marks nav (solid for heavy, `BARRICADE_COST` for light/toppled); `barricadeEntries()` feeds `ZombieContext.barricadeBoxes` so the infected attack pushed furniture like barricades; bullets route through `onCoverHit` (`prop:` prefix) and locked-door hardware wears down until a door forces open; carry/drop/throw via F and mouse click; terminal activation via F; breakers drive `flickerLights` through `userData.breakerId`; shutters own dynamic boxes + nav marks. Checkpoints persist `props` + `terminals` snapshots; deaths record up to 3 environmental evidence offsets shown on Echo markers. Tests: `tests/unit/physicalProps.test.ts` (16). Verified: `npm test` **343/343** (38 files), `npm run build` clean, `npm run test:browser` 7/10 — same 3 pre-existing failures as the v5.3.0 baseline. Visual check of pushed furniture / terminals pending a real-GPU run.

## Unreleased change — radio on the left hip, grabbed by the left hand

The portable radio no longer floats at hip height through the gun. At rest it hangs belted on the left hip (camera-space waist pose, bottom-left of frame). Pressing the radio key raises it: the support hand leaves the foregrip and reaches left/down to `GRAB_POS`, and `WeaponSystem.updateRadioGrab` parents the `RadioModel` under the support palm so it rides the hand; lowering releases it back to the waist pose. While raised the player can still fire one-handed, but `KeyR` reload starts are blocked (`radioRaised` guard in `updateRadio`/`startReload`) and raising cancels any in-progress reload. Knife rigs have no support hand, so the radio swings up to a reach pose instead. Tests: `tests/unit/radioGrab.test.ts` (3). Verified: `npm test` **327/327**, `npm run build` clean. Visual check pending a real-GPU run.

## V5.5.0 — The Sound of the Sector (implemented, verified)

New systems: `src/systems/AcousticPaths.ts` (cached room/door/floor propagation with door-signature invalidation and per-tick recompute budget), `PortableRadio` + 14-frequency network in `src/systems/Radio.ts`, physical `src/entities/RadioModel.ts` (canvas analog display, tuning dial, LEDs, speaker grille, antenna). Zone data in `Acoustics.ts` now carries `id`/`indoor`/`absorption`/`noiseFloor`. The same attenuation model drives `Audio.play` (muffle/attenuation via resolver) and infected hearing (`Perception.heard` 6th param + `ZombieSystem.acousticResolver`). Radio controls: L raise/lower, ,/. tune, -/= volume, V speaker, O power; speaker noise attracts infected; transmissions captioned via HUD and logged through the campaign Radio. New Foley cues: radio static/tune/on/off/speaker, metal_drop, fluorescent, monitor_beep, typewriter, machinery, wind_gust, roof_impact, structural, clothing_rustle, distant_door. Settings: independent radio volume, reduced dynamic range, remappable radio key. Dossier gains a Transmissions card. Verified: `npm test` **324/324** (36 files, incl. new `tests/unit/acoustics.test.ts` 11 and `tests/unit/radio.test.ts` 10), `npm run build` clean, `npm run test:browser` 7/10 — same 3 pre-existing failures as the v5.3.0 baseline. Visual check of the radio model pending a real-GPU run.

## V5.4.0 — The Anomaly System (implemented, verified)

New modular system, `src/systems/Anomalies.ts` (pure director + 24-encounter catalogue + versioned Discovery Archive) and `src/systems/AnomalyEffects.ts` (pooled prop timelines: silhouettes, helicopter, corpses, wheelchair, chair, screens, monitor, drag trail, door shake; F-interactable telephone). Game integration is thin: `updateAnomalies()` feeds a context (chapter, Signal Exposure, Dread stress, health, power, LOS per anchor) and records discoveries; checkpoint snapshots now carry the director state (including global cooldown + RNG position) and restore on continue. Independent `anomalies` seeded stream added to `runStreams`. Gates: quiet periods only, health ≥ 30, stress < 0.35 in waves, per-run caps (campaign 8 / endless 6 / office 5), 70 s global cooldown, per-id cooldowns, recent-sighting deprioritisation, tier exposure gates (rare 10, extremely-rare 25, unique 40), unique encounters fire once per run and once per persistent archive, Daily = Uncommon/Rare only (seeded), Orbit Systems = atmospheric only between waves, no lethal/blocking effects, reduced-motion/flash variants. Archive viewable via [K] dossier → Discovery archive. Verified: `npm test` 303/303 (34 files, incl. new `tests/unit/anomalies.test.ts` 20 tests), `npm run build` clean, `npm run test:browser` 7/10 — the 3 failures are identical on the clean v5.3.0 baseline (pre-existing first-load timing under SwiftShader), not regressions. Visual check of encounters pending a real-GPU run.

Dead Sector is a complete, playable browser FPS (Three.js + TypeScript + Vite, ~16k lines of TS): three locations (Outpost 13, Orbit Systems 1966, Saint Mercy Hospital), 30-wave campaigns with checkpoints/endings, Endless/Siege/Nightmare modes, NG+, 11 weapons, bosses, Dread Director, field pack, and career kits. See `GAME_DESIGN.md` for the current design and `README.md` for player-facing details. The earlier “vertical slice” objective is superseded.

## Unreleased change — weapon redesign (verified, not yet committed)

`src/entities/WeaponModels.ts` rebuilt so each rig reads as its real counterpart: Beretta 92 open-top slide + exposed barrel (M9), Desert Eagle compensator + chunky frame (Hammer .50), compact reflex PDW (Viper-45), MP5 cocking tube / vertical foregrip / folding stock, M4A1 flat-top rail + delta ring + birdcage, AK gas tube / bakelite curved mag / wooden furniture, SPAS-12 double heat shield + external hammer, M249 side ammo box + bipod + carry handle, BAR-12 heavy fluted barrel + bolt handle + cheek riser, clip-point fighting knife. XPL-9 is now a polished-chrome sci-fi rig (high metalness, low roughness; no scene environment map, so chrome relies on direct-light speculars) with glowing teal coils/cell. Animation hooks (`slide`/`mag`/`handle`/`support`/`shell`), sight profiles, and muzzle detection (now resolves nested barrel tubes) are preserved. Verified: `npm test` 206/206, `npm run build` clean. No screenshot pass yet — visual check pending a real-GPU run.

## Unreleased change — realistic player hands (verified, not yet committed)

Grip and support hands in `src/entities/WeaponModels.ts` rebuilt from single boxes into chained-joint hands. Pass 2 (after feedback that pass 1 was blocky/disembodied): no boxes in the hand itself — fingers are tapered cylinder segments blended by spherical joints, palms are ellipsoids with thenar/hypothenar mounds and palm pad, wrists/forearms are continuous tapered cylinders into cuff rings. Pass 3 (hands still read as disembodied): both hands are now anchored to the actual grip/foregrip meshes — the grip hand copies the grip mesh's position and rake, so the palm sits on the grip axis and fingers start at the grip's front-top edge and wrap its cross-section; the support hand anchors to handguard/front-grip/forend/body (palm below horizontal handguards, behind vertical foregrips). Pass 4 (hands still floating in mid-air): each arm is now continuous — wrist blob → gloved forearm → elbow → jacket sleeve extending along the grip rake / off to -X until it exits the camera frame, so both hands read as attached to a body rather than floating cuffs. Pass 5 (arms still disconnected): root cause was geometric — at the old hip position the grip sat ~50° below the camera's 40° half-FOV, so the hand was literally below the frame. Hip rig raised (y −0.19→−0.15, z −0.32→−0.30), grip hand lifted 0.04 above the grip, and both arms rebuilt as angled two-segment chains (forearm → elbow → sleeve) that dive to the bottom corners instead of running straight off the gun axis. Pass 6 (human arms): dark gloves replaced with bare skin — capsule finger segments with spherical joints, crease rings and dorsal fingernails; layered palm (thenar/hypothenar/knuckle bar); capsule forearm with muscle bulge → elbow → widening upper arm → sleeve band. Finger base-pitch retuned so all five grip fingertips land inside the grip's bounding box (verified by a new geometry test). Pass 7 ("wooden arm"): root cause was material — skin went through mat(), which stamps every low-metalness material with a rubber patina texture map. Skin now uses a dedicated map-free MeshPhysicalMaterial (flesh tone + sheen), the lumpy forearm-muscle bulge is removed, and joint spheres are embedded slightly for smooth flesh. Visual check still pending (no image viewing in this session). Group positions, support rest/lerp behavior, and the shotgun shell insert are unchanged. Verified: `npm test` 209/209 (incl. `tests/unit/hands.test.ts`), `npm run build` clean. Visual inspection not performed — this session cannot view screenshot images; a real-GPU look is still pending.

## Verified 2026-12-27 (this session, fresh `npm ci`)

- `npm test` — **206/206 passed** (27 test files).
- `npm run build` — clean (`tsc --noEmit` + Vite; app bundle 451.52 kB, three 547.65 kB).
- `npm run test:browser` — **7/8 passed**. One failure, reproducible in isolation:
  `switches into Orbit Systems and starts an indoor run` times out (60 s) on
  `page.selectOption('#location', 'office')`. Manual probe against a dev server
  confirms `#location` exists, is visible/enabled, and `selectOption` succeeds
  (including under SwiftShader flags) — so the failure is a first-load timing
  issue in the Playwright run (likely cold Vite transform / main-thread boot
  under SwiftShader), not a missing control. **Not fixed; flagged below.**

## Recent milestones (git history)

- **v4.9.2** (`db4d70b`) — Difficulty/survival rework (Story→Nightmare scaling, kit preview, checkpoint rule preservation) and coordinated infected AI: follower/breacher/lurker/clinger/lunger traits, split-path fan-out, board-fall diversion.
- **v4.9.1 / 4784813** — PS2 horror graphics refinement: campaign environment/lighting pass, infected character detail, Concrete Signal grade.
- **9da8096** — Dread Director, persistent campaign consequences (quarantine transfers), hospital systems, graphics refinement.
- **87ffc7c** — Outpost 13 connectivity overhaul: barricades, exterior danger/perimeter horn, randomized loot and cover.
- **d008938 (v4.7)** — Saint Mercy campaign, graphics overhaul, adaptive horror soundtrack, gameplay polish.
- **v4.4–4.6** — Lighting/character refinement, reactive debris, loose forms, accessibility (high-contrast HUD, sound captions, reduced motion).
- **v4.2–4.3** — Sample-based gunfire, impacts, infected voices, spatial ambience.
- **v4.0** — Endings, NG+, 7 modifiers, 4 difficulties, D–S ranking, settings persistence.
- **v3.7–v3.9** — Campaign checkpoints (IndexedDB), safe rooms, radio/recordings, horror events, distinct boss behaviors.
- **P0–P2 art foundation** — `ART_DIRECTION.md`, `npm run art:review` captures, emergency red fixtures, brutalist architecture kit (`tools/art/brutal.mjs`), live CCTV security banks (`src/render/Monitors.ts`), atmosphere haze/dust. (Test counts quoted in the old PROGRESS for these stages — 169/172 — predate v4.9 and are superseded by the 206/206 above.)

## Historical fixes retained

- **Navigation perf:** `computeFlow` originally took ~607 ms/step in-browser (Float32 `dist` rounding caused ~2.48M duplicate heap pushes). Fixed with Float64 `dist`, settled flags, single post-pass direction computation; recompute interval 0.25 s → 0.5 s (immediate on door unlocks).
- **Zombie wedging:** collision marking now only blocks cells whose centre is inside a box; least-penetration-axis resolution; neighbor-cell fallback by flow distance; separation capped at 0.6.
- **V3.6.1 boot regression:** duplicate `signal` class field (render `Signal` overwritten by `Transmission`) renamed; stale `#btn-retry` wiring removed. Covered by `startupResize` unit + browser tests.

## Known limitations

- One Playwright test fails at HEAD in this environment (see Verified section) — Orbit Systems location switching via `#location`.
- Headless CI cannot exercise real pointer lock, a real audio device, or GPU frame times (SwiftShader only). Real-GPU performance at ≥100 zombies still unmeasured.
- Boss spit and some power-ups are verified by unit/code-path tests, not exhaustively in-browser.
- Audio is synthesized (no voice assets); radio is subtitle-based.
- `IMPLEMENTATION.md` is a stale V3.7–V4.0 tracker; `GAME_DESIGN.md` and `README.md` are current.

## Next actions

1. Fix or harden the Orbit Systems browser test (wait for boot/`__deadSector` before `selectOption`, or pre-warm the dev server) and re-run the full suite.
2. Real-GPU perf pass at ≥100 zombies (frame times, not headless).
3. Expand Playwright coverage: door unlock + nav recalc, perk purchase, game-over + score persistence, restart cleanup.
4. Refresh `IMPLEMENTATION.md` or retire it in favor of this file.

## Reproduction

```bash
npm ci
npm run dev          # play at http://localhost:5173
npm run build        # production build (tsc + vite)
npm test             # Vitest unit tests (206)
npm run test:browser # Playwright smoke tests (8; 1 known failure, see above)
npm run art:review   # deterministic in-engine art captures
```
