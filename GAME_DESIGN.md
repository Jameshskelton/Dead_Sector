# DEAD SECTOR — Game Design

*Current as of v4.9.2 “Signal Lost” (package version; `src/Game.ts`, `src/systems/*`). This document replaces the earlier single-map draft. For art rules see `ART_DIRECTION.md`; for architecture and testing see `DEVELOPMENT.md`.*

## Premise

At 18:42, Outpost 13 stopped responding. Your helicopter went down on approach, and something beneath the installation is still broadcasting. You are the sole survivor. The campaigns dramatize that signal — in Saint Mercy, a pilot on the admissions line died eighteen years ago and is still calling.

## Core loop

Survive waves of infected, earn points, and spend them on doors, wall weapons, perks, reforges, ammunition and the mystery crate. In campaign modes, waves are also gated by objectives: finish the outstanding order before each five-wave boundary. Death ends the run (unless Last Stand revives you once, or a checkpoint lets you continue); extraction and death both bank mission XP at different rates, and high scores persist in local storage.

Three layers of progression run on top of the wave loop:

- **Run progression** — points, perks, reforges, and a skill draft after every fifth cleared wave (12 skills, rank III max, plus reforge attachments and tier-III branches).
- **Campaign progression** — 8 chapters, 13 wave-gated objectives, 3 recordings, safe-room checkpoints (IndexedDB with localStorage fallback), and 5 endings decided at extraction.
- **Career progression** — XP banks immediately; 5 starting kits (Patrol M9 → Raider Viper-45) unlock at 0/250/750/1250/2000 XP and persist in the browser.

## Locations and modes

| Location | Modes | What it is |
|---|---|---|
| **Outpost 13** (`src/world/MapData.ts`, `MapBuilder.ts`, generated `court.glb` + `sectors.glb`) | Operation Dead Sector, Endless, Siege (10 waves), Nightmare (endless), New Game Plus | Courtyard kill box; barracks; armory (mystery crate); damaged lab; underground bunker (1,200 pts); generator annex (900 pts, Reforge Station); corridors, tunnels, two roof decks, motor pool, garage/depot roofs, hospital wing. Weather progresses dusk → night → rain/fog. Exterior exposure raises infected perception and triggers the perimeter horn. |
| **Orbit Systems · 1966** (`src/world/OfficeData.ts`, `Office.ts`) | Endless, Siege | Six fluorescent-lit office suites (typing pool, reception, computing, accounts, boardroom, records). Breakable glass doors open shortcuts the horde can also use; power is permanent. |
| **Saint Mercy Hospital** (`src/world/MercyData.ts`, `Mercy.ts`) | Night Intake (campaign), New Game Plus | Three clinical floors on a trolley ramp and two stairways, freight lift, Ward C triage, surgical isolation with a fan/ventilator exposure system, pathology, and an air-ambulance roof pad. |

All three share the same combat, navigation, director, and economy systems; `main.ts` selects the data set via `?map=office` / `?map=hospital` and reloads.

## Campaigns and endings

Both campaigns span **30 waves** in 8 chapters (`chapter(wave) = floor((wave-1)/4)`), with wave-gated objectives defined in `src/systems/Operation.ts` (Outpost) and `src/world/MercyData.ts` (Saint Mercy). Each objective pays 100 XP during a wave, 50 between waves. After waves 10/15/20/25 you may extract early (**X**) or continue for a +0.25× mission-bonus multiplier (**N**); wave 30 requires extraction — hold the helipad ring for 90 seconds (timer pauses outside the ring).

Defeat Patient Zero, then choose at the pad: keep the sample (**P**), burn it (**Y**), or transmit the countertone (**U**, requires all 3 recordings). That plus survival gives **five endings** per campaign (`lost` / `retreat` / `carrier` / `ashes` / `silence`, named Containment/Evacuation/Transmission/Sacrifice/Recognition at the Outpost; Flatline/AMA/Transfer/Cautery/Discharged at Saint Mercy).

**Quarantine transfers:** escaping one campaign writes a dispatch used by the next *new* campaign of the other location — power-online extraction energizes the next map, rescuing Dr Vale from wave 11 triage supplies a trauma kit/antiviral, and recovering the research/tissue archive authorizes a remote override that skips two relay objectives from wave 16.

## Waves, director, and difficulty

Wave size (`src/systems/Director.ts` `waveSize`): 8 / 14 / 22 for waves 1–3, then +53/7 per wave to 75 at wave 10, +5 per wave to 175 at wave 30, then +3 per wave. Campaign waves after wave 10 are density-scaled (0.9, or 0.72 on boss waves) to leave room for mechanics; Siege adds 1.4×, NG+ 1.12×.

Composition (`src/systems/Waves.ts`): ≥85% shamblers. A special budget of `floor(count × min(0.15, 0.05 + wave × 0.01))` draws from runners (wave 3+), armored (5+), brutes (8+), screamers (10+); boss waves reserve one slot. Encounters from wave 3 — **Patrol, Horde, Stampede, Siege, Blackout, Whiteout, Breach** — change spawn tempo, mix, lighting and fog, announced in the wave banner.

Health scales to 2× base by wave 80 (`hpScale`), speed to 1.32×. Four difficulties (Story/Normal/Hard/Nightmare) scale infected HP, speed, damage, reserve ammo, perception, passive-healing cap and intermission rest (20/12/8/5 s); seven modifiers (Last Round, Blackout, Classic Horror, One Life, No Escape, Infection, Realism) combine on top. The **Dread Director** (`src/systems/Dread.ts`, `HorrorEvents.ts`) tracks injuries, ammo, crowding, weather and light, carries stress across waves, fires data-driven horror events (phantom alarms, power loss, pilot glimpses) with chapter/safe-room gating and cooldowns, and holds reinforcements when you are overwhelmed (existing enemies keep moving).

## Weapons (11)

Hitscan, projectile and melee, each with its own damage, pellets, mag, RPM, headshot multiplier, recoil pattern, hip/ADS spread, reload time and sound take (`src/entities/weapons.ts`, `WeaponSystem.ts`, `WeaponModels.ts`). ADS is toggled with **Z** or held with right-click; guns have per-weapon raise/recoil/recovery behavior, fast reloads with rounds remaining, penetration of thin wood, and ricochet on shallow metal hits.

| Weapon | Price | Dmg / Mag / RPM | Notes |
|---|---|---|---|
| M9 (start) | — | 35 / 15 / 350 | Front-post sights |
| Combat knife (start) | — | 100 melee | Slash free; heavy strike (right-click) for 28 stamina |
| MP5 | 750 | 28 / 30 / 800 | SMG |
| M4A1 | 1,500 | 45 / 30 / 700 | Reflex dot |
| AK-47 | 1,750 | 60 / 30 / 600 | High damage |
| SPAS-12 | 2,000 | 30×8 / 8 / 80 | Shell-by-shell loading |
| M249 SAW | 3,500 | 55 / 100 / 750 | LMG |
| BAR-12 | 3,000 | 180 / 10 / 100 | Magnified scope, 3.0× headshots |
| Viper-45 | kit/crate | 23 / 48 / 1,100 | Raider kit weapon |
| Hammer .50 | kit/crate | 145 / 6 / 165 | Heavy pistol, 3.1× headshots |
| XPL-9 Plasma | crate | 150 / 25 / 450 | Exploding projectiles |

Reforging at the annex Reforge Station (requires grid power): **I** 3,000 (1.25× dmg, 1.5× mag) + attachment choice, **II** 5,000 (1.5× / 2×), **III** 8,000 (1.8× / 2.5×) + branch choice (Incinerator / Executioner / Stormbreaker). Mag is refilled on each purchase.

## Infected

Blocky articulated humanoids with procedural animation (spawn/rise, shamble/run, lunge, attack windup, stagger, grab, crawl, death) and staggered AI updates over one shared flow field plus a separation grid, so 100+ run cheaply (`src/entities/Zombies.ts`).

| Archetype | First wave | HP / Speed / Dmg | Notes |
|---|---|---|---|
| Shambler | 1 | 100 / 1.5 / 12 | Baseline; can grab (0.68 s warning, 1.6 s escape window, **E** shove) |
| Runner | 3 | 80 / 3.4 / 10 | Fast, short windup |
| Armored Soldier | 5 | 300 / 1.35 / 18 | Elite, helmet armor |
| Crawler | 6 | 65 / 1.7 / 8 | Low profile; excluded from normal wave composition |
| Brute | 8 | 900 / 1.0 / 45 | Elite, heavy stagger resistance |
| Screamer | 10 | 200 / 1.5 / 10 | Elite; buffs nearby infected |
| Boss (base) | 5 | 3500 / 1.2 / 60 | Template overridden per boss |

Bosses appear every 5th wave and rotate after wave 15 (`src/systems/Bosses.ts`): **The Butcher** (1,350 HP — sidestep the charge; wall impact stuns 3.2 s; 2.5× rear damage), **The Matron** (2,100 HP — destroy violet nests to stop regeneration), **Abomination** (3,500 HP — armor breaks at 67% HP; 5 m slam ring; accelerates and spits at 32%). Wave 30 of a campaign replaces the boss with **Patient Zero** (4,800 HP, faster). Bosses award 1,500 points; screen-clearing power-ups never kill them.

Behavior depth (v4.9.2): trait variants from wave 2 — followers take nearby trails, breachers attack damaged boards harder, lurkers hide behind cover; clingers favor grabs from wave 3; lungers wind up 0.42 s from wave 4. Dormant risers (1–3 per wave, from wave 1/8/16) lie as corpses — one is a false corpse that groans and rises after 1.15 s. Perception is sight + hearing with noise falloff, last-known-position investigation, and search states; darkness, blackout and flashlight use change sight range. Limb shots matter: leg shots limp, arm shots weaken swipes and disable grabs, knee/shoulder/hand hits add trauma; bodies can be permanently downed but still crawl and attack.

## Economy, perks, power-ups

Points: hit 10 / kill 60 / headshot 100 / melee 130 / elite 250 / boss 1,500 / barricade repair 10, modified by Double Credits and the Bounty Hunter skill. Spend on doors, wall weapons (6 seeded wall racks per run, MP5 always in armory or barracks), ammo, perks, reforges and the mystery crate.

Perks (`src/Game.ts` PERKS): Iron Blood 2,500, Rapid Hands 3,000, Overdrive 3,500, Marathon 2,000, Last Stand 4,000 (one revive), Deadeye 3,500.

Power-ups drop on kill (5% chance, max 2 active, 45 s expiry): Full Resupply, Double Credits (30 s), Critical Mass, Shockwave, Emergency Repair, Adrenaline (20 s).

## Health, fieldcraft and feedback

100 HP (Field Medic raises max). Passive regen after 6 s at 12 HP/s, capped by difficulty (100/75/50/0%); 0.9 s invulnerability after damage. Every third damaging hit causes **bleeding** (2 HP per 2 s, floor 15); hits of 30+ cause a **limp**; failed grab escapes cause **infection** (slows, blocks regen). Field pack (12 slots, **I** key, campaign only) holds dressings, trauma kits, antivirals, loose rounds, grenades and salvage. Ten seeded supply cases per campaign run (hospital/armory/barracks/bunker/lab etc.) hold supplies plus the three recordings. Powered triage heals and refills grenades once per wave. Feedback: directional damage indicators, low-health vignette + heartbeat, hit markers, tracers, casings, blood decals, kill feed.

## Presentation

“Concrete Signal” (`ART_DIRECTION.md`): low-resolution world buffer (270–640 px internal height by preset) with a single full-screen analog pass — five-bit color, dithering, grain, edge distortion, scanlines, depth-aware atmosphere — while HUD and aim cues stay at display resolution. Moonlight + hemisphere fill, motivated sodium/fluorescent practicals, red emergency fixtures at thresholds when the grid drops, exponential fog, ground haze and dust/ash, live CCTV security banks, and procedural canvas textures + generated GLBs for all three sites. Audio is fully procedural (Web Audio): synthesized gunfire takes (sampled bank in `public/audio/weapons.wav`), positional HRTF panning, room/atmosphere layers, and the adaptive “The Line Is Open” score. Four graphics presets (Low/Medium/High/Ultra) scale internal resolution, point-light budget (4/6/9/14) and rain density; the world buffer auto-steps down under sustained load. Accessibility: reduced motion/flashes, high-contrast HUD, large reticle, world brightness, directional sound captions.

## Controls

WASD move · mouse aim · LMB fire · Z / RMB aim · Shift sprint · Space jump · Ctrl/C crouch · R reload · T flashlight · M hold map · F interact · H inspect · I field pack · V bash/slash · E shove grab · G grenade · B field construction · 1–9/0/− or wheel switch weapon · X/N extract or continue · P/Y/U final choice · Esc pause · F1–F6 debug (overlay, invulnerability, spawn, advance wave, grant points).

## Tradeoffs and simplifications

- **Single shared flow field** (one Dijkstra from the player, recomputed every 0.5 s and immediately on door unlocks) instead of per-zombie pathfinding — cheap and stable; zombies add direct-line fallback, neighbor-cell search and separation.
- **No rigid-body physics** for zombies or barrels — kinematic movement with collision resolution; barrels are pseudo-hitboxes reused by the weapon hit path for chain explosions.
- **Determinism is seeded, not lockstep** — the seed drives layout and gameplay rolls (waves, approaches, spread, skills, crates, drops), not inputs; the adaptive director still reacts to play.
- **Audio is synthesized**, not recorded — radio is subtitle-based; no voice assets.
- Headless CI cannot exercise real pointer lock, GPU performance, or audio devices; those paths are covered by test hooks and manual verification only.
