# DEAD SECTOR — Development

## Architecture

Single `Game` orchestrator (`src/Game.ts`) owns the render loop and runs a **fixed-timestep simulation (1/60s, max 5 steps/frame)** with **decoupled visuals** (`updateVisuals(frameDt)` outside the sim loop). This keeps physics/AI deterministic and cheap while presentation (camera shake, particles, audio) runs at display rate.

### Module layout

- `core/Settings.ts` — settings store + graphics profiles + score persistence (localStorage `deadsector.settings.v1` / `.scores.v1`).
- `core/Input.ts` — keyboard/mouse state, pointer-lock aware, `pressed()` just-pressed edges.
- `world/MapData.ts` — declarative map (walls, doors, barricades, spawns, props, lights, stations, player start, perimeter).
- `world/Collision.ts` — spatial-hash static + dynamic AABB collision, raycast, `resolve()`.
- `world/Textures.ts` — procedural canvas textures (nearest-filtered, cached).
- `world/MapBuilder.ts` — turns `MapData` into meshes + collision/nav inputs + flicker lights.
- `systems/Navigation.ts` — Dijkstra flow field from the player (recomputed on a timer), barricade cost, `sample()`.
- `entities/Player.ts` — movement/stamina/jump/crouch/collision/bob/health + camera.
- `entities/weapons.ts` — weapon stat table + reforge tiers.
- `entities/WeaponModels.ts` — procedural weapon rigs.
- `entities/WeaponSystem.ts` — hitscan/projectile/melee, recoil, reload anim, grenade, hit registration.
- `entities/Zombies.ts` — pooled articulated bodies, FSM, flow-field + separation AI, barricade breaking, boss spit.
- `systems/Audio.ts` — lazy-init Web Audio (user gesture), ~25 procedural synths, positional HRTF panning, master/music/SFX gains.
- `systems/Particles.ts` — pooled points/tracers/decals/lights.
- `systems/PowerUps.ts` — spawn/pickup/expiry manager.
- `ui/HUD.ts` — HUD + menus bound to `index.html` IDs.
- `main.ts` — boot, fatal-error screen, menu/settings wiring.

### Performance discipline

Shared geometry + cached materials everywhere; pooling for particles, tracers, decals, lights, zombie bodies, projectiles; spatial partitioning (collision hash + nav grid); staggered AI updates; limited shadow casters; LOD-style anim distance; no per-frame allocations in hot paths; full cleanup on restart (`dispose()`).

## Testing

- **Vitest** (`npm test`, config excludes `tests/browser/`): unit tests for collision, navigation, weapons, score persistence.
- **Playwright** (`npm run test:browser`, `playwright.config.ts`): headless Chromium (SwiftShader) smoke tests — boot, start, gameplay spawn, pause/resume. Screenshots land in `artifacts/browser/`.

Headless quirks handled: no audio device (filtered as environmental), no real pointer lock (pause driven via the `window.__deadSector` test hook), WebGL via `--use-angle=swiftshader`.

## QA hooks

`window.__deadSector.game` exposes `getRenderInfo()`, `debugLook()`, `debugSetYaw(yaw)`, `debugSceneInfo()` for screenshot diagnostics. In-game debug keys: F1 overlay, F2 invuln, F3 spawn, F5 advance wave, F6 grant points.

## Adding content

- **Map**: edit `MapData.ts` (walls/doors/barricades/stations must align to the collision grid; barricade/door gaps use `BW = 1.7`).
- **Weapon**: add to `WEAPONS` in `entities/weapons.ts` (+ a model in `WeaponModels.ts`).
- **Zombie**: add an `ARCHETYPES` entry in `entities/Zombies.ts`.
- **Perk/power-up**: extend the respective maps and the `Game.ts` apply logic.