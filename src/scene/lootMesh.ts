import * as THREE from 'three';
import type { LoadoutController } from '../game/loadout';
import type { CompoundData, FloorLevel, SuppressorPickupDef } from '../types/compound';

export interface LootVisuals {
  readonly root: THREE.Group;
  update(params: {
    loadout: LoadoutController;
    focusBlend: number;
    playerFloor: FloorLevel;
    getCutawayOpacity: (x: number, z: number, floor: FloorLevel) => number;
    fusingBreaches?: readonly { id: string; x: number; z: number; floor: FloorLevel; fuseRemaining: number }[];
    dt: number;
  }): void;
  dispose(): void;
}

interface StaticBeaconVisual {
  id: string;
  x: number;
  z: number;
  floor: FloorLevel;
  group: THREE.Group;
  beacon: THREE.Mesh;
  ring: THREE.Mesh;
  bodyMats: THREE.MeshStandardMaterial[];
  glowMats: THREE.MeshBasicMaterial[];
  baseY: number;
  beaconBaseY: number;
}

interface DropVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  glint: THREE.Mesh;
  glintMat: THREE.MeshBasicMaterial;
  bodyMat: THREE.MeshStandardMaterial;
}

export function createLootVisuals(
  compound: CompoundData,
  activeSuppressors: readonly SuppressorPickupDef[],
): LootVisuals {
  const root = new THREE.Group();
  root.name = 'loot-visuals-root';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // --- Shared Geometries ---
  const ammoBoxGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.3, 0.38));
  const ammoLidGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.06, 0.42));
  const ammoBandGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.32, 0.4));
  const ammoRingGeo = trackGeo(new THREE.RingGeometry(0.42, 0.56, 28).rotateX(-Math.PI / 2));
  const beaconGeo = trackGeo(new THREE.OctahedronGeometry(0.14, 0));

  const supCylGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.46, 12).rotateZ(Math.PI / 2));
  const supStripeGeo = trackGeo(new THREE.CylinderGeometry(0.066, 0.066, 0.09, 12).rotateZ(Math.PI / 2));
  const supRingGeo = trackGeo(new THREE.RingGeometry(0.36, 0.48, 24).rotateX(-Math.PI / 2));

  const dropSlideGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.065, 0.08));
  const dropGripGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.055, 0.16));
  const dropRingGeo = trackGeo(new THREE.RingGeometry(0.26, 0.36, 22).rotateX(-Math.PI / 2));
  const dropGlintGeo = trackGeo(new THREE.OctahedronGeometry(0.085, 0));

  // --- 1. Placed Ammo Boxes (amber-brass tactical crate, Focus-visible through walls) ---
  const ammoVisuals: StaticBeaconVisual[] = [];
  for (const box of compound.ammoBoxes ?? []) {
    const isBrass = box.caliber === '9mm';
    const accentHex = isBrass ? 0xf5b342 : 0xc8dce8;
    const baseY = box.floor === 1 ? 3.52 : 0;

    const group = new THREE.Group();
    group.position.set(box.x, baseY, box.z);

    const crateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isBrass ? 0x3b4236 : 0x2f3842,
        emissive: isBrass ? 0x5c3e10 : 0x1e3345,
        emissiveIntensity: 0.45,
        roughness: 0.55,
        metalness: 0.35,
        transparent: true,
      }),
    );
    const lidMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22272e,
        roughness: 0.48,
        metalness: 0.5,
        transparent: true,
      }),
    );
    const bandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.65,
        roughness: 0.32,
        metalness: 0.45,
        transparent: true,
      }),
    );

    const crate = new THREE.Mesh(ammoBoxGeo, crateMat);
    crate.position.y = 0.15;
    crate.castShadow = true;
    const lid = new THREE.Mesh(ammoLidGeo, lidMat);
    lid.position.y = 0.31;
    const band = new THREE.Mesh(ammoBandGeo, bandMat);
    band.position.y = 0.16;
    group.add(crate, lid, band);

    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(ammoRingGeo, ringMat);
    ring.position.y = 0.04;
    ring.renderOrder = 8;
    group.add(ring);

    const beaconMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 0.78;
    beacon.renderOrder = 14;
    group.add(beacon);

    root.add(group);
    ammoVisuals.push({
      id: box.id,
      x: box.x,
      z: box.z,
      floor: box.floor,
      group,
      beacon,
      ring,
      bodyMats: [crateMat, lidMat, bandMat],
      glowMats: [ringMat, beaconMat],
      baseY,
      beaconBaseY: 0.78,
    });
  }

  // --- 2. Suppressor Pickups (matte-black cylinder + cyan stripe, Focus-visible) ---
  const suppressorVisuals: StaticBeaconVisual[] = [];
  for (const sup of activeSuppressors) {
    const baseY = sup.floor === 1 ? 3.52 : 0;
    const group = new THREE.Group();
    group.position.set(sup.x, baseY, sup.z);

    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a222b,
        emissive: 0x154f5e,
        emissiveIntensity: 0.55,
        roughness: 0.35,
        metalness: 0.75,
        transparent: true,
      }),
    );
    const stripeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6ce0f0,
        emissive: 0x6ce0f0,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.4,
        transparent: true,
      }),
    );

    const cyl = new THREE.Mesh(supCylGeo, bodyMat);
    cyl.position.y = 0.14;
    cyl.rotation.y = 0.45;
    const stripe = new THREE.Mesh(supStripeGeo, stripeMat);
    stripe.position.y = 0.14;
    stripe.rotation.y = 0.45;
    group.add(cyl, stripe);

    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x6ce0f0,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(supRingGeo, ringMat);
    ring.position.y = 0.04;
    ring.renderOrder = 8;
    group.add(ring);

    const beaconMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x8ef0ff,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 0.66;
    beacon.scale.setScalar(0.88);
    beacon.renderOrder = 14;
    group.add(beacon);

    root.add(group);
    suppressorVisuals.push({
      id: sup.id,
      x: sup.x,
      z: sup.z,
      floor: sup.floor,
      group,
      beacon,
      ring,
      bodyMats: [bodyMat, stripeMat],
      glowMats: [ringMat, beaconMat],
      baseY,
      beaconBaseY: 0.66,
    });
  }

  // --- 3. Dynamic Guard .45 Drops ---
  const dropVisualMap = new Map<string, DropVisual>();
  const ensureDropVisual = (id: string): DropVisual => {
    const existing = dropVisualMap.get(id);
    if (existing) return existing;

    const group = new THREE.Group();
    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x26313c,
        emissive: 0x3b5368,
        emissiveIntensity: 0.55,
        roughness: 0.32,
        metalness: 0.78,
        transparent: true,
      }),
    );
    const slide = new THREE.Mesh(dropSlideGeo, bodyMat);
    slide.position.set(0.02, 0.06, -0.02);
    const grip = new THREE.Mesh(dropGripGeo, bodyMat);
    grip.position.set(-0.08, 0.055, 0.06);
    grip.rotation.y = 0.25;
    group.add(slide, grip);

    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xc8dce8,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(dropRingGeo, ringMat);
    ring.position.y = 0.04;
    ring.renderOrder = 7;
    group.add(ring);

    const glintMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xdff0fa,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    const glint = new THREE.Mesh(dropGlintGeo, glintMat);
    glint.position.y = 0.34;
    glint.renderOrder = 13;
    group.add(glint);

    root.add(group);
    const visual: DropVisual = { group, ring, ringMat, glint, glintMat, bodyMat };
    dropVisualMap.set(id, visual);
    return visual;
  };

  let clock = 0;

  const updateStaticVisuals = (
    list: readonly StaticBeaconVisual[],
    isCollected: (id: string) => boolean,
    focusBlend: number,
    getCutawayOpacity: (x: number, z: number, floor: FloorLevel) => number,
  ) => {
    const focusActive = focusBlend > 0.05;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2);

    for (const v of list) {
      if (isCollected(v.id)) {
        v.group.visible = false;
        continue;
      }
      const cutOp = getCutawayOpacity(v.x, v.z, v.floor);
      const effectiveOp = focusActive ? Math.max(cutOp, 0.72 * focusBlend) : cutOp;
      v.group.visible = effectiveOp > 0.04;
      if (!v.group.visible) continue;

      for (const m of v.bodyMats) {
        m.opacity = cutOp;
        m.depthTest = true;
      }
      v.glowMats[0].opacity = effectiveOp * (0.42 + pulse * 0.42);
      v.glowMats[0].depthTest = !focusActive;
      v.glowMats[1].opacity = effectiveOp * (0.72 + pulse * 0.26);
      v.glowMats[1].depthTest = !focusActive;

      v.ring.scale.setScalar(0.92 + pulse * 0.14);
      v.beacon.position.y = v.beaconBaseY + Math.sin(clock * 3.1 + v.x) * 0.08;
      v.beacon.rotation.y = clock * 1.9 + v.z;
    }
  };

  // --- 2b. Tool / Weapon / First-Aid pickups (M3) ---
  const toolVisuals: StaticBeaconVisual[] = [];
  for (const tool of compound.tools ?? []) {
    const colorMap: Record<string, number> = {
      wireCutters: 0xd0dce6,
      lighter: 0xffa94d,
      firstAid: 0x38d97c,
      signature9mm: 0xf5b342,
      reconDrone: 0x62e5ff,
      sniper: 0x9ec5e6,
      gadgetCrate: 0x6ce0f0,
    };
    const accentHex = colorMap[tool.kind] ?? 0x6ce0f0;
    const baseY = tool.floor === 1 ? 3.52 : 0;

    const group = new THREE.Group();
    group.position.set(tool.x, baseY, tool.z);

    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.48,
        roughness: 0.4,
        metalness: 0.45,
        transparent: true,
      }),
    );
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.22, 0.34)),
      bodyMat,
    );
    body.position.y = 0.22;
    group.add(body);

    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(ammoRingGeo, ringMat);
    ring.position.y = 0.04;
    ring.renderOrder = 8;
    group.add(ring);

    const beaconMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 0.85;
    beacon.renderOrder = 14;
    group.add(beacon);

    root.add(group);
    toolVisuals.push({
      id: tool.id,
      x: tool.x,
      z: tool.z,
      floor: tool.floor,
      group,
      beacon,
      ring,
      bodyMats: [bodyMat],
      glowMats: [ringMat, beaconMat],
      baseY,
      beaconBaseY: 0.85,
    });
  }

  // Propane fuse warning ring pool
  const fuseRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff5a36,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const fuseRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.65, 0.92, 28).rotateX(-Math.PI / 2)),
    fuseRingMat,
  );
  fuseRing.visible = false;
  fuseRing.renderOrder = 15;
  root.add(fuseRing);

  return {
    root,

    update({ loadout, focusBlend, getCutawayOpacity, fusingBreaches, dt }) {
      clock += Math.max(0, dt);

      updateStaticVisuals(
        ammoVisuals,
        (id) => loadout.isAmmoBoxCollected(id),
        focusBlend,
        getCutawayOpacity,
      );
      updateStaticVisuals(
        suppressorVisuals,
        (id) => loadout.isSuppressorCollected(id),
        focusBlend,
        getCutawayOpacity,
      );
      updateStaticVisuals(
        toolVisuals,
        (id) => loadout.isToolCollected(id),
        focusBlend,
        getCutawayOpacity,
      );

      if (fusingBreaches && fusingBreaches.length > 0) {
        const fb = fusingBreaches[0];
        fuseRing.visible = true;
        fuseRing.position.set(fb.x, fb.floor === 1 ? 3.55 : 0.08, fb.z);
        const fastPulse = 0.5 + 0.5 * Math.sin(clock * 24);
        fuseRing.scale.setScalar(0.8 + fastPulse * 0.65);
        fuseRingMat.opacity = 0.45 + fastPulse * 0.5;
      } else {
        fuseRing.visible = false;
      }

      const drops = loadout.getDrops();
      const seenIds = new Set<string>();
      const pulse = 0.5 + 0.5 * Math.sin(clock * 5.0);
      const focusActive = focusBlend > 0.05;

      for (const d of drops) {
        seenIds.add(d.id);
        const vis = ensureDropVisual(d.id);
        if (d.collected) {
          vis.group.visible = false;
          continue;
        }
        const cutOp = getCutawayOpacity(d.x, d.z, d.floor);
        const effectiveOp = focusActive ? Math.max(cutOp, 0.55 * focusBlend) : cutOp;
        vis.group.visible = effectiveOp > 0.04;
        if (!vis.group.visible) continue;

        vis.group.position.set(d.x, d.floor === 1 ? 3.52 : 0, d.z);
        vis.bodyMat.opacity = cutOp;
        vis.ringMat.opacity = effectiveOp * (0.35 + pulse * 0.35);
        vis.ringMat.depthTest = !focusActive;
        vis.ring.scale.setScalar(0.92 + pulse * 0.12);
        vis.glintMat.opacity = effectiveOp * (0.62 + pulse * 0.3);
        vis.glintMat.depthTest = !focusActive;
        vis.glint.position.y = 0.32 + Math.sin(clock * 3.8 + d.x) * 0.05;
        vis.glint.rotation.y = clock * 2.4;
      }

      for (const [id, vis] of dropVisualMap) {
        if (!seenIds.has(id)) {
          vis.group.visible = false;
        }
      }
    },

    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      dropVisualMap.clear();
      root.clear();
    },
  };
}
