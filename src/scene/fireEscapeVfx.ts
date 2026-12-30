import * as THREE from 'three';
import type { CompoundData } from '../types/compound';

export interface FireEscapeVfx {
  readonly root: THREE.Group;
  setActive(active: boolean): void;
  isActive(): boolean;
  update(elapsedSeconds: number, dt: number): void;
  reset(): void;
  dispose(): void;
}

const FLAME_COUNT = 64;
const SMOKE_COUNT = 48;

const ANCHORS: readonly [number, number][] = [
  [10.0, 11.0],
  [8.0, 7.0],
  [11.0, 4.5],
  [5.5, 9.5],
  [5.0, 3.0],
  [9.5, 1.0],
  [0.5, 8.5],
  [-3.0, 5.5],
  [-6.5, 9.5],
  [-2.5, 1.5],
  [-7.0, 2.0],
  [-1.0, -5.5],
  [6.0, -10.5],
  [-4.0, -10.5],
];

export function createFireEscapeVfx(compound: CompoundData): FireEscapeVfx {
  const root = new THREE.Group();
  root.name = 'fire-escape-vfx';
  // Keep root & PointLights permanently visible so Burn Level 42 never triggers a shader recompile.
  root.visible = true;

  const isM5 = Boolean(compound.mission5Burn);

  const coreLight = new THREE.PointLight(0xff6618, 0, 38, 1.45);
  coreLight.name = 'fire-light-core';
  coreLight.position.set(3.0, 3.8, 6.2);
  coreLight.visible = true;

  if (isM5) {
    root.add(coreLight);
  }

  const flameGeo = new THREE.BoxGeometry(0.55, 0.72, 0.55);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flameMesh = new THREE.InstancedMesh(flameGeo, flameMat, FLAME_COUNT);
  flameMesh.name = 'fire-escape-flames';
  flameMesh.frustumCulled = false;
  flameMesh.visible = false;

  const smokeGeo = new THREE.BoxGeometry(0.95, 0.85, 0.95);
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x1e2228,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
  smokeMesh.name = 'fire-escape-smoke';
  smokeMesh.frustumCulled = false;
  smokeMesh.visible = false;

  const flamePalette = [0xffe066, 0xff7b1c, 0xe8321c];
  const color = new THREE.Color();
  for (let i = 0; i < FLAME_COUNT; i++) {
    color.setHex(flamePalette[i % flamePalette.length]);
    flameMesh.setColorAt(i, color);
  }
  if (flameMesh.instanceColor) flameMesh.instanceColor.needsUpdate = true;

  if (isM5) {
    root.add(flameMesh, smokeMesh);
  }

  const dummy = new THREE.Object3D();
  let active = false;
  let ramp = 0;

  return {
    root,

    setActive(next: boolean) {
      active = Boolean(next) && isM5;
      if (active) {
        flameMesh.visible = true;
        smokeMesh.visible = true;
      }
    },

    isActive() {
      return active;
    },

    update(elapsedSeconds: number, dt: number) {
      if (!isM5) return;
      const safeDt = Math.max(0, Math.min(0.1, dt));
      if (!active && ramp <= 0.001) {
        ramp = 0;
        flameMesh.visible = false;
        smokeMesh.visible = false;
        coreLight.intensity = 0;
        return;
      }

      const target = active ? 1 : 0;
      const speed = active ? 0.5 : 2.0;
      ramp += (target - ramp) * Math.min(1, safeDt * speed * 2.2);
      if (!active && ramp < 0.01) {
        ramp = 0;
        flameMesh.visible = false;
        smokeMesh.visible = false;
        coreLight.intensity = 0;
        return;
      }

      const flickA = 0.84 + 0.16 * Math.sin(elapsedSeconds * 11.4);
      coreLight.intensity = 85 * ramp * flickA;

      for (let i = 0; i < FLAME_COUNT; i++) {
        const [ax, az] = ANCHORS[i % ANCHORS.length];
        const phase = (elapsedSeconds * (1.2 + (i % 5) * 0.25) + i * 0.71) % 1;
        const ox = Math.sin(i * 2.7 + elapsedSeconds * 1.4) * 1.35;
        const oz = Math.cos(i * 1.9 + elapsedSeconds * 1.1) * 1.35;
        const s = (0.55 + Math.sin(phase * Math.PI) * 1.1) * ramp;
        dummy.position.set(ax + ox, 0.25 + phase * 2.1, az + oz);
        dummy.rotation.set(phase * 1.2, elapsedSeconds * 2.6 + i, phase * 0.8);
        dummy.scale.set(s, s * (1.0 + (1 - phase) * 0.6), s);
        dummy.updateMatrix();
        flameMesh.setMatrixAt(i, dummy.matrix);
      }
      flameMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < SMOKE_COUNT; i++) {
        const [ax, az] = ANCHORS[i % ANCHORS.length];
        const phase = (elapsedSeconds * (0.35 + (i % 4) * 0.08) + i * 0.53) % 1;
        const ox = Math.sin(i * 3.1) * 1.6 + phase * 0.6;
        const oz = Math.cos(i * 2.3) * 1.6 - phase * 0.4;
        const s = (0.7 + phase * 1.45) * ramp;
        dummy.position.set(ax + ox, 1.35 + phase * 3.8, az + oz);
        dummy.rotation.set(elapsedSeconds * 0.4 + i, elapsedSeconds * 0.6, i);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        smokeMesh.setMatrixAt(i, dummy.matrix);
      }
      smokeMesh.instanceMatrix.needsUpdate = true;
    },

    reset() {
      active = false;
      ramp = 0;
      flameMesh.visible = false;
      smokeMesh.visible = false;
      coreLight.intensity = 0;
    },

    dispose() {
      flameGeo.dispose();
      flameMat.dispose();
      smokeGeo.dispose();
      smokeMat.dispose();
    },
  };
}
