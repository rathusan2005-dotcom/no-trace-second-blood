import * as THREE from 'three';
import type { SnowFootprint } from '../game/footprints';
import type { CompoundData, RectBounds } from '../types/compound';

export interface BreathSource {
  x: number;
  y: number;
  z: number;
  yaw: number;
  cold: boolean;
}

export interface AtmosphereSystem {
  root: THREE.Group;
  update(
    focusX: number,
    focusZ: number,
    dt: number,
    breathSources?: readonly BreathSource[],
  ): void;
  syncFootprints(
    prints: readonly SnowFootprint[],
    getCutawayOpacity?: (x: number, z: number, floor: 0 | 1) => number,
  ): void;
  dispose(): void;
}

const RAIN_COUNT = 240;
const SNOW_COUNT = 280;
const RIPPLE_COUNT = 36;
const MOTE_COUNT = 72;
const BREATH_COUNT = 36;
const FOOTPRINT_MAX = 220;
const RAIN_BOX_SIZE = 38;
const RAIN_TOP_Y = 14;
const WIND_VX = -2.2;
const WIND_VY = -14.5;
const WIND_VZ = 1.25;

const COLOR_SPRINT = 0x0b1624;
const COLOR_WALK = 0x1c3854;
const COLOR_GUARD = 0x5c7996;

function createBootPrintTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 64, 96);
  ctx.fillStyle = '#ffffff';
  // Forefoot pad (top half — facing +Z in world after rotation)
  ctx.beginPath();
  ctx.ellipse(32, 30, 19, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  // Distinct boot heel block (bottom half with arch gap)
  ctx.beginPath();
  ctx.roundRect(18, 62, 28, 22, 8);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSprintRimTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 64, 96);
  // Disturbed kicked-snow rim around permanent sprint tracks
  const grad = ctx.createRadialGradient(32, 48, 12, 32, 48, 42);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(32, 48, 29, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function isInsideAnyBuilding(x: number, z: number, footprints: readonly RectBounds[]): boolean {
  for (let i = 0; i < footprints.length; i++) {
    const fp = footprints[i];
    if (x >= fp.minX && x <= fp.maxX && z >= fp.minZ && z <= fp.maxZ) {
      return true;
    }
  }
  return false;
}

export function createAtmosphereSystem(compound: CompoundData): AtmosphereSystem {
  const root = new THREE.Group();
  root.name = 'atmosphere-root';

  const isSnow = compound.theme === 'alpineSnow';
  const rand = makeRng(8087);
  const footprints: RectBounds[] = compound.buildings.map((b) => b.footprint);
  const bounds = compound.bounds;

  // --- 1. PRECIPITATION (Rain streaks OR drifting Alpine snow flakes) ---
  const precipCount = isSnow ? SNOW_COUNT : RAIN_COUNT;
  const precipGeo = isSnow
    ? new THREE.OctahedronGeometry(0.068, 0)
    : new THREE.PlaneGeometry(0.024, 0.72);
  const precipMat = new THREE.MeshBasicMaterial({
    color: isSnow ? 0xeaf4ff : 0x8fb2c8,
    transparent: true,
    opacity: isSnow ? 0.62 : 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const precipMesh = new THREE.InstancedMesh(precipGeo, precipMat, precipCount);
  precipMesh.name = isSnow ? 'snow-flakes' : 'rain-streaks';
  precipMesh.frustumCulled = false;

  const rainX = new Float32Array(precipCount);
  const rainY = new Float32Array(precipCount);
  const rainZ = new Float32Array(precipCount);
  const rainSpeed = new Float32Array(precipCount);

  for (let i = 0; i < precipCount; i++) {
    rainX[i] = (rand() - 0.5) * RAIN_BOX_SIZE;
    rainY[i] = rand() * RAIN_TOP_Y;
    rainZ[i] = (rand() - 0.5) * RAIN_BOX_SIZE;
    rainSpeed[i] = isSnow ? 0.55 + rand() * 0.55 : 0.85 + rand() * 0.35;
  }

  // --- 2. EXTERIOR PUDDLE RIPPLE RINGS (disabled in alpineSnow) ---
  const rippleGeo = new THREE.RingGeometry(0.09, 0.112, 24);
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0x96bed4,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rippleMesh = new THREE.InstancedMesh(rippleGeo, rippleMat, RIPPLE_COUNT);
  rippleMesh.name = 'puddle-ripples';
  rippleMesh.frustumCulled = false;
  rippleMesh.visible = !isSnow;

  const rippleX = new Float32Array(RIPPLE_COUNT);
  const rippleZ = new Float32Array(RIPPLE_COUNT);
  const rippleAge = new Float32Array(RIPPLE_COUNT);
  const rippleLife = new Float32Array(RIPPLE_COUNT);

  const pickExteriorPoint = (outIdx: number) => {
    const spanX = bounds.maxX - bounds.minX - 2;
    const spanZ = bounds.maxZ - bounds.minZ - 2;
    for (let attempt = 0; attempt < 24; attempt++) {
      const px = bounds.minX + 1 + rand() * spanX;
      const pz = bounds.minZ + 1 + rand() * spanZ;
      if (!isInsideAnyBuilding(px, pz, footprints)) {
        rippleX[outIdx] = px;
        rippleZ[outIdx] = pz;
        return;
      }
    }
    rippleX[outIdx] = bounds.minX + 1.5;
    rippleZ[outIdx] = bounds.maxZ - 1.5;
  };

  for (let i = 0; i < RIPPLE_COUNT; i++) {
    pickExteriorPoint(i);
    rippleLife[i] = 0.65 + rand() * 0.45;
    rippleAge[i] = rand() * rippleLife[i];
  }

  // --- 3. DRIFTING MIST / DUST MOTES NEAR LIGHT POOLS ---
  const anchors = compound.lights.filter(
    (l) =>
      l.kind === 'sodium' ||
      l.kind === 'ledWhite' ||
      l.kind === 'crimson' ||
      l.kind === 'interior',
  );
  const moteBaseX = new Float32Array(MOTE_COUNT);
  const moteBaseY = new Float32Array(MOTE_COUNT);
  const moteBaseZ = new Float32Array(MOTE_COUNT);
  const motePhase = new Float32Array(MOTE_COUNT);
  const motePositions = new Float32Array(MOTE_COUNT * 3);

  for (let i = 0; i < MOTE_COUNT; i++) {
    const anchor =
      anchors.length > 0
        ? anchors[i % anchors.length]
        : { x: (bounds.minX + bounds.maxX) / 2, y: 2.5, z: (bounds.minZ + bounds.maxZ) / 2 };
    moteBaseX[i] = anchor.x + (rand() - 0.5) * 7.5;
    moteBaseY[i] = 0.7 + rand() * 3.4;
    moteBaseZ[i] = anchor.z + (rand() - 0.5) * 7.5;
    motePhase[i] = rand() * Math.PI * 2;
    motePositions[i * 3] = moteBaseX[i];
    motePositions[i * 3 + 1] = moteBaseY[i];
    motePositions[i * 3 + 2] = moteBaseZ[i];
  }

  const moteGeo = new THREE.BufferGeometry();
  const motePosAttr = new THREE.BufferAttribute(motePositions, 3);
  moteGeo.setAttribute('position', motePosAttr);
  const moteMat = new THREE.PointsMaterial({
    color: isSnow ? 0xe4f0fc : 0xc8d8e2,
    size: isSnow ? 0.16 : 0.14,
    transparent: true,
    opacity: isSnow ? 0.28 : 0.22,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.name = 'atmosphere-motes';

  // --- 4. COLD BREATH PUFFS (Alpine snow + Cold Block) ---
  const breathGeo = new THREE.OctahedronGeometry(0.11, 0);
  const breathMat = new THREE.MeshBasicMaterial({
    color: 0xeef7ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const breathMesh = new THREE.InstancedMesh(breathGeo, breathMat, BREATH_COUNT);
  breathMesh.name = 'cold-breath-puffs';
  breathMesh.frustumCulled = false;
  breathMesh.visible = isSnow;

  const breathX = new Float32Array(BREATH_COUNT);
  const breathY = new Float32Array(BREATH_COUNT);
  const breathZ = new Float32Array(BREATH_COUNT);
  const breathVx = new Float32Array(BREATH_COUNT);
  const breathVz = new Float32Array(BREATH_COUNT);
  const breathAge = new Float32Array(BREATH_COUNT);
  const breathLife = new Float32Array(BREATH_COUNT);
  let breathCursor = 0;
  let breathEmitTimer = 0;

  // --- 5. SNOW FOOTPRINT DECALS (instanced boot tracks synced from FootprintManager) ---
  const bootTex = createBootPrintTexture();
  const sprintRimTex = createSprintRimTexture();
  const tmpColor = new THREE.Color();

  const fpGeo = new THREE.PlaneGeometry(0.3, 0.5);
  fpGeo.rotateX(-Math.PI / 2);
  const fpMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: bootTex,
    transparent: true,
    opacity: 0.9,
    alphaTest: 0.06,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const fpMesh = new THREE.InstancedMesh(fpGeo, fpMat, FOOTPRINT_MAX);
  fpMesh.name = 'snow-footprints';
  fpMesh.frustumCulled = false;
  fpMesh.visible = isSnow;
  fpMesh.renderOrder = 5;
  for (let i = 0; i < FOOTPRINT_MAX; i++) {
    fpMesh.setColorAt(i, tmpColor.setHex(COLOR_WALK));
  }
  if (fpMesh.instanceColor) {
    fpMesh.instanceColor.needsUpdate = true;
  }

  const fpSprintRimGeo = new THREE.PlaneGeometry(0.42, 0.62);
  fpSprintRimGeo.rotateX(-Math.PI / 2);
  const fpSprintRimMat = new THREE.MeshBasicMaterial({
    color: 0x102235,
    map: sprintRimTex,
    transparent: true,
    opacity: 0.44,
    alphaTest: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const fpSprintRimMesh = new THREE.InstancedMesh(
    fpSprintRimGeo,
    fpSprintRimMat,
    FOOTPRINT_MAX,
  );
  fpSprintRimMesh.name = 'snow-footprints-sprint-rim';
  fpSprintRimMesh.frustumCulled = false;
  fpSprintRimMesh.visible = isSnow;
  fpSprintRimMesh.renderOrder = 4;

  root.add(precipMesh, rippleMesh, motePoints, breathMesh, fpSprintRimMesh, fpMesh);

  const dummy = new THREE.Object3D();
  const rainRotZ = Math.atan2(WIND_VX, -WIND_VY);
  const rainRotX = Math.atan2(-WIND_VZ, -WIND_VY);
  const halfBox = RAIN_BOX_SIZE * 0.5;
  let elapsed = 0;

  const update = (
    focusX: number,
    focusZ: number,
    dt: number,
    breathSources?: readonly BreathSource[],
  ) => {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    elapsed += safeDt;

    for (let i = 0; i < precipCount; i++) {
      const s = rainSpeed[i];
      if (isSnow) {
        rainX[i] += (-3.4 + Math.sin(elapsed * 1.1 + i) * 1.2) * s * safeDt;
        rainY[i] += -2.85 * s * safeDt;
        rainZ[i] += (1.9 + Math.cos(elapsed * 0.9 + i * 0.7) * 0.8) * s * safeDt;
      } else {
        rainX[i] += WIND_VX * s * safeDt;
        rainY[i] += WIND_VY * s * safeDt;
        rainZ[i] += WIND_VZ * s * safeDt;
      }

      if (rainY[i] < 0) {
        rainY[i] += RAIN_TOP_Y;
      }

      const relX = ((rainX[i] - focusX + halfBox) % RAIN_BOX_SIZE + RAIN_BOX_SIZE) % RAIN_BOX_SIZE - halfBox;
      const relZ = ((rainZ[i] - focusZ + halfBox) % RAIN_BOX_SIZE + RAIN_BOX_SIZE) % RAIN_BOX_SIZE - halfBox;
      const wx = focusX + relX;
      const wz = focusZ + relZ;

      const underRoof = isInsideAnyBuilding(wx, wz, footprints) && rainY[i] < 7.2;
      if (underRoof) {
        dummy.position.set(wx, -10, wz);
        dummy.scale.set(0, 0, 0);
      } else {
        dummy.position.set(wx, rainY[i], wz);
        if (isSnow) {
          dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
          dummy.scale.setScalar(0.75 + (i % 3) * 0.25);
        } else {
          dummy.rotation.set(rainRotX, 0.35, rainRotZ);
          dummy.scale.set(1, 1, 1);
        }
      }
      dummy.updateMatrix();
      precipMesh.setMatrixAt(i, dummy.matrix);
    }
    precipMesh.instanceMatrix.needsUpdate = true;

    if (!isSnow) {
      for (let i = 0; i < RIPPLE_COUNT; i++) {
        rippleAge[i] += safeDt;
        if (rippleAge[i] >= rippleLife[i]) {
          rippleAge[i] -= rippleLife[i];
          pickExteriorPoint(i);
        }
        const t = rippleAge[i] / rippleLife[i];
        const scale = 0.3 + t * 2.9;
        const fadeScale = t > 0.85 ? scale * (1 - (t - 0.85) / 0.15) : scale;
        dummy.position.set(rippleX[i], 0.026, rippleZ[i]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(fadeScale, 1, fadeScale);
        dummy.updateMatrix();
        rippleMesh.setMatrixAt(i, dummy.matrix);
      }
      rippleMesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < MOTE_COUNT; i++) {
      const p = motePhase[i];
      motePositions[i * 3] = moteBaseX[i] + Math.sin(elapsed * 0.42 + p) * 0.55;
      motePositions[i * 3 + 1] = moteBaseY[i] + Math.sin(elapsed * 0.65 + p * 1.3) * 0.28;
      motePositions[i * 3 + 2] = moteBaseZ[i] + Math.cos(elapsed * 0.38 + p * 0.8) * 0.55;
    }
    motePosAttr.needsUpdate = true;

    if (isSnow) {
      if (breathSources && breathSources.length > 0) {
        breathEmitTimer += safeDt;
        if (breathEmitTimer >= 0.45) {
          breathEmitTimer = 0;
          for (const src of breathSources) {
            if (!src.cold) continue;
            const idx = breathCursor;
            breathCursor = (breathCursor + 1) % BREATH_COUNT;
            const dx = Math.sin(src.yaw);
            const dz = Math.cos(src.yaw);
            breathX[idx] = src.x + dx * 0.25;
            breathY[idx] = src.y;
            breathZ[idx] = src.z + dz * 0.25;
            breathVx[idx] = dx * 0.55 - 0.25;
            breathVz[idx] = dz * 0.55 + 0.15;
            breathAge[idx] = 0;
            breathLife[idx] = 1.15;
          }
        }
      }
      for (let i = 0; i < BREATH_COUNT; i++) {
        if (breathLife[i] <= 0) {
          dummy.position.set(0, -20, 0);
          dummy.scale.set(0, 0, 0);
        } else {
          breathAge[i] += safeDt;
          if (breathAge[i] >= breathLife[i]) {
            breathLife[i] = 0;
            dummy.position.set(0, -20, 0);
            dummy.scale.set(0, 0, 0);
          } else {
            const t = breathAge[i] / breathLife[i];
            breathX[i] += breathVx[i] * safeDt;
            breathY[i] += 0.38 * safeDt;
            breathZ[i] += breathVz[i] * safeDt;
            const sc = (0.55 + t * 1.45) * Math.sin(t * Math.PI);
            dummy.position.set(breathX[i], breathY[i], breathZ[i]);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(Math.max(0, sc));
          }
        }
        dummy.updateMatrix();
        breathMesh.setMatrixAt(i, dummy.matrix);
      }
      breathMesh.instanceMatrix.needsUpdate = true;
    }
  };

  let hadFootprints = true;
  const syncFootprints = (
    prints: readonly SnowFootprint[],
    getCutawayOpacity?: (x: number, z: number, floor: 0 | 1) => number,
  ) => {
    if (!isSnow) return;
    if (prints.length === 0 && !hadFootprints) return;
    hadFootprints = prints.length > 0;
    const count = Math.min(FOOTPRINT_MAX, prints.length);
    for (let i = 0; i < FOOTPRINT_MAX; i++) {
      if (i >= count) {
        dummy.position.set(0, -20, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        fpMesh.setMatrixAt(i, dummy.matrix);
        fpSprintRimMesh.setMatrixAt(i, dummy.matrix);
      } else {
        const p = prints[i];
        const cut = getCutawayOpacity ? getCutawayOpacity(p.x, p.z, p.floor) : 1;
        if (cut < 0.05) {
          dummy.position.set(0, -20, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          fpMesh.setMatrixAt(i, dummy.matrix);
          fpSprintRimMesh.setMatrixAt(i, dummy.matrix);
        } else {
          const y = p.floor === 1 ? 3.56 : 0.045;
          if (p.permanent) {
            dummy.position.set(p.x, y, p.z);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.scale.set(1.22, 1, 1.22);
            dummy.updateMatrix();
            fpMesh.setMatrixAt(i, dummy.matrix);
            fpMesh.setColorAt(i, tmpColor.setHex(COLOR_SPRINT));

            dummy.position.set(p.x, y - 0.003, p.z);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.scale.set(1.18, 1, 1.18);
            dummy.updateMatrix();
            fpSprintRimMesh.setMatrixAt(i, dummy.matrix);
          } else if (p.isPlayer) {
            const fadeT = Math.max(0, Math.min(1, 1 - p.age / Math.max(0.01, p.fadeSec)));
            const sc = 0.42 + 0.62 * fadeT;
            dummy.position.set(p.x, y, p.z);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.scale.set(sc, 1, sc);
            dummy.updateMatrix();
            fpMesh.setMatrixAt(i, dummy.matrix);
            fpMesh.setColorAt(i, tmpColor.setHex(COLOR_WALK));

            dummy.position.set(0, -20, 0);
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            fpSprintRimMesh.setMatrixAt(i, dummy.matrix);
          } else {
            const fadeT = Math.max(0, Math.min(1, 1 - p.age / Math.max(0.01, p.fadeSec)));
            const sc = 0.78 * (0.45 + 0.55 * fadeT);
            dummy.position.set(p.x, y, p.z);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.scale.set(sc, 1, sc);
            dummy.updateMatrix();
            fpMesh.setMatrixAt(i, dummy.matrix);
            fpMesh.setColorAt(i, tmpColor.setHex(COLOR_GUARD));

            dummy.position.set(0, -20, 0);
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            fpSprintRimMesh.setMatrixAt(i, dummy.matrix);
          }
        }
      }
    }
    fpMesh.instanceMatrix.needsUpdate = true;
    if (fpMesh.instanceColor) {
      fpMesh.instanceColor.needsUpdate = true;
    }
    fpSprintRimMesh.instanceMatrix.needsUpdate = true;
  };

  // Seed initial instance matrices
  update((bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2, 0);
  syncFootprints([]);

  return {
    root,
    update,
    syncFootprints,
    dispose() {
      precipGeo.dispose();
      precipMat.dispose();
      rippleGeo.dispose();
      rippleMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      breathGeo.dispose();
      breathMat.dispose();
      fpGeo.dispose();
      fpMat.dispose();
      fpSprintRimGeo.dispose();
      fpSprintRimMat.dispose();
      bootTex?.dispose();
      sprintRimTex?.dispose();
    },
  };
}
