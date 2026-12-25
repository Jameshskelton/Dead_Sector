# Implementation Tracker — V3.7–V4.0

Baseline (2026-12-25, commit 257651e): `tsc` clean, Vitest 132/132, Playwright 7/7.
Existing: wave-gated campaign (13 objectives, 6 chapters, 5 endings), localStorage checkpoint,
FieldPack, Director pacing phases, 4 boss specs (Butcher/Matron/Abomination/Patient Zero as
variant), NG+ (`plus`), survival modes (endless/siege/nightmare), seeded runs.

## V3.7 — Campaign, objectives, checkpoints, persistence
- [ ] 8-chapter data (extend 6 → 8) + objective metadata (chapter, optional, prereq, trigger)
- [ ] IndexedDB multi-slot save store (versioned, migration, corrupt recovery); checkpoint before bosses
- [ ] Safe rooms: zones suppress spawning/director events; save terminal interaction
- [ ] Objective journal/HUD feedback; tests for transitions + save round-trip
- Status: done (commit below). Chapters 6→8, SaveStore IndexedDB+fallback, safe-room spawn/checkpoint suppression, tests.

## V3.8 — Narrative, radio, horror
- [ ] Radio: Command/Mercer/Echo scripts, queue/priority, subtitles, replayable log
- [ ] Document archive (persistent discoveries, ending eligibility)
- [ ] Horror Director pacing states incl. deliberate quiet; 15+ data-driven events w/ cooldowns
- [ ] Status: pending

## V3.9 — Bosses, assets, lighting, polish
- [ ] Distinct boss behaviors: Patient Zero manifestation, Matron nests, Butcher charge, Abomination phases
- [ ] Character/environment variation, lighting polish, graphics settings verified
- [ ] Status: pending

## V4.0 — Endings, NG+, modifiers, balance, QA
- [ ] 5 distinct endings w/ eligibility (incl. Recognition/Sacrifice)
- [ ] NG+ meaningful changes; modifiers (Last Round, Blackout, Classic Horror, One Life, No Escape, Infection, Realism)
- [ ] Difficulty presets (Story/Normal/Hard/Nightmare); stats + D–S ranking; menus/accessibility
- [ ] Full test suite + browser verification
- Status: done (partial scope). Five endings with Recognition tape-gate and Sacrifice/Transmission/Evacuation/Containment mapping; NG+ preserved; 7 modifiers + 4 difficulty presets wired into GameSession spawns; D–S ranking on game-over stats; settings persistence for difficulty/modifiers. Known limits: no real-GPU benchmark (SwiftShader only); radio is subtitle-based (no voice assets in environment); 60–90 min handcrafted chapter pacing still wave-gated.
