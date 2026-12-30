import * as THREE from 'three';
import type { ActiveSmokeCloud, ActiveSmokeProjectile } from '../game/smoke';
import type { FloorLevel } from '../types/compound';

export interface SmokeVisualManager {
  readonly root: THREE.Group;
  update(
    projectiles: readonly ActiveSmokeProjectile[],
    clouds: readonly ActiveSmokeCloud[],
    getCutawayOpacity: (x: number, z: number, floor: FloorLevel) => number,
    dt: number,
  ): void;
  reset(): void;
  dispose(): void;
}

interface PuffSpec {
  angle: number;
  distFrac: number;
  baseY: number;
  scaleX: number;
  scaleY: number;
  swirlSpeed: number;
  bobPhase: number;
  lightTone: boolean;
}

const PUFF_SPECS: readonly PuffSpec[] = [
  { angle: 0.0, distFrac: 0.0, baseY: 1.05, scaleX: 1.48, scaleY: 1.15, swirlSpeed: 0.25, bobPhase: 0.2, lightTone: true },
  { angle: 0.2, distFrac: 0.48, baseY: 0.85, scaleX: 1.28, scaleY: 0.96, swirlSpeed: 0.31, bobPhase: 1.1, lightTone: false },
  { angle: 1.35, distFrac: 0.56, baseY: 0.92, scaleX: 1.34, scaleY: 1.02, swirlSpeed: -0.22, bobPhase: 2.0, lightTone: true },
  { angle: 2.45, distFrac: 0.52, baseY: 0.78, scaleX: 1.24, scaleY: 0.9, swirlSpeed: 0.28, bobPhase: 3.1, lightTone: false },
  { angle: 3.6, distFrac: 0.58, baseY: 0.88, scaleX: 1.32, scaleY: 1.0, swirlSpeed: -0.27, bobPhase: 4.0, lightTone: true },
  { angle: 4.75, distFrac: 0.46, baseY: 0.82, scaleX: 1.22, scaleY: 0.92, swirlSpeed: 0.24, bobPhase: 5.2, lightTone: false },
  { angle: 5.5, distFrac: 0.68, baseY: 0.62, scaleX: 1.12, scaleY: 0.74, swirlSpeed: -0.19, bobPhase: 0.8, lightTone: false },
  { angle: 0.85, distFrac: 0.72, baseY: 0.58, scaleX: 1.08, scaleY: 0.7, swirlSpeed: 0.21, bobPhase: 2.7, lightTone: false },
  { angle: 2.0, distFrac: 0.7, baseY: 0.64, scaleX: 1.1, scaleY: 0.75, swirlSpeed: -0.2, bobPhase: 3.8, lightTone: true },
  { angle: 3.15, distFrac: 0.66, baseY: 0.6, scaleX: 1.14, scaleY: 0.72, swirlSpeed: 0.22, bobPhase: 4.6, lightTone: false },
  { angle: 4.3, distFrac: 0.3, baseY: 1.42, scaleX: 1.16, scaleY: 0.9, swirlSpeed: -0.32, bobPhase: 1.7, lightTone: true },
];

interface CloudVisualEntry {
  group: THREE.Group;
  puffs: THREE.Mesh[];
  lightMat: THREE.MeshStandardMaterial;
  darkMat: THREE.MeshStandardMaterial;
  ring: THREE.Line;
  ringMat: THREE.LineDashedMaterial;
}

export function createSmokeVisualManager(): SmokeVisualManager {
  const root = new THREE.Group();
  root.name = 'smoke-visuals-root';

  // Shared canister projectile geometry/materials
  const canGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.32, 10);
  const canBandGeo = new THREE.CylinderGeometry(0.116, 0.116, 0.08, 10);
  const canMat = new THREE.MeshStandardMaterial({
    color: 0x1e2830,
    roughness: 0.5,
    metalness: 0.65,
  });
  const canBandMat = new THREE.MeshBasicMaterial({
    color: 0x7be0ef,
  });

  // Shared low-poly smoke puff geometry (non-shadow-casting for 60 FPS)
  const puffGeo = new THREE.IcosahedronGeometry(1, 0);

  // Shared unit circle outline for exact LOS footprint readability
  const segs = 40;
  const ringPts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);

  const canisterMeshes = new Map<number, THREE.Group>();
  const cloudEntries = new Map<number, CloudVisualEntry>();
  let animTime = 0;

  const createCloudEntry = (): CloudVisualEntry => {
    const group = new THREE.Group();
    const lightMat = new THREE.MeshStandardMaterial({
      color: 0x9db5c2,
      emissive: 0x243440,
      emissiveIntensity: 0.35,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x6e8898,
      emissive: 0x182530,
      emissiveIntensity: 0.28,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const puffs: THREE.Mesh[] = [];
    for (const spec of PUFF_SPECS) {
      const m = new THREE.Mesh(puffGeo, spec.lightTone ? lightMat : darkMat);
      m.castShadow = false;
      m.receiveShadow = false;
      m.renderOrder = 10;
      group.add(m);
      puffs.push(m);
    }

    const ringMat = new THREE.LineDashedMaterial({
      color: 0xcfe4ee,
      dashSize: 0.2,
      gapSize: 0.14,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const ring = new THREE.Line(ringGeo, ringMat);
    ring.computeLineDistances();
    ring.position.y = 0.055;
    ring.renderOrder = 9;
    group.add(ring);

    root.add(group);
    return { group, puffs, lightMat, darkMat, ring, ringMat };
  };

  const removeCloudEntry = (entry: CloudVisualEntry) => {
    root.remove(entry.group);
    entry.lightMat.dispose();
    entry.darkMat.dispose();
    entry.ringMat.dispose();
  };

  const reset = () => {
    for (const g of canisterMeshes.values()) {
      root.remove(g);
    }
    canisterMeshes.clear();
    for (const entry of cloudEntries.values()) {
      removeCloudEntry(entry);
    }
    cloudEntries.clear();
  };

  return {
    root,

    update(projectiles, clouds, getCutawayOpacity, dt) {
      animTime += Math.max(0, dt);

      // Sync flying canisters
      const activeProjIds = new Set<number>();
      for (const p of projectiles) {
        activeProjIds.add(p.id);
        let group = canisterMeshes.get(p.id);
        if (!group) {
          group = new THREE.Group();
          const body = new THREE.Mesh(canGeo, canMat);
          const band = new THREE.Mesh(canBandGeo, canBandMat);
          group.add(body, band);
          root.add(group);
          canisterMeshes.set(p.id, group);
        }
        group.position.set(p.x, p.y, p.z);
        group.rotation.x += Math.max(0, dt) * 12;
        group.rotation.z += Math.max(0, dt) * 15;
        group.visible = getCutawayOpacity(p.x, p.z, p.floor) > 0.05;
      }
      for (const [id, g] of canisterMeshes.entries()) {
        if (!activeProjIds.has(id)) {
          root.remove(g);
          canisterMeshes.delete(id);
        }
      }

      // Sync active billowing smoke clouds
      const activeCloudIds = new Set<number>();
      for (const c of clouds) {
        activeCloudIds.add(c.id);
        let entry = cloudEntries.get(c.id);
        if (!entry) {
          entry = createCloudEntry();
          cloudEntries.set(c.id, entry);
        }
        const cut = Math.max(0, Math.min(1, getCutawayOpacity(c.x, c.z, c.floor)));
        const vis = cut * c.density;
        entry.group.visible = vis > 0.015;
        if (!entry.group.visible) continue;

        entry.group.position.set(c.x, c.y, c.z);
        entry.lightMat.opacity = 0.78 * vis;
        entry.darkMat.opacity = 0.84 * vis;

        const scaleBase = Math.max(0.3, c.radius / c.maxRadius);
        entry.ring.scale.setScalar(c.radius);
        entry.ring.computeLineDistances();
        entry.ringMat.opacity = 0.42 * vis;

        for (let i = 0; i < PUFF_SPECS.length; i++) {
          const spec = PUFF_SPECS[i];
          const puff = entry.puffs[i];
          const a = spec.angle + animTime * spec.swirlSpeed;
          const r = c.radius * spec.distFrac;
          const bob = Math.sin(animTime * 1.4 + spec.bobPhase) * 0.14;
          puff.position.set(
            Math.cos(a) * r,
            (spec.baseY + bob) * scaleBase,
            Math.sin(a) * r,
          );
          const breathe = 1 + 0.06 * Math.sin(animTime * 1.9 + spec.bobPhase);
          const sx = spec.scaleX * scaleBase * breathe;
          const sy = spec.scaleY * scaleBase * breathe;
          puff.scale.set(sx, sy, sx);
          puff.rotation.y = a * 0.65;
        }
      }
      for (const [id, entry] of cloudEntries.entries()) {
        if (!activeCloudIds.has(id)) {
          removeCloudEntry(entry);
          cloudEntries.delete(id);
        }
      }
    },

    reset,

    dispose() {
      reset();
      canGeo.dispose();
      canBandGeo.dispose();
      canMat.dispose();
      canBandMat.dispose();
      puffGeo.dispose();
      ringGeo.dispose();
    },
  };
}
