# DEAD SECTOR — Game Design

## Core loop

Survive endless zombie waves in a locked military outpost ("Outpost 13"). Earn points by shooting/repairing, spend them on doors, wall weapons, perks, reforges, ammo and the mystery crate, and push as far as possible. Death ends the run (unless the Last Stand perk revives you once), and the final score is saved to local high scores.

## Map: Outpost 13

Handcrafted modular facility (data-driven in `src/world/MapData.ts`, built in `MapBuilder.ts`):

- **Courtyard** (center) — open ground with vehicles, sandbags, floodlights; the main kill box.
- **Barracks** (north) — beds/lockers, connects to corridors and the armory.
- **Armory** (west) — crates/racks, wall buys, mystery crate.
- **Damaged lab** (east) — tables, tanks, terminals.
- **Underground bunker** (south) — behind a locked door (`bunker_door`, 1200 pts).
- **Generator annex** (southwest) — locked door (`annex_door`, 900 pts), Reforge Station.
- **Corridors & rooftops** — verticality and flanking routes.
- **Barricaded windows/doors** — zombies enter here and break barricades over time.
- **Explosive barrels** — shoot to chain-explode zombies.

No dead ends: every locked door and barricade has an alternate route, and zombies always have a path to the player (flow field recomputed when doors open/close).

## Weapons (9)

Hitscan + projectile + melee, each with distinct damage, rpm, mag, recoil, spread (hip/ADS), headshot multiplier, reload time and sound. The plasma gun fires exploding projectiles. Weapons are reforged at the Reforge Station in 3 tiers (damage/mag multipliers + glow).

| Weapon | Price | Notes |
|---|---|---|
| M9 (start) | — | 15-round pistol |
| Combat knife (start) | — | 100 dmg melee |
| MP5 | 750 | 750 rpm SMG |
| M4 | 1500 | 1500 rpm rifle |
| AK-47 | 1750 | high damage rifle |
| SPAS-12 | 2000 | 8×30 shotgun pellets |
| M249 SAW | 3500 | 100-round LMG |
| BAR-12 | 3000 | 180 dmg marksman |
| XPL-9 | crate | exploding plasma projectiles |

## Zombies (7 archetypes)

Blocky articulated humanoids with procedural animation (shamble/run/lunge/attack/stagger/climb/death), staggered AI updates and a shared Dijkstra flow field + separation grid so 100+ can run cheaply.

- **Shambler** (w1) slow baseline.
- **Runner** (w3) fast, low HP.
- **Armored** (w5) high HP, helmet.
- **Crawler** (w6) low, hard to hit.
- **Brute** (w8) heavy, high damage.
- **Screamer** (w10) buffs nearby zombies.
- **Abomination** (boss, every 5th wave from w15) 3500 HP, spit attack.

## Waves & economy

Wave N size interpolates 6→350 (w1→w30) then scales `350*(1+(w-30)*0.08)`. 12s intermissions with announcements; active-enemy caps prevent pileups; no spawn beside the player. Points: hit 10 / kill 60 / headshot 100 / melee 130 / repair 10 / elite 250 / boss 1500.

## Perks & power-ups

Perks: Iron Blood, Rapid Hands, Overdrive, Marathon, Last Stand (revive), Deadeye (+20% damage). Power-ups drop near killed zombies (5% chance, max 2 active, expire after 45 seconds): Full Resupply, Double Credits, Critical Mass, Shockwave, Emergency Repair, Adrenaline.

## Health & feedback

100 HP, delayed regen, directional damage indicators, low-health vignette + heartbeat, brief invulnerability after damage, grenade splash, barrel explosions, melee fallback.

## Presentation

Moonlight + hemisphere ambient + selective shadows, flickering emergency lights, emissive signage, exponential fog, blood decals, muzzle flash/tracers/casings, optional bloom/grain, 4 graphics presets. Military-themed HUD (wave, remaining, health, ammo, points, grenades, perks, power-ups, crosshair, prompts, kill feed).

## Tradeoffs / simplifications

- **Single shared flow field** (one Dijkstra per 0.25s from the player) instead of per-zombie pathfinding — cheap and stable; zombies add direct-line fallback + separation.
- **Barrels are pseudo-hitboxes** reused by the weapon hit path for chain explosions (no separate rigid-body sim).
- **Reforged weapons keep their tier** on the owned-weapon record; mag refilled and glow applied.
- **No rigid-body physics** for zombies — kinematic movement with collision resolution against the static/dynamic world.