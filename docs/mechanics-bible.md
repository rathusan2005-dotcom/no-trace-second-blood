# No Trace — Mechanics & Features Bible (NT1 + NT2)

> **Scope:** Single master reference for every gameplay mechanic, system, map rule, and QoL feature across **No Trace 1 (`v3.0.0`, Three.js)** and **No Trace 2 (Godot 4 Remaster)**.  
> **Story Rule:** Mechanics tied to narrative beats are described strictly as **gameplay systems** with a brief mission/beat tag—no plot details or spoilers.

### Status Tag Legend
- **`[NT1]`** — Shipped in *No Trace 1* (`v3.0.0` Three.js).
- **`[NT2 · T1]`** — *No Trace 2* Tier 1 (Vertical Slice / Core).
- **`[NT2 · T2]`** — *No Trace 2* Tier 2 (Alpha Expansion, post-writer's-room synthesis).
- **`[NT2 · T3]`** — *No Trace 2* Tier 3 (Post-1.0 / Deferred).
- **`[NT2 · QoL]`** — High-ROI quality-of-life & readability rule lock-ins.
- **`[NT2 · Story]`** — System introduced for a specific story beat/mission (see mission tag).
- **`[CUT]`** — Evaluated in the writer's room and deliberately cut or replaced.

---

## 1. Core Design Pillars & `No Trace` Rating Rules

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **`No Trace` Purity Rule** | `[NT1]` `[NT2 · T1]` | Highest Infiltration rating. Requires: never spotted, no alarms triggered, and zero discovered **Evidence**. |
| **Evidence Persistence** | `[NT1]` `[NT2 · T1]` | Unhidden combat bodies, blood pools/trails, and shot security cameras persist indefinitely in the Compound and break `No Trace` if discovered by a guard or camera. |
| **3-Tier Base Ratings** | `[NT1]` | **`No Trace`** (zero detection, zero discovered Evidence) · **`Unseen`** (never directly spotted, but Evidence/disturbance discovered) · **`Compromised`** (directly spotted / active search or combat). *(Optional 4-tier Hard Mode split — separating zero-blood `No Trace` from `Ghost` and adding `No Witnesses / Erased` — remains `[NT2 · T3]` backlog.)* |
| **Accident Kills (`is_accident = true`)** | `[NT2 · T1]` | Engineered fatalities or non-lethal electrical incapacitations that read as industrial mishaps. Guards still investigate the body, **but** they never trigger global alarms or break `No Trace`. |
| **Anti-Cheese Puddle Cap** | `[NT2 · QoL]` | **1st body** in an electrocuted/hazard puddle = Accident (`No Trace` intact). **2nd+ body in the same puddle** OR a guard witnessing the discharge live = Foul Play (breaks `No Trace`). Alternatively, the puddle's breaker auto-trips after 1 discharge and requires manual reset. |
| **Civilian Covenant Flag (`is_civilian`)** | `[NT2 · Story]` | Certain uniformed NPCs are marked `is_civilian = true` (related to **M01**). Lethal kills on them immediately void `No Trace` **even if the body is hidden**. Players must bypass or use non-lethal takedowns. |
| **Fragile Player Economy** | `[NT1]` `[NT2 · T1]` | 2–3 guard shots take the player down (`1 HP` limp state supported in `[NT1]` M03 Cold Block). Stealth is always the star. |
| **Hiding Spots** | `[NT1]` `[NT2 · T1]` | Concealed containers/alcoves (dumpsters, steel lockers, wooden wardrobes, confessionals, dark recesses, trunks). Bodies placed inside are **permanently invisible** to guards and cameras. Hinged doors/lids swing open visually on hide. |
| **Body Dragging** | `[NT1]` `[NT2 · T1]` | Drag neutralized bodies at `80%` speed (supports crouch-drag posture & stride bob). Bodies from heavy `.45` kills or messy shots leave directional **crimson blood trails** while dragged (`.45` trails implemented in `[NT1]` M03+). |

---

## 2. Camera, Cutaway & Visual Presentation

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Fixed Angled Orthographic Camera** | `[NT1]` `[NT2 · T1]` | Isometric-style 3D camera (`~45°` yaw, `~44°` pitch, zero perspective foreshortening) with smooth player follow, subtle ambient sway, and decaying trauma-based shake. |
| **Per-Building Auto-Cutaway** | `[NT1]` `[NT2 · T1]` | Only the entered building peels open its roof/upper floor (plus earlier doorway peek and 3D camera-ray occlusion fade). Neighboring buildings keep crisp noir ink-capped rooftops. |
| **Non-Cutaway Elevated Layer + Walk-Under Fade** | `[NT1]` `[NT2 · T1]` | Exterior bridges, catwalks, and fire-escape stairs live on `cutawayLayer: 'always'` so entering an adjacent building never hides them. Walking directly beneath an overhead span triggers a **local translucent fade** only on that span. |
| **Visual Style Toggle (`RETRO` vs. `CLEAN INK`)** | `[NT1]` | `V` toggles `RenderPixelatedPass` (`2.6×` Chunky Retro 3D + Bayer 4×4 dithering) vs. `1.0×` Clean Ink. In **NT2**, crisp stylized neo-noir 3D (Mission 4 Diorama bar) is the default with no forced pixelation. |
| **Dark Interior Blackout Mask** | `[NT1]` | Supports `darkInterior: true` buildings (e.g., candle-lit Chapel) where a per-building blackout mask blocks global ambient fill and punches bright islands only around local `candle` radii. |
| **Rain, Snow & Puddle Reflections** | `[NT1]` `[NT2 · T1]` | Slanted rain streaks, ripple rings, roughness-masked puddle reflections, blowing snow & cold breath puffs (`[NT1]` M03), and volumetric `SpotLight3D` cones. |
| **Split Warm-vs-Cool Noir Lighting** | `[NT1]` `[NT2 · T1]` | Warm sodium-amber exterior pools vs. cool Prussian-slate/cyan shadows, accented by crimson security hubs and stenciled floor/wall decals (`OIS-04`, `BERTH 04`, `SECURE`). |
| **Ambient World Motion & Destruction VFX** | `[NT1]` `[NT2 · T1]` | Flickering lamps, spinning rooftop HVAC fans, dancing candle flames, headlight beams, vibrating generators, bouncing brass casings, wall/camera sparks, crooked smoking broken cameras, and non-Evidence visual blood splatters (washed away by rain outdoors). |
| **Low-Light NVG Optic & Toggleable Flashlight** | `[NT1]` / `[NT2 · Story]` | `[NT1]` has a toggleable tactical flashlight (`F`). `[NT2]` formalizes **toggleable flashlight** (turn off in pitch-black corridors to avoid detection — related to **M02**) and a **low-light NVG optic** (shader/light-boost toggle — related to **M05**). |
| **Kill Impact Frames & Hit-Stop** | `[NT1]` `[NT2 · T1]` | Tiered brief B&W + crimson *Sin City* kill frames with hit-stop (`50ms` silent takedown, `80ms` `9MM`, `100ms` `.45`, `360ms` eye-safe cooldown), zoom punch, and sub-thump audio confirm. |

---

## 3. Movement, Stealth & Character Profiles

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Core Locomotion** | `[NT1]` `[NT2 · T1]` | `WASD` / Arrow movement (`6.1 m/s` base), `C` crouch toggle (low profile behind cover, silent footsteps), `Shift` stamina sprint (loud radius). |
| **Concentration / Focus Mode** | `[NT1]` `[NT2 · T1]` | Hold `Space` (`focus` action). Slows time, zooms camera out (`11.2 → 13.4` in NT1), steadies ambient sway, reveals ammo boxes/interactables, and enables Focus Flick aiming. Limited meter (`5.5s` calm, `1.85×` drain in combat, lockout until `22%` regen). |
| **Cover Snap & Lean** | `[NT2 · T1]` | Player snaps cleanly into low/corner cover poses calibrated against the real Mixamo skeleton height. Low cover (`~1.0–1.2m`) conceals crouched player and blocks crouched gunfire. |
| **Swappable `CharacterProfile` (Dual Protagonists)** | `[NT2 · Story]` | `PlayerController` consumes a data-driven `CharacterProfile` resource (`can_cqc`, `can_use_guns`, `inventory`, `visual_rig`). Supports mid-mission protagonist switches (**M02**, **M05**, **M06**) and **persistent world state** (traps/doors/blackouts placed by Character A persist when switching to Character B). Both male and female Mixamo rigs must pass `SkeletonProfileHumanoid` retargeting in Tier 1. |
| **Footprints & Weather Wash-Off** | `[NT1]` / `[NT2 · T2]` | **`[NT1]` Snow Footprints (M03):** 3-tier guard-detectable prints (crouch = none · walk = `14s` fade · sprint = permanent). **`[NT2 · T2]` Wet/Blood Bootprints:** Stepping in blood or entering from rain leaves **4–5 fading steps max** (`10–12s`), accompanied by a soiled-boot indicator at the player's feet. Outdoor rain washes prints/blood away. |
| **Dynamic Acoustic Masking** | `[NT1]` `[NT2 · T2]` | Running **diesel generators** mask standing footsteps and halve sprint hearing radius (`5.5m` in NT1). Active **Firing Range** zones mask nearby loud shots/explosions (`[NT1]` M03). **Telegraphed Dynamic Rain Squalls** (`[NT2 · T2]` — 6s thunder/wind telegraph → 25s downpour) mask footsteps & suppressed `9MM` shots, slightly shrink guard vision, and expand outdoor puddles. |

---

## 4. Aiming, Combat & Takedowns

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Cover-Aware Aim Laser & Cross-Floor Raycast** | `[NT1]` `[NT2 · T1]` | Live cover-aware aim laser (`[NT1]`). Upgraded in `[NT2 · T1]` to **3D cross-floor raycast aiming** with a vertical drop-line + corner bracket so you can cleanly hit targets across visible 1F/2F floors. |
| **Cross-Floor Target Hysteresis & Floor Cycle** | `[NT2 · QoL]` | Under stacked ortho floors, `AimSolver` applies target-priority hysteresis (`Enemy` / `Camera` / `AccidentHazard` / `Drum` over floor plane) plus a **manual cycle input** (e.g., scroll wheel) for overlapping Z-stacked targets. |
| **Focus Flick (`HEAD` / `KNEES`)** | `[NT2 · T1]` | While holding `focus` locked onto an enemy, flicking the mouse **Up** snaps to **`HEAD`** (helmet break / instant lethal) and **Down** snaps to **`KNEES`** (cripple / limp / localized 1-guard *"help me"* pull — no global alarm if contained within `4s`, leaves blood Evidence). Includes **flick threshold + lock-in deadzone + audio click + reticle swap** to prevent high-DPI drift. |
| **Dual-Caliber Gunplay (`9MM` / `.45`)** | `[NT1]` `[NT2 · T1]` | **Silenced `9MM`:** low noise, scarce ammo refilled only via Focus-visible ammo boxes (`6–8` rds starting in NT1). **Loud `.45` Pistol:** `16m` alert radius, 1-shot lethal even on armored/alert guards, heavy gold tracer/kick, walk-over drops (`0.35s` grace). Supports `startsUnarmed` + `[E]` Suppressor pickup. |
| **Split Takedown Styles (`Choke` vs. `Blade`)** | `[NT2 · T2]` | Consolidated on **`E`** (zero extra keybind): **`Tap E` = Instant Blade** (`~0.4s`, fast, spawns persistent blood pool Evidence, **ruins the victim's Disguise**). **`Hold E` = Silent Choke** (`~2.5s`, cancellable on release/move, zero blood, preserves Disguise cleanly). Distinct color-coded prompts (red blade vs. white hands). |
| **Unpaused Real-Time Interrogation** | `[NT1]` | `[E] Interrogate` on designated high-value officers (e.g., Site Commander / Chief of Security) forces a kneeling surrender without pausing the world; guards can still interrupt you. Yields keycards, codes, or objectives. |
| **Quiet Mercy Interact** | `[NT1]` | Context `[E] Mercy` action for special downed/dying NPCs (no flash, no alarm, no Evidence — related to **M03** Cold Block). |
| **Muzzle Flash, Recoil & Sparks** | `[NT1]` `[NT2 · T1]` | Transient muzzle lights, player/guard recoil animations, brass casing glints, and material-aware impact sparks. |

---

## 5. Weapons, Gadgets & Throwables

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Suppressed Sniper (`[6]`)** | `[NT1]` | 3-round, same-floor rifle with `+5.5m` aim look-ahead (unlocked in M03 Weapons Lab). |
| **Recon Drone (`[5]`)** | `[NT1]` | Tethered (`36m`) scouting drone with building cutaway peek to tag layouts, guards, and cameras remotely. |
| **EMP / Loop Dart (`[2]` / `X`)** | `[NT1]` | Single unreplenishable charge per Compound to permanently loop one camera with zero broken-camera `Evidence`. |
| **`ARC-240` Dual-Mode Tool** | `[NT2 · Story]` | Replaces NT1's single-use EMP across **M03–M06**. **Infinite low-charge pulses** (charge wet puddles from range, short lights for `~10s`) + **strictly limited capacitor cells (`2–3` per run)** to permanently fry lights/CCTV/electronic locks or deliver an emergency direct non-lethal stun. Uses a crisp 2-tier HUD (`∞` pulse + cell pips). |
| **Smoke Canister (`[3]` / `Z`)** | `[NT1]` | Emergency line-of-sight break cloud for crossing open yards/bridges or concealing body drags. |
| **Pocket Lures (`Q`) & Scavenged Throwables** | `[NT1]` / `[NT2 · T2]` | `[NT1]` infinite aimed throw Lures (hold `Q` → release). `[NT2 · T2]` caps **pocket lures** and populates compounds with single-use **scavenged throwables**, collapsed into the **same single `Q` slot** with **2 functional classes** + deterministic 3D landing arc (no wild rigidbody bounce): **Distraction** (mug/bottle — loud shatter noise ring, optional glass step hazard) and **Impact KO** (wrench/brick — non-lethal KO on direct hit, breaks glass/lights). |
| **Trap Gadget #1 — Shock Tripwire** | `[NT2 · T1]` | Doorframe-mounted silent KO trap to lock down blind spots, guard corridors, and cover real-time interrogations. Shares consolidated **`G`** Gadget slot. |
| **Trap Gadget #2 — Remote Acoustic Decoy** | `[NT2 · T2]` | Placeable, remotely triggered lure (burner phone / clacker) to pull guards directly onto puddles or under suspended loads. *(Alternative anti-tech option: Proximity EMP / Comms Jammer Puck.)* |
| **Trap Gadget #3** | `[NT2 · T3]` | Deferred to post-1.0 to avoid hotbar and AI edge-case bloat. |
| **Door Wedges** | `[NT2 · T2]` | Jam interior doors shut from your side to block flanks or buy time while hiding bodies / hacking terminals. **Mandatory AI guardrail:** Must never softlock pathing—patrolling guards rattle the door for `2–3s` (*"Door's jammed..."*) and re-route via another door (or kick it open if `Alert`). |
| **Wire Cutters & Lighter (Utility Breaching)** | `[NT1]` | World-pickup tools for cutting chain-link fences or igniting propane tanks for multi-route breaches (M03). |
| **First-Aid Kit** | `[NT1]` | World pickup restoring player HP after combat or low-HP starts. |
| **Pre-Mission Planning Board** | `[NT2 · T2]` | Auto-baked orthographic CAD blueprint of the Godot scene (never hand-drawn SVGs). Shown on mission start or Pause → *Replan*—**never** blocks `R` instant-restart. Capped to **3 lean choices**: Entry Point, 1 Dead-Drop Stash (enter clean past frisks), and 1–2 Loadout/Mod slots. Shows static architecture only (no live omniscient guard positions). |
| **Multi-Slot Weapon Attachment Matrix** | `[NT2 · T3]` | Deferred to post-1.0. |

---

## 6. Environmental Sabotage, Hazards & Disguises

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Room Light Switch (`RoomLightSwitch.tscn`)** | `[NT2 · T1]` | Per-room blackout switch. Kills linked room lights, enables guard **flashlight sweeping (`±45°`)**, and dispatches a nearby guard to `Investigating`. |
| **Breaker Box Sabotage (`BreakerBox.tscn`)** | `[NT1]` `[NT2 · T1]` | `[E] CUT POWER` flips lever, kills linked wing lights (and optionally non-battery CCTV in `[NT2]`), trims guard sight range (`22%` in NT1 darkened pools), and dispatches the nearest guard. |
| **Explosive Fuel Drums / Propane Tanks** | `[NT1]` `[NT2 · T1]` | Shootable or ignitable industrial hazards creating loud chain-reaction distractions/kills (can be masked by nearby Firing Range zones). |
| **Electrocuted Puddle (240V Stun vs. 13.8kV Lethal)** | `[NT2 · T1]` `[NT2 · Story]` | Floor-level electrical `AccidentHazard`. **Split VFX & lethality:** **240V Stun Puddle** (blue crackle, twitching unconscious collapse, non-lethal `KO` pip — **M02–M04**) vs. **13.8kV Lethal Arc** (high-contrast **x-ray skeleton flash**, blackened smoking collapse — **M05**). |
| **Suspended Load / Crane Rigging** | `[NT2 · T2]` | Vertical-drop `AccidentHazard`: shoot a marked winch cable or release a latch to drop a steel pallet/I-beam onto a guard below. Showcases cross-floor aiming. |
| **Pressurized Steam / Gas Valve** | `[NT2 · T2]` | Corridor-level `AccidentHazard`: turn a valve or shoot a pressure gauge to flood a tight corridor with scalding steam (KO/lethal + temporary sightline blocker). |
| **Disguises (`DisguisePickup.tscn`)** | `[NT2 · T1]` | Zone-scoped uniforms taken from eligible downed NPCs (cleanly preserved via `Silent Choke`, ruined via `Instant Blade`). Safe past normal guards while holstered, standing/walking, not dragging a body, and inside permitted zones. |
| **Disguise Grace Buffer & Foot-Ring** | `[NT2 · QoL]` | **0.5s grace hysteresis** on accidental crouch (`C`) or clipping a restricted doorway edge so a misclick never insta-blows a run. Paired with a subtle ring at the player's feet (**Teal** = Safe, **Amber** = Trespassing, **Crimson** = Compromised). |
| **Dual-Faction Disguise Matrix** | `[NT2 · Story]` | Uses standard Disguise + Enforcer tags (no bespoke inter-faction AI): Faction A uniforms pass Faction A zones, Faction B uniforms pass Faction B zones, and each faction's Enforcers spot rival uniforms near thresholds (related to **M06**). |

---

## 7. Enemy AI, Archetypes & Security Systems

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Core Escalation State Machine** | `[NT1]` `[NT2 · T1]` | `Patrol` → `Suspicious` → `Investigating` → `Alert`. Driven by height-aware raycast vision cones, noise radii, footsteps/bumps, and discovered Evidence. |
| **Per-Floor A* & Cross-Floor Ramp Traversal** | `[NT1]` `[NT2 · T1]` | Per-floor navigation (`navGrid` in NT1; baked `NavigationRegion3D` in NT2) with clean ramp/stair chasing across floors and bridges. |
| **`CoverPoint` Peek/Burst Loop + Fallback** | `[NT2 · T1]` | On `Alert`, guards query `CoverPoint.tscn` markers and run a **Peek → Telegraph → Burst → Duck** loop. **Fallback rule:** If no marker is nearby (stairwells/hallways), crouch-in-place or step behind the nearest navmesh corner rather than sprinting across the map. |
| **Active Flashlight Sweeping (`±45°`)** | `[NT2 · T1]` | Guards activate directional flashlights and sweep `±45°` when room lights are cut or inside pitch-black interiors. |
| **Randomized Patrols & Keyholder Pools** | `[NT1]` | `patrolVariants` and randomized `keyholderCandidate` assignment across runs (keeping cameras and security operators consistent). |
| **Enforcers (`●` White Dot)** | `[NT2 · T1]` | High-alert designated NPCs who see through matching **Disguises** and build suspicion at close range even when the player behaves normally. |
| **Radio / DMS Officer** | `[NT1]` | Periodic radio check-in (`18s` spoofable `[E]` countdown in `[NT1]` M04). Neutralizing without spoofing dispatches another guard to investigate. |
| **Missing-Partner Radio Callouts** | `[NT2 · T2]` | `45–60s` after a guard is neutralized, their paired partner radios in (`"Copy?"` diegetic icon + 3s beat) and checks their last post. **Hard rule:** Triggers **local `Investigating` (yellow)** only—never a global alarm or `No Trace` break unless actual Evidence is found. |
| **Armored Breacher** | `[NT2 · T2]` | Chunky silhouette; immune to `9MM` torso shots (loud metallic ricochet sparks). Heavy audible footsteps. Forces `.45`, `Focus HEAD`, `KNEES` stagger, rear takedown, or `Accident Kill`. |
| **Overwatch Spotter (Reworked Sniper)** | `[NT2 · T2]` | Positioned on upper catwalks/rooftops (never blind off-screen insta-kills). Projects a crisp **volumetric sweeping laser sightline** for `1.2–2.0s` before firing, with an edge-of-screen origin tick. |
| **Standard & Hardened CCTV Cameras** | `[NT1]` `[NT2 · T1]` | Blue → amber → red sweeping/tracking cones. Shooting cuts feed immediately and dispatches a Security Room guard (**Evidence**). **`hardened`** cameras (`[NT1]` M04–M05) trigger tamper alarms if shot directly. |
| **Active Sweeping Searchlights** | `[NT1]` | Wide rotating white LED yard beams (`[NT1]` M03–M04) disableable via linked terminals/breakers. |
| **Security Terminal & CCTV Hijack** | `[NT1]` / `[NT2 · T2]` | Silently disable linked cameras/searchlights/doors without creating Evidence (`[NT1]`). **`[NT2 · T2]` CCTV Hijack** loops a camera feed *without* dispatching a repair guard and reveals **limited guard tags** (max 3 active or `Focus`/blueprint-only patrol trails so floors don't become neon spaghetti). |
| **Armored Boss Archetype (Visor Deflect + Timer)** | `[NT2 · Story]` | Enforcer-class boss with ballistic helmet/visor deflecting `9MM` `HEAD` shots, loud visor-deflect feedback, sweeping torch, 2-shot burst rifle, and a `90s` sabotage timer — defeated via multi-route herding (`KNEES` staggers, Lures + blackouts, or pre-placed `Shock Tripwires`) (related to **M05**). |
| **Dr. Hassan-Style Escort AI** | `[NT1]` | Follow / hold / conceal escort NPC (`Hold E` `0.42s` toggle so `Tap E` stays free — `[NT1]` M04). |
| **K9 Handler / Guard Dog** | `[NT2 · T3]` | Deferred to post-1.0 (full extra rig, nav profile, smell-cone AI). |
| **Fake Radio Spoofing (General)** | `[NT2 · T3]` | Beyond `DMS` countdown cancel; deferred to post-1.0. |

---

## 8. Map Design, Density & Architectural Rules

### The 4-Rule Density Pass *(Mandatory for Every Compound & Room)*
1. **Rule 1 — No Big Rectangles (`≤ 6 × 6 m`):** Break up any open interior room or yard patch larger than `6 × 6 m` using half-walls, cargo/pallet islands, shelving aisles, desks, pillars, or rail lanes so sightlines stay tight (`2.5–5 m` corridors) and purposeful.
2. **Rule 2 — Clustered Workspaces (Prefabs):** Never drop isolated lone props in dead space. Stamp cohesive micro-clusters (`OfficePod`, `GuardDesk`, `CargoPalletCorner`, `MedBayCluster`, forensic bays, drum pallets) that tell a visual story.
3. **Rule 3 — Floor Layering (Zero-Collision):** Dress flat floors with non-blocking visual layers: rubber door mats, black/yellow cable ramps, `KEEP CLEAR` / `BERTH 04` stencils, road lane paint, oil drips, tire scuffs, rugs, paper scatter, scorch marks, and roughness-masked puddles.
4. **Rule 4 — Wall-Hug & Ceiling-Hang Props:** Anchor vertical surfaces with zero-footprint detail: conduit strips, breaker panels, corkboards, fire extinguishers, lockers, barred/boarded windows, roll-up shutter housings, warning signs, mounted CCTV brackets, and hanging pendant lamps.

### Core Layout & Pacing Rules
- **Rule of Three Routes:** Every Primary Objective must be reachable via **at least 3 distinct playstyles** (e.g., *Social Infiltrator* via Disguise/Terminal, *Pure Ghost* via breach/vents/alleys, *Saboteur / Vertical* via Accidents/2F cross-floor angles).
- **Dynamic Extraction (No Artificial Guard-Count Locks):** Completing Primary Objectives shifts patrol patterns or locks a primary exit (forcing an alternate reroute), **rather than** forcing the player to wipe every guard (replacing NT1 M4's `clearAllGuardsToExtract` gate).
- **Two-Layer Material Contrast:** Pair *Old Town / Civilian* materials (weathered brick, peeling plaster, aged stone, worn wood, cobble) with *Takeover / Security* materials (bolted corrugated steel, hazard trim, metal grating, sodium/crimson accents) so **old = cover/world** and **steel/crimson = threats/objectives**.
- **7 Core Building Archetypes (Kit-of-Parts):** `Shuttered Gatehouse/Bodega (1F)` · `Main Warehouse (2F)` · `Cramped Tenement (2F + visual 3F crown)` · `Abandoned Chapel (1F blackout)` · `Workshop Shed (1F sloped roof)` · `Container Bridge/Checkpoint (2-tier overpass)` · `Retrofit Security Hub (1F/2F crimson center)`.
- **Tall Multi-Story Ortho Guardrail:** Fixed angled ortho cameras shine on `1F–2F` dioramas. Any `3–4` story Compound (related to **M02** / **M06**) must **vertically offset stacked floors** or segment them into discrete stairwell **floor-snap zones** so cutaways never become unreadable soup.
- **Greybox-First Workflow:** Verify every Compound untextured via the **Greybox Feel Gate** (all 3 routes playable, zero barren `> 6 × 6 m` rectangles, zero sprint-and-shoot trivialization) *before* applying visual dressing.

---

## 9. Quality of Life (QoL), HUD & Input Consolidation

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Live `No Trace` Integrity Pip** | `[NT2 · QoL]` | Tiny minimalist corner pip: **White** (clean), **Amber** (unhidden Evidence exists — still fixable before extraction), **Red / Cracked** (Evidence discovered / compromised). |
| **Instant `No Trace` Break Micro-Toast** | `[NT2 · QoL]` | The exact frame the Integrity Pip cracks, flash a 1-line diegetic reason (`EVIDENCE: BODY SPOTTED [1F]` or `COVENANT BROKEN: CIVILIAN`) with a brief edge-of-screen directional arrow. |
| **Last-Known-Position (LKP) Noir Silhouette** | `[NT2 · QoL]` | Faint wireframe/chalk outline left where an alerted guard last saw you. Immediately communicates why guards are pushing/flanking a corner. |
| **Floor-Elevation Ticks (`▲` / `▼`)** | `[NT2 · QoL]` | Subtle up/down chevrons attached to tagged guards, sound ripples, and screen-edge pips so `1F` vs. `2F` stays readable without a mini-map. |
| **`Tab` Live CAD Blueprint Overlay** | `[NT2 · QoL]` | Replaces a persistent corner mini-map. Reuses the auto-baked Planning Board blueprint as a translucent toggleable overlay with a `1F / 2F` floor switcher, objectives, hiding spots, and *only* tagged guards / hijacked cameras. |
| **Screen-Edge Directional Threat Pips** | `[NT2 · QoL]` | Subtle directional arcs at the viewport edge *only* for active off-screen threats/cues (alerted guards, radio callout origin, Overwatch laser, dispatched repair guard), carrying `▲`/`▼` ticks. |
| **Conduit / Circuit Trace ("Grid Sight")** | `[NT2 · QoL]` | Aiming the `ARC-240`, hovering a Light Switch/Breaker, or holding `Focus` traces subtle glowing cyan/amber conduit lines along walls/floors showing every linked light, mag-door, and puddle. |
| **Tactical Noise & Arc Radius Preview** | `[NT2 · QoL]` | Holding a Lure (`Q`) or aiming an `ARC-240` pulse projects a crisp floor ring showing exact sound/arc radius and highlights affected guards/puddles/lights. |
| **Input Consolidation Budget** | `[NT2 · QoL]` | Keybinds are deferred to semantic `InputMap` actions, governed by a strict consolidation cap: **`E`** (Universal Context: `Tap` = fast/lethal, `Hold` = clean/quiet) · **`Q`** (Single Throwable: scavenged item else pocket lure) · **`G`** (Single Trap/Gadget slot) · **`Tab`** (Live CAD Blueprint) · **`R`** (Tap = checkpoint / instant restart; Hold `0.6s` = full reset). |
| **3-State HUD Visibility & Settings** | `[NT1]` | Persistent Settings modal (`Esc` Pause): Music & SFX sliders, `DYNAMIC` / `ALWAYS ON` / `ALWAYS OFF` toggles for Vitals, Weapon card, and Objective. |
| **GTA-Style Weapon Card & Pickup Feed** | `[NT1]` | Minimal bottom-right SVG weapon card (with suppressor silhouette & ammo count) + far-right stacked pickup feed + native-resolution world markers overlay. |

---

## 10. Audio & Atmosphere

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Sample-First Hybrid Foley Engine** | `[NT1]` `[NT2 · T1]` | 49 loudness-normalized MP3s (`public/audio/` copied directly to NT2) with non-repeating variations, pitch/gain jitter, and indoor/Focus low-pass filtering. |
| **Surface-Matched Footsteps** | `[NT1]` `[NT2 · T1]` | Distinct boot steps for wet asphalt, concrete, steel-plate metal grating, hushed office carpet (`[NT1]` M05), and snow (`[NT1]` M03). |
| **Reactive Music Stems & Ducking** | `[NT1]` `[NT2 · T1]` | Synced dynamic BGM stems (e.g., `m4_calm` ↔ `m4_tense`, `m5_stealth` / `m5_voss` / `m5_escape`, layered `horror_ambience`, noir jazz extraction track) with automatic ducking during comms/dialogue beats. |
| **Proximity Overheard Chatter & Garble Synth** | `[NT1]` `[NT2 · T1]` | Floating world-space *Escapists*-style text bubbles beside speakers with pitch-shifted procedural garble audio (`VOICE_PROFILES`). Automatically aborts when alerted/downed. |
| **Diegetic Threat & Feedback Cues** | `[NT1]` `[NT2 · T1]` | `Suspicious` pulse, `Alert` sting, `1 HP` heartbeat, radio click/static, lock/camera beep, `Focus` flick snap click, and kill-confirm sub-thump. |

---

## 11. Mission Flow, Checkpoints, Story-Linked Mechanics & Meta Systems

| Mechanic / Rule | Tag | Description |
|---|---|---|
| **Campaign Dossier & Persistence** | `[NT1]` | Mission-select shell tracking best rating, best time, collected lore, and seen endings in `localStorage`. Supports direct `?map=` playtest jumps. |
| **Interactable Lore Props (`[E]`)** | `[NT1]` | World glint markers opening a diegetic paper-reader modal (newspapers, manifests, notes, security briefs). |
| **In-World Mini-Cutscenes & Intro Flyover** | `[NT1]` `[NT2 · T1]` | Short camera dolly-ins / 3-beat Keyholder flyover on first run (skipped cleanly on `R` instant retry). |
| **Named Climax Checkpoints** | `[NT2 · QoL]` | Auto-checkpoint dropped right before every Protagonist Switch (**M02**, **M05**, **M05 5s breaker cut**), timed boss encounter (**M05**), and ending terminal choice (**M06**) so setpieces and alternate endings can be replayed cleanly. |
| **Playable Ending Choice Terminal** | `[NT2 · Story]` | No dialogue wheel — physical `[E]` choice at a final terminal triggering one of two **playable extractions** with distinct rules: **Option A** (silent zero-alarm wipe; getting spotted resets to vault checkpoint) vs. **Option B** (global red-alert timed escape run — sub-level tunnel must be tuned for forgiving sprint-cover & stuns) (related to **M06**). |
| **God Mode & Playtest Overrides** | `[NT1]` | `G` / `?god=1` God Mode toggle, `?unarmed=1` unarmed/suppressor playtest override, and headless automated unit test suites (`Vitest` in NT1 → `GUT` in NT2). |
| **Secret "Thangam Protocol" Mode** | `[NT1]` Backlog | Optional hidden easy-mode surprise (auto-aim, recruitable guards with custom dialogue bubbles, full body-dragging kept intact). |
| **Post-Run "Ghost Audit" Replay Map / Map Editor** | `[NT2 · T3]` | Top-down post-run path replay and `?edit=1` drag-and-place browser/editor tools. |

---

## 12. Explicitly Cut / Replaced / Deferred Decisions

| Feature | Decision | Rationale |
|---|---|---|
| **Persistent Corner Mini-Map** | **`[CUT → REPLACED]`** | Causes "mini-map staring" away from the diorama and creates `1F`/`2F` blip soup. Replaced by **`Tab` CAD Blueprint Overlay + screen-edge pips with `▲`/`▼` floor ticks**. |
| **Blood Cleanup (Rag / Bleach)** | **`[CUT]`** | 4-second floor scrubbing is anti-fun busywork and breaks the core tactical tradeoff between **`Silent Choke` (clean, slow)** and **`Instant Blade` / gunfire (fast, permanent blood Evidence)**. |
| **Blind Off-Screen Snipers** | **`[CUT → REWORKED]`** | Unfair in a fixed angled orthographic camera. Reworked into **Overwatch Spotters** with `1.2–2.0s` sweeping volumetric lasers + edge origin ticks. |
| **Permanent Omniscient Patrol Lines** | **`[CUT → REWORKED]`** | Creates neon spaghetti across multi-floor compounds. Replaced by **`Focus`/blueprint-only trails** and capped guard tags. |
| **3rd Trap Gadget / 5-Item Throwable Wheel** | **`[DEFERRED / COLLAPSED]`** | Prevents hotbar/input bloat. Tier 2 ships **2 traps total** (Shock Tripwire + 1 new) on `G`, and **2 throwable classes** sharing `Q`. |
| **K9 Dog, Fake Radio Spoofing, Full Attachment Matrix** | **`[NT2 · T3]`** | High rig/AI/UI cost; deferred until post-1.0. |
