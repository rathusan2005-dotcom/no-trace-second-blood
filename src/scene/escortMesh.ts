import * as THREE from 'three';
import type { EscortRuntime } from '../game/escort';
import type { CutawayLayer, EscortNpcDef, StaticSurvivorDef } from '../types/compound';

export interface EscortVisual {
  readonly root: THREE.Group;
  update(runtime: EscortRuntime, cutawayOpacity: number, dt: number): void;
  dispose(): void;
}

function makeLabelTexture(text: string, border: string, bg: string, fg: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.fillRect(8, 10, 240, 44);
    ctx.strokeRect(8, 10, 240, 44);
    ctx.fillStyle = fg;
    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEscortVisual(def: EscortNpcDef): EscortVisual {
  const root = new THREE.Group();
  root.name = `escort-visual-${def.id}`;

  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const tracked: { mat: THREE.Material; baseOpacity: number }[] = [];
  const reg = <T extends THREE.Material>(mat: T, baseOpacity = 1): T => {
    mat.transparent = true;
    tracked.push({ mat, baseOpacity });
    return mat;
  };
  const ink = (mesh: THREE.Mesh) => {
    const e = new THREE.EdgesGeometry(mesh.geometry, 25);
    const m = reg(new THREE.LineBasicMaterial({ color: 0x060a0e, opacity: 0.9 }), 0.9);
    mesh.add(new THREE.LineSegments(e, m));
  };

  // Ally floor ring
  const ringGeo = new THREE.RingGeometry(0.38, 0.48, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = reg(
    new THREE.MeshBasicMaterial({
      color: 0x4ef2b8,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    0.72,
  );
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.035;
  bodyRoot.add(ring);

  // Dark slacks
  const pantsMat = reg(
    new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 0.88, metalness: 0.05 }),
  );
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.28), pantsMat);
  legs.position.y = 0.31;
  legs.castShadow = true;
  ink(legs);
  bodyRoot.add(legs);

  // Off-white clinical lab coat
  const coatMat = reg(
    new THREE.MeshStandardMaterial({ color: 0xcbd5df, roughness: 0.82, metalness: 0.02 }),
  );
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.74, 0.36), coatMat);
  torso.position.y = 0.98;
  torso.castShadow = true;
  ink(torso);
  bodyRoot.add(torso);

  // Head & dark hair
  const skinMat = reg(
    new THREE.MeshStandardMaterial({ color: 0xa67c5c, roughness: 0.75, metalness: 0 }),
  );
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), skinMat);
  head.position.y = 1.52;
  head.castShadow = true;
  ink(head);
  bodyRoot.add(head);

  const hairMat = reg(
    new THREE.MeshStandardMaterial({ color: 0x181312, roughness: 0.9, metalness: 0 }),
  );
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.14, 0.33), hairMat);
  hair.position.set(0, 1.66, -0.02);
  bodyRoot.add(hair);

  // Floating status badge
  const texFollow = makeLabelTexture('FOLLOW', '#4ef2b8', 'rgba(8, 28, 24, 0.9)', '#b5ffe3');
  const texHold = makeLabelTexture('CONCEALED', '#5ec2d4', 'rgba(10, 22, 30, 0.9)', '#b8ecff');
  const texSpot = makeLabelTexture('SPOTTED !', '#ff3540', 'rgba(42, 8, 12, 0.95)', '#ff9ba0');
  const spriteMat = new THREE.SpriteMaterial({
    map: texFollow ?? undefined,
    transparent: true,
    opacity: 0,
    depthTest: false,
  });
  const badge = new THREE.Sprite(spriteMat);
  badge.position.set(0, 2.25, 0);
  badge.scale.set(1.38, 0.36, 1);
  badge.renderOrder = 25;
  badge.visible = false;
  root.add(badge);

  let anim = 0;
  let lastX = def.x;
  let lastZ = def.z;

  return {
    root,
    update(r, cutawayOpacity, dt) {
      const cut = Math.max(0, Math.min(1, cutawayOpacity));
      root.visible = r.state !== 'extracted' && cut > 0.03;
      if (!root.visible) return;

      const safeDt = Math.max(0.001, dt);
      const speed = Math.hypot(r.x - lastX, r.z - lastZ) / safeDt;
      lastX = r.x;
      lastZ = r.z;
      anim += safeDt * (speed > 0.25 ? 8.5 : 2.2);

      const crouchScale = r.crouched ? 0.78 : 1.0;
      const bob = speed > 0.25 ? Math.abs(Math.sin(anim)) * 0.03 : 0;
      bodyRoot.position.set(r.x, r.y + bob, r.z);
      bodyRoot.rotation.y = r.yaw;
      bodyRoot.scale.set(1, crouchScale, 1);

      for (const e of tracked) {
        e.mat.opacity = e.baseOpacity * cut;
      }

      // Floating status label now renders crisply in screen-space via worldMarkersOverlay
      if (r.state === 'spotted') {
        ringMat.color.setHex(0xff3540);
      } else if (r.state === 'holding') {
        ringMat.color.setHex(r.concealed ? 0x5ec2d4 : 0xffaa33);
      } else if (r.state === 'following') {
        ringMat.color.setHex(0x4ef2b8);
      } else {
        ringMat.color.setHex(0xffcf86);
      }
      badge.visible = false;
    },
    dispose() {
      texFollow?.dispose();
      texHold?.dispose();
      texSpot?.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m?.dispose();
      });
    },
  };
}

export function createStaticSurvivorsVisual(
  defs: readonly StaticSurvivorDef[],
  registerCutaway: (
    obj: THREE.Object3D,
    mat: THREE.Material,
    buildingId?: string,
    layer?: CutawayLayer,
    baseOpacity?: number,
  ) => void,
  addInkEdges: (
    mesh: THREE.Mesh,
    buildingId?: string,
    layer?: CutawayLayer,
    opacity?: number,
  ) => void,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'static-survivors-group';

  for (const d of defs) {
    const npc = new THREE.Group();
    const baseY = d.floor === 1 ? 3.52 : 0;
    npc.position.set(d.x, baseY, d.z);
    npc.rotation.y = d.yaw ?? 0;
    const layer: CutawayLayer | undefined = d.floor === 1 ? 'upperFloor' : undefined;

    const coatMat = new THREE.MeshStandardMaterial({
      color: 0xb0bdc8,
      roughness: 0.86,
      metalness: 0.02,
      transparent: true,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x202a34,
      roughness: 0.88,
      transparent: true,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x9c7458,
      roughness: 0.78,
      transparent: true,
    });

    const add = (mesh: THREE.Mesh, mat: THREE.Material) => {
      mesh.castShadow = true;
      registerCutaway(mesh, mat, d.buildingId, layer, 1);
      addInkEdges(mesh, d.buildingId, layer, 0.82);
      npc.add(mesh);
    };

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.46), pantsMat);
    legs.position.set(0, 0.21, 0.08);
    add(legs, pantsMat);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.34), coatMat);
    torso.position.set(0, 0.66, -0.02);
    add(torso, coatMat);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
    head.position.set(0, 1.1, 0.02);
    add(head, skinMat);

    group.add(npc);
  }

  return group;
}
