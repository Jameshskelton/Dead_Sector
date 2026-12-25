# DEAD SECTOR 2.8 — Hold the Line

A complete, playable 3D first-person zombie-survival shooter (Call of Duty Zombies feel) built with **Three.js + TypeScript + Vite**. Blocky/low-poly military aesthetic, 100% procedural assets (no downloads, no backend).

## V2.8 settings and combat cues

Settings now include reduced motion, reduced flashes and a larger outlined crosshair. Reduced motion defaults to the browser preference and disables camera bob and idle weapon sway. Reduced flashes suppresses muzzle flashes, temporary blast lighting and lamp flicker. Combat effects and damage indicators remain visible.

The top counter displays seconds until the next wave during breaks. The ammo readout gives a text warning at 20% or below. Mines deal full damage within their 1.6 m trigger radius. Calling pickup on the helipad refills weapon ammunition once.

## Field construction and new modes

Press **B** facing clear level ground. Choose with **1–3** or click a card, or press **Esc** to cancel. Each device deploys 1.8 m ahead. Six may be active. They allow movement through the placement area and expire when spent or on restart.

| Build | Cost | Effect |
| --- | --- | --- |
| Razor wire | 350 | Cuts and slows one nearby non-boss enemy at a time for up to 40 hits |
| Proximity mine | 500 | One grenade blast, including damage to nearby cover |
| Sentry | 1,250 | Fires 60 rounds at visible enemies within 14 m |

**Siege** starts with 2,000 points. Survive ten waves with 40% more enemies and stronger attacks on barricades for 250 bonus XP. **Nightmare** is endless with 65 starting HP, 25% faster enemies, blackouts and five-second intermissions. Wave XP increases by 50%, rounded down.

The mystery crate can award the Hammer .50 or Viper-45 immediately. Unlock their permanent starting kits at 1,250 XP (Gunslinger) and 2,000 XP (Raider).

## Operation Dead Sector

At 18:42, Outpost 13 stopped responding. Your helicopter went down on approach. Something below the installation is still broadcasting.

The default campaign spans 30 waves. Hold **M** to find the mint ring and press **F** at the matching beacon. Finish outstanding objectives before crossing each five-wave boundary. Choose **Endless survival** in the main menu for unrestricted waves and the original boss rotation.

| Waves | Orders |
| --- | --- |
| 1–5 | Secure the courtyard beacon and search the armory. |
| 6–10 | Start the annex generator and reach the radio outside the hospital. The bunker and annex unlock at wave 6. |
| 11–15 | Read the ward records and retrieve the security card. |
| 16–20 | Use the card at the east tunnel research checkpoint and inspect isolation. |
| 21–25 | Shut down the west and lab relays and copy the research. |
| 26–30 | Kill Patient Zero, clear the remaining horde and extract. |

After clearing waves 10, 15, 20 and 25, take your skill and press **X** to extract or **N** to continue for another 0.25× on the whole mission bonus. Wave 30 requires extraction. Reach the depot roof, press **F** on the helipad and defend the ring for 90 seconds. Leaving pauses the countdown while attackers keep coming.

Wave XP banks immediately. Each objective earns 100 bonus XP during a wave or 50 between waves. Patient Zero adds 500. Evacuation banks the full multiplied bonus, death banks half rounded down, and quitting or restarting forfeits the pending bonus.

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

## Boss encounters and destruction

Every fifth wave opens with one boss. The rotation repeats after wave 15. Each boss replaces a special within the normal wave budget and awards 1,500 base points. Screen-clearing power-ups leave the boss alive.

| First wave | Boss | Counterplay |
|---|---|---|
| 5 | The Butcher | Step out of the orange charge lane. A wall collision stuns him for 3.2 seconds. Rear hits deal 2.5× damage. |
| 10 | The Matron | Destroy violet nests. Each restores 18 HP per second while linked. A solid wall breaks the link. |
| 15 | Abomination | Target the head until armor breaks at 67% HP. Retreat from the five-meter slam ring. At 32% HP it accelerates and spits three projectiles. |

Shoot, slash or blast through the amber X panels on the west courtyard wall, east barracks wall and east hospital wall. The field map updates when each opens. Both you and the horde can use the new routes. Supply crates and sandbags also break. Explosions and boss attacks can destroy barricades. Locked doors still require their normal unlock conditions. Restarting restores the map.

## Field upgrades

Clear wave 5 and every fifth wave afterward to pick one of three skills. Combat and survival time pause during the choice. Click or use 1–3. R spends 500 points for one new hand when three more skills are available. Each of the 12 skills stacks to rank III. Exhausted drafts fill remaining slots with supplies. Pause to inspect your skills and equipped weapon.

Restore power and take a firearm to the Reforge Station in the generator annex. Each purchase refills the magazine. Cancel a choice with Esc before paying. The second tier applies immediately. Damage and magazine multipliers below are relative to the base weapon.

| Tier | Points | Damage | Magazine | Choice |
|---|---:|---:|---:|---|
| I | 3,000 | 1.25× | 1.5× | Muzzle Brake, Extended Mag or Speed Loader |
| II | 5,000 | 1.5× | 2× | Retains attachment |
| III | 8,000 | 1.8× | 2.5× | Incinerator burns, Executioner pierces, Stormbreaker arcs |

Skills, attachments, perks and branches reset between runs. Each cleared wave awards 25 career XP plus one per kill that wave. Select Recon (MP5) at 250 XP or Breacher (SPAS-12) at 750 XP on the main menu. These replace the starting M9 and trade a grenade for firepower. XP and kit selection are saved in this browser's local storage when available.

## Adaptive encounters

Starting on wave 3, the banner forecasts each encounter. **Horde** concentrates arrivals, **Stampede** speeds up shamblers and favors runners, **Siege** increases damage to barricades, **Blackout** dims lights, and **Whiteout** brings dense fog. Weather events fade out after 32 seconds and leave the generator alone. **Breach** rotates three boss encounters starting on wave 5.

Reinforcements arrive in bursts. Getting hurt, running low on ammunition or being crowded slows them down. Staying within six meters of the same position for 14 seconds encourages attacks from multiple directions. Recovery stops new spawns while existing zombies keep chasing you. Press F3 to inspect the encounter, current phase, pressure and reinforcement cap.

Wave sizes reach 75 at wave 10 and 175 at wave 30, then rise by three per wave. Enemy health scales up to twice base health. Bosses and all other specials share the 15% budget.

## Restoring power

Hold M to locate the bunker south of the courtyard. Spend 1,200 points at the bunker door and 900 at the west annex. Press F at the striped breaker inside the annex. The east shutter opens permanently for the run. The grid powers perks, reforging, brighter lighting and hospital triage. Guns, ammo and the mystery crate work on backup power.

After six waves the grid trips. Reset it for free at the annex or the northeast hospital terminal. With power online, triage heals you and refills four grenades once per wave.

Reach the hospital through the north lab exit. The northwest motor pool has a 1,500-point M4. Both the garage and southeast depot roofs have east and west access ramps. Follow the south perimeter for the two sunken maintenance runs. Zombies can use every ramp.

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
| R | Reload (20% faster with rounds remaining) |
| T | Toggle flashlight |
| M | Hold for field map (live play continues) |
| F | Interact (buy door/perk/wall weapon, repair, reforge, crate) |
| V | Attack with the equipped knife |
| G | Throw grenade |
| B | Field construction |
| 1–9, 0, minus / mouse wheel | Switch weapon |
| Esc | Pause and inspect upgrades, or cancel a reforge choice |
| 1–3 / R in draft | Pick a card / reroll once for 500 points |
| F1-F6 | Debug overlay / invulnerability / spawn / advance wave / grant points |

## Content

- **Map "Outpost 13"**: courtyard, barracks, armory, damaged lab, underground bunker, generator annex, corridors, rooftops, barricaded windows, vehicles, sandbags, explosive barrels, emergency lighting, lockable doors.
- **11 weapons**: M9, Hammer .50, Viper-45, combat knife, MP5, M4, AK-47, SPAS-12 shotgun, M249 SAW, BAR-12 marksman, XPL-9 plasma (mystery crate).
- **Wave mix**: At least 85% Shamblers. Five slots cover Runner, Armored, Brute, Screamer and a rotating boss. Crawlers are excluded from normal waves.
- **Weather**: Dusk turns to night by wave 9 or seven minutes of active play, whichever comes first. Rain and fog intensify outside. Take cover indoors.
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