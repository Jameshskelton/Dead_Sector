# Dead Sector v5.9.0 — The Listening Signal

![Dead Sector title screen](assets/asset1_TitleScreen.png)

A single-player survival FPS built with Three.js, TypeScript and Vite. Fight through a military research facility, a brightly lit 1960s office or an abandoned hillside hospital. Play in a desktop browser with a keyboard and mouse.

[Quick start](#quick-start) · [Modes](#choose-your-run) · [Controls](#controls) · [Weapon handling](#weapon-handling) · [Ammo payouts](#ammo-payouts) · [Defenses](#field-construction-and-new-modes) · [Campaign orders](#operation-dead-sector)

## Quick start

```bash
npm ci
npm run dev        # serve on http://localhost:5173
```

Build and preview the production version

```bash
npm run build      # tsc --noEmit && vite build  -> dist/
npm run preview    # serve dist/
```

Run the tests

```bash
npm test           # Vitest unit tests
npx playwright install chromium  # first browser test only
npm run test:browser   # Playwright browser smoke tests
```

Requires a desktop browser with WebGL2 and a real user gesture (click) to start audio.

## V5.1–5.3 — Lost transmissions

In **Outpost 13** and **Saint Mercy** campaigns, including New Game Plus, press **K**, then **7** for **Lost transmissions**. The dossier lists the three recording relays and the last known locations of your fallen survivors. Daily, Endless, Siege and Nightmare keep their existing rules.

### V5.1 — Collective behavior

Listen before entering a room. Groups of up to seven ordinary shamblers can stop to listen, gather around another infected, follow a staggered procession, split between barricades, fixate on a recording site or repeat a fragment of a transmission. Sight, noise and close combat interrupt the behavior. These encounters use infected already in the wave.

### V5.2 — Echoes

A campaign death leaves a body, blood and a marked pack. Start a fresh campaign on the same map to find it. The game keeps the last three distinct failed attempts per map in this browser. Continuing a checkpoint hides that attempt’s own death. Other echoes can still appear. The newest fallen survivor’s standing reinforced barricades start the next fresh deployment at 65% of reinforced strength.

- Press **F** at the pack to recover the gun and its remaining rounds. If you own that gun, rounds go into reserve up to capacity. A recovered attachment fills an empty slot. Existing attachments take priority. Higher reforge tiers and branches stay behind. Successful recovery consumes the claim even if you later reload a checkpoint.
- If the body stands up wearing the pack, kill the carrier and return to the original site. It uses a normal shambler slot. High signal increases the chance of a return.
- A seed reproduces the layout. Personal history also affects encounters. Keep the same browser profile and site origin for persistent evidence.

### V5.9 — The listening signal

Stay near a recording case to tune in. During waves, darkness and nearby infected also increase exposure. Use a flashlight to offset darkness, take an antiviral in **I** to shed 35 points, or step away from active relays inside a powered safe room.

| Signal | What changes |
| --- | --- |
| 0–19% | Grounded survival with occasional radio static. |
| 20–39% | Footsteps, a shadow crossing a distant wall, or your last firearm sounding from another room. |
| 40–59% | An observation window can appear on a solid wall. Idle infected may turn toward a relay or your last death. Use **F** to decode a relay. |
| 60–79% | False sightings and transmissions recalling decisions from this run or the last failed deployment. Outpost service latches work from either side. Hold **C** and press **F** at a powered Saint Mercy lift to reverse direction. Security and landing checks still apply. |
| 80–100% | A figure repeats the same walk behind three identical panes. The security feed can run five seconds ahead. |

**94.7 MHz** carries evacuation instructions. After you hear a genuine call, high exposure can bring a second voice that contradicts it. Trust the objective display and the marked extraction zone. The signal remembers up to six decisions, including extraction offers, relay cuts, sample choices and recovery of missing research. Older deployments without saved choices still work.

Watch a powered security feed at 40% or higher for a brief **SYNC +03s** or **+05s** readout. The monitor projects moving infected along their last stride until cover intervenes. It cannot predict turns or player actions. The archive still shows the recorded past.

These effects are local to each campaign. They never spend ammunition, change hitboxes, block a route or inflict damage. Real noise and sight interrupt the infected's listening pose. Reduced Motion disables the forecasts and moving shadows, holds the window image still and substitutes a transmission for signal apparitions.

Each cut removes 22 exposure, stops that relay from emitting and adds 50 pending mission XP. Search the case separately for its original recording. Cut all three and extract for a location-specific addition to the epilogue. Existing ending requirements still apply. Earlier checkpoints start with zero exposure.

### V5.7 — The facility remembers

Start another campaign at **Outpost 13** or **Saint Mercy** after a death. Press **K** and open **Lost transmissions** to find your last position, camera archive and any recorded radio frequency. The two sites keep separate histories. Daily and survival modes neither read nor write these traces.

- Follow blood drops along the last few seconds of your route. Press **F** to collect the weapon at the body. If you died carrying research or tissue samples, look for a second pickup beside it. Recovering that copy adds 75 pending XP once and leaves the current chapter objectives intact.
- Cycle the security monitor to **Archive / Last Contact**. It reconstructs up to eight seconds of movement, nearby infected, gunfire and health from local samples. Reduced Motion shows the last frame. No audio or video is recorded.
- A radio report names the site of your death. Leave a powered receiver raised with the speaker audible when you die, then tune back to that frequency to hear interference and read distorted messages. A weapon fired at least 24 times can sound once near the body.
- Hold a room in combat for 25 seconds and fire at least eight shots there. On a later deployment up to three idle shamblers may investigate it for 12 seconds. Defending the same room twice brings them there sooner. This uses existing infected and pauses during danger, safe rooms, boss fights and extraction.
- Recently repaired wood returns weathered for one deployment. Blasting a generator at close range can trip the grid. Leave the damage unrepaired and a red emergency light marks it for up to 75 seconds next time. Decline evacuation or die during extraction and a wreck marks the edge of the pad without blocking it.

Only the latest deployment stages scenery. The previous record helps identify repeated defensive positions. Escaping clears that site's traces and packs. To clear them manually, choose **K → Lost transmissions → Erase local traces** and confirm. Your current defenses, career and story progress remain intact.

### V5.6.2 — Campaign and interaction fixes

- The anomaly clock keeps running after an encounter. Saint Mercy sightings use the correct floor and room. The same anomaly can only appear once per deployment.
- Take an extinguisher from a station, then press **F** near a route fire. A successful use returns the extinguisher to its station. Switch cameras at a security terminal to change the monitor bank. Running ventilation masks nearby sounds for infected within ten metres.
- Orbit breakers switch banks of fluorescent panels and their floor lighting. Hospital breakers respect grid power and broken fixtures. Shutters refuse to close on occupants.
- New runs reset loose furniture and receiver charge. Checkpoints retain furniture damage, paid lock damage, radio tuning, battery charge and terminal settings. Guns can force paid locks. Generator gates and inside latches still require their normal unlock conditions.
- Detailed furniture includes spoked wheels, bed rails, drawer pulls, labels and caster assemblies. Shared geometry keeps the opaque parts of each movable object in a single mesh.

### V5.4 — The Anomaly System

The facility does things you cannot explain, and mostly when the waves are quiet. A dedicated Anomaly Director — seeded independently from the wave streams, integrated with Signal Exposure and the Dread Director — occasionally stages one of **24 handcrafted encounters** across the three maps: a helicopter that never lands, faces in barracks windows, a body that drags itself away, a hospital bed that fills when unobserved, a disconnected monitor that traces your pulse, typewriters typing in unison, a telephone that can be answered with **F**.

- **Rarity tiers** — Uncommon, Rare, Extremely rare, and Unique persistent encounters gated by Signal Exposure (40%+ for uniques). A campaign can stage up to eight encounters with at least 70 seconds between starts. Orbit uses atmospheric encounters between waves without a Signal Exposure requirement.
- **Never lethal, never blocking** — anomalies require a quiet moment, a healthy player, and line-of-sight or concealment conditions per encounter. They never interrupt objectives, extraction, bosses, or Daily Challenge balance (daily runs only draw from the Uncommon/Rare tiers on the seeded stream; Orbit Systems gets atmospheric-only encounters between waves).
- **Discovery archive** — press **K**, then **Discovery archive**, to read what you have documented across all runs: location, date, Signal Exposure at first sighting, a survivor's observation and the evidence. Undiscovered encounters stay mysterious — no names or notifications appear during gameplay. Unique encounters are recorded once, permanently.
- **Accessibility** — reduced motion substitutes stillness for movement (the helicopter holds, the wheelchair waits, the patient appears), reduced flashes steady the lights, and no anomaly uses rapid flashing.

### V5.5 — The Sound of the Sector

Sound is now simulated, not just played. A cached acoustic path system — room zones with absorption, noise floors, and indoor/outdoor behaviour, plus door and floor transmission — drives **both** what you hear and what the infected hear. A shotgun in a closed office reaches fewer distant ears than the same shot in the courtyard; open doors expose machinery; reinforced doors muffle; broken glass opens the path again. Paths refresh after half a second or when geometry changes. Each simulation tick allows up to eight new paths.

- **Portable radio** — press **L** (remappable) to raise a PS2-era receiver with an analog dial, signal and battery LEDs, a speaker grille, and a telescopic antenna. Tune with **,** and **.** , adjust volume with **-** and **=** , switch earpiece/external speaker with **V**, and power it with **O**. The external speaker is a real sound source: infected hear it. Battery drains with use.
- **Frequency network** — 14 stations: military command, evacuation, hospital, maintenance, security, civilian broadcasts, a numbers station, research, weather, survivor distress, anomalous transmissions, the Orbit Systems PA, and two exposure-gated frequencies. Signal depends on power, location, battery and anomaly interference. At high Signal Exposure, transmissions distort, dead survivors answer, and previous deaths surface as coordinates.
- **Environmental audio** — footsteps follow the surface underfoot, sprinting rustles clothing, fluorescent hum and monitor beeps in wards and labs, typewriters in the office, machinery in plant rooms and tunnels, wind gusts on roofs and in courtyards.
- **Accessibility** — every radio transmission is captioned, radio volume is independent, and a reduced-dynamic-range option calms the compressor. Campaign transmissions stay accessible with the radio off or dead.

### V5.6 — Improvised Survival

The sector is physical. Chairs, desks, crates, beds, cabinets and lamps push, pull, topple, carry, throw and break — with weight, friction, durability, material-specific noise, and bounded debris. Pushed furniture is a real obstruction: infected attack it like a barricade, and it can never seal a route forever, because it wears down.

- **Physical objects** — push and drag furniture by walking into it, pick up small items, drop or throw them (glass shatters, plastic bounces, metal clangs — and the infected hear the impact through the acoustic system), shoot hardware off paid doors until they force open.
- **Improvised barricades** — light props cost movement through them, heavy ones block navigation, toppled props obstruct. Pushed props feed the shared navigation grid, so the infected route around — or break through — your fortifications.
- **Functional environments** — breakers switch room lighting, intercoms broadcast to the floor, security cameras cycle feeds, extinguishers put out route fires, ventilation machinery runs, and manual shutters seal passages. Exposed wiring, leaking pipes and gas leaks warn nearby.
- **Persistence** — prop positions, damage, destruction and terminal states survive checkpoint reloads; a death records up to three pieces of environmental evidence for the Echo System.
- **Performance** — sleeping props, distance gating, a 24-body active cap, instanced debris and throttled navigation refresh keep the world responsive at full zombie counts.

## V5.0.0 — Release foundation

- Switch tabs or leave the game window and an active run pauses. Select **Resume** to continue. Restarting clears old damage indicators, kill messages and animated credits.
- The title camera targets 30 FPS. Paused, upgrade and results screens target 10 FPS. Active combat retains its normal rendering rate and 60 Hz simulation. Both the main camera and security monitors now select lights from a shared index.
- Daily runs keep their fixed seed. F3 diagnostics remain available, with debug cheats disabled. The results screen recognizes a new personal best by wave, then kills.
- Existing saves use the same keys and formats. Finishing a saved campaign clears its matching backup. Keep the same browser profile and site origin to retain progress.

### Build a release

Run from the project root on macOS or Linux with Node, npm, zip and unzip installed.

```bash
npm ci
npm run release
npx playwright install chromium
npm run test:release
```

The release command runs unit tests and type checks, builds the game and verifies production bundle links, version numbers, map assets and the weapon sound bank. It creates **artifacts/Dead-Sector-v5.9.0.zip** and a SHA-256 checksum. The separate browser suite serves the production build on 127.0.0.1 port 4173. Leave that port free.

Before publishing, check all three locations, sound after the first click, Z aiming, checkpoint resume and a Daily retry. Compare F3 frame times with the same seed and graphics preset. Extract the ZIP at the root of a static site or subdirectory and serve it over HTTP or HTTPS. Keep index.html alongside assets, art and audio.

## Choose your run

| Location | Modes | What to expect |
| --- | --- | --- |
| Outpost 13 | Operation Dead Sector, Daily Challenge, Endless, Siege, Nightmare, New Game Plus | A 30-wave campaign, changing weather, breakable cover and a rooftop extraction |
| Orbit Systems · 1966 | Endless, Siege | Six office suites, permanent power, fluorescent lights and glass shortcuts |
| Saint Mercy Hospital | Night Intake, New Game Plus | 30 waves across three clinical floors and a rooftop air ambulance pad |

For a first run, choose **Outpost 13 → Operation Dead Sector**. Hold **M** to find the courtyard beacon, then press **F** to activate it. See [campaign orders](#operation-dead-sector) and [controls](#controls).

## V4.9.9 — Field orders and hidden files

Press **K** in an Outpost 13 or Saint Mercy campaign to open the dossier. Each seed assigns six optional field orders, one per five waves. Each completed order adds 75 pending mission XP. Only direct weapon kills during active waves count. The order changes on waves 6, 11, 16, 21 and 26.

Three supply cases carry violet stripes and a **FILE** prompt. Use the room and distance clues in the dossier, check **M** for supplies, then search with **F**. Files take no pack space and are separate from the three recordings used for the Silence ending. Each map has six files to discover across different seeds.

After finding all three files in a run, restore electricity and return to the courtyard beacon or admissions phone before calling extraction. Press **F** to transmit. The signal attracts infected and adds 200 pending mission XP. Outpost 13 unlocks Black Ice and Saint Mercy unlocks Surgical Ivory for all weapons. Check the archive after transmitting from both maps.

## V4.9.8 — Weapon workbench

Equip a weapon and press **J**. Choose **Handling** between waves, select a finish or open the service record for all 11 weapons. Inspect the result with **H**. Direct kills with each weapon unlock one tuning option and one finish at each milestone. Fire, chain damage, traps and gun bashes give no mastery credit.

| Kills | Tuning | Firearms | Knife | Finish |
| --- | --- | --- | --- | --- |
| 8 | Lightweight | 20% less aim time, 15% more recoil | 15% shorter swing cycle, 34 stamina per thrust | Parkerized |
| 24 | Counterweight | 20% less recoil, 18% more aim time | 20 stamina per thrust, 12% longer swing cycle | Oxide |
| 50 | Field kit | 15% less reload time, 20% wider hip spread | 20% wider sweep, 32 stamina per thrust | Burnished brass |

One tuning and one finish can be active per weapon. Factory handling and the original finish are always available. Reforge attachments and branches still apply for the current run. Mastery, equipped preferences and recovered files persist in this browser. Daily Challenge uses factory weapons and has no mastery gains, field orders or hidden files.

## V4.9.7 — After hours

From wave 3, quieter stretches of the campaign can bring footsteps behind you, distant rifle fire and pounding from the other side of a door. Turn toward the footsteps. Check a boarded window at Outpost 13, look through the blinds at Saint Mercy or linger by a powered security monitor. If the feed jumps to 18:42, watch the center of the screen. Retracing your route can reveal tracks on a floor you crossed earlier.

From wave 4, an intact shambler can get back up once per eligible wave. A fatal headshot keeps it down. The rising infected takes a place in the existing wave and gives a wake-up cry. Safe areas, boss fights and extraction suppress these encounters. Ordinary infected still batter barricades, and locked campaign doors still require their usual unlocks.

## V4.9.6 — Close combat

Press **H** to inspect each of the 11 weapons. Close hits stain the weapon and your hands. Switch weapons and the blood stays on your hands. Starting a run or disabling **Zombie dismemberment** clears the stains. Knife sweeps and thrusts leave different wounds, heavier rounds hit with more visible force, and infected can stumble over fallen bodies.

Watch the support hand on an empty reload. The M9 drops its spent magazine while the AK rocks it out by hand. Reload with rounds left and the survivor keeps hold of the magazine. Below 32 HP, breathing grows labored and the weapon shakes at the hip. Aiming down sights steadies it. Reduced motion disables the tremor. The effect leaves shot direction unchanged.

## V4.9.5 — The Last Flight

**Weapon and hand update.** All 11 weapons have revised first-person models. The combat knife has a tapered blade, brass guard, leather grip and a dedicated fist. The survivor’s hands have articulated fingers, worn nails and scars. A stained dressing wraps the left forearm. Press **H** to inspect your weapon.

The M9 and Hammer sights travel with the slide while the barrel stays fixed. The BAR-12 cycles its bolt after each shot. Watch the support hand change grip between a vertical foregrip and a horizontal handguard, follow the shotgun pump and guide a magazine into place.

**Daily Challenge** starts everyone at Outpost 13 with the Patrol M9, Hard difficulty and One Life. The date changes at midnight UTC. The layout and scheduled threats repeat for that day. Safety checks can delay or cancel an incident. Daily runs leave your campaign checkpoint and regional dispatch alone.

**Read the debrief** after death or extraction. Accuracy counts a round once even if multiple pellets hit. Headshot percentage uses kills. Rounds per kill includes all kills, including traps and melee. Any health loss ends the unhurt streak. Darkness counts grid outages and blackouts. The report also tracks damage, lowest surviving HP, construction, losses, supplies, peak stress and campaign decisions. Grades run from F to S+. The top grade requires a completed final extraction.

**Plan the campaign.** Noise carries more weight on waves 6–10. From wave 11 infected hit boards harder. Expect dimmer lighting and airborne hazards on waves 16–20. From wave 21 watch for coordinated attacks and wear on defenses every other wave. Wave 26 brings a new supply objective and a higher incident chance. Defeat Patient Zero on wave 30 and get to the roof.

**Hold the pad.** Calling pickup issues a single limited reserve for the selected weapon. In the first 30 seconds the infected converge. At 60 seconds remaining, attacks spread to more approaches and nearby equipment takes damage. At 30 seconds remaining the helicopter draws the fastest reinforcements. Leaving the ring pauses only the countdown.

The infected have narrower faces, asymmetrical wounds, torn uniforms and directional falls that account for nearby walls. Wounded infected leave blood trails. Brass rebounds from obstacles, and broken fixtures go dark. Bullet marks, blood and debris use capped pools so older marks give way to newer ones.

## Difficulty and survival

Select a difficulty on the title screen. The kit preview includes your starting reserve after modifiers. Checkpoints keep the rules of the original run. Older saves default to Normal.

| Difficulty | Infected HP | Speed | Infected damage | Reserve ammo | Perception | Passive healing limit | Rest | XP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Story | 75% | 85% | 65% | 150% | 75% | 100% | 20s | ×0.75 |
| Normal | 100% | 100% | 100% | 100% | 100% | 75% | 12s | ×1 |
| Hard | 110% | 110% | 135% | 75% | 125% | 50% | 8s | ×1.5 |
| Nightmare | 120% | 120% | 175% | 55% | 150% | Off | 5s | ×2 |

Wave scaling still applies. Passive healing stops at the listed fraction of maximum health. Medical supplies can heal above it. Magazines retain their capacity. XP scales for waves, Siege victory and campaign payouts.

### Playing on Hard

With the Patrol kit you start with 15 rounds in the M9 and 45 in reserve. Your first purchase each wave costs 500 credits. A second purchase costs 750, even at a different station. If the next wave is close and you can safely wait, the price resets when it starts.

You have eight seconds between ordinary waves. Before the last kill, pick a route to your next objective and check **M** for **S** supply cases or an **A** emergency cache. The map stays live. Carry a dressing. Bleeding stops passive healing, and on Hard passive healing stops at 50% HP even after you stop the bleeding.

### Run modifiers

Open **Run Modifiers** to combine challenges.

- **Last Round** halves reserves and loose ammunition again.
- **Infection** increases infected damage by another 25% and halves passive healing speed.
- **Realism** hides the mission panel and interaction prompts. Hold M for the map.
- **Blackout** keeps emergency lighting on at Outpost 13 and Saint Mercy. Restoring grid power still operates mission equipment.
- **One Life** disables Last Stand and checkpoints for this attempt.
- **No Escape** automatically declines early evacuation and earns the continuation multiplier.
- **Classic Horror** replaces specials with shamblers. Patient Zero still appears in the campaign finale.

## Read the horde

Ordinary infected share the same wave budget and hitboxes. From wave 2, followers can pick up a nearby infected's trail, breachers attack damaged boards harder and lurkers can sit behind cover. Clingers favor grabs from wave 3. From wave 4, watch for a groan and backward lean. A lunger commits to a straight rush after 0.42 seconds. Sidestep or damage a leg during the windup.

Watch both ends of an obstacle. Groups can split across equally short paths and fan out wider when you stand still. Falling boards draw nearby searchers toward an opening. Break sight and move quietly to leave them searching your last known position.

## Dread Director 2.0

Starting at wave 3, either campaign can roll one complication per ordinary wave. Story, Normal, Hard and Nightmare have a 28%, 55%, 78% and 93% chance respectively. From wave 26 the chance rises by 20 percentage points, capped at 100%. The seed sets the roll. How you play affects which threats qualify. The Director watches for camping and repeated laps, and can split incoming groups between entrances without adding zombies.

A warning gives you four seconds to react before an effect lasts up to twelve seconds. Safe areas, critical health, low ammunition and severe stress cancel the threat. Boss waves and extraction are protected.

| Warning | Response |
| --- | --- |
| Radio feedback | Move six metres from the warning position to stop repeated noise pulses. |
| Cross attack | Watch other approaches as the remaining wave arrives faster. |
| Heightened hearing | Crouch and use melee. Hearing range increases by 70%. |
| Interference | Cover your sentry while it goes offline. Wire, mines and lures keep working. |
| Board surge | Defend nearby entrances against stronger strikes. |
| Rolling blackout | Switch on your flashlight. Battery floodlights keep running. |
| The fog | Expect about ten metres of visibility. |
| Dead air | Music and ambience fade out. Listen for footsteps. |
| Mass breach | Check up to three entrances for damage. |
| Contaminated sector | Leave the nine-metre release zone before seven seconds of exposure. |
| Supply failure | Ammo stations are offline. Look for cases. |
| The migration | A group of ordinary infected crosses the sector. |
| Electrical fire | Go around the flames. The director checks for an open bypass before placement. |
| False rescue | Investigate **?** at your own risk. The transmission can attract the horde. |
| The awakening | Dormant infected rise. Check your retreat. |

### How stress works

In both campaigns, the director tracks injuries, ammunition, nearby infected, combat, exploration, weather and light. Stress carries across waves. You might hear a phantom alarm draw infected down a hallway, lose power, or catch a glimpse of the pilot. When you're overwhelmed the director can hold reinforcements and fade the score and ambience for six seconds. Existing enemies keep moving. Ambushes draw from the current wave and obey the normal spawn visibility checks.

## Scavenging and resupply

After emptying a campaign case, release **F**, then hold **F** for 2.5 seconds to pry out one salvage. The noise starts immediately. Stay in reach and leave a space in your pack. **P** marks cases with salvage on the field map. In **I**, two salvage make a dressing or one pouch of loose rounds. You can also spend parts in the construction menu.

Ammo stations share a price across the map. The first purchase each wave costs 500 credits. Each repeat adds 150 on Normal, 250 on Hard or 350 on Nightmare, up to three increases. Story stays at 500. Payouts use the base magazine size, even after a magazine upgrade.

Hold **M** and look for **A**. Reach the marked case and press **F** for up to three magazines and three salvage, subject to available capacity. The emergency cache is separate from the regular contents. New locations can appear from wave 3 when supplies run low.

### Ammo payouts

Equip a firearm before buying. The table shows **rounds added to an empty reserve** by one station purchase, without modifiers. The pickup call on the helipad uses the same allowance once. Your magazine stays as it was. A partial refill costs the full price, and the station refuses a purchase when your reserve is full.

| Weapon | Sight | Base magazine | Normal | Hard |
| --- | --- | ---: | ---: | ---: |
| M9 | Notch | 15 | 30 | 23 |
| MP5 | Ghost ring | 30 | 60 | 45 |
| M4A1 | Reflex | 30 | 60 | 45 |
| AK-47 | Notch | 30 | 60 | 45 |
| SPAS-12 | Ghost ring | 8 | 11 | 8 |
| M249 SAW | Reflex | 100 | 70 | 53 |
| BAR-12 | Scope | 10 | 7 | 5 |
| VIPER-45 | Reflex | 48 | 96 | 72 |
| HAMMER .50 | Notch | 6 | 4 | 3 |
| XPL-9 PLASMA | Reflex | 25 | 18 | 13 |

**Price resets each wave. Stock resets each chapter.** Campaign stations restock at the start of waves 1, 5, 9, 13, 17, 21, 25 and 29. Each station has two purchases per chapter through wave 12 and one thereafter. The five-wave objective deadlines run on a separate schedule.

## Quarantine transfers

Escape Outpost 13 or Saint Mercy to send a dispatch to the other location. Use the transfer button after extraction, then start a **new campaign**. The receiving map uses the most recent dispatch saved in this browser. Continuing an existing checkpoint restores its original conditions. Orbit remains a standalone survival location.

- Extract with power online to energize the next location.
- From wave 11, press **F** at powered triage to evacuate Dr Vale. She sends a trauma kit and antiviral to the next location. Leave without her and those supplies are unavailable.
- Recover the research or tissue archive to authorize a remote override. From wave 16 in the next mission, decrypt at the lab or pathology archive to skip the two relay objectives at wave 21.
- Retreat early or fly out with the live sample and one existing special slot in eligible waves becomes a screamer or brute. Destroy the sample or transmit the countertone to contain the outbreak.

## Concrete Signal and Saint Mercy

The Outpost now has suspended ward lights, exposed service pipes, tunnel lighting and marked roof edges. Orbit’s six suites have orange transoms and a pneumatic mail loop. Security feeds share the main renderer’s light limit and infected batching. The large reticle setting also extends hit confirmation. Reduce Motion stops airborne drift.

## Changes in v4.4–4.6

- **V4.4** adds sloped contact shadows under the infected, animated jaws, weathered steel and fabric, and softer pools of light beneath the office ceiling panels. The outpost has cooler shadows while Orbit retains its cream and orange palette. High and Ultra sharpen edges in the existing post-processing pass.
- **V4.5** adds loose forms that flutter underfoot and scatter with nearby shots and blasts. Explosions can throw spent casings back into the air. Reduce motion disables these secondary impulses.
- **V4.6** adds world brightness, high contrast HUD and directional sound captions in Settings. Captions indicate where footsteps, infected calls and breaking glass came from when they sounded. The director eases reinforcements when you are trapped and nearly out of ammo. Switching graphics presets now updates particle limits during play.

## Campaign saves and endings

- **Campaign and checkpoints.** Eight chapters span 30 waves. The game saves between waves and in safe rooms during intermissions. Select **Continue** on the corresponding campaign menu to restore your loadout, supplies, objectives and defenses. **Retry same seed** starts over. Saves stay in the current browser profile and site.
- **Radio and recordings.** Open the radio log from the pause menu. Search cases in the barracks, hospital ward and virology lab for three recordings. Each adds 75 mission XP. Collect all three to unlock an extra option at extraction.
- **Final encounter and endings.** Defeat Patient Zero and reach the helipad. Your decision on the roof, early evacuation or death determines which of five endings you see.
- **New Game Plus.** Finish the full campaign and escape to unlock a tougher run with an M4, 1,200 starting credits and a 1.25× mission multiplier.
- **Combat effects.** Gun smoke, blood spray and tracers now fade out and clear when the run resets. Bullet marks stay on structural walls.

## Orbit Systems · 1966

Choose **Location → 02 · Orbit Systems / 1966** in the main menu or open the game with `?map=office`. Switching locations reloads the game. The office supports Endless and Siege. Choose Outpost 13 or Saint Mercy to play a campaign or resume its checkpoint.

Hold **M** for the six-suite floor plan. Orange lines mark breakable glass doors. Shoot, bash or blast a door to open a shortcut. The crash attracts nearby infected, who can also use the new route. Every suite also has an open side entrance. The office stays lit and powered throughout the run. The run seed determines which ashtrays are still smoking.

## Saint Mercy Hospital

Choose **Location → 03 · Saint Mercy Hospital** or open `?map=hospital`. The admissions phone rings at 03:17. The pilot on the line died eighteen years ago.

Press **F** at the admissions desk. Hold **M** to see the next objective. The blue trolley ramp runs up the middle of the building. The amber stairs on each side give the infected two more ways upstairs. Restore power at admissions, find triage on Ward C, and follow the ventilator circuit into surgical isolation. Search the supply cases for three recordings that can change the ending.

At an extraction offer, press **X** to leave or **N** to stay. Reach the air ambulance pad and defend the inner ring for 90 seconds. The timer pauses outside the ring. Stay through wave 30 to face Patient Zero. Saint Mercy has its own checkpoint, ending archive and New Game Plus unlock.

### Side wings and extension 317

Each clinical floor has a west and east wing. The southern entrance stays open. Break the boards at the northern entrance to create a shortcut, or leave them up to slow the infected. Hold **M** to check the route. Amber marks intact boards and green marks a breach. Press **F** to rebuild with one salvage or **B** to reinforce with three.

| Floor | West | East |
| --- | --- | --- |
| 01 · Admissions | Laundry | Records |
| 02 · Ward C | Radiology | Chapel |
| 03 · Surgery | Mortuary | Blood Bank |

Five of the ten supply cases are in the side wings. Their positions depend on the run seed. Checkpoints keep the same layout, and the three story recordings stay in their original locations.

Look for a red wall phone under an **EXT 317** plate in each wing. Press **F** to hear the last call from that department. Nearby infected can hear the phone, too. These calls are optional and separate from the three ending recordings.

### Hospital systems

Hold **M** to find controls and press **F** to use them. The admissions ledger and live power enable surveillance, the restricted dispensary and a noisy freight lift. Each ride moves up one level. The roof returns you to admissions. The trolley ramp and both stairways stay open during outages.

Start the Ward C exhaust at **FAN** before visiting surgery. Without powered fans, 14 seconds of accumulated exposure causes infection. Leaving clears the airborne dose, but an existing infection still needs treatment. The surgery **VALVE** clears the burning linen cart on Ward C. Shoot the **WEAK** partition to cut through the morgue.

## Outpost 13 service routes

Follow the amber service lines from the armory to the motor pool and garage ramp. From the lab, take the north transfer corridor to the ward and radio cabin, or go south through dispatch to the helipad ramp. Opening the bunker opens the B1 junction to both tunnels. The annex opens the waterworks route to the west relay.

Exterior yards and the two roof decks are exposed. During a wave, infected spot you more easily there and reinforcements arrive sooner. After three seconds outside, the perimeter horn draws nearby infected. Duck back under cover to reset the alarm. The starting courtyard is exempt.

Amber bars on **M** show intact wooden barriers. Shoot or bash the wood to open a shortcut. Infected tear boards down as they attack. Stand clear of an opening and press **F** to repair or rebuild it. In the campaign, one salvage restores full durability. Press **B** at the frame to spend three salvage on reinforcement. Repairing infected damage earns 10 credits.

Open the freight shutter from inside the generator annex for a return route to the armory. Unlatch decontamination from the hospital to reach the lab. Both links have side exits to the yard. Once a shutter opens, infected can follow through it for the rest of the run.

With power online, use **F** at the **!** panels to sound a nine-second alarm. Move away while infected investigate the panel. Enemies that can still see you will keep chasing. Each panel needs 45 seconds between activations.

## Field pack

In Operation Dead Sector, hold **M** to find **S** cases in the barracks, armory, bunker, hospital and lab. The run seed determines all ten case locations before barrels and cover are placed. The three recordings move with their cases within the barracks, hospital and lab. Retrying a seed reproduces the layout. Continuing a checkpoint also preserves what you took. Press **F** to collect what fits. Extra supplies stay in the case. Each case has a fixed specialty and one seeded bonus. Searching makes noise. After a power-up drops, the next kill skips the drop roll.

Press **I** to pause and manage 12 spaces outside of combat grabs. Equipped weapons, belt grenades and mission items are separate. Use a number or click to consume an item. Select salvage to turn two pieces into one dressing. **R** toggles discard mode. **I** or **Esc** returns to combat.

Every third damaging attack causes bleeding, draining 2 HP every two seconds down to 15. A dressing stops it and restores 20 HP. Heavy hits of 30 or more cause a limp. Trauma kits splint the leg, stop bleeding and fully heal. A failed grab escape causes infection, which slows you until you use an antiviral. Both bleeding and infection block passive healing. Powered hospital triage clears all three conditions.

## Weapon handling

Tap **Z** to toggle aim or hold **right mouse** to align the sights. Tap **Z** again to lower the weapon. Starting a sprint, inspecting, switching weapons, pausing or leaving the window clears the toggle. Reloading temporarily lowers the gun and restores aim afterward. Use the top of the front post on the M9, Hammer, AK-47, MP5 and SPAS-12. The M4A1, Viper, M249 and plasma gun have reflex dots. The BAR-12 uses a magnified scope. Settings includes a separate ADS sensitivity multiplier. Enable the large reticle to keep the HUD crosshair while aiming.

Each weapon has its own raise time, recoil pattern and recovery speed. Release the trigger between bursts to reset the pattern. Reload with rounds remaining for a faster magazine change that skips chambering.

Press **H** to inspect. Firing, aiming, reloading, sprinting or swinging interrupts inspection. Guns lower near obstacles and during sprints. A support hand follows the magazine, action and shotgun shells. Long shots lose damage according to weapon class. Rifle rounds can punch through thin wooden cover and shallow hits on metal can ricochet. Secondary shots have reduced energy and cannot bounce or penetrate again.

Press **V** with a gun to bash for 16 stamina. With the knife equipped, left click sweeps the blade and **Z** or right click thrusts for 28 stamina. Keep your target in reach through the wind-up. Switching weapons before contact cancels the hit. **V** delivers an immediate, free cut for escaping grabs. Press **H** to inspect the blade.

## Injuries and grabs

Shoot a leg to cause a limp. Further damage can bring the infected down permanently, but it can still crawl and attack. Arm damage weakens swipes and prevents two-handed grabs. Infected with two disabled arms use a shorter bite, weakened by jaw injuries. Shoulder, hand and knee hits cause extra limb trauma. Limb shots deal less overall health damage than body shots. Bosses retain their own weak points and armor rules.

Bullet wounds follow the body. Explosions push infected away from the blast, shotgun pellets build knockback, and a hard impact can stagger the next infected in line. Switch off **Zombie dismemberment** to keep damaged limbs attached and hide new wound marks. Injury effects still apply.

An upright shambler can spread its arms to grab you. **Back away** during the 0.68-second warning. If caught, you have 1.6 seconds before a bite. Press **E** to shove for 20 stamina, or hold it while stamina recovers. You can still aim and shoot or press **V** with the knife equipped. A headshot, knife strike, disabling injury or sufficiently strong hit breaks the grip. Only one infected can grab at a time. A completed hold or escape grants five seconds of protection from further grabs. Ordinary attacks remain dangerous.

## Infected awareness

Wave reinforcements investigate the position where the wave began. Break sight behind a solid wall, crouch with **C** or **Ctrl**, then change direction. Infected search the last place they saw or heard you before turning and wandering. Sprinting and landing carry farther than walking. Knives draw less attention than guns. Explosions, sentries, doors, generator starts and screamers can redirect an investigation. Walls muffle noise and block vision. Muting audio has no effect on detection.

Darkness, blackouts and whiteouts reduce sight range. A flashlight beam can give you away. Up to one ordinary shambler per wave starts on the ground, rising to two at wave 8 and three at wave 16 if safe, unseen floor space is available. Approach quietly and aim the light away to slip past. A false corpse groans and takes 1.15 seconds to rise. Seated lurkers rise in 0.69 seconds. From wave 6, some sleepers have a ruined leg and crawl out from beside solid cover. You can shoot it while it lies still.

A radio ping draws separated stragglers toward your position if the wave stalls. Move after the ping to evade them. Extraction reinforcements converge on the helipad. Bosses retain their encounter-specific targeting. **F3** shows the counts of dormant, wandering, investigating and hunting infected.

## Seeded runs and diagnostics

Leave **Run seed** blank for a random deployment, or enter a decimal number from 0 through 4294967295. The opening banner, pause menu, results and F3 display show your seed. **Retry same seed** starts the same mode from scratch. **New random run** rolls another seed outside Daily. Career unlocks persist.

For comparisons, use the same game version, mode, kit and settings. The seed controls the layout and independent gameplay rolls for waves, approaches, enemy behavior, weapon spread, skills, crates and drops. Decisions, sight lines and combat still affect the adaptive director. A seed does not store your inputs or save progress. Cosmetic effects and audio can vary.

**F3** reports up to 120 active frames, refreshed every 15 frames. Frame intervals include stalls. P95 and P99 show the slow end of frame times. CPU measurements include all fixed updates in each frame and rendering submission, excluding GPU execution time as a separate measurement. Simulation runs at 60 Hz with up to five updates per frame. Skipped simulation time accumulates across the attempt. In the browser console, `window.__deadSector.game.debugPerf()` returns the latest frame and rolling summary.

## Graphics

The world uses a fixed 4×4 dither pattern, floor-relative fog and stress-sensitive peripheral color. Saint Mercy adds stained plaster, oxygen lines, discarded charts and power-sensitive fluorescent tubes. Signal Lost renders the world through neutral tone mapping into a low-resolution color buffer, then applies a single full-screen pass for depth-aware low atmosphere, five-bit color, dithering, grain, edge distortion, scanlines and a health-sensitive vignette. Text and aiming cues stay at display resolution. Disable Film grain and Analog distortion independently in Settings. Reduced motion disables distortion and freezes grain. Reduced flashes freezes grain and keeps the pickup beacon steady.

Surviving the outpost is also a lighting problem. Before the grid is restored, reduced practical light is answered by dark red emergency fixtures at thresholds and by courtyard floodlights shifting into alarm colors. The emergency circuit remains local: it does not tint the HUD or the whole frame. High and Ultra add soft volumetric shafts below those fixtures. See [ART_DIRECTION.md](ART_DIRECTION.md) for the visual rules and target captures.

Analogue security banks in the bunker and Orbit Records mix one live low-resolution camera feed with procedural threat and sector displays. The feed is rendered on a cadence and only while the bank is in view; power state changes the light, static, and OSD. Near-field dust, ground haze, rain, smoke, and drifting embers provide the atmospheric particle layer. Screen-light flicker follows the reduced-flash setting, and both screens and atmospheric particle density scale with the graphics preset.

| Graphics | Target world height | Point light budget | Rain density |
| --- | ---: | ---: | ---: |
| Low | 270 px | 4 | 25% |
| Medium | 360 px | 6 | 50% |
| High | 480 px | 9 | 80% |
| Ultra | 640 px | 14 | 100% |

F3 shows the active internal resolution. The world buffer scales down in 12.5% steps under sustained load and recovers after six seconds above 57 FPS. The HUD stays fixed. High and Ultra also sample adjacent bright pixels for light bleed. Standard infected share instanced geometry during rendering and keep their own animated meshes for shooting.

## Combat and movement

- Fully aim and stand still for an accurate opening shot with a single-projectile firearm. Crouch to reduce spread and recoil. The marksman rifle has stronger zoom and heavy weapons take longer to raise.
- The SPAS-12 loads one shell at a time. Fire to interrupt once a shell is in the tube. Switching weapons cancels an unfinished reload.
- Hold Shift while moving forward to sprint. Aiming cancels sprint. When winded, recover a quarter of the stamina bar to sprint again. Jump input queues for the last 120 ms before landing.
- Step away when a zombie draws its arm back. Runners strike sooner than shamblers and brutes have a longer windup. Damage indicators rotate with the camera. Headphones help locate nearby footsteps behind you.
- Disable an arm to prevent a grab or shoot a knee to slow pursuit. Watch for crawlers under your sights.
- Press **N** to skip a normal intermission. Campaign objectives and extraction choices still take priority. Follow the mint lights to the depot roof for pickup.

## Settings and combat cues

Settings now include reduced motion, reduced flashes and a larger outlined crosshair. Reduced motion defaults to the browser preference and disables camera bob and idle weapon sway. Reduced flashes suppresses muzzle flashes, temporary blast lighting and lamp flicker. Combat effects and damage indicators remain visible.

The top counter displays seconds until the next wave during breaks. The ammo readout gives a text warning at 20% or below. Tripwires trigger when infected cross the wire. Their blast deals full damage within 1.6 m.

## Field construction and new modes

Face an entrance frame and press **B** to reinforce it or **F** to repair or rebuild it. On clear level ground press **B**, then select a device by number or click. Press **Esc** to cancel. Devices deploy 1.8 m ahead and use one of six slots.

| Defense | Campaign cost | Effect |
| --- | --- | --- |
| Wooden barricade | 1 salvage | Restore or rebuild an entrance |
| Reinforced barricade | 3 salvage | Double maximum durability until breached |
| Barbed wire | 2 salvage | Cut and slow ordinary infected for 40 hits |
| Tripwire explosive | 4 salvage | One blast, including damage to cover |
| Noise trap | 1 salvage | Eight directional alerts within 5 m |
| Portable floodlight | 3 salvage | 90 combat seconds of battery light |
| Electrified barrier | 5 salvage | 30 shocks while powered |
| Sentry | 1,250 points | 60 shots at visible enemies within 14 m |
| Signal lure | 250 points | Six pulses draw searching enemies |

In campaigns choose **5** to halve the point cost of sentries or lures by spending three or one salvage respectively. Outside campaigns, wire costs 350 points and tripwires cost 500 points. Face a device within 2.6 m and press **B** to service or dismantle it. One salvage restores up to half its original uses before it expires. Dismantling frees the slot and returns up to 25% of the list price based on remaining uses.

**Siege** starts with 2,000 points. Survive ten waves with 40% more enemies and stronger attacks on barricades for 250 base bonus XP. **Nightmare · endless** locks Nightmare difficulty and adds 65 starting HP and rolling blackouts. Choosing Nightmare difficulty in a campaign preserves the campaign starting health.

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
| 26–30 | Arm the incinerator, tune the evacuation frequency, defeat Patient Zero and extract. |

After clearing waves 10, 15, 20 and 25, take your skill and press **X** to extract or **N** to continue for another 0.25× on the whole mission bonus. Wave 30 requires extraction. Reach the depot roof, press **F** on the helipad and defend the ring for 90 seconds. Leaving pauses the countdown while attackers keep coming.

At the final helipad, choose **P** to keep the sample, **Y** to burn it or **U** to transmit the countertone if you have all three recordings. Confirm with **F** to call the helicopter.

Wave XP banks immediately. Each objective earns 100 bonus XP during a wave or 50 between waves. Patient Zero adds 500. Evacuation banks the full multiplied bonus, death banks half rounded down, and quitting or restarting pays no additional bonus.

### Combat and environmental audio

Each firearm cycles through three original synthesized WAV takes. Listen for the magazine release, the belt or cell seating, and the bolt closing on an empty reload. Wood, masonry, glass and steel have distinct impacts. A falling whistle follows a deflection, and a short centered thump confirms a kill.

In Orbit Systems, listen for fluorescent buzz, air ducts, typewriter keys and phones. At Outpost 13, the wreck creaks, pipes rattle and voices carry down corridors. Infected have distinct calls for waking, grabbing and taking damage. Nearby threats get priority over background details.

Headphones give the clearest directional cues. Master controls the entire mix. Music controls the adaptive horror score, SFX covers combat and the heartbeat, and Atmosphere controls weather, machinery, the wreck and the incoming helicopter. Night mix compresses peaks for quieter play.

### The Line Is Open

The instrumental score uses four overlapping parts with independent timing. Outpost 13 pairs low bowed strings with resonating metal. Orbit’s electric piano drifts out of tune. Saint Mercy mixes hollow organ tones with ringing glass. The run seed changes the order of the phrases.

As the horde closes in, the harmonies tighten and the distant melody recedes. Power loss and extraction add tension. The bass thins when your injury heartbeat starts, and the music dips under radio calls, gunfire and attacks. Set **Music** to zero to keep the environmental ambience and combat cues alone.

The score synthesizes its instruments locally in `src/systems/Score.ts`. It needs no external audio files.

Run `npm run audio:bank` after editing firearm synthesis to rebuild `public/audio/weapons.wav`. The game uses Web Audio and can synthesize each take locally while the sample bank loads or if decoding fails. Edit cue synthesis in `src/systems/Foley.ts`, room profiles and looping textures in `src/systems/Acoustics.ts`, and routing, voice limits and priorities in `src/systems/Audio.ts`. Run `npm run audio:proof` to create a 15-second stereo effects reel in `artifacts/audio/outpost-13.wav`. It uses illustrative panning and echoes. Check camera tracking, occlusion and the live compressor in play.

## Boss encounters and destruction

Every fifth wave opens with one boss. The rotation repeats after wave 15. Each boss replaces a special within the normal wave budget and awards 1,500 base points. Screen-clearing power-ups leave the boss alive.

| First wave | Boss | Counterplay |
|---|---|---|
| 5 | The Butcher | Step out of the orange charge lane. A wall collision stuns him for 3.2 seconds. Rear hits deal 2.5× damage. |
| 10 | The Matron | Destroy violet nests. Each restores 18 HP per second while linked. A solid wall breaks the link. |
| 15 | Abomination | Target the head until armor breaks at 67% HP. Retreat from the five-meter slam ring. At 32% HP it accelerates and spits three projectiles. |

Shoot, slash or blast through the amber X panels on the east and west courtyard walls, both sides of the barracks and the east hospital wall. The field map updates when each opens. Both you and the horde can use the new routes. Supply crates and sandbags also break. Explosions and boss attacks can destroy barricades. Locked doors still require their normal unlock conditions. Restarting restores the map.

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

The base wave size reaches 75 at wave 10 and 175 at wave 30, then rises by three per wave in Endless. After wave 10, campaigns use 90% of the base count on ordinary waves and 72% on boss waves, rounded up. New Game Plus adds 12% before rounding. Wave-based health scaling caps at twice base health before difficulty and New Game Plus multipliers. Bosses and all other specials share the 15% budget.

## Randomized supplies and cover at Outpost 13

Each new seed rolls positions for explosive drums, crates, stacked crates and sandbags. They stay put until destroyed or the run ends. Landmarks, vehicles, objectives, perks, ammo stations, the mystery crate and the reforge station keep their usual locations.

Hold **M** to scout. **W** marks a wall weapon and **◆** marks a live pickup. Each run has six wall weapons, one each in the barracks, armory, lab, hospital, motor pool and bunker. The 750-point MP5 always starts in the armory or barracks. Read the rack to see the weapon and price, then press **F** from the front.

After a drop, the next kill skips the roll. Each eligible zombie kill has a 5% chance to drop a random power-up on reachable ground near the body. Up to two can be active at once. Uncollected drops expire after 45 seconds. Walk over a pickup to activate it.

## Restoring power at Outpost 13

Hold M to locate the bunker south of the courtyard. Spend 1,200 points at the bunker door and 900 at the west annex. Press F at the striped breaker inside the annex. The east shutter opens permanently for the run. The grid powers perks, reforging, brighter lighting and hospital triage. Guns, ammo and the mystery crate work on backup power.

After six waves the grid trips. Reset it for free at the annex or the northeast hospital terminal. With power online, triage restores health and treats wounds and infection once per wave.

Reach the hospital through the north lab exit. Both the garage and southeast depot roofs have east and west access ramps. Follow the south perimeter for the two sunken maintenance runs. Zombies can use every ramp.

## Controls

| Input | Action |
|---|---|
| WASD | Move |
| Mouse | Aim |
| Left click | Fire or sweep with the knife |
| Z (toggle) / Right click (hold) | Aim down sights |
| Shift | Sprint (stamina) |
| Space | Jump |
| Ctrl / C | Crouch |
| R | Reload (20% faster with rounds remaining) |
| T | Toggle flashlight |
| M | Hold for field map (live play continues) |
| F | Interact, buy, search or repair. Hold after searching to pry salvage. |
| F near furniture | Hold to drag, or tap to pick up and drop. Left click throws eligible items. |
| L | Raise or lower the receiver. Lower it before reloading or aiming down sights. |
| Comma / period | Tune down or up. Hold to scan faster. |
| [ / ] | Save a preset / cycle saved frequencies |
| V / O with receiver raised | Toggle speaker / switch power |
| Minus / equals with receiver raised | Lower / raise receiver volume |
| H | Inspect weapon |
| J | Weapon workbench and mastery |
| K | Campaign dossier and archive · 7 for Lost transmissions |
| I | Open the campaign field pack |
| V | Gun bash (16 stamina) or immediate knife cut (free) |
| Z / Right click with knife | Heavy thrust (28 stamina) |
| E | Shove free from a grab for 20 stamina |
| G | Throw grenade |
| B | Build on open ground, reinforce an entrance or service a device |
| 1–9, 0, minus / mouse wheel | Switch weapon |
| X / N | Extract or continue at a campaign decision |
| P / Y / U | Keep, burn or transmit at the final helipad |
| Esc | Pause, review the radio log and upgrades, or cancel a reforge choice |
| 1–3 / R in draft | Pick a card / reroll once for 500 points |
| F1-F6 | Debug overlay / invulnerability / spawn / advance wave / grant points |

## Content

- **Saint Mercy Hospital** has three clinical floors, a freight lift, surgery ventilation, emergency stairs and a rooftop helipad.
- **Orbit Systems** includes a typing pool, reception, computing, accounts, boardroom and records.
- **Outpost 13** includes courtyard, barracks, armory, damaged lab, underground bunker, generator annex, corridors, rooftops, barricaded windows, vehicles, sandbags, explosive barrels, emergency lighting, lockable doors.
- **11 weapons**: M9, Hammer .50, Viper-45, combat knife, MP5, M4, AK-47, SPAS-12 shotgun, M249 SAW, BAR-12 marksman, XPL-9 plasma (mystery crate).
- **Wave mix**: At least 85% Shamblers. Five slots cover Runner, Armored, Brute, Screamer and a rotating boss. Crawlers are excluded from normal waves.
- **Outpost weather**: Dusk turns to night by wave 9 or seven minutes of active play, whichever comes first. Rain and fog intensify outside. Take cover indoors.
- **Endless wave survival** with a 1→30 progression table that continues scaling past wave 30.
- **Economy**: points for hits/kills/headshots/melee/repairs; spend on doors, wall weapons, perks, reforges, ammo, mystery crate.
- **6 perks** + **Reforge Station**, **6 power-ups**, directional damage feedback, low-health vignette, Last Stand revive.

## Structure

- `src/core/` — settings, input, persistence
- `src/world/` — map data, collision, navigation grid, procedural textures, map builder
- `src/entities/` — player, weapons, weapon models, zombies
- `src/systems/` — audio, particles, power-ups
- `src/ui/` — HUD, menus
- `src/render/` — low-resolution signal, fog grade, atmosphere, emergency light, security monitors
- `src/Game.ts` — orchestrator (fixed-timestep sim + decoupled visuals)
- `src/main.ts` — boot, menus, button wiring

See `ART_DIRECTION.md` for the visual system, `GAME_DESIGN.md` for design intent, and
`DEVELOPMENT.md` for architecture and testing.

### Outpost art workflow

Run `npm run art:review` to capture the current in-engine art target views under
`artifacts/art-review/`. Pass a tag such as `npm run art:review -- before-lighting`
to keep comparison sets side by side. This harness uses the real fog, lighting,
materials, post stack and HUD; the offline proofs below deliberately do not.

Use Node 22.2+ for the built-in PNG checksum function. The exported files ship with the game, so a normal build needs no art tools.

The environment ships in two GLBs. The original courtyard lives in `court.glb`. The remaining sectors are generated into `sectors.glb` using the wall openings, prop positions and lane elevations from the game. Each area is batched by surface for frustum culling. Regenerate both after changing the layout.

- `tools/art/sectors.mjs` builds architecture, rooflines and floors with contact shading.
- `tools/art/brutal.mjs` builds the data-driven structural kit: portal surrounds, wall piers, coffered ceiling bays, breach frames and hero-sector machinery.
- `tools/art/interiors.mjs` adds room-specific fixtures, equipment and floor markings.
- `tools/art/outside.mjs` builds the motor pool, perimeter, towers, roof routes, tunnels and service crossings. Transport cabs use the vehicle bases in MapBuilder.
- Dynamic objects such as destructible crates and breach panels stay in the runtime map. Decorative fixtures share existing cover or remain outside the movement lanes. Add collision explicitly when adding new cover.

1. Edit the local shapes in `tools/art/rescue.mjs`, `tools/art/facades.mjs` or the shared `tools/art/brutal.mjs` kit. Coordinates are metres, Y points up and the starting view faces negative Z. Each part owns a local transform, material batches and collision proxies. Keep the breach openings in sync with MapData.
2. Edit sector identities, interior thresholds and door framing in `src/world/MapData.ts` (`SECTORS`, `THRESHOLDS`, `DoorDef.style`), then run the art generator so the concrete shell follows the layout. Do not duplicate doorway coordinates between the level and the kit.
3. Edit the surface recipes in `tools/art/surfaces.mjs`. The apron covers 25 by 21 metres with north at the top. Align contact shadows and scratches whenever moving the wreck. Other maps repeat every 2.6 metres.
4. Run `npm run art` from the repo root. The generator exports and reloads both GLBs, checks vertex data, writes the PNGs and updates the collision boxes. Keep `public/art/` and `src/world/CourtSolids.json` together. The game applies textures and lights by material name in Courtyard.ts.
5. Run `npm run art:proof` to inspect the geometry and surface colors under `artifacts/`. The courtyard and rescue views isolate the original assets. Sector views also include base props and walls. These offline previews omit canvas textures, transparent glass, post-processing and live lighting. Use `npm run dev` to judge the result in play.
6. Run `npm test` and `npm run build`. Check cover, visibility through each breach, threshold clearance, the opening objective and both comfort settings in play. Thin details such as rotor blades and cables are decorative. The fuselage, engine, tail, walls and canopies use simplified hit volumes.
