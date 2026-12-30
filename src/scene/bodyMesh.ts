import * as THREE from 'three';
import type { BodyRuntime } from '../game/bodies';
import type { FloorLevel } from '../types/compound';

export interface BodyVisualManager {
  readonly root: THREE.Group;
  update(
    bodies: readonly BodyRuntime[],
    getCutawayOpacity: (x: number, z: number, floor: FloorLevel) => number,
    highlightGuardId: string | null,
  ): void;
  reset(): void;
  dispose(): void;
}

interface BodyMeshEntry {
  group: THREE.Group;
  rig: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  mats: THREE.MeshStandardMaterial[];
}

/**
 * Gravity-accelerated collapse angle (0 -> PI/2) with a subtle ground-impact settle.
 */
function computeFallAngle(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  const impactT = 0.82;
  if (t <= impactT) {
    const u = t / impactT;
    // Cubic gravity acceleration for weighty collapse
    return (Math.PI / 2) * (u * u * u);
  }
  // Subtle micro-bounce settle on floor impact
  const b = (t - impactT) / (1 - impactT);
  const bounce = Math.sin(b * Math.PI) * 0.085 * (1 - b * 0.4);
  return Math.PI / 2 - bounce;
}

export function createBodyVisualManager(): BodyVisualManager {
  const root = new THREE.Group();
  root.name = 'neutralized-bodies-root';

  const entries = new Map<string, BodyMeshEntry>();

  // Upright articulated proportions around feet pivot (y = 0) so pitching +PI/2 lays flat on ground
  const legGeo = new THREE.BoxGeometry(0.42, 0.66, 0.24);
  const torsoGeo = new THREE.BoxGeometry(0.56, 0.64, 0.28);
  const headGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
  const ringGeo = new THREE.RingGeometry(0.56, 0.68, 24);
  ringGeo.rotateX(-Math.PI / 2);

  const createEntry = (guardId: string): BodyMeshEntry => {
    const group = new THREE.Group();
    group.name = `body-${guardId}`;

    const rig = new THREE.Group();
    group.add(rig);

    const suitMat = new THREE.MeshStandardMaterial({
      color: 0x262d36,
      roughness: 0.82,
      metalness: 0.12,
      transparent: true,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c32,
      roughness: 0.78,
      metalness: 0.14,
      transparent: true,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x9aa9b4,
      roughness: 0.7,
      transparent: true,
    });

    const legs = new THREE.Mesh(legGeo, suitMat);
    legs.position.set(0, 0.33, 0);
    legs.castShadow = true;
    legs.receiveShadow = true;
    rig.add(legs);

    const torso = new THREE.Mesh(torsoGeo, vestMat);
    torso.position.set(0, 0.96, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    rig.add(torso);

    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 1.46, 0);
    head.castShadow = true;
    rig.add(head);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffaa33,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.035;
    ring.renderOrder = 6;
    group.add(ring);

    root.add(group);
    return { group, rig, ringMat, mats: [suitMat, vestMat, headMat] };
  };

  const clearAll = () => {
    for (const e of entries.values()) {
      root.remove(e.group);
      e.ringMat.dispose();
      for (const m of e.mats) m.dispose();
    }
    entries.clear();
  };

  return {
    root,

    update(bodies, getCutawayOpacity, highlightGuardId) {
      const seen = new Set<string>();
      for (const b of bodies) {
        seen.add(b.guardId);
        let entry = entries.get(b.guardId);
        if (!entry) {
          entry = createEntry(b.guardId);
          entries.set(b.guardId, entry);
        }

        if (b.hidden) {
          entry.group.visible = false;
          continue;
        }

        const cut = Math.max(0, Math.min(1, getCutawayOpacity(b.x, b.z, b.floor)));
        entry.group.visible = cut > 0.03;
        if (!entry.group.visible) continue;

        entry.group.position.set(b.x, b.y, b.z);
        entry.group.rotation.y = b.yaw;

        // Smooth collapse from upright (0) -> prone (+PI/2)
        const fallAngle = computeFallAngle(b.fallProgress);
        entry.rig.rotation.x = fallAngle;
        // Lift pivot slightly as body goes prone so torso/head rest cleanly on the floor
        const proneFactor = Math.sin(fallAngle);
        entry.rig.position.set(0, 0.14 * proneFactor, -0.58 * proneFactor);

        for (const m of entry.mats) {
          m.opacity = cut;
          m.depthWrite = cut > 0.65;
        }

        const ringReveal = Math.max(0, Math.min(1, (b.fallProgress - 0.55) / 0.45));
        const isFocus = b.beingDragged || b.guardId === highlightGuardId;
        entry.ringMat.color.setHex(b.beingDragged ? 0x8ee3ef : 0xffaa33);
        entry.ringMat.opacity = (isFocus ? 0.72 : 0.24) * cut * ringReveal;
      }

      for (const [id, entry] of entries.entries()) {
        if (!seen.has(id)) {
          root.remove(entry.group);
          entry.ringMat.dispose();
          for (const m of entry.mats) m.dispose();
          entries.delete(id);
        }
      }
    },

    reset: clearAll,

    dispose() {
      clearAll();
      torsoGeo.dispose();
      headGeo.dispose();
      legGeo.dispose();
      ringGeo.dispose();
    },
  };
}
