# No Trace: Second Blood (`NT2`) — Three.js Production Spec & Roadmap

> **Series Naming (Locked):**
> - **`NT1`** — *No Trace* (`v3.0.0` Three.js, frozen baseline & soul reference)
> - **`NT2` / `NTSB`** — *No Trace: Second Blood* (**this repo, Three.js** — direct sequel inheriting 100% of NT1's soul)
> - **`NT3` / `NT 3D`** — Godot 4.8 **full 3D over-the-shoulder stealth spin-off** (`no-trace-2/docs/REMASTER-SPEC-3D-SPINOFF.md`)

> **Story Source of Truth:** `/Users/rath/Documents/GitHub/no-trace-2/docs/story-bible-v5.md`  
> **Mechanics Source of Truth:** `docs/mechanics-bible.md`  
> **Visual Soul Source of Truth:** `NT1` (`src/scene/postProcessing.ts`, `cameraRig.ts`, `materials.ts`) + `/Users/rath/Documents/GitHub/no-trace-2/docs/VISUAL-BIBLE.md`

---

## 1. Core Thesis: Build On Top of NT1's Soul, Zero Parity Tax

Because **`NT2` runs on the exact same Three.js engine as `NT1`**, every winning ingredient is already shipped on Day 1:
- **Cozy Retro Neo-Noir Soul:** `2.6×` retro pixel pass (`colorSteps: 28`, `retroDither: 0.50`), slightly thicker dark ink outlines, warm sodium-amber bloom (`threshold: 0.92`, `strength: 0.40`), velvety Prussian-indigo shadows + shadowless Prussian-blue rim light, slanted rain streaks + **expanding outdoor ground rain-splash rings**, calm `512px` ambientCG PBR packs + world-space wet puddle mask.
- **Proven Core Feel:** Smooth body dragging, blood drag trails, hiding spots, ammo looting, Focus mode, cover-aware laser, `9MM`/`.45`, interrogations, Smoke/Lures/EMP/Drone/Sniper, `DMS` officers, sample-first audio + reactive music stems, Dossier, `Vitest` suite.
- **NB3 / Concept Art Rule:** Use `m01-pier14/` and concept art **strictly for floorplan & landmark ideas**—never abandon NT1's cozy rendering identity.

---

## 2. UI & Dialogue Upgrade (*Hitman: World of Assassination* Swiss Editorial)

In Three.js, HTML/CSS sits natively crisp (`1080p+`) over the `2.6×` retro 3D canvas—making editorial UI effortless:
- **Typography:** Thick, bold sans-serif (*Inter* / *Space Grotesk* / *Helvetica Neue* style), clean weights, generous spacing. Zero tiny monospace "code-colored" UI.
- **Palette:** Crisp off-white (`#F2F4F7`) on translucent dark charcoal (`#0B0E12`), with restrained semantic accents (warm amber = active objective/interact, muted crimson = danger/compromise).
- **Cinema Subtitle Bar (Bottom-Center):** Replaces small top corner text boxes. Displays **speaker name + faction/role tag + crisp readable line + subtle radio pulse** (plus optional world-space bubbles for overheard guard chatter).
- **Minimal Tactical HUD:** Live `No Trace` Integrity Pip (white/amber/cracked red), clean weapon/ammo card, subtle `▲`/`▼` floor ticks, and **`Tab` Live CAD Blueprint Overlay** (replaces persistent corner mini-map).

---

## 3. Core Systems Additions Over NT1

1. **`is_accident` Kills + Anti-Cheese Puddle Cap:** 1st body in electrocuted/hazard puddle preserves `No Trace`; 2nd+ or witnessed discharge = foul play.
2. **Civilian Covenant (`is_civilian`):** Lethal kills on Port Authority civilians (`M01`) immediately void `No Trace` even if hidden (forces bypass or silent choke).
3. **Disguises + Enforcers (`●`) + `0.5s` Grace Buffer:** Zone-scoped uniforms; subtle foot ring (teal = safe, amber = trespassing, crimson = compromised).
4. **Swappable `CharacterProfile` (Ghost ↔ Maya):** Persistent world state across mid-mission switches (tripwires/doors/blackouts placed by Character A persist for Character B).
5. **Maya's Non-Lethal Saboteur Kit:** No guns, no CQC grapples. Staged unlock: `M02` toggleable flashlight + lures + switches + 240V stun puddle → `M03` blue-collar disguises + Shock Tripwires + **`ARC-240`** (infinite low-charge pulses + `2–3` capacitor cells) → `M05` low-light NVG optic + 13.8kV lethal breaker.
6. **`Tap E` Blade vs. `Hold E` Silent Choke:** Zero extra keybinds; fast blood/ruined disguise vs. clean quiet takedown/preserved disguise.
7. **Cross-Floor Raycast + `Focus Flick` (`HEAD`/`KNEES`):** Vertical floor-priority aiming with scroll-wheel overlap cycle + helmet break vs. cripple/herd.
8. **Map Quality (§2 4-Rule Density Pass):** No open rectangles `> 6 × 6m`, clustered workspaces, zero-collision floor decals, wall/ceiling conduits, **Rule of Three Routes**, and **Dynamic Extraction** (no `clearAllGuards` gates).
9. **Multi-Story Ortho Rule:** For `3–4` story buildings (`M02`, `M06`), split into discrete **floor-snap / elevator-linked zones** so the angled ortho camera stays crystal clear.

---

## 4. Six-Mission Campaign Plan (`story-bible-v5.md`)

| Mission | Compound | Lead(s) | Headline Mechanics & Beat |
| :--- | :--- | :--- | :--- |
| **M01 — Cold Return** | Pier 14 Rail & Shipping Depot | Ghost | 5 Port Security (`is_civilian` Covenant) + 5 Meridian + 3 CCTV. Kill-Container #04 + Gantry Crane + 2F Dispatch dead-drop. **No EMP** (primes Maya's `ARC-240`). |
| **M02 — Crossfire** | Mercer Row Apartments | Ghost → Maya | Basement riser + magnetic fire-doors lock Ghost; switch to Maya (darkness + flashlight toggle + lures + 240V wet-floor KO). |
| **M03 — Ground Truth** | Alderwood Cold-Storage & Transit | Maya *(solo)* | Full saboteur kit: blue-collar disguises, Shock Tripwires, wash-bay 240V puddles, **`ARC-240`** debut. Steals courier NVMe + manifest. |
| **M04 — High Glass** | Meridian Harbor Annex | Ghost *(Maya comms)* | Glass sightlines, executive disguises, Ghost's `ARC-240` debut, BOLO loop. Uncovers `[VANCE, A.]` betrayal + Ghost's own complicity. |
| **M05 — Dead Man's Hand** | Sector 9 Transformer Substation | Maya → Ghost → 5s Maya | Maya preps NVG + tripwires + flooded pit; Ghost faces armored **Dane Keller (`TR-01`)** boss (90s timer, visor deflect, herd via `KNEES`/lures/tripwires); 5s hard-cut to Maya holding `E` on the 13.8kV lethal breaker. |
| **M06 — The Summit** | The Alder Grand Hotel | Maya → Ghost → Choice | Sub-Level + Ballroom + Penthouse (elevator-linked zones). Dual-faction disguises (OIS vs. Meridian). Playable ending choice at Fiber Terminal: **`PURGE & VANISH`** (silent zero-alarm exfil) vs. **`TRANSMIT THE FILES`** (global red-alert escape run). |

---

## 5. Lean Production Roadmap

- **Milestone 1 — Foundation & UI + M01 Pier 14 Vertical Slice**
  - Fork/branch cleanly from `NT1 v3.0.0`, preserving all post-FX/audio/core feel intact.
  - Ship **Swiss editorial HTML/CSS HUD + bottom-center cinema subtitle bar**.
  - Build **M01 Pier 14** obeying the 4-Rule Density Pass (`KILL-CONTAINER #04`, Gantry Crane, Customs cutaway, 2F Dispatch, bogie railcars, `512px` decals/stencils).
  - Add `is_accident`, `is_civilian`, Disguises/Enforcers, Room Light Switches, `Tap/Hold E` takedowns, and `Focus Flick` (`HEAD`/`KNEES`).
- **Milestone 2 — Dual Protagonists & `ARC-240` (`M02` + `M03`)**
  - Implement `CharacterProfile` + persistent world state across switches + named climax checkpoints.
  - Ship `M02 Mercer Row` and `M03 Alderwood` (`ARC-240`, Shock Tripwires, 240V stun puddles, toggleable flashlight).
- **Milestone 3 — Betrayal & Boss Setpiece (`M04` + `M05`)**
  - Ship `M04 Harbor Annex` and `M05 Sector 9` (NVG optic, armored Keller boss + visor deflect + 90s timer + 5s Maya 13.8kV hard-cut).
- **Milestone 4 — Finale & Polish (`M06`)**
  - Ship `M06 Alder Grand` (dual-faction disguises, Voss & Harrow, playable Option A / Option B ending extractions).
  - Full `Vitest` regression suite, `Tab` CAD blueprint polish, balance pass, campaign dossier integration.

---

## 6. Guardrails

- **Protect NT1's look.** Never replace the `2.6×` retro pass, warm sodium bloom, Prussian rim light, or outdoor expanding rain-splash rings with sterile crisp realism.
- **No multi-agent quota blowups.** Build one mission / system slice at a time with `Vitest` + quick live browser playtesting after every slice.
- **Keep `NT2` and `NT3` cleanly separated.** `no-trace` = *NT2: Second Blood* (Three.js); `no-trace-2` = *NT3: Full 3D Spin-Off* (Godot 4.8).
