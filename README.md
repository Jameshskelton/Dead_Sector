# DEAD SECTOR

A complete, playable 3D first-person zombie-survival shooter (Call of Duty Zombies feel) built with **Three.js + TypeScript + Vite**. Blocky/low-poly military aesthetic, 100% procedural assets (no downloads, no backend).

## Quick start

```bash
npm install
npm run dev        # serve on http://localhost:5173
```

Production build & preview:

```bash
npm run build      # tsc --noEmit && vite build  -> dist/
npm run preview    # serve dist/
```

Tests:

```bash
npm test           # Vitest unit tests
npm run test:browser   # Playwright browser smoke tests
```

Requires a desktop browser with WebGL2 and a real user gesture (click) to start audio.

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse | Aim |
| Left click | Fire |
| Right click (hold) | Aim down sights |
| Shift | Sprint (stamina) |
| Space | Jump |
| Ctrl / C | Crouch |
| R | Reload |
| F | Interact (buy door/perk/wall weapon, repair, reforge, crate) |
| V | Melee |
| G | Throw grenade |
| 1-9 / mouse wheel | Switch weapon |
| Esc | Pause |
| F1-F6 | Debug overlay / invulnerability / spawn / advance wave / grant points |

## Content

- **Map "Outpost 13"**: courtyard, barracks, armory, damaged lab, underground bunker, generator annex, corridors, rooftops, barricaded windows, vehicles, sandbags, explosive barrels, emergency lighting, lockable doors.
- **9 weapons**: M9, combat knife, MP5, M4, AK-47, SPAS-12 shotgun, M249 SAW, BAR-12 marksman, XPL-9 plasma (mystery crate).
- **7 zombie archetypes**: Shambler, Runner, Armored, Crawler, Brute, Screamer, Abomination (boss).
- **Endless wave survival** with a 1→30 progression table that continues scaling past wave 30.
- **Economy**: points for hits/kills/headshots/melee/repairs; spend on doors, wall weapons, perks, reforges, ammo, mystery crate.
- **6 perks** + **Reforge Station**, **6 power-ups**, directional damage feedback, low-health vignette, Last Stand revive.

## Structure

- `src/core/` — settings, input, persistence
- `src/world/` — map data, collision, navigation grid, procedural textures, map builder
- `src/entities/` — player, weapons, weapon models, zombies
- `src/systems/` — audio, particles, power-ups
- `src/ui/` — HUD, menus
- `src/Game.ts` — orchestrator (fixed-timestep sim + decoupled visuals)
- `src/main.ts` — boot, menus, button wiring

See `GAME_DESIGN.md` for design intent and `DEVELOPMENT.md` for architecture and testing.