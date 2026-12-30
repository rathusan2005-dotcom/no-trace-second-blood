# MISSION 01 — *COLD RETURN*: Pier 14 Intermodal Rail & Shipping Depot
## Master `[map layout]` & 4-Rule Density Design Specification

> **Game:** *No Trace: Second Blood* (Godot 4.8, Fixed Angled Orthographic 2.5D Camera)  
> **Compound Footprint:** `52m × 36m` (`X: -26..+26`, `Z: -18..+18`) · **Elevations:** `1F (y = 0.0m)`, `2F (y = 3.6m)`  
> **Playable:** Ghost · **Starting Loadout:** Suppressed `9MM`, `.45` Heavy, `Smoke`, `Lures`, CQC Takedowns (**no EMP / no `ARC-240` yet** — earned post-M03 from Maya)  
> **Population:** `10` Guards (**5 Port Authority Security** [4 guards + 1 Enforcer `●`] · **5 Meridian Sweepers** [4 sweepers + 1 Enforcer `●`]) + `3` CCTV Cameras  
> **Visual North Stars:** `Gemini_Generated_Image_ad9b6570929d4317.jpeg` (full compound lighting/angle) & `Gemini_Generated_Image_f08ebe0ea795fa45.jpeg` (4-panel interior/exterior vignette fidelity)

---

## 1. Mission Brief, Covenant & Design Intent

- **Narrative Hook:** Voss reactivates Ghost from Cold Storage after four years to inspect **Kill-Container #04**, where OIS shipping cutout **Tomasz Kowalski** was murdered before dawn. Inside Pier 14, Ghost discovers Meridian's sloppy burn-barrel cleanup, intercepts Dane Keller (`TR-01`) on radio, and recovers Kowalski's dead-drop chip pointing to **Apt. 4B, Mercer Row**.
- **Ghost's Covenant Rule (Civilian Punishment):**
  - **Port Authority Security (5 NPCs)** are oblivious municipal night-watchmen. **Killing any Port Security guard breaks Ghost's Covenant and voids `No Trace` even if the body is hidden.** Bypass them with the `port_security` Disguise, slip past them through the railcar shadows, or use a **non-lethal CQC choke + hide**.
  - **Meridian Sweepers (5 NPCs)** are armed hostile contractors in a restricted inner yard. Both clean lethal neutralizations (hidden) and non-lethal takedowns preserve `No Trace`.
- **Intentional EMP / `ARC-240` Foreshadowing:**
  - Ghost does **not** carry an EMP tool in Mission 01. Three prominent rain/crane puddles sit directly beneath Meridian patrol stops, and **`CCTV #1`** sweeps aggressively across Kill-Container #04's entrance. Players can neutralize Puddle #1 manually via its nearby wall junction box (`[E]`), hack all 3 cameras silently inside the Customs Shed, or take the `Evidence` penalty by shooting `CCTV #1`—making the player *feel* the absence of a ranged arc tool before Maya builds Ghost the **`ARC-240`** after M03.

---

## 2. World Coordinate Grid & Top-Down Tactical Schematic

**Origin:** `(0, 0, 0)` near yard center.  
**North (`-Z`):** Harbor bulkhead & rail buffer stop · **South (`+Z`):** Approach road & moored Harbor Skiff · **West (`-X`):** Intermodal rail spur · **East (`+X`):** 1F Warehouse & 2F Rail-Dispatch Office.

```text
          X=-26          X=-14          X=-4            X=+12           X=+26
Z=-18  +----------------------------------------------------------------------+
       |  [BULKHEAD]     [RAIL BUFFER]   NORTH HARBOR CONCRETE SEAWALL        |
       |  +---------+   +----------------------------------+  +------------+  |
       |  | BOXCAR  |   |   CONTAINER STACKS (PIER 14)     |  | 1F/2F      |  |
       |  | (open   |   |  +--------------+   (Burn Barrel |  | WAREHOUSE  |  |
Z=-12  |  |  center |   |  | KILL-CONT #04|    Lane)       |  | & 2F RAIL  |  |
       |  |  doors) |   |  |  [OBJ 1: E]  |  M8(●->patrol) |  | DISPATCH   |  |
       |  |         |   |  |  (Amber-Red) |                |  | OFFICE     |  |
       |  +---------+   |  +------+-------+   [CCTV #2]    |  | [OBJ 2: E] |  |
Z=-6   |   2.4m Lane    |         |  [CCTV #1]   ^         |  | (y=3.6m)   |  |
       |  +---------+   |    ⚡PUDDLE #1     Catwalk (2F)  |  | M10 (●)    |  |
       |  | 1F      |   |    (Crane Cable    [Railing LOS] |  | Ext Stairs |  |
Z=-2   |  | CUSTOMS |   |    + [E] Box)  M7                |  |   + Roll-  |  |
       |  | SHED    |   |                   ⚡PUDDLE #3    |  |   Up Bay   |  |
       |  | [Locker]|   |  [CON-04]  ⚡PUDDLE #2  (Foresh.)|  |  KEEP CLR  |  |
Z=+2   |  | [Term]  |   |  Container   M9 (Maze)           |  +------------+  |
       |  |  M6     |   |  Maze       [CCTV #3]            |                  |
Z=+6   +--[CUT GAP]-----+=========CHAIN-LINK FENCE=========+------------------+
       |  [Tarp         |  [Disg]  +----------+  ====BARRIER====   [SUV]      |
       |   Crates]      |  Locker  |GATEHOUSE |   P1   P5(●)      PORT AUTH   |
Z=+12  |  ==P3 Patrol== |          +----------+                     P2        |
       |  [MOORED SKIFF]|      P4 Apron Loop      WET APPROACH ROAD           |
Z=+18  +----------------------------------------------------------------------+
        SPAWN / EXFIL                                     (White Lane Lines)
```

---

## 3. Zone-by-Zone Spatial Breakdown (Exact Coordinates)

### Zone A — South Pier Apron, Skiff Dock & Port Security Gate
- **Bounds:** `X: -26..+26, Z: +6..+18` (`1F y = 0.0m`) · **Tier:** Public / Port Authority (Non-Restricted exterior; civilian Covenant active).
- **Key Landmarks & Props:**
  - **Harbor Skiff Mooring (`X: -20, Z: +15`):** Dark wooden/fiberglass utility skiff tied to iron harbor bollards with coiled rope, wet timber bumper, low amber mooring beacon. Serves as **Spawn & Dynamic Extraction**.
  - **West Cut-Fence Gap (`X: -23, Z: +6`):** Concealed breach in the barbed-wire chain-link fence (`chain_link.gdshader`), masked from the Gatehouse by stacked tarp-covered timber crates and a sodium puddle glare.
  - **Port Gatehouse Booth (`X: -6, Z: +10`):** Illuminated square glass-windowed security booth (`2.8m × 2.8m`) with interior desk monitor glow, yellow-black striped vehicle **Barrier Arm** (`X: -3..+3, Z: +10`), concrete Jersey barriers flanking both sides of the gate.
  - **`port_security` Disguise Locker (`X: -9, Z: +11`):** Tucked behind the Gatehouse exterior generator box in a dark alcove; lets Ghost blend past `P1–P4` (flagged only by `P5` Supervisor Enforcer `●` and all Meridian guards inside Zone C/D).
  - **Parked `PORT AUTH` Utility SUV (`X: +6, Z: +12`):** Matte dark-slate SUV facing west with cool-white headlights cutting rain mist across wet asphalt puddles and painted white road lane lines.
- **Port Authority Patrols (5 Civilians — Lethal Kill = Covenant Breach / No `No Trace`):**
  - `P1 (Port_Gate_1)`: Stands & paces around the Gatehouse booth / barrier arm.
  - `P2 (Port_Gate_2)`: Loops east of the `PORT AUTH` SUV along the wet approach road & east fence.
  - `P3 (Port_Apron_3)`: Patrols between the west fence apron and the Customs Shed south-west corner (watches near the cut-fence breach with a timed blind window).
  - `P4 (Port_Yard_4)`: Short sweep along the south staging apron just inside the barrier arm (`Z: +4..+8`).
  - `P5 (Port_Supervisor_5 — Enforcer ●)`: High-attention shift supervisor walking a wide triangle: Gatehouse → Customs Shed front door → container checkpoint (`CCTV #3`).

### Zone B — West Intermodal Rail Siding & 1F Cutaway Customs Shed
- **Bounds:** `X: -26..-4, Z: -18..+6` (`1F y = 0.0m`) · **Tier:** Transition Zone (West Rail Spur dark; Customs Shed guarded by Meridian).
- **Intermodal Rail Spur (`X: -24..-14`):**
  - Dual embedded steel railway tracks running north-south through wet gravel ballast to a painted yellow steel **Rail Buffer Stop** at `Z: -17`.
  - **Flatbed Railcar (`X: -22..-19, Z: -4..+4`):** Weathered steel deck hauling two tarped cylindrical turbines strapped with ratchet chains. Creates a `2.4m` stealth lane between the car and the Customs Shed west wall.
  - **Corrugated Boxcar (`X: -22..-19, Z: -15..-6`):** Rust-darkened navy/slate boxcar with **slid-open center doors** allowing Ghost to slip straight through the dark interior and peek out toward the north burn-barrel lane.
- **1F Cutaway Customs & Security Shed (`X: -14..-4, Z: -8..+2` — `10m × 10m` black-capped cutaway):**
  - Strictly subdivided by a central half-wall + server rack aisle so **neither room exceeds `5m × 6m`**.
  - **West Half — Locker & Breaker Bay (`X: -14..-9`):** Rear steel service door to the rail spur, front door facing south apron, **2 Wall Hiding Lockers**, hanging fuse panels, **Yard Light Breaker / Per-Room Switch**, corkboard, wet rubber door mat.
  - **East Half — Security Control Room (`X: -9..-4`):** Glowing cool-cyan triple-monitor `GuardDesk` cluster (plus muted crimson security strip light along the north wall), floor cable ramps, rolling chair, coffee mug/banker boxes, standing server rack, and the **`SecurityTerminal`** (`[E]` disables `CCTV #1–#3` silently for `No Trace` and tags patrol routes).
- **Guard:**
  - `M6 (Meridian_Customs_6)`: Sweeps the Customs Shed front doorway, Security Control Room desk, and east alley outside the shed (prevents a risk-free terminal hijack).

### Zone C — Central Kill-Container #04 Forensic Bay & Crane Yard (*Restricted Meridian Zone*)
- **Bounds:** `X: -4..+14, Z: -16..+6` (`1F y = 0.0m`) · **Tier:** Restricted Meridian Zone (`port_security` Disguise is **invalid** here).
- **Container Maze & Crane Atmosphere:**
  - Double-stacked matte charcoal 20ft/40ft shipping containers stenciled `PIER 14`, `CON-04`, `BERTH 14` with overhead gantry crane stanchions pouring rich **warm sodium-amber** floodlights onto rain-slicked dark asphalt, broken up by wooden crate pallets, steel drums, rubber cable ramps, and painted yellow-black `KEEP CLEAR` crane-rail lanes.
- **Kill-Container #04 (`X: +2..+8, Z: -13..-8` — Objective 1: `[E] INSPECT KILL-CONTAINER #04`):**
  - Open-ended 40ft container turned into a brutal forensic crime scene, lit by harsh **amber-crimson portable tripod work lights**.
  - Interior/mouth storytelling: **2 smoking burn barrels** leaking amber embers, scattered brass shell casings, dragged dark tarp, overturned freight crates, Kowalski's torn OIS cutout satchel, and a smashed manifest clipboard.
- **EMP-Foreshadowing Puddles (3 Total):**
  - **Crane Puddle #1 (`X: +5, Z: -5`):** Large organic rainwater puddle beneath a dangling, sparking crane cable right across Kill-Container #04's mouth. **Usable in M01** via its adjacent manual wall junction box (`[E]`) for a spotless `No Trace` **Accident Kill**.
  - **Foreshadow Puddle #2 (`X: +1, Z: +1`):** Prominent puddle directly under low conduit along `M9`'s maze patrol stop (no manual switch nearby — teaches *"wish I had a ranged zap tool"*).
  - **Foreshadow Puddle #3 (`X: +11, Z: -2`):** Standing puddle outside the 1F Warehouse roll-up bay door beneath a rusted junction pipe (no manual switch — reinforces future `ARC-240` utility).
- **CCTV Network (3 Cameras — Shootable = `Evidence` + Dispatch; Terminal Hack = `No Trace`):**
  - **`CCTV #1` (The Annoying Yard Camera):** Mounted high on the central container corner (`X: +0, Z: -6, y = 4.2m`), sweeping straight across **Kill-Container #04's mouth and Crane Puddle #1**.
  - **`CCTV #2`:** Mounted on the East Warehouse corner (`X: +12, Z: -10, y = 4.0m`), watching the exterior steel stairway approach.
  - **`CCTV #3`:** Mounted overlooking the south Port Gate → Container Yard chokepoint (`X: +2, Z: +4, y = 3.8m`).
- **Meridian Patrols (3 Armed Sweepers):**
  - `M7 (Meridian_Sweeper_7)`: Paces between Kill-Container #04's mouth and Crane Puddle #1.
  - `M8 (Meridian_Sweeper_8)`: Loops the north burn-barrel lane and east edge of Kill-Container #04 (crosses `CCTV #1`'s edge).
  - `M9 (Meridian_Sweeper_9)`: Roams the south container maze passing Foreshadow Puddle #2, `CCTV #3`, and Puddle #3 near the warehouse shutter.

### Zone D — East Elevated 2F Rail-Dispatch Office, Warehouse Bay & Catwalk
- **Bounds:** `X: +12..+26, Z: -16..+6` (`1F y = 0.0m`, `2F y = 3.6m`) · **Tier:** Restricted Meridian Zone.
- **1F Warehouse Under-Bay (`12m × 12m`, strictly subdivided):**
  - Roll-up shutter door facing west into Zone C with yellow-black **`KEEP CLEAR`** hazard floor striping, yellow steel bollards, stacked wooden shipping crates, red hazard drums, shelving racks breaking the floor into tight L-lanes, an interior wooden/steel staircase, and a recessed locker **Hiding Spot**.
- **2F Auto-Cutaway Rail-Dispatch Office (`X: +15..+25, Z: -12..-4`, `y = 3.6m`) + Exterior Steel Grated Catwalk (`X: +12..+15, Z: -14..+2`):**
  - Exterior galvanized steel staircase rises along the south side of the warehouse up to the grated catwalk overlooking Zone C (`1.1m` steel railing — standing Ghost/guards can shoot cleanly across floors; crouched stays protected).
  - **Office Interior (warm ochre desk lamp glow vs. cold blue rain):** Black-capped cutaway walls, barred industrial windows, `OfficePod` dispatch desk with glowing rail-manifest computer, metal filing cabinets, corkboard pinned with harbor/rail route maps, banker boxes, swivel chair, and trash bin.
  - **Objective 2 (`X: +21, Z: -8, y = 3.6m`):** `[E] RETRIEVE KOWALSKI DEAD-DROP` — recovers the forwarded emergency voicemail + **forged DPU electrical work order for Apt. 4B, Mercer Row**.
- **Guard:**
  - `M10 (Meridian_Dispatch_10 — Enforcer ●)`: Armed Meridian lookout patrolling between the 2F Rail-Dispatch Office window/desk and the exterior grated catwalk railing.

---

## 4. The 4-Rule Density Pass Verification (Spec §2)

| Zone / Room | Rule 1: No Big Rectangles (`≤6×6m`) | Rule 2: Clustered Workspaces | Rule 3: Floor Layering (Zero-Collision) | Rule 4: Wall-Hug / Ceiling-Hang Props |
| :--- | :--- | :--- | :--- | :--- |
| **Zone A — Pier Apron & Gatehouse** | Broken into skiff dock, jersey barrier lane, booth apron, SUV bay, and west crate alcove. | Gatehouse booth + barrier post + generator alcove (`Disguise` locker) + `PORT AUTH` SUV staging. | White road lane paint, puddle decals, rain ripples, tire track scuffs, wet dock timber strip. | Barbed-wire chain-link fence, overhead sodium streetlamp poles, booth awning, mooring bollards. |
| **Zone B — Rail Siding** | Split by flatbed railcar, open boxcar, and gravel spur into `2.4m` stealth lanes. | Tarped turbine cargo + ratchet chains + rail buffer stop + stacked wooden pallets. | Embedded steel rails, gravel ballast bands, oil drips, standing puddles between sleepers. | Bulkhead concrete wall, conduit pipes, yard warning signs, dangling yard work lamps. |
| **Zone B — 1F Customs Shed (`10×10m`)** | Divided into **2 bays (`~5×10m` broken by racks/desk)** via central half-wall + server rack aisle. | `GuardDesk` (3 monitors, chair, boxes, cable ramp) + Locker/Breaker bay + server rack cluster. | Rubber door mats, black/yellow cable ramps, painted doorway strips, floor scuffed concrete. | Wall lockers, fuse boxes, corkboard, breaker panel, hanging cyan/amber pendant lamps, fire extinguisher. |
| **Zone C — Kill-Container Bay** | Interlocking 20ft/40ft container maze + crane stanchions keep sightlines tight (`3–5m` corridors). | Kill-Container #04 forensic bay (burn barrels, tripod lights, spilled crates, satchel); pallet corners. | Crane-track `KEEP CLEAR` stripes, brass casings, oil stains, scorch mark, 3 organic rain puddles. | Gantry crane beams, sparking overhead cable, mounted CCTV #1–#3 brackets, container stencils (`PIER 14`/`CON-04`). |
| **Zone D — 1F Warehouse Bay (`12×12m`)** | Subdivided by steel shelving aisles, stacked crate islands, and roll-up bay loading zone. | `CargoPalletCorner` clusters + drum pallet + interior staircase landing + desk check-in shelf. | Bold yellow-black `KEEP CLEAR` roll-up zone, concrete expansion seams, damp doorway footprints. | Bollards, wall conduit strips, fire extinguishers, roll-up shutter rail housing, hanging overhead bay lamps. |
| **Zone D — 2F Dispatch Office (`10×8m` incl. catwalk)** | Split into office suite (`~6×5m` around desk/cabinet island) + narrow grated exterior catwalk. | `OfficePod` (desk, lamp, rail monitor, swivel chair, banker boxes, trash can) + filing cabinet row. | Scuffed warm vinyl/linoleum office floor, floor cable strip, perforated steel grating on catwalk. | Barred windows, harbor map corkboard, wall-mounted radio shelf, hanging ochre desk/pendant lamps, steel railings. |

---

## 5. Rule of Three Routes & Dynamic Extraction

1. **Social Infiltrator (Front Gate → Customs Terminal):** Slip behind Gatehouse → grab `port_security` **Disguise** → walk past `P1–P4` (avoiding `P5 ●`) → duck into **1F Customs Shed** to kill all 3 CCTVs silently at the `SecurityTerminal` → approach Kill-Container #04 from the west container alley.
2. **Rail Shadow (Pure Ghost — West Breach):** Cut past `P3` through the **West Cut-Fence Gap** → slide along the `2.4m` **Flatbed Railcar** lane & through the open **Boxcar** doors → completely skip Port Security → enter Customs Shed rear door or flank north behind Kill-Container #04's burn barrels.
3. **Saboteur / Vertical (Crane Puddle + Cross-Floor 2F):** Lure `M7` into **Crane Puddle #1** and flip the manual junction box (`[E]`) for a clean `No Trace` Accident Kill → climb the **Exterior Steel Stairs** (or cross-floor **Focus `HEAD`/`KNEES`** shot from the container shadow against `M10 ●`) → pull Obj 2 in the 2F Dispatch Office.
- **Dynamic Extraction Twist:** Retrieving **Objective 2** triggers a quiet shift (`M9` rotates southward near `CCTV #3` and `P3` extends a check near the west fence apron) so the walk back to the **Harbor Skiff** stays tense without imposing an artificial guard-count lock.

---

## 6. Playable Narrative Comms Beats (Zero Cutscenes)

1. **On Spawn (Harbor Skiff):** *Voss:* `"Cedar hull still leaking, or did you finally seal the seams? ...I only call you when a room needs a surgeon, not a mop. You know that."` / *Ghost:* `"That's why I picked up."`
2. **Approaching Port Gate (Overheard Port Guard Chatter):** *Port Guard A:* `"Private consultants locked Berth 14 down at midnight. Told us to stay outside the yellow line."` / *Port Guard B:* `"Good. Smells like burnt diesel and copper back there anyway."`
3. **Approaching Kill-Container #04 (Intercepted Meridian Radio — Keller `TR-01`):** `"Tell Harrow the old man's on-site. Let him dust for prints—by the time OIS files a memo, we'll own the building."`
4. **Objective Toasts:**
   - Obj 1: `FORENSICS LOGGED: KOWALSKI CUTOUT — BURN BARRELS, HEAVY CASINGS, ERASED FREIGHT LOG.`
   - Obj 2: `DEAD-DROP RECOVERED: FORGED DPU WORK ORDER — APT. 4B, MERCER ROW.`
5. **Extracting at Skiff:** *Voss:* `"Mercer Row. Stay dark—I'm clearing your channel."`

---

## 7. Nano Banana 3 Visual Reference Spec

- **Visual North Stars (ALWAYS attach both):**
  - `Gemini_Generated_Image_ad9b6570929d4317.jpeg` (full compound moody orthographic angle, rain, lighting cohesion)
  - `Gemini_Generated_Image_f08ebe0ea795fa45.jpeg` (4-panel close-up room/exterior vignette polish)
- **Projection & Framing:** Fixed angled orthographic 3D isometric diorama (`~45°` yaw, `~44°` pitch, zero perspective foreshortening), crisp black-capped cutaway walls on Customs Shed and 2F Dispatch Office.
- **Color Script:**
  - Deep **Prussian-teal** rain-soaked shadows & harbor fog.
  - Warm **sodium-amber** crane/container floodlight pools in Zone C.
  - Cool **white-blue** streetlights & SUV headlights at the South Port Gate.
  - Crisp **cyan** CCTV/monitor glow in the Customs Shed & translucent cyan enemy vision cones.
  - Harsh **amber-crimson** portable work light inside Kill-Container #04.
  - Warm **ochre** desk lamp inside the elevated 2F Rail-Dispatch Office.
- **Stencils & Props:** Matte charcoal containers (`PIER 14`, `CON-04`, `BERTH 14`), `PORT AUTH` SUV, bold yellow-black `KEEP CLEAR` stripes, see-through barbed-wire chain-link fence, slanted rain streaks & concentric puddle ripples.
- **6-Image Reference Suite (`docs/references/m01-pier14/`):**
  1. `m01_overview_ortho.png` — Full `52m × 36m` orthographic diorama overview
  2. `m01_zoom_gate_pier.png` — Zone A: Skiff Dock, West Fence Gap & Port Gatehouse
  3. `m01_zoom_rail_customs.png` — Zone B: Flatbed/Boxcar Rail Siding & 1F Cutaway Customs Shed
  4. `m01_zoom_kill_container.png` — Zone C: Kill-Container #04, Burn Barrels, Crane Puddle & `CCTV #1`
  5. `m01_zoom_2f_dispatch.png` — Zone D: 1F Roll-Up Bay, Steel Catwalk & 2F Rail-Dispatch Office
  6. `m01_tactical_blueprint.png` — Top-down 2D architectural CAD blueprint (Zones, 10 Guards, 3 CCTVs, Puddles, 3 Routes, 2F inset)
