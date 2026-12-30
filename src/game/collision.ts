import type {
  AABBCollider,
  CompoundData,
  FloorLevel,
  PropKind,
  RampDef,
  RectBounds,
  SlabDef,
  Vec2,
} from '../types/compound';

const NON_SIGHT_BLOCKING_PROPS: ReadonlySet<PropKind> = new Set<PropKind>([
  'lightPole',
  'pillarRail',
  'bridgeRail',
  'bayShutter',
  'boardedWindow',
  'hazardDecal',
  'rug',
  'paperScatter',
  'oilStain',
  'tempDisplay',
  'corkboard',
  'bodyBag',
  'rangeTarget',
  'barbedWireFence',
  'conferenceTable',
  'oisLogoWall',
  'elevatorBank',
]);

const FLAT_DECAL_PROPS: ReadonlySet<PropKind> = new Set<PropKind>([
  'hazardDecal',
  'rug',
  'paperScatter',
  'oilStain',
  'tempDisplay',
  'corkboard',
  'bodyBag',
]);

export function extractCompoundColliders(compound: CompoundData): AABBCollider[] {
  const colliders: AABBCollider[] = [];

  for (const w of compound.walls) {
    if (w.solid === false) continue;
    colliders.push({
      id: w.id,
      minX: w.x - w.width / 2,
      maxX: w.x + w.width / 2,
      minZ: w.z - w.depth / 2,
      maxZ: w.z + w.depth / 2,
      floor: w.floor,
      height: w.height,
      blocksSight: w.blocksSight ?? (!w.isRailing && !w.glass),
    });
  }

  for (const p of compound.props) {
    if (p.solid === false || FLAT_DECAL_PROPS.has(p.kind)) continue;
    const cosR = Math.abs(Math.cos(p.rotationY ?? 0));
    const sinR = Math.abs(Math.sin(p.rotationY ?? 0));
    const halfW = (p.width * cosR + p.depth * sinR) / 2;
    const halfD = (p.width * sinR + p.depth * cosR) / 2;
    colliders.push({
      id: p.id,
      minX: p.x - halfW,
      maxX: p.x + halfW,
      minZ: p.z - halfD,
      maxZ: p.z + halfD,
      floor: p.floor,
      height: p.height,
      blocksSight: p.blocksSight ?? !NON_SIGHT_BLOCKING_PROPS.has(p.kind),
    });
  }

  for (const d of compound.lockedDoors ?? []) {
    colliders.push({
      id: d.id,
      minX: d.x - d.width / 2,
      maxX: d.x + d.width / 2,
      minZ: d.z - d.depth / 2,
      maxZ: d.z + d.depth / 2,
      floor: d.floor,
      height: d.height,
      blocksSight: true,
      active: true,
    });
  }

  return colliders;
}

export interface ElevationSample {
  y: number;
  floor: FloorLevel;
  onRamp: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function resolveCircleAABBs(
  x: number,
  z: number,
  radius: number,
  colliders: readonly AABBCollider[],
  activeFloor: FloorLevel,
  bounds?: RectBounds,
): Vec2 {
  let px = x;
  let pz = z;

  const iterations = 3;
  for (let iter = 0; iter < iterations; iter++) {
    for (const box of colliders) {
      if (box.active === false) {
        continue;
      }
      if (box.floor !== 'all' && box.floor !== activeFloor) {
        continue;
      }

      const closestX = clamp(px, box.minX, box.maxX);
      const closestZ = clamp(pz, box.minZ, box.maxZ);
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= radius * radius) {
        continue;
      }

      if (distSq > 1e-10) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        px += (dx / dist) * overlap;
        pz += (dz / dist) * overlap;
      } else {
        // Center is inside the AABB: push out along the shallowest axis
        const penLeft = Math.abs(px - box.minX);
        const penRight = Math.abs(box.maxX - px);
        const penTop = Math.abs(pz - box.minZ);
        const penBottom = Math.abs(box.maxZ - pz);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);

        if (minPen === penLeft) {
          px = box.minX - radius;
        } else if (minPen === penRight) {
          px = box.maxX + radius;
        } else if (minPen === penTop) {
          pz = box.minZ - radius;
        } else {
          pz = box.maxZ + radius;
        }
      }
    }

    if (bounds) {
      px = clamp(px, bounds.minX + radius, bounds.maxX - radius);
      pz = clamp(pz, bounds.minZ + radius, bounds.maxZ - radius);
    }
  }

  return { x: px, z: pz };
}

export function sampleElevation(
  x: number,
  z: number,
  currentY: number,
  currentFloor: FloorLevel,
  ramps: readonly RampDef[],
  slabs: readonly SlabDef[],
): ElevationSample {
  for (const ramp of ramps) {
    if (
      x >= ramp.minX &&
      x <= ramp.maxX &&
      z >= ramp.minZ &&
      z <= ramp.maxZ
    ) {
      const span =
        ramp.axis === 'x' ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ;
      const pos = ramp.axis === 'x' ? x : z;
      const min = ramp.axis === 'x' ? ramp.minX : ramp.minZ;
      const max = ramp.axis === 'x' ? ramp.maxX : ramp.maxZ;
      const rawT =
        span > 0
          ? ramp.direction === 1
            ? (pos - min) / span
            : (max - pos) / span
          : 0;
      const t = clamp(rawT, 0, 1);
      const y = ramp.startY + t * (ramp.endY - ramp.startY);

      let floor: FloorLevel = currentFloor;
      if (currentFloor === 0 && t >= 0.6) {
        floor = 1;
      } else if (currentFloor === 1 && t <= 0.4) {
        floor = 0;
      }

      return { y, floor, onRamp: true };
    }
  }

  if (currentFloor === 1 || currentY >= 2.0) {
    for (const slab of slabs) {
      if (slab.walkableFloor !== 1) continue;
      const halfW = slab.width / 2;
      const halfD = slab.depth / 2;
      if (
        x >= slab.x - halfW &&
        x <= slab.x + halfW &&
        z >= slab.z - halfD &&
        z <= slab.z + halfD
      ) {
        return { y: slab.y, floor: 1, onRamp: false };
      }
    }
  }

  return { y: 0, floor: 0, onRamp: false };
}
