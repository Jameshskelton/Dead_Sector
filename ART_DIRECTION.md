# DEAD SECTOR — Art Direction

## Visual thesis

**Concrete Signal.** A low-poly survival horror game photographed through the last
working camera in a dead industrial facility.

The image should feel authored, not degraded by accident. Low resolution, visible
faceting, palette quantization and analog noise are deliberate style choices. They
must sit on top of clear silhouettes, a strict light hierarchy and material variation.

The title screen is the north star: warm practical light against cold darkness,
heavy compressed type, recorded-footage framing, and a creature that reads as a
silhouette before it reads as detail.

## Art pillars

1. **Brutalist mass.** Thick slabs, deep reveals, buttresses, exposed services and
   low, compressed passages. Large forms and cast shadows do more than clutter.
2. **Light is information.** Every source is motivated by a fixture, screen, fire,
   window or emergency circuit. Red is reserved for danger and loss of control.
3. **Materials tell history.** Board-formed concrete, chipped enamel, oxidized steel,
   wet tread plate, stained fabric. Wear is concentrated where hands, water and
   machinery touch.
4. **Analog restraint.** Grain, dithering and edge distortion unify the frame. The
   HUD remains crisp and readable. The effect is surveillance footage, not a filter.
5. **Readable silhouettes.** Enemies, doorways and interactables remain identifiable
   in the darkest lighting state. Atmosphere never wins over combat information.

## Palette

| Role | Value |
|---|---|
| Void | `#080B0A` |
| Deep industrial green | `#1B211F` |
| Wet concrete | `#4E534C` |
| Dry concrete | `#77796D` |
| Steel | `#303737` |
| Oxidized metal | `#713A28` |
| Aged ochre | `#B18A4E` |
| Sodium practical | `#FFAD5A` |
| Cold fluorescent | `#C6D8C9` |
| CRT phosphor | `#7FBBA0` |
| Emergency red | `#FF3B21` |
| Injury red | `#C43B2A` |

- Keep saturation low except warning lights, enemy weak-point feedback and UI states.
- Favor luminance contrast over hue contrast.
- Do not tint the entire frame sepia, blue or red. Color belongs to lights and surfaces.
- Red emergency lighting is local and reflective, not a full-screen wash.

## Lighting states

### Standard

- Cold, weak moon and sky fill.
- Sodium and neutral fluorescent pools at usable landmarks.
- Red beacons present but subdued.
- Interiors are darker than exteriors except around active practicals.

### Emergency

Triggered by loss of grid power, blackout weather, alarms and major encounters.

- Ambient and moon contribution drops.
- Door and corridor beacons pulse red and cast visible local pools.
- Screens and safe-route markers become the brightest cool sources.
- Fog picks up nearby red light without becoming uniformly red.
- Reduced-flash mode holds the beacons steady.

### Critical

Low health and extraction pressure.

- Existing red edge vignette and heartbeat remain the primary cues.
- World lighting does not strobe or alter aim readability.

## Environment language

### Outpost 13

Board-formed concrete, dull olive steel, brick only where it belongs, sodium service
lighting, red emergency circuits, rainwater, rust runoff, cable trays and fixed
signage. The courtyard is monumental and exposed; interiors are compressed.

The courtyard uses a shared structural grammar: stepped plinths, deep window
surrounds, bearing bands, corner buttresses and a flat-capped communications block
in place of a domestic pitched tower. The barracks, hospital and annex carry the
same window and threshold language so the compound reads as one built complex.

### Generated architecture kit

`tools/art/brutal.mjs` turns the level's own sector, door and barricade data into:

- deep portal surrounds with bearing courses and projecting caps
- concrete wall piers and stepped bases
- coffered ceiling bays and downstand beams
- breach-window embrasures
- hero-specific gantries, airlock ribs and blast-door machinery

`src/world/MapData.ts` owns the identities: `SECTORS` defines the six interior
rooms, `THRESHOLDS` defines open passages and courtyard gates, and `DoorDef.style`
selects blast, bulkhead or shutter framing. The art generator must be run after any
layout or threshold change:

```bash
npm run art
```

Hero sectors are the courtyard, Ordnance (armory), Virology (lab) and Shelter
(bunker). The generic structural shell applies to all interiors.

## Surveillance and atmosphere

The bunker and Orbit Records each hold a reusable analogue security bank. A single
live camera feed alternates between fixed security viewpoints at a cadence scaled by
the graphics preset; two procedural displays show sector-grid and threat-board data.
The center tube uses a small off-screen render target and is only rendered while the
bank is on-screen and within range.

The OSD, scanline sheet, timecode, power state and static are part of the screen
surface, not the HUD. Stable grid power produces a cool, clean image. Emergency
battery power shifts the spill and readouts warm, increases static, and leaves the
feed visibly degraded. Feed cameras never show the first-person weapon, the player
camera rig or the monitor bank itself.

Atmospheric particles are split into two layers in `src/render/Atmosphere.ts`:
small dust/ash motes for depth and larger slow ground-haze cards for volume. Both are
camera-local, preset-scaled and drawn in world space with depth testing. Rain,
smoke and embers remain handled by the surrounding weather and effects systems.

### Orbit Systems · 1966

Preserve the cream, ivory, tangerine and coffee identity. Treat it as a bright
corporate interior invaded by the same analog horror language: fluorescent banks,
CRT glow, emergency red at power interruptions, smoke and dust in still air.

## Materials

Four primary families:

1. **Concrete:** rough, matte, mottled, board seams, tie holes and damp lower edges.
2. **Painted metal:** chipped enamel over dark steel, exposed edges, stencilled labels.
3. **Bare metal:** mid-to-high roughness, pitting, brushed transitions and localized rust.
4. **Fabric and paper:** broad value changes, frayed edges, no high-frequency noise.

Rules:

- Low-resolution albedo is intentional; use a restrained normal/roughness response.
- Keep texture tiling at a consistent world scale, normally 2.6 m per repeat.
- Concentrate grime at corners, floor lines, handles, drips and seams.
- Use bevels and contact occlusion to make low-poly edges catch light.
- Never rely on uniform procedural noise as a substitute for composition.

## Composition

- Every combat space needs a dark foreground, a lit middle ground and a receding
  dark or fog-softened background.
- Place only one or two dominant light sources in view.
- Use doorways, corridor ribs and ceiling slabs to frame enemies.
- Interactables may be bright, but should be visually connected to a fixture.
- Preserve negative space. Do not fill every wall with props or emissive trim.

## Analog image treatment

- Internal world resolution remains fixed by graphics preset and intentional.
- Nearest filtering, five-bit color, stippling/dithering and mild lens distortion are retained.
- Grain consists of luminance and restrained chroma variation at display rate capped near 18 Hz.
- Scanlines and chroma separation stay subtle and edge-weighted.
- HUD, captions, reticles and menus remain full-resolution.
- Reduced motion freezes temporal noise; reduced flashes suppresses flicker.
- High contrast HUD and large reticle remain fully functional over every lighting state.

## Capture and review

Run:

```bash
npm run art:review
```

The review harness boots the game with a fixed seed, captures the standard views in
`artifacts/art-review/`, and prints the output path. `npm run art:review -- baseline`
writes a separate set for comparison.

Target views, in capture order:

1. Title screen.
2. Courtyard, facing the barracks, standard power.
3. Courtyard, emergency power with the HUD.
4. Courtyard, emergency power without the HUD.
5. Combat silhouette check with three infected.
6. Armory, emergency red.
7. Bunker approach, emergency red.
8. Lab interior, standard lighting.
9. Armory hall, structural bay and crane.
10. Lab hall, airlock ribs and service spine.
11. Bunker hall, blast-door machinery and coffers.
12. Barracks hall, interior portal surround.
13. Outpost security bank, clean grid power and live camera feed.
14. Outpost security bank, emergency battery power.
15. Orbit Systems reception, standard fluorescent.
16. Orbit Records security bank, clean fluorescent power.
17. Orbit promenade, emergency circuit and suite transoms.
18. Saint Mercy admissions, switchboard and trolley lane.
19. Ward C, bed rails and screens.
20. Surgical isolation, covered gurneys.
21. Air ambulance deck, inner extraction circle and beacon lights.

The standard and emergency courtyard views are the first comparison pair for
lighting-state legibility. The hero-sector views isolate the generated structural
kit, and the security-bank views verify the live feed, OSD, static and power-state
response against the live post stack.

Review at 1280×720 and at the highest supported display resolution. Check low,
medium, high and ultra presets. Record draw calls, internal resolution and P95 frame
time with F3.

An art change is not accepted if:

- the reticle, enemies, exits or interactables become harder to read;
- the HUD or menus inherit world grain/scanlines;
- reduced motion or reduced flashes fail to suppress the corresponding motion;
- a quality preset gains an unguarded render target, shadow map or particle load.

## Current production phases

- **P0 — visual target:** this document plus the repeatable review harness.
- **P1 — image and light:** tone mapping, depth-aware atmosphere, analog grade,
  motivated emergency lighting and material response.
- **P2 — form and signal:** data-driven brutalist kit, structural thresholds,
  hero-sector architecture, analogue monitor banks and layered atmosphere.
- **P3 — spread:** apply the kit and lighting grammar across every sector and Orbit.
- **P4 — polish:** denser set dressing, characters, weapons, HUD integration,
  accessibility and performance.
