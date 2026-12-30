# No Trace: Godot 4 Remaster — Mechanics & Systems Spec

> **Status:** Locked Feature Blueprint (Ready for Godot 4 Remaster & Story Expansion)  
> **Target Engine:** Godot 4 (3D, Orthographic Camera, Mixamo Rigs + `AnimationTree`, `NavigationAgent3D`, `WorldEnvironment` Volumetric Fog & Glow)  
> **Quality Bar:** Stylized *Signalis* × *Disco Elysium* × *Hitman* neo-noir diorama — nearing grounded ~2010 AAA stealth polish (*Splinter Cell: Conviction* / *Hitman: Blood Money* / *Metal Gear Solid 4* tactical clarity).

---

## 1. Camera & Vertical Cross-Floor Aiming

### Clarifying the Camera Term: **Orthographic** (vs. Isometric)
* **Orthographic** is the camera projection type: **zero perspective foreshortening** (parallel lines never converge; distant objects stay the exact same size as close ones).
* **Isometric** is a specific angle of an orthographic camera. *No Trace* uses a **fixed angled orthographic 2.5D camera**.

### How Vertical Cross-Floor Aiming Works in an Orthographic Camera
1. **Direct 3D Raycast Priority:**
   * Cast a ray straight out from the orthographic camera through the mouse cursor into 3D space.
   * **Priority 1:** If the ray hits an **Enemy**, **Camera**, **Accident Latch**, or **Explosive Drum** on *any* visible floor (`1F`, `2F`, `Roof`), **snap the aim laser directly to that target's 3D world point** and visually **tilt the laser + Ghost's upper body/arm** upward or downward to match.
   * **Priority 2:** Fallback to the player's current horizontal floor plane (`y = player.y`).
2. **Visual Height Readability:**
   * Subtle **vertical drop-line / height reticle** (thin dashed vertical line connecting the locked target down to its floor) + slight **pitch-angle tint** on the laser so shooting up at a 2F balcony or down onto a yard reads instantly.
3. **Line-of-Sight & Railing Rules:**
   * Low 2F railings (`~1.1m`) block crouched targets on both ends; **standing Ghost on 2F** shoots cleanly down over the railing onto 1F.
4. **Target Lock Visual Feedback:**
   * Snaps the laser tip to a crisp corner bracket / diamond reticle on the locked object and tilts Ghost's weapon toward it.

---

## 2. World Scale, "Anti-Sprint" Maps & Solving Barren Rooms

### Why Larger, Denser Maps Matter
Larger, multi-layered "Swiss-cheese" sandboxes engineered to reward slowing down, reading patrol loops, and exploiting accidents/disguises instead of *sprint in → shoot everyone → sprint out*:
* **The Rule of Three Routes:** Every primary objective has at least **3 distinct viable approaches** (e.g., *Front Gate with Disguise*, *Service Corridor / Maintenance Vent*, *High Catwalk / Drop-Down Route*).
* **True Multi-Elevation Sightlines:** Exterior scaffolding, 2F walkways, sunken drainage roads, skylight/railing drops.
* **Dynamic Extraction (Replacing M4's `11/11` Guard Gate):** Extract the second your primary objective/escort is complete, *unless* actively spotted/pursued.

### The 4-Rule Density Pass (Fixing "Barren Rooms" like Saltgate Annex)
1. **The "No-Big-Rectangles" Rule:** Never leave a room larger than ~`6 × 6m` as one open floor box. Subdivide with half-height partitions, server-rack aisles, stacked cargo rows, lab benches, curtain dividers, or L-shaped hallways.
2. **Cluster Props Into "Workspaces," Never Singles:** Save 5–6 tiny **cluster prefabs** (`OfficePod.tscn`, `GuardDesk.tscn`, `CargoPalletCorner.tscn`, `MedBayCluster.tscn`) — desk + pushed-back chair + rolling cart + banker boxes + floor cable run + pendant light + trash can.
3. **Floor Layering (Zero-Collision):** Floor mats, rubber cable ramps, painted safety walkways (`YELLOW KEEP CLEAR`), drain grates, puddle decals, scuff marks, oil drips, and area rugs to break up flat slabs.
4. **Wall-Hug & Ceiling-Hang Props (Zero Footprint Cost):** Pipes, conduit runs, wall lockers, whiteboards, corkboards, fuse boxes, ventilation ducts, fire extinguishers, and hanging overhead light rigs/beams.

---

## 3. Input Splitting & Control Polish

Fixing the Three.js `[E]` overload:
* **`E` — World Interact:** Doors, light switches, breakers, terminals, lore, tamper/poison, pick up items, spoof `DMS` radio.
* **`F` / Right-Click (Close Range) — Takedown / Interrogate:** Dedicated close-quarters combat button.
* **`T` — Disguise Swap:** Take uniform from a downed eligible NPC.
* **`G` / `Tab` — Escort Command:** Dedicated `HOLD / FOLLOW` toggle for allies like **Dr. Hassan**.
* **`4` — Tactical Trap Slot:** Equip/deploy chosen mission trap gadget (Proximity Mine, Bear Trap/Snare, or Shock Tripwire).
* **Corner Cover Snap + Peek / Lean:** Lightly snap to walls, server racks, and doorway frames to lean out without exposing your hitbox — and pull guards around corners for silent takedowns.
* **Peepholes, Transoms & Doorway Cracks:** Scout cramped rooms *before* swinging the door open.

---

## 4. Pre-Mission Planning Board & Meaningful Weapon Customization

### Pre-Mission Planning Board (Diegetic Blueprint Overlay)
Before deploying into any mission, Ghost reviews a **top-down architectural CAD blueprint** of the target compound to choose:
1. **Entry Point:** (e.g., *Front Gate*, *Service Vent*, *Roof Hatch / Catwalk*).
2. **Loadout & Attachments:** Weapon pair + meaningful trade-off attachments + **1 Tactical Trap slot**.
3. **Pre-Placed Dead-Drop:** Hide one extra supply (`.45` rounds, Smoke Canister, or Trap) inside an on-map dumpster/locker before the mission starts.
*(During the mission, toggling the **Blueprint Overlay** reveals tagged patrols, breaker links, and discovered accident spots.)*

### Meaningful Weapon Customization (Rule-Changing Trade-Offs)
Every attachment changes a clear gameplay rule so players actually swap kits between missions:
* **Silenced `9MM` (Pick 2 Attachments):**
  * **Heavy Suppressor** *(near-silent `2.0m` noise, slightly slower projectile / shorter range)* **vs.** **Compact Brake** *(faster draw, slightly louder `5.0m` noise)*.
  * **Subsonic Rounds** *(1-shot silent on unaware, bounces off armor)* **vs.** **Hollow-Point / Armor-Piercing** *(punches Armored Breachers, louder snap)*.
  * **Laser Sight** *(instant pinpoint lock + vertical elevation snap)* **vs.** **Extended Mag** *(more shots before scavenging an ammo box)*.
* **`.45` Heavy Sidearm (The Loud Tool):**
  * **Standard Heavy** *(`16m` noise, 1-shot lethal on everything)* **vs.** **Breaching Slugs** *(shatters locked doors/vents/padlocks in 1 shot, huge `22m` noise)*.

### Scavenged Lures & Resource Economy
* **Limited Pocket Lures:** Ghost starts with `1–2` quiet coin/bolt lures (small pull radius, single guard), **OR** `0` lures on harsher missions (*Saltgate*).
* **World-Found Throwables (Stronger & More Improvised):** Pick up **wrenches, coffee mugs, bricks, or empty bottles** scattered on desk/workspace clusters. Heavier/louder items break on impact, pull guards from **wider radii**, and can shatter glass.

---

## 5. Tactical Trap Gadgets (`[4]` Slot)

Dedicated gadgets selected on the Pre-Mission Planning Board to cover Ghost's back during real-time interrogations or set quiet ambushes:
* **Proximity Mine / Breaching Charge:** Stick to a wall, floor, or crate edge. Loud, lethal, great for ambush setups paired with a lure.
* **Bear Trap / Snare (Ground-Only, Silent):** Clamps a patrolling guard's ankle silently—zero alarm, **no `NO TRACE` break if non-lethal**, pins them in place for ~`10s` while you slip past or walk up for a quiet takedown.
* **Shock / Stun Tripwire:** Thin wire stretched between two walls/doorframes. Silently knocks out the first guard who walks through—ideal for locking down a doorway behind you before an unpaused interrogation.

---

## 6. Tactical Guard AI, Detection & Wounded States

### Keeping the Existing 3-Tier Detection System
* Retain the proven **`Calm → Suspicious/Investigating → Alert/Hunting`** states from Three.js, focusing on **tuning escalation timings, decay rates, and environmental triggers** rather than reinventing the states.

### New Behaviors Inside Those 3 Tiers
1. **Active Flashlight Sweeping (`Suspicious / Investigating`):**
   * In darkened rooms (after cutting a **per-room light switch** or breaker), guards turn on a **narrow weapon-mounted `SpotLight3D`** and sweep **left ↔ right (`±45°`)** across cover.
2. **Alert / Combat (Cover-Seeking + Peek Loop):**
   * **Cover-Seeking (`CoverPoint` `Marker3D` nodes):** On `Alert`, guards query nearby `CoverPoint` markers whose `RayCast3D` toward Ghost hits cover, sprint there via `NavigationAgent3D`, and drop into a Mixamo crouch-cover pose.
   * **Peek → Telegraph → Burst → Duck:** Duck (`1.2–2.0s`) → Peek (`0.5s` with laser/muzzle glint telegraph) → Burst (`1–2` shots) → Duck.
3. **Missing-Partner Reactivity & Guard Radio Spoofing:**
   * Even for non-`DMS` guards, hiding a body in a locker isn't permanently free — when a patrol partner misses their crossing, they call out (*"Miller? You copy?"*) and sweep that sector.
   * **Fake Radio Call:** Ghost can spoof a downed guard's radio to actively *lure* another guard away from a locked door.
4. **Wounded States (Orthographic-Friendly Implementation):**
   * **Option A — Tactical Focus (`Hold Space`) Lock-On:** Quick hip-fire hits center mass; holding `Space` enables a clean 2-part reticle toggle (**High = Headshot** to break helmets / instant lethal; **Low = Leg Shot** to wound/immobilize, forcing guards to kneel/limp and act as live bait).
   * **Option B — Range & State Driven:** Unaware/close/focused shots = clean lethal; clipping a sprinting/alerted guard at max range = wounding stumble (limp toward cover, leaving a crimson trail).

---

## 7. Hitman-Style Accident Kills, Disguises & CCTV Hijack

### Accident Kills (`is_accident: true`)
Guards still react and check the body, **but do NOT trigger a Global Alarm and do NOT break `NO TRACE`**:
* **Electrocuted Puddle:** Puddle `Area3D` beneath a hanging cable/junction box → shoot cable or flip panel (`[E]`) → sparking blue arc particles.
* **Poisoned Breakroom / Coffee Station:** Tamper (`[E]`) along a key guard's patrol stop → sip, stumble, silent collapse with zero blood.
* **Overhead Drop:** Shoot a glowing latch/bolt holding a heavy crate, light rig, or scaffold → crunch drop with micro-shake and dust.

### Lightweight Contextual Disguises
* **One Uniform Rule per Zone:** Swap into a downed Technician, Dockworker, or Contractor outfit (`[T]`).
* Regular guards ignore you unless you **sprint, draw a weapon, or trespass** into restricted areas.
* **Enforcers** (crisp white dot overhead — e.g., `DMS` officers, Site Commander, Chief of Security) still see through your disguise and fill their suspicion meter at close range.

### Interactive Security Cameras (CCTV Hijack & Tagging)
* Hacking a **Security Terminal** doesn't just kill or loop cameras — Ghost can briefly **hijack the camera feed** to scout ahead and **permanently tag** enemy patrol routes through walls.

---

## 8. Telegraphed Dynamic Rain, Acoustics & Enemy Variety

### Telegraphed Dynamic Rain Squalls
* Every `~60–90s`, a readable **heavy downpour wave** rolls in over ~`4s` (darker sky tint, slanted heavy rain streaks, louder roof drumming, wider puddle ripples).
* **Stealth Payoff:** During a heavy squall, **sprint footsteps** and **silenced `9MM` shots** are heavily masked, and outdoor puddles swell slightly for larger **electrocution accident zones**.
* **Readable Exit Cue:** A subtle audio fade and rain-wave visual cue signal ~`15–20s` remaining so players drop back into a crouch before silence returns.

### Interior Acoustics & Micro-Atmosphere
* **Per-Room Light Switches & Fuse Panels:** Kill lights in *one specific office or hallway* right before slipping in (forces a guard to walk over with a flashlight and check the switch).
* **Dynamic Interior Acoustics:** Stepping on **broken glass**, **scattered papers**, **shallow puddles**, or **metal grating** triggers a sharp local audio cue; carpet and rubber mats stay dead silent.
* **Indoor Wet Footprints:** Stepping through a rain puddle near a doorway or a crimson `.45` blood pool leaves 4–5 fading wet bootprints across clean marble/carpet.

### Grounded Enemy Variety (Zero Sci-Fi)
1. **Standard Patrol / Watch Guard**
2. **Dead-Man's-Switch (`DMS`) Officer** (`18s` spoofable radio check-in)
3. **Armored Breacher (Heavy)** (absorbs body shots; forces flanking, rear takedowns, AP rounds, traps, or `.45`)
4. **Sniper / Overwatch Spotter** (2F catwalks/cranes with sweeping thin red laser)
5. **K9 Handler / Guard Dog** (sniffs out hiding spots and smoke clouds)
6. **The Rival / Fort Mercer Recruit** (new post-betrayal mission counter-agent)

---

## 9. Combat Feel, Takedowns & Animation Polish

* **Carry Over From Three.js:** Dual-caliber economy (`9MM` scarce silenced vs. `.45` loud 1-shot-lethal, body-loot only), **Sin City B&W + crimson impact frames** (`50ms`/`80ms`/`100ms`), `.45` crimson blood drag trails, and 3-tier snow footprints.
* **Two Takedown Styles:** Silent Choke (longer, zero blood, preserves `NO TRACE`) vs. Blade/Lethal Strike (instant, leaves blood pool).
* **Mixamo Rigs + `AnimationTree` + Live Cutscenes:** Real crouch-creep, wall-lean, limp at `1 HP` (Saltgate), kneeling surrender during unpaused real-time interrogations, and short **in-world camera dolly-ins** (`AnimationPlayer`).

---

## 10. Reusable Godot 4 Modular Prefabs (Agent-Ready Checklist)
- `Player.tscn` (Mixamo rig + `AnimationTree`, vertical raycast aiming, corner snap, split inputs, attachment slots)
- `Guard.tscn` / `DMSOfficer.tscn` / `Heavy.tscn` / `Sniper.tscn`
- `CoverPoint.tscn` (`Marker3D` group queried on `Alert`)
- `AccidentHazard.tscn` (`trigger()`, `is_accident = true`)
- `DisguisePickup.tscn` (`disguise_tag: String`)
- `ThrowableLure.tscn` (wrenches, mugs, bricks, bottles)
- `TrapGadget.tscn` (proximity mine, bear trap/snare, shock tripwire)
- `RoomLightSwitch.tscn` / `HardenedCamera.tscn` / `Searchlight.tscn` / `SecurityTerminal.tscn` / `BreakerBox.tscn`