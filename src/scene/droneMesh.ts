import * as THREE from 'three';
import type { DroneState } from '../game/drone';

export interface DroneVisual {
  readonly root: THREE.Group;
  update(state: DroneState, dt: number): void;
  dispose(): void;
}

export function createDroneVisual(): DroneVisual {
  const root = new THREE.Group();
  root.name = 'recon-drone-root';
  root.visible = false;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const bodyGeo = new THREE.BoxGeometry(0.42, 0.12, 0.42);
  const armGeo = new THREE.BoxGeometry(0.92, 0.04, 0.06);
  const rotorGeo = new THREE.BoxGeometry(0.32, 0.015, 0.05);
  const ringGeo = new THREE.RingGeometry(0.55, 0.66, 28).rotateX(-Math.PI / 2);
  const groundReticleGeo = new THREE.RingGeometry(0.65, 0.78, 32).rotateX(-Math.PI / 2);
  geos.push(bodyGeo, armGeo, rotorGeo, ringGeo, groundReticleGeo);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x11171f,
    roughness: 0.42,
    metalness: 0.65,
  });
  const cyanMat = new THREE.MeshBasicMaterial({
    color: 0x62e5ff,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const reticleMat = new THREE.MeshBasicMaterial({
    color: 0x62e5ff,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mats.push(bodyMat, cyanMat, reticleMat);

  const body = new THREE.Mesh(bodyGeo, bodyMat);
  const armA = new THREE.Mesh(armGeo, bodyMat);
  armA.rotation.y = Math.PI / 4;
  const armB = new THREE.Mesh(armGeo, bodyMat);
  armB.rotation.y = -Math.PI / 4;
  root.add(body, armA, armB);

  const rotors: THREE.Mesh[] = [];
  const offsets: [number, number][] = [
    [0.32, 0.32],
    [-0.32, 0.32],
    [0.32, -0.32],
    [-0.32, -0.32],
  ];
  for (const [ox, oz] of offsets) {
    const r = new THREE.Mesh(rotorGeo, cyanMat);
    r.position.set(ox, 0.08, oz);
    rotors.push(r);
    root.add(r);
  }

  const telemetryRing = new THREE.Mesh(ringGeo, cyanMat);
  telemetryRing.position.y = -0.08;
  root.add(telemetryRing);

  const nadirReticle = new THREE.Mesh(groundReticleGeo, reticleMat);
  nadirReticle.renderOrder = 22;
  root.add(nadirReticle);

  return {
    root,
    update(state, dt) {
      root.visible = state.active;
      if (!state.active) return;
      root.position.set(state.x, state.y, state.z);
      root.rotation.y = state.yaw;
      nadirReticle.position.set(0, -state.y + 0.08, 0);
      const spin = Math.max(0, dt) * 34;
      for (let i = 0; i < rotors.length; i++) {
        rotors[i].rotation.y += i % 2 === 0 ? spin : -spin;
      }
      cyanMat.opacity = 0.55 + state.signalStrength * 0.35;
      reticleMat.opacity = 0.25 + state.signalStrength * 0.28;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
