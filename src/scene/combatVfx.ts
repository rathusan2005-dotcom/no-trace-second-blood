import * as THREE from 'three';
import type { FloorLevel } from '../types/compound';

export interface CombatVfxVisual {
  readonly root: THREE.Group;
  spawnMuzzleFlash(x: number, y: number, z: number, yaw: number, isGuard?: boolean): void;
  spawnBrassCasing(x: number, y: number, z: number, yaw: number, floorY: number): void;
  spawnImpactSparks(
    x: number,
    y: number,
    z: number,
    incomingYaw: number,
    kind: 'wall' | 'metal' | 'camera',
  ): void;
  spawnBloodSplatter(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    floor: FloorLevel,
    floorY: number,
    lethal: boolean,
  ): void;
  spawnBloodDragStreak(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    floor: FloorLevel,
    persistInSnow: boolean,
  ): void;
  spawnExplosion(x: number, y: number, z: number, radius?: number): void;
  update(
    dt: number,
    getCutawayOpacity?: (x: number, z: number, floor: FloorLevel) => number,
  ): void;
  reset(): void;
  dispose(): void;
}

interface FlashEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface CasingEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  vz: number;
  floorY: number;
  bounces: number;
  age: number;
  life: number;
  spinX: number;
  spinZ: number;
  active: boolean;
}

interface SparkEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

interface DropletEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  floorY: number;
  age: number;
  life: number;
  active: boolean;
}

interface BloodDecalEntry {
  group: THREE.Group;
  mats: THREE.MeshBasicMaterial[];
  x: number;
  z: number;
  floor: FloorLevel;
}

interface BloodDragDecalEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  floor: FloorLevel;
  persist: boolean;
  age: number;
  life: number;
}

interface ExplosionCubeEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  isSmoke: boolean;
  baseScale: number;
  active: boolean;
}

interface ExplosionFlashEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
  active: boolean;
}

interface ScorchDecalEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const MAX_CASINGS = 16;
const MAX_SPARKS = 40;
const MAX_DROPLETS = 28;
const MAX_BLOOD_DECALS = 24;
const MAX_EXPLOSION_FLAMES = 32;
const MAX_EXPLOSION_SMOKE = 20;
const MAX_EXPLOSION_FLASHES = 4;
const MAX_SCORCH_DECALS = 16;
export const MAX_BLOOD_DRAG_DECALS = 180;

export function createCombatVfxVisual(): CombatVfxVisual {
  const root = new THREE.Group();
  root.name = 'combat-vfx-root';

  // Single pooled transient muzzle flash light (zero permanent light cost)
  const flashLight = new THREE.PointLight(0xffcb72, 0, 7.5, 2.0);
  flashLight.castShadow = false;
  root.add(flashLight);
  let flashLightLife = 0;

  // Shared geometries
  const flashGeo = new THREE.ConeGeometry(0.18, 0.42, 6);
  flashGeo.rotateX(Math.PI / 2);
  const casingGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.09, 6);
  const sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.14);
  const dropletGeo = new THREE.BoxGeometry(0.065, 0.065, 0.065);
  const decalMainGeo = new THREE.CircleGeometry(1, 10);
  decalMainGeo.rotateX(-Math.PI / 2);
  const flameCubeGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  const smokeCubeGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
  const expFlashGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
  const scorchGeo = new THREE.CircleGeometry(1.5, 16);
  scorchGeo.rotateX(-Math.PI / 2);

  // Flash pool (small ring of 4)
  const flashes: FlashEntry[] = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(flashGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 24;
    root.add(mesh);
    flashes.push({ mesh, mat, life: 0, maxLife: 0.065 });
  }
  let flashCursor = 0;

  // Brass casing pool
  const casings: CasingEntry[] = [];
  for (let i = 0; i < MAX_CASINGS; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      emissive: 0x5c420e,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.9,
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(casingGeo, mat);
    mesh.visible = false;
    root.add(mesh);
    casings.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      floorY: 0,
      bounces: 0,
      age: 0,
      life: 2.8,
      spinX: 0,
      spinZ: 0,
      active: false,
    });
  }
  let casingCursor = 0;

  // Spark pool
  const sparks: SparkEntry[] = [];
  for (let i = 0; i < MAX_SPARKS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 21;
    root.add(mesh);
    sparks.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 0.3,
      active: false,
    });
  }
  let sparkCursor = 0;

  // Flying blood droplets pool (visual-only)
  const droplets: DropletEntry[] = [];
  for (let i = 0; i < MAX_DROPLETS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x7a141f,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(dropletGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 12;
    root.add(mesh);
    droplets.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      floorY: 0,
      age: 0,
      life: 0.28,
      active: false,
    });
  }
  let dropletCursor = 0;

  // Persistent visual-only floor blood splatter decals (capped ring buffer)
  const bloodDecals: BloodDecalEntry[] = [];
  const bloodDragDecals: BloodDragDecalEntry[] = [];
  const dragStreakGeo = new THREE.PlaneGeometry(0.32, 0.44);
  dragStreakGeo.rotateX(-Math.PI / 2);

  const clearBloodDecals = () => {
    for (const d of bloodDecals) {
      root.remove(d.group);
      for (const m of d.mats) m.dispose();
    }
    bloodDecals.length = 0;
  };

  const clearBloodDragDecals = () => {
    for (const d of bloodDragDecals) {
      root.remove(d.mesh);
      d.mat.dispose();
    }
    bloodDragDecals.length = 0;
  };

  // Pre-allocated retro pixel explosion pools (zero runtime shader hitches)
  const expFlames: ExplosionCubeEntry[] = [];
  for (let i = 0; i < MAX_EXPLOSION_FLAMES; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? 0xffe066 : i % 3 === 1 ? 0xff6b1a : 0xe02424,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(flameCubeGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 22;
    root.add(mesh);
    expFlames.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 0.55,
      isSmoke: false,
      baseScale: 1,
      active: false,
    });
  }
  let flameCursor = 0;

  const expSmoke: ExplosionCubeEntry[] = [];
  for (let i = 0; i < MAX_EXPLOSION_SMOKE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0x202730 : 0x2f3842,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(smokeCubeGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 20;
    root.add(mesh);
    expSmoke.push({
      mesh,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 1.15,
      isSmoke: true,
      baseScale: 1,
      active: false,
    });
  }
  let smokeCursor = 0;

  const expFlashes: ExplosionFlashEntry[] = [];
  for (let i = 0; i < MAX_EXPLOSION_FLASHES; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(expFlashGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 25;
    root.add(mesh);
    expFlashes.push({ mesh, mat, age: 0, life: 0.24, maxScale: 2.6, active: false });
  }
  let expFlashCursor = 0;

  const scorchDecals: ScorchDecalEntry[] = [];
  const clearScorchDecals = () => {
    for (const s of scorchDecals) {
      root.remove(s.mesh);
      s.mat.dispose();
    }
    scorchDecals.length = 0;
  };

  return {
    root,

    spawnMuzzleFlash(x, y, z, yaw, isGuard = false) {
      const f = flashes[flashCursor];
      flashCursor = (flashCursor + 1) % flashes.length;
      f.mesh.position.set(x, y, z);
      f.mesh.rotation.set(0, yaw, Math.random() * Math.PI * 2);
      const scale = isGuard ? 1.25 : 0.9;
      f.mesh.scale.set(scale, scale, scale * (0.9 + Math.random() * 0.35));
      f.mat.color.setHex(isGuard ? 0xffaa44 : 0xffe49c);
      f.mat.opacity = 0.95;
      f.mesh.visible = true;
      f.maxLife = isGuard ? 0.075 : 0.055;
      f.life = f.maxLife;

      flashLight.position.set(x, y + 0.1, z);
      flashLight.color.setHex(isGuard ? 0xffa642 : 0xffdf99);
      flashLight.intensity = isGuard ? 26 : 16;
      flashLightLife = 0.065;
    },

    spawnBrassCasing(x, y, z, yaw, floorY) {
      const c = casings[casingCursor];
      casingCursor = (casingCursor + 1) % casings.length;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const spd = 1.65 + Math.random() * 0.9;
      c.mesh.position.set(x + rightX * 0.25, y, z + rightZ * 0.25);
      c.mesh.rotation.set(Math.random(), Math.random(), Math.random());
      c.mesh.visible = true;
      c.mat.opacity = 1;
      c.vx = rightX * spd + (Math.random() - 0.5) * 0.45;
      c.vy = 2.0 + Math.random() * 0.85;
      c.vz = rightZ * spd + (Math.random() - 0.5) * 0.45;
      c.floorY = floorY + 0.03;
      c.bounces = 0;
      c.age = 0;
      c.life = 2.8;
      c.spinX = 11 + Math.random() * 9;
      c.spinZ = 8 + Math.random() * 7;
      c.active = true;
    },

    spawnImpactSparks(x, y, z, incomingYaw, kind) {
      const count = kind === 'camera' ? 12 : 8;
      const backYaw = incomingYaw + Math.PI;
      for (let i = 0; i < count; i++) {
        const s = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % sparks.length;
        const spread = (Math.random() - 0.5) * 1.45;
        const angle = backYaw + spread;
        const speed = 2.4 + Math.random() * 3.8;
        s.mesh.position.set(x, y, z);
        s.mesh.rotation.set(0, angle, 0);
        s.mesh.visible = true;
        s.mat.color.setHex(
          kind === 'camera' && i % 2 === 0 ? 0x8ceeff : 0xffb84d,
        );
        s.mat.opacity = 1;
        s.vx = Math.sin(angle) * speed;
        s.vy = 1.4 + Math.random() * 2.8;
        s.vz = Math.cos(angle) * speed;
        s.age = 0;
        s.life = 0.24 + Math.random() * 0.14;
        s.active = true;
      }
    },

    spawnBloodSplatter(x, y, z, dirX, dirZ, floor, floorY, lethal) {
      // Visual-only crimson droplets flying along shot vector (rain washes away)
      const norm = Math.hypot(dirX, dirZ) || 1;
      const nx = dirX / norm;
      const nz = dirZ / norm;
      const baseAngle = Math.atan2(nx, nz);

      const dropCount = lethal ? 10 : 7;
      for (let i = 0; i < dropCount; i++) {
        const d = droplets[dropletCursor];
        dropletCursor = (dropletCursor + 1) % droplets.length;
        const a = baseAngle + (Math.random() - 0.5) * 0.9;
        const spd = 2.2 + Math.random() * 3.1;
        d.mesh.position.set(x, y, z);
        d.mesh.visible = true;
        d.mat.color.setHex(i % 2 === 0 ? 0x6e0f1a : 0x8f1826);
        d.mat.opacity = 0.9;
        d.vx = Math.sin(a) * spd;
        d.vy = 0.8 + Math.random() * 1.9;
        d.vz = Math.cos(a) * spd;
        d.floorY = floorY + 0.025;
        d.age = 0;
        d.life = 0.26 + Math.random() * 0.1;
        d.active = true;
      }

      // Persistent directional floor pool / splatter decal
      if (bloodDecals.length >= MAX_BLOOD_DECALS) {
        const oldest = bloodDecals.shift();
        if (oldest) {
          root.remove(oldest.group);
          for (const m of oldest.mats) m.dispose();
        }
      }

      const group = new THREE.Group();
      const offsetDist = lethal ? 0.55 : 0.42;
      const px = x + nx * offsetDist;
      const pz = z + nz * offsetDist;
      group.position.set(px, floorY + 0.022, pz);
      group.rotation.y = baseAngle;

      const mats: THREE.MeshBasicMaterial[] = [];
      const mainMat = new THREE.MeshBasicMaterial({
        color: 0x590d16,
        transparent: true,
        opacity: lethal ? 0.78 : 0.58,
        depthWrite: false,
      });
      mats.push(mainMat);

      const mainPool = new THREE.Mesh(decalMainGeo, mainMat);
      mainPool.scale.set(lethal ? 0.44 : 0.26, 1, lethal ? 0.76 : 0.48);
      mainPool.renderOrder = 3;
      group.add(mainPool);

      const streakMat = new THREE.MeshBasicMaterial({
        color: 0x78131f,
        transparent: true,
        opacity: lethal ? 0.72 : 0.52,
        depthWrite: false,
      });
      mats.push(streakMat);

      const satellites = lethal ? 4 : 2;
      for (let i = 0; i < satellites; i++) {
        const sm = new THREE.Mesh(decalMainGeo, streakMat);
        const sDist = 0.35 + Math.random() * 0.65;
        sm.position.set((Math.random() - 0.5) * 0.45, 0.002 + i * 0.0005, sDist);
        const r = 0.1 + Math.random() * 0.16;
        sm.scale.set(r, 1, r * (1.2 + Math.random() * 0.6));
        sm.renderOrder = 3;
        group.add(sm);
      }

      root.add(group);
      bloodDecals.push({ group, mats, x: px, z: pz, floor });
    },

    spawnBloodDragStreak(x, y, z, dirX, dirZ, floor, persistInSnow) {
      if (bloodDragDecals.length >= MAX_BLOOD_DRAG_DECALS) {
        const oldest = bloodDragDecals.shift();
        if (oldest) {
          root.remove(oldest.mesh);
          oldest.mat.dispose();
        }
      }
      const norm = Math.hypot(dirX, dirZ) || 1;
      const yaw = Math.atan2(dirX / norm, dirZ / norm);
      const mat = new THREE.MeshBasicMaterial({
        color: persistInSnow ? 0x8d101c : 0x691019,
        transparent: true,
        opacity: persistInSnow ? 0.78 : 0.62,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(dragStreakGeo, mat);
      mesh.position.set(x, y + 0.023, z);
      mesh.rotation.y = yaw + (Math.random() - 0.5) * 0.16;
      const wScale = 0.78 + Math.random() * 0.42;
      const lScale = 0.85 + Math.random() * 0.45;
      mesh.scale.set(wScale, 1, lScale);
      mesh.renderOrder = 3;
      root.add(mesh);
      bloodDragDecals.push({
        mesh,
        mat,
        x,
        z,
        floor,
        persist: persistInSnow,
        age: 0,
        life: 24,
      });
    },

    spawnExplosion(x, y, z, radius = 4.0) {
      const scaleFactor = Math.max(0.7, Math.min(1.6, radius / 4.0));

      // Bright additive core flash cube
      const fl = expFlashes[expFlashCursor];
      expFlashCursor = (expFlashCursor + 1) % expFlashes.length;
      fl.mesh.position.set(x, y + 0.8, z);
      fl.mesh.rotation.set(Math.random() * 0.4, Math.random() * Math.PI, Math.random() * 0.4);
      fl.mesh.scale.setScalar(0.8 * scaleFactor);
      fl.mat.opacity = 0.96;
      fl.mesh.visible = true;
      fl.age = 0;
      fl.life = 0.24;
      fl.maxScale = 2.6 * scaleFactor;
      fl.active = true;

      // Transient warm explosion light burst
      flashLight.position.set(x, y + 1.4, z);
      flashLight.color.setHex(0xff8a30);
      flashLight.intensity = 65;
      flashLightLife = 0.28;

      // 16 chunky retro-pixel flame cubes
      const flameColors = [0xffe066, 0xff6b1a, 0xe02424];
      for (let i = 0; i < 16; i++) {
        const f = expFlames[flameCursor];
        flameCursor = (flameCursor + 1) % expFlames.length;
        const a = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const spd = (2.2 + Math.random() * 4.4) * scaleFactor;
        f.mesh.position.set(
          x + Math.cos(a) * 0.22,
          y + 0.45 + Math.random() * 0.55,
          z + Math.sin(a) * 0.22,
        );
        f.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        f.mat.color.setHex(flameColors[i % 3]);
        f.mat.opacity = 0.96;
        f.vx = Math.cos(a) * spd;
        f.vy = (3.4 + Math.random() * 4.6) * scaleFactor;
        f.vz = Math.sin(a) * spd;
        f.age = 0;
        f.life = 0.42 + Math.random() * 0.22;
        f.baseScale = (0.85 + Math.random() * 0.95) * scaleFactor;
        f.mesh.scale.setScalar(f.baseScale);
        f.mesh.visible = true;
        f.active = true;
      }

      // 10 billowing dark charcoal smoke cubes
      for (let i = 0; i < 10; i++) {
        const sm = expSmoke[smokeCursor];
        smokeCursor = (smokeCursor + 1) % expSmoke.length;
        const a = Math.random() * Math.PI * 2;
        const spd = (0.7 + Math.random() * 1.9) * scaleFactor;
        sm.mesh.position.set(
          x + Math.cos(a) * 0.35,
          y + 0.5 + Math.random() * 0.65,
          z + Math.sin(a) * 0.35,
        );
        sm.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        sm.mat.opacity = 0.8;
        sm.vx = Math.cos(a) * spd;
        sm.vy = (2.0 + Math.random() * 2.2) * scaleFactor;
        sm.vz = Math.sin(a) * spd;
        sm.age = 0;
        sm.life = 0.9 + Math.random() * 0.35;
        sm.baseScale = (0.85 + Math.random() * 0.7) * scaleFactor;
        sm.mesh.scale.setScalar(sm.baseScale);
        sm.mesh.visible = true;
        sm.active = true;
      }

      // Persistent charred floor scorch decal
      if (scorchDecals.length >= MAX_SCORCH_DECALS) {
        const oldest = scorchDecals.shift();
        if (oldest) {
          root.remove(oldest.mesh);
          oldest.mat.dispose();
        }
      }
      const sMat = new THREE.MeshBasicMaterial({
        color: 0x0c1015,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sMesh = new THREE.Mesh(scorchGeo, sMat);
      sMesh.position.set(x, y + 0.028, z);
      sMesh.scale.setScalar(scaleFactor);
      sMesh.renderOrder = 3;
      root.add(sMesh);
      scorchDecals.push({ mesh: sMesh, mat: sMat });
    },

    update(dt, getCutawayOpacity) {
      const safeDt = Math.max(0, Math.min(0.1, dt));

      // Flash light decay
      if (flashLightLife > 0) {
        flashLightLife = Math.max(0, flashLightLife - safeDt);
        if (flashLightLife === 0) flashLight.intensity = 0;
      }

      // Muzzle flash meshes
      for (const f of flashes) {
        if (f.life <= 0) continue;
        f.life = Math.max(0, f.life - safeDt);
        if (f.life === 0) {
          f.mesh.visible = false;
        } else {
          f.mat.opacity = (f.life / f.maxLife) * 0.95;
        }
      }

      // Brass casings with gravity & floor bounces
      for (const c of casings) {
        if (!c.active) continue;
        c.age += safeDt;
        if (c.age >= c.life) {
          c.active = false;
          c.mesh.visible = false;
          continue;
        }
        if (c.mesh.position.y > c.floorY || c.vy > 0) {
          c.vy -= 9.8 * safeDt;
          c.mesh.position.x += c.vx * safeDt;
          c.mesh.position.y += c.vy * safeDt;
          c.mesh.position.z += c.vz * safeDt;
          c.mesh.rotation.x += c.spinX * safeDt;
          c.mesh.rotation.z += c.spinZ * safeDt;

          if (c.mesh.position.y <= c.floorY) {
            c.mesh.position.y = c.floorY;
            if (c.bounces < 2) {
              c.vy = -c.vy * 0.42;
              c.vx *= 0.62;
              c.vz *= 0.62;
              c.spinX *= 0.55;
              c.spinZ *= 0.55;
              c.bounces += 1;
            } else {
              c.vy = 0;
              c.vx = 0;
              c.vz = 0;
            }
          }
        }
        if (c.age > c.life - 0.6) {
          c.mat.opacity = Math.max(0, (c.life - c.age) / 0.6);
        }
      }

      // Impact sparks
      for (const s of sparks) {
        if (!s.active) continue;
        s.age += safeDt;
        if (s.age >= s.life) {
          s.active = false;
          s.mesh.visible = false;
          continue;
        }
        s.vy -= 11.5 * safeDt;
        s.mesh.position.x += s.vx * safeDt;
        s.mesh.position.y += s.vy * safeDt;
        s.mesh.position.z += s.vz * safeDt;
        s.mat.opacity = 1 - s.age / s.life;
      }

      // Blood droplets
      for (const d of droplets) {
        if (!d.active) continue;
        d.age += safeDt;
        if (d.age >= d.life) {
          d.active = false;
          d.mesh.visible = false;
          continue;
        }
        d.vy -= 10.5 * safeDt;
        d.mesh.position.x += d.vx * safeDt;
        d.mesh.position.y = Math.max(d.floorY, d.mesh.position.y + d.vy * safeDt);
        d.mesh.position.z += d.vz * safeDt;
        d.mat.opacity = (1 - d.age / d.life) * 0.9;
      }

      // Explosion core flash cubes
      for (const fl of expFlashes) {
        if (!fl.active) continue;
        fl.age += safeDt;
        if (fl.age >= fl.life) {
          fl.active = false;
          fl.mesh.visible = false;
          continue;
        }
        const t = fl.age / fl.life;
        const sc = 0.8 + (fl.maxScale - 0.8) * Math.sin(t * Math.PI * 0.5);
        fl.mesh.scale.setScalar(sc);
        fl.mat.opacity = Math.max(0, 1 - t) * 0.95;
      }

      // Retro pixel flame cubes
      for (const f of expFlames) {
        if (!f.active) continue;
        f.age += safeDt;
        if (f.age >= f.life) {
          f.active = false;
          f.mesh.visible = false;
          continue;
        }
        const t = f.age / f.life;
        f.vy -= 9.5 * safeDt;
        f.mesh.position.x += f.vx * safeDt;
        f.mesh.position.y = Math.max(0.16, f.mesh.position.y + f.vy * safeDt);
        f.mesh.position.z += f.vz * safeDt;
        f.mesh.rotation.x += 5.5 * safeDt;
        f.mesh.rotation.y += 4.2 * safeDt;
        f.mesh.scale.setScalar(f.baseScale * (1.15 - t * 0.72));
        f.mat.opacity = Math.max(0, 1 - t * t);
      }

      // Retro pixel smoke cubes
      for (const sm of expSmoke) {
        if (!sm.active) continue;
        sm.age += safeDt;
        if (sm.age >= sm.life) {
          sm.active = false;
          sm.mesh.visible = false;
          continue;
        }
        const t = sm.age / sm.life;
        sm.vx *= Math.pow(0.28, safeDt);
        sm.vz *= Math.pow(0.28, safeDt);
        sm.mesh.position.x += sm.vx * safeDt;
        sm.mesh.position.y += sm.vy * safeDt;
        sm.mesh.position.z += sm.vz * safeDt;
        sm.mesh.rotation.x += 1.8 * safeDt;
        sm.mesh.rotation.y += 1.4 * safeDt;
        sm.mesh.scale.setScalar(sm.baseScale * (0.85 + t * 1.45));
        sm.mat.opacity = Math.max(0, (1 - t) * 0.78);
      }

      // Sync persistent blood decal cutaway visibility
      if (getCutawayOpacity) {
        for (const decal of bloodDecals) {
          const cut = Math.max(0, Math.min(1, getCutawayOpacity(decal.x, decal.z, decal.floor)));
          decal.group.visible = cut > 0.04;
        }
      }

      // Fade non-snow drag streaks and sync cutaway visibility
      const rawDt = Math.max(0, dt);
      for (let i = bloodDragDecals.length - 1; i >= 0; i--) {
        const d = bloodDragDecals[i];
        if (!d.persist) {
          d.age += rawDt;
          if (d.age >= d.life) {
            root.remove(d.mesh);
            d.mat.dispose();
            bloodDragDecals.splice(i, 1);
            continue;
          }
          d.mat.opacity = 0.62 * (1 - d.age / d.life);
        }
        if (getCutawayOpacity) {
          const cut = Math.max(0, Math.min(1, getCutawayOpacity(d.x, d.z, d.floor)));
          d.mesh.visible = cut > 0.04;
        }
      }
    },

    reset() {
      flashLight.intensity = 0;
      flashLightLife = 0;
      for (const f of flashes) {
        f.life = 0;
        f.mesh.visible = false;
      }
      for (const c of casings) {
        c.active = false;
        c.mesh.visible = false;
      }
      for (const s of sparks) {
        s.active = false;
        s.mesh.visible = false;
      }
      for (const d of droplets) {
        d.active = false;
        d.mesh.visible = false;
      }
      clearBloodDecals();
      clearBloodDragDecals();
      clearScorchDecals();
      for (const fl of expFlashes) {
        fl.active = false;
        fl.mesh.visible = false;
      }
      for (const f of expFlames) {
        f.active = false;
        f.mesh.visible = false;
      }
      for (const sm of expSmoke) {
        sm.active = false;
        sm.mesh.visible = false;
      }
    },

    dispose() {
      clearBloodDecals();
      clearBloodDragDecals();
      clearScorchDecals();
      flashGeo.dispose();
      casingGeo.dispose();
      sparkGeo.dispose();
      dropletGeo.dispose();
      decalMainGeo.dispose();
      dragStreakGeo.dispose();
      flameCubeGeo.dispose();
      smokeCubeGeo.dispose();
      expFlashGeo.dispose();
      scorchGeo.dispose();
      for (const f of flashes) f.mat.dispose();
      for (const c of casings) c.mat.dispose();
      for (const s of sparks) s.mat.dispose();
      for (const d of droplets) d.mat.dispose();
      for (const fl of expFlashes) fl.mat.dispose();
      for (const f of expFlames) f.mat.dispose();
      for (const sm of expSmoke) sm.mat.dispose();
    },
  };
}
