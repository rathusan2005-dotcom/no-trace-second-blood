import * as THREE from 'three';
import type { AimLaserResult } from '../game/combat';
import type { GuardShotEvent } from '../game/guards';
import type { ActiveLureProjectile, ActiveSoundRing, LurePreview } from '../game/lure';

interface ActiveTracer {
  object: THREE.Object3D;
  mat: THREE.LineBasicMaterial | THREE.MeshBasicMaterial;
  geo: THREE.BufferGeometry;
  elapsed: number;
  duration: number;
  peakOpacity: number;
}

export interface AffectedGuardHint {
  x: number;
  y: number;
  z: number;
}

export interface ThrowPreviewLike {
  arcPoints: readonly { x: number; y: number; z: number }[];
  targetX: number;
  targetY: number;
  targetZ: number;
  radius: number;
}

export interface StealthEffectsVisual {
  readonly root: THREE.Group;
  spawnTracer(shot: GuardShotEvent): void;
  spawnPlayerTracer(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    heavy?: boolean,
  ): void;
  spawnEmpTracer(
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
  ): void;
  setAimLaser(laser: AimLaserResult | null, mode?: 'pistol' | 'loud' | 'emp'): void;
  setLurePreview(
    preview: LurePreview | ThrowPreviewLike | null,
    affectedGuard: AffectedGuardHint | null,
    kind?: 'lure' | 'smoke',
  ): void;
  update(
    projectiles: readonly ActiveLureProjectile[],
    rings: readonly ActiveSoundRing[],
    upperCutawayOpacity: number,
    dt: number,
  ): void;
  reset(): void;
  dispose(): void;
}

const PREVIEW_ARC_POINTS = 21;
const PREVIEW_RING_SEGMENTS = 56;

export function createStealthEffectsVisual(): StealthEffectsVisual {
  const root = new THREE.Group();
  root.name = 'stealth-effects-root';

  const boltGeo = new THREE.OctahedronGeometry(0.14, 0);
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0xffc864,
    emissive: 0xaa6c18,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.85,
  });

  const ringGeo = new THREE.RingGeometry(0.92, 1.0, 48);
  ringGeo.rotateX(-Math.PI / 2);

  const thinRingGeo = new THREE.RingGeometry(0.96, 1.0, 48);
  thinRingGeo.rotateX(-Math.PI / 2);

  // --- HOLD-Q LURE AIM PREVIEW (parabolic arc + landing reticle + sound radius + guard ping) ---
  const previewGroup = new THREE.Group();
  previewGroup.visible = false;
  root.add(previewGroup);

  const arcPositions = new Float32Array(PREVIEW_ARC_POINTS * 3);
  const arcGeo = new THREE.BufferGeometry();
  const arcPosAttr = new THREE.BufferAttribute(arcPositions, 3);
  arcPosAttr.setUsage(THREE.DynamicDrawUsage);
  arcGeo.setAttribute('position', arcPosAttr);

  const arcMat = new THREE.LineDashedMaterial({
    color: 0x9ceeff,
    dashSize: 0.34,
    gapSize: 0.2,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const arcLine = new THREE.Line(arcGeo, arcMat);
  arcLine.frustumCulled = false;
  arcLine.renderOrder = 14;
  previewGroup.add(arcLine);

  const reticleOuterGeo = new THREE.RingGeometry(0.28, 0.38, 28);
  reticleOuterGeo.rotateX(-Math.PI / 2);
  const reticleMat = new THREE.MeshBasicMaterial({
    color: 0xffc864,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const reticleOuter = new THREE.Mesh(reticleOuterGeo, reticleMat);
  reticleOuter.renderOrder = 14;
  previewGroup.add(reticleOuter);

  const reticleDotGeo = new THREE.CircleGeometry(0.11, 18);
  reticleDotGeo.rotateX(-Math.PI / 2);
  const reticleDot = new THREE.Mesh(reticleDotGeo, reticleMat);
  reticleDot.renderOrder = 14;
  previewGroup.add(reticleDot);

  // Dashed floor preview of the Lure's sound radius
  const previewRingPts: THREE.Vector3[] = [];
  for (let i = 0; i <= PREVIEW_RING_SEGMENTS; i++) {
    const a = (i / PREVIEW_RING_SEGMENTS) * Math.PI * 2;
    previewRingPts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
  }
  const previewRingGeo = new THREE.BufferGeometry().setFromPoints(previewRingPts);
  const previewRingMat = new THREE.LineDashedMaterial({
    color: 0x7be0ef,
    dashSize: 0.55,
    gapSize: 0.35,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const previewSoundRing = new THREE.Line(previewRingGeo, previewRingMat);
  previewSoundRing.computeLineDistances();
  previewSoundRing.renderOrder = 9;
  previewGroup.add(previewSoundRing);

  // Subtle amber ring highlighting the guard that will be pulled if released now
  const targetGuardRingGeo = new THREE.RingGeometry(0.56, 0.72, 28);
  targetGuardRingGeo.rotateX(-Math.PI / 2);
  const targetGuardRingMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const targetGuardRing = new THREE.Mesh(targetGuardRingGeo, targetGuardRingMat);
  targetGuardRing.visible = false;
  targetGuardRing.renderOrder = 14;
  previewGroup.add(targetGuardRing);

  // --- SUPPRESSED PISTOL LIVE AIM LASER + TARGET LOCK DOT ---
  const laserPositions = new Float32Array(6);
  const laserGeo = new THREE.BufferGeometry();
  const laserPosAttr = new THREE.BufferAttribute(laserPositions, 3);
  laserPosAttr.setUsage(THREE.DynamicDrawUsage);
  laserGeo.setAttribute('position', laserPosAttr);
  const laserMat = new THREE.LineBasicMaterial({
    color: 0xff6b57,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const laserLine = new THREE.Line(laserGeo, laserMat);
  laserLine.frustumCulled = false;
  laserLine.visible = false;
  laserLine.renderOrder = 15;
  root.add(laserLine);

  // Thick flat ribbon laser for .45 (WebGL ignores LineBasicMaterial.linewidth on Mac/Chrome)
  const heavyLaserGeo = new THREE.PlaneGeometry(1, 0.052);
  heavyLaserGeo.rotateX(-Math.PI / 2);
  const heavyLaserMat = new THREE.MeshBasicMaterial({
    color: 0xffe042,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const heavyLaserMesh = new THREE.Mesh(heavyLaserGeo, heavyLaserMat);
  heavyLaserMesh.frustumCulled = false;
  heavyLaserMesh.visible = false;
  heavyLaserMesh.renderOrder = 15;
  root.add(heavyLaserMesh);

  const laserDotGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const laserDotMat = new THREE.MeshBasicMaterial({
    color: 0xff7b66,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  const laserDot = new THREE.Mesh(laserDotGeo, laserDotMat);
  laserDot.visible = false;
  laserDot.renderOrder = 16;
  root.add(laserDot);

  const boltMeshes = new Map<number, THREE.Mesh>();
  const ringMeshes = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  const tracers: ActiveTracer[] = [];

  const spawnTracer = (shot: GuardShotEvent) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(shot.fromX, shot.fromY, shot.fromZ),
      new THREE.Vector3(shot.toX, shot.toY, shot.toZ),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 18;
    root.add(line);
    tracers.push({ object: line, mat, geo, elapsed: 0, duration: 0.14, peakOpacity: 0.95 });
  };

  const spawnPlayerTracer = (
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    heavy = false,
  ) => {
    if (heavy) {
      const dx = toX - fromX;
      const dy = toY - fromY;
      const dz = toZ - fromZ;
      const len = Math.max(0.2, Math.hypot(dx, dz));
      const geo = new THREE.PlaneGeometry(len, 0.092);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe26b,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(fromX + dx * 0.5, fromY + dy * 0.5, fromZ + dz * 0.5);
      mesh.rotation.y = -Math.atan2(dz, dx);
      mesh.renderOrder = 18;
      root.add(mesh);
      tracers.push({ object: mesh, mat, geo, elapsed: 0, duration: 0.15, peakOpacity: 0.98 });
      return;
    }

    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(fromX, fromY, fromZ),
      new THREE.Vector3(toX, toY, toZ),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xffe49c,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 17;
    root.add(line);
    tracers.push({ object: line, mat, geo, elapsed: 0, duration: 0.11, peakOpacity: 0.95 });
  };

  const spawnEmpTracer = (
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
  ) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(fromX, fromY, fromZ),
      new THREE.Vector3(toX, toY, toZ),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color: 0x4ef2ff,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 19;
    root.add(line);
    tracers.push({ object: line, mat, geo, elapsed: 0, duration: 0.19, peakOpacity: 0.98 });
  };

  const setAimLaser = (laser: AimLaserResult | null, mode: 'pistol' | 'loud' | 'emp' = 'pistol') => {
    if (!laser) {
      laserLine.visible = false;
      heavyLaserMesh.visible = false;
      laserDot.visible = false;
      return;
    }

    if (mode === 'emp') {
      heavyLaserMesh.visible = false;
      laserLine.visible = true;
      laserPositions[0] = laser.fromX;
      laserPositions[1] = laser.fromY;
      laserPositions[2] = laser.fromZ;
      laserPositions[3] = laser.toX;
      laserPositions[4] = laser.toY;
      laserPositions[5] = laser.toZ;
      laserPosAttr.needsUpdate = true;

      const lockedCam = laser.hitKind === 'camera';
      laserMat.color.setHex(lockedCam ? 0x78f8ff : 0x4ef2ff);
      laserMat.opacity = lockedCam ? 0.85 : 0.44;
      laserDot.visible = laser.hitKind !== 'none';
      if (laserDot.visible) {
        laserDot.position.set(laser.toX, laser.toY, laser.toZ);
        laserDotMat.color.setHex(lockedCam ? 0x78f8ff : 0x4ef2ff);
        laserDot.scale.setScalar(lockedCam ? 1.45 : 0.78);
        laserDotMat.opacity = lockedCam ? 0.98 : 0.75;
      }
      return;
    }

    const lockedTarget = laser.hitKind === 'guard' || laser.hitKind === 'camera';
    if (mode === 'loud') {
      // Distinct 2x thicker yellow-to-red ribbon laser for .45
      laserLine.visible = false;
      heavyLaserMesh.visible = true;
      const dx = laser.toX - laser.fromX;
      const dy = laser.toY - laser.fromY;
      const dz = laser.toZ - laser.fromZ;
      const len = Math.max(0.05, Math.hypot(dx, dz));
      heavyLaserMesh.position.set(
        laser.fromX + dx * 0.5,
        laser.fromY + dy * 0.5,
        laser.fromZ + dz * 0.5,
      );
      heavyLaserMesh.scale.set(len, 1, 1);
      heavyLaserMesh.rotation.y = -Math.atan2(dz, dx);
      heavyLaserMat.color.setHex(lockedTarget ? 0xff2a36 : 0xffe042);
      heavyLaserMat.opacity = lockedTarget ? 0.86 : 0.56;

      laserDot.visible = laser.hitKind !== 'none';
      if (laserDot.visible) {
        laserDot.position.set(laser.toX, laser.toY, laser.toZ);
        laserDotMat.color.setHex(lockedTarget ? 0xff2a36 : 0xffea75);
        laserDot.scale.setScalar(lockedTarget ? 1.48 : 0.95);
        laserDotMat.opacity = lockedTarget ? 0.98 : 0.84;
      }
      return;
    }

    // Restored classic warm amber-to-red 1px laser for silenced 9MM
    heavyLaserMesh.visible = false;
    laserLine.visible = true;
    laserPositions[0] = laser.fromX;
    laserPositions[1] = laser.fromY;
    laserPositions[2] = laser.fromZ;
    laserPositions[3] = laser.toX;
    laserPositions[4] = laser.toY;
    laserPositions[5] = laser.toZ;
    laserPosAttr.needsUpdate = true;

    laserMat.color.setHex(lockedTarget ? 0xff3b45 : 0xff8a65);
    laserMat.opacity = lockedTarget ? 0.68 : 0.34;

    laserDot.visible = laser.hitKind !== 'none';
    if (laserDot.visible) {
      laserDot.position.set(laser.toX, laser.toY, laser.toZ);
      laserDotMat.color.setHex(lockedTarget ? 0xff2e38 : 0xffb36b);
      const scale = lockedTarget ? 1.25 : 0.72;
      laserDot.scale.setScalar(scale);
      laserDotMat.opacity = lockedTarget ? 0.96 : 0.72;
    }
  };

  const setLurePreview = (
    preview: LurePreview | ThrowPreviewLike | null,
    affectedGuard: AffectedGuardHint | null,
    kind: 'lure' | 'smoke' = 'lure',
  ) => {
    if (!preview) {
      previewGroup.visible = false;
      return;
    }
    previewGroup.visible = true;

    const isSmoke = kind === 'smoke';
    arcMat.color.setHex(isSmoke ? 0xcfe4ee : 0x9ceeff);
    reticleMat.color.setHex(isSmoke ? 0xcfe4ee : 0xffc864);
    previewRingMat.color.setHex(isSmoke ? 0xcfe4ee : 0x7be0ef);
    previewRingMat.opacity = isSmoke ? 0.68 : 0.45;

    const count = Math.min(PREVIEW_ARC_POINTS, preview.arcPoints.length);
    for (let i = 0; i < count; i++) {
      const pt = preview.arcPoints[i];
      arcPositions[i * 3] = pt.x;
      arcPositions[i * 3 + 1] = pt.y;
      arcPositions[i * 3 + 2] = pt.z;
    }
    arcPosAttr.needsUpdate = true;
    arcLine.computeLineDistances();

    const landY = preview.targetY + 0.06;
    reticleOuter.position.set(preview.targetX, landY, preview.targetZ);
    reticleDot.position.set(preview.targetX, landY + 0.004, preview.targetZ);

    const ringRadius = 'soundRadius' in preview ? preview.soundRadius : preview.radius;
    previewSoundRing.position.set(preview.targetX, landY - 0.005, preview.targetZ);
    previewSoundRing.scale.setScalar(ringRadius);
    previewSoundRing.computeLineDistances();

    if (affectedGuard) {
      targetGuardRing.visible = true;
      targetGuardRing.position.set(affectedGuard.x, affectedGuard.y + 0.065, affectedGuard.z);
    } else {
      targetGuardRing.visible = false;
    }
  };

  const reset = () => {
    previewGroup.visible = false;
    laserLine.visible = false;
    heavyLaserMesh.visible = false;
    laserDot.visible = false;

    for (const m of boltMeshes.values()) root.remove(m);
    boltMeshes.clear();

    for (const r of ringMeshes.values()) {
      root.remove(r.mesh);
      r.mat.dispose();
    }
    ringMeshes.clear();

    for (const t of tracers) {
      root.remove(t.object);
      t.geo.dispose();
      t.mat.dispose();
    }
    tracers.length = 0;
  };

  return {
    root,
    spawnTracer,
    spawnPlayerTracer,
    spawnEmpTracer,
    setAimLaser,
    setLurePreview,

    update(projectiles, rings, upperCutawayOpacity, dt) {
      const safeDt = Math.max(0, dt);

      // Sync thrown lure bolt meshes
      const activeBoltIds = new Set<number>();
      for (const p of projectiles) {
        activeBoltIds.add(p.id);
        let mesh = boltMeshes.get(p.id);
        if (!mesh) {
          mesh = new THREE.Mesh(boltGeo, boltMat);
          mesh.castShadow = true;
          root.add(mesh);
          boltMeshes.set(p.id, mesh);
        }
        mesh.position.set(p.x, p.y, p.z);
        mesh.rotation.x += safeDt * 14;
        mesh.rotation.y += safeDt * 18;
        mesh.visible = p.floor === 0 || upperCutawayOpacity > 0.05;
      }
      for (const [id, mesh] of boltMeshes.entries()) {
        if (!activeBoltIds.has(id)) {
          root.remove(mesh);
          boltMeshes.delete(id);
        }
      }

      // Sync expanding sound rings (lure, gunshot, and subtle sprint footsteps)
      const activeRingIds = new Set<number>();
      for (const r of rings) {
        activeRingIds.add(r.id);
        let entry = ringMeshes.get(r.id);
        if (!entry) {
          const color =
            r.kind === 'gunshot'
              ? 0xff5a45
              : r.kind === 'footstep'
                ? 0x9ec4d6
                : r.kind === 'emp'
                  ? 0x4ef2ff
                  : 0x7be0ef;
          const mat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(
            r.kind === 'footstep' ? thinRingGeo : ringGeo,
            mat,
          );
          mesh.renderOrder = r.kind === 'footstep' ? 6 : 8;
          root.add(mesh);
          entry = { mesh, mat };
          ringMeshes.set(r.id, entry);
        }
        const cutAlpha = r.floor === 1 ? upperCutawayOpacity : 1;
        entry.mesh.visible = cutAlpha > 0.04;
        entry.mesh.position.set(r.x, r.y + 0.055, r.z);
        entry.mesh.scale.setScalar(Math.max(0.1, r.currentRadius));
        const peakOpacity =
          r.kind === 'gunshot' ? 0.6 : r.kind === 'footstep' ? 0.22 : 0.85;
        entry.mat.opacity = r.opacity * peakOpacity * cutAlpha;
      }
      for (const [id, entry] of ringMeshes.entries()) {
        if (!activeRingIds.has(id)) {
          root.remove(entry.mesh);
          entry.mat.dispose();
          ringMeshes.delete(id);
        }
      }

      // Update short-lived bullet tracers
      for (let i = tracers.length - 1; i >= 0; i--) {
        const t = tracers[i];
        t.elapsed += safeDt;
        const frac = Math.min(1, t.elapsed / t.duration);
        t.mat.opacity = (1 - frac) * t.peakOpacity;
        if (frac >= 1) {
          root.remove(t.object);
          t.geo.dispose();
          t.mat.dispose();
          tracers.splice(i, 1);
        }
      }
    },

    reset,

    dispose() {
      reset();
      boltGeo.dispose();
      boltMat.dispose();
      ringGeo.dispose();
      thinRingGeo.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      reticleOuterGeo.dispose();
      reticleDotGeo.dispose();
      reticleMat.dispose();
      previewRingGeo.dispose();
      previewRingMat.dispose();
      targetGuardRingGeo.dispose();
      targetGuardRingMat.dispose();
      laserGeo.dispose();
      laserMat.dispose();
      heavyLaserGeo.dispose();
      heavyLaserMat.dispose();
      laserDotGeo.dispose();
      laserDotMat.dispose();
    },
  };
}
