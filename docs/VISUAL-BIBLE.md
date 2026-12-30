# No Trace: Second Blood — Visual Bible (Locked Identity)

> **Status:** Locked Visual & Game-Feel North Star  
> **Single Rule:** **NT1 (`no-trace`) owns the soul, mood, color, bloom, softness, and restraint. NB3 (`m01-pier14/`) owns ONLY floorplan ideas and landmark placement.**  
> Future agents must **never** drift into clean 1080p CAD realism, glossy PBR noise, or neon RTS overlays.

---

## 1. Reference Hierarchy (Non-Negotiable)

1. **Mood, Palette, Post-FX, Camera & Soul:** `docs/references/NT1 .png`–`NT1 6.png`, `/Users/rath/Documents/GitHub/no-trace/src/scene/*` (`postProcessing.ts`, `cameraRig.ts`), and the validated **Pier 14 Visual Bible PoC** (`nt2_pier14_visual_bible_poc_v3_1798664867126.jpg`).
2. **Spatial Layout, Landmarks & Route Ideas ONLY:** `docs/references/m01-pier14/*` and `docs/spec-mechanics-systems.md` §2.
3. **Rule of Conflict:** Whenever NB3 and NT1 disagree on color, sharpness, bloom, pixelation, or UI loudness, **NT1 wins**.

---

## 2. The 5 Pillars of NT1's "Cozy Neo-Noir" Soul

1. **Warmth-First Midnight Palette:** Deep velvety indigo-navy shadows soaked by warm **sodium-amber light pools**. Cool blue/cyan is a quiet secondary accent (moonlight, subtle rain), never the dominant wash across the screen.
2. **Soft Lo-Fi Glue (World Only, Never HUD):** Gentle stylized pixel/dither softness, warm halation bloom, subtle film grain, and slight color quantization (`28` steps) fuse simple low-poly geometry into one cohesive, painterly indie world. **The 2D HUD stays razor-sharp at native `1080p`.**
3. **Painterly Light Pools Over Sharp Geometry:** Your eye lands on warm pools, booth glow, sparks, and silhouettes—not razor-sharp CAD outlines, photoscanned concrete, or noisy normal maps.
4. **Quiet, Restrained Tactical UI:** Vision cones whisper into the night with soft edges and low opacity. Entities pop through **value contrast** (lit Ghost, crimson barrels, warm booth) against dark indigo—not loud neon RTS polygons plastered everywhere.
5. **Intentional Indie Simplicity:** Keep Godot's superpowers (`NavigationAgent3D`, `AimSolver`, `CutawayController`, §2 dense maps, `INT. STAIRS`, Mixamo animations/ragdolls), while styling surfaces and characters as **calm, matte, bold silhouettes** rather than realistic soldiers and noisy PBR boxes.

---

## 3. Exact Locked Numbers (Ported from NT1 `postProcessing.ts` & `cameraRig.ts`)

| Parameter | NT1 Source Value | Godot 4 Target Rule |
| :--- | :--- | :--- |
| **Default Style Mode** | `retro` (`pixelSize: 2.6`) | **Locked `2.6×` retro pixel pass** on the 3D world by default (`CLEAN INK` stays an optional `[V]` toggle). Keep HUD native `1080p`. |
| **Quantization / Dither** | `colorSteps: 28.0`, `retroDither: 0.5` | Keep intentional (`~0.45–0.55` retro / `0.18` clean ink) **with busy floor/wall normal maps OFF** so downsampling looks painterly, zero Moiré static. |
| **Edge Outlines** | `normalEdge: 0.34`, `depthEdge: 0.44` | **Slightly thicker cozy ink framing:** `normalEdge: ~0.46–0.54`, `depthEdge: ~0.56–0.66` (dark indigo-black ink, readable without harsh CAD harshness). |
| **Rain & Splash Rings** | Atmospheric night rain | **More slanted rain streaks + tiny animated expanding splash rings** where drops hit outdoor wet ground (adds living motion to the world; keep indoor rooms dry). |
| **Bloom / Halation** | `threshold: 0.92`, `strength: 0.40`, `radius: 0.72` | Warm soft glow around lamps, booth windows, barrels, and sparks (avoid full-screen muddy `glow_bloom` haze). |
| **Color Grade** | `contrast: 1.07`, `saturation: 1.16`, `vignette: 0.27`, `grain: 0.0095` | Slight cozy warmth + crisp indigo shadow floor (`0.0068, 0.0125, 0.021`). |
| **Shadow Tint** | `vec3(0.82, 0.97, 1.08)` | Deep velvety Prussian-indigo night, never washed grey soup and never dead `#020408` void. |
| **Camera Angle & Framing** | `offset = (18, 25, 18)`, `halfHeight = 11.2` (`22.4m` full) | Full height `~19.5–22.4m` (focus `~24.0–26.8m`) so the whole cozy street corner breathes. |

---

## 4. What to Keep vs. Strip Back

- **KEEP:**
  - Godot 4.8 systems: `NavigationAgent3D`, `AimSolver`, `CutawayController`, `123/123` tests, `godot-ai` MCP.
  - Run C's denser §2 Pier 14 layout (`KILL-CONTAINER #04`, Gantry Crane, `INT. STAIRS`, louvered lockers, railcars, cluster prefabs).
  - Mixamo **animations** (smooth crouch/walk/limp/ragdoll feel) and crisp native-1080p HUD typography.
- **STRIP BACK / AVOID:**
  - High-frequency PBR normal maps on asphalt, walls, and containers (causes shimmer/noise when stylized).
  - Clinical, sterile `1080p` razor-sharp CAD outlines and hard neon-cyan RTS vision cone borders.
  - Chasing hand-painted AI illustration textures (`NB3`) pixel-for-pixel.
  - Realistic glossy lighting on characters—prefer clean matte, bold silhouette colors.

---

## 5. Agent Acceptance Test (Before Any Visual Change)

Every future visual edit must pass **one question**:
> *Does this screenshot feel like you're looking at a **warm, cozy, slightly grainy midnight diorama** from `NT1` — just with a smarter, denser map and better gameplay?*

If it looks sharper, colder, noisier, or more like a tactical CAD app instead, **revert it.**
