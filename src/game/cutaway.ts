import type { BuildingCutawayDef, FloorLevel, RampDef, SlabDef } from '../types/compound';

export const DOOR_PEEK_RADIUS = 6.0;
export const OVERHEAD_FADE_PAD = 0.55;
export const RAMP_UPPER_PEEK_Y = 0.2;
export const RAMP_APPROACH_PAD = 1.4;

// Ortho camera offset vector (+18, +25, +18) normalized direction from focus toward camera
const CAM_DIR_X = 18;
const CAM_DIR_Y = 25;
const CAM_DIR_Z = 18;

export interface CutawayTargets {
  roofOpacity: number;
  upperFloorOpacity: number;
}

export interface CutawayContext {
  playerY?: number;
  ramps?: readonly RampDef[];
  slabs?: readonly SlabDef[];
}

function isUnderBuildingUpperSlab(
  playerX: number,
  playerZ: number,
  buildingId: string,
  slabs?: readonly SlabDef[],
): boolean {
  if (!slabs) return false;
  for (const s of slabs) {
    if (s.buildingId !== buildingId || s.cutawayLayer !== 'upperFloor') continue;
    const halfW = s.width / 2;
    const halfD = s.depth / 2;
    if (
      playerX >= s.x - halfW &&
      playerX <= s.x + halfW &&
      playerZ >= s.z - halfD &&
      playerZ <= s.z + halfD
    ) {
      return true;
    }
  }
  return false;
}

function isAtRampEntryFoot(playerX: number, playerZ: number, r: RampDef): boolean {
  if (r.axis === 'z') {
    if (playerX < r.minX || playerX > r.maxX) return false;
    if (r.direction === -1) {
      return playerZ >= r.maxZ && playerZ <= r.maxZ + RAMP_APPROACH_PAD;
    }
    return playerZ <= r.minZ && playerZ >= r.minZ - RAMP_APPROACH_PAD;
  }
  if (playerZ < r.minZ || playerZ > r.maxZ) return false;
  if (r.direction === 1) {
    return playerX <= r.minX && playerX >= r.minX - RAMP_APPROACH_PAD;
  }
  return playerX >= r.maxX && playerX <= r.maxX + RAMP_APPROACH_PAD;
}

/**
 * Returns true when the building's 3D bounding volume sits directly along the
 * ortho camera sightline from the player toward (+18, +25, +18), meaning its
 * roof or upper walls would visually hide the player on screen.
 */
export function isCameraOccludedByBuilding(
  playerX: number,
  playerY: number,
  playerZ: number,
  building: BuildingCutawayDef,
): boolean {
  const { minX, maxX, minZ, maxZ } = building.footprint;
  const oy = playerY + 1.0;
  const maxY = building.roofY + 0.5;
  if (oy >= maxY) return false;

  const tx1 = (minX - playerX) / CAM_DIR_X;
  const tx2 = (maxX - playerX) / CAM_DIR_X;
  const tMinX = Math.min(tx1, tx2);
  const tMaxX = Math.max(tx1, tx2);

  const tz1 = (minZ - playerZ) / CAM_DIR_Z;
  const tz2 = (maxZ - playerZ) / CAM_DIR_Z;
  const tMinZ = Math.min(tz1, tz2);
  const tMaxZ = Math.max(tz1, tz2);

  const ty1 = (0 - oy) / CAM_DIR_Y;
  const ty2 = (maxY - oy) / CAM_DIR_Y;
  const tMinY = Math.min(ty1, ty2);
  const tMaxY = Math.max(ty1, ty2);

  const tEnter = Math.max(tMinX, tMinY, tMinZ);
  const tExit = Math.min(tMaxX, tMaxY, tMaxZ);
  return tExit > Math.max(0, tEnter);
}

export function getCutawayTargets(
  playerX: number,
  playerZ: number,
  floor: FloorLevel,
  building: BuildingCutawayDef,
  context?: CutawayContext,
): CutawayTargets {
  const { minX, maxX, minZ, maxZ } = building.footprint;
  const inside =
    playerX >= minX &&
    playerX <= maxX &&
    playerZ >= minZ &&
    playerZ <= maxZ;

  if (!inside) {
    // When context is supplied (live play), approaching any building doorway peels back
    // the roof early so the player can read guards inside before stepping across the threshold.
    if (context && floor === 0 && building.doorways && building.doorways.length > 0) {
      const peekRadiusSq = DOOR_PEEK_RADIUS * DOOR_PEEK_RADIUS;
      for (const door of building.doorways) {
        const dx = playerX - door.x;
        const dz = playerZ - door.z;
        if (dx * dx + dz * dz <= peekRadiusSq) {
          return { roofOpacity: 0, upperFloorOpacity: 0 };
        }
      }
    }

    // Camera-side occlusion: if this building's walls/roof sit between the player and the
    // angled ortho camera, fade it early so the player is never hidden behind a facade.
    if (
      context &&
      isCameraOccludedByBuilding(
        playerX,
        context.playerY ?? (floor === 1 ? building.upperFloorY : 0),
        playerZ,
        building,
      )
    ) {
      return {
        roofOpacity: 0,
        upperFloorOpacity: floor === 0 ? 0 : 1,
      };
    }

    return { roofOpacity: 1, upperFloorOpacity: 1 };
  }

  // Approaching an unobstructed ramp entry mouth or climbing onto the ramp reveals 2F early.
  // Never reveal 2F while the Floor 0 player is standing underneath a 2F slab of this building.
  if (floor === 0 && context?.ramps) {
    const underUpperSlab = isUnderBuildingUpperSlab(
      playerX,
      playerZ,
      building.id,
      context.slabs,
    );
    for (const r of context.ramps) {
      if (r.buildingId && r.buildingId !== building.id) continue;
      const onRamp =
        playerX >= r.minX &&
        playerX <= r.maxX &&
        playerZ >= r.minZ &&
        playerZ <= r.maxZ;
      if (onRamp && (context.playerY ?? 0) >= RAMP_UPPER_PEEK_Y) {
        return { roofOpacity: 0, upperFloorOpacity: 1 };
      }
      if (!underUpperSlab && isAtRampEntryFoot(playerX, playerZ, r)) {
        return { roofOpacity: 0, upperFloorOpacity: 1 };
      }
    }
  }

  return {
    roofOpacity: 0,
    upperFloorOpacity: floor === 0 ? 0 : 1,
  };
}

/**
 * Returns true when a Floor 0 player is standing underneath a non-cutaway
 * overhead span (bridge, catwalk, or container archway) so that only that
 * span fades locally without hiding unrelated rooms.
 */
export function isUnderOverheadSpan(
  playerX: number,
  playerZ: number,
  floor: FloorLevel,
  slab: SlabDef,
): boolean {
  if (floor !== 0) return false;
  if (slab.cutawayLayer !== 'always') return false;
  if (slab.y < 2.5) return false;

  const halfW = slab.width / 2 + OVERHEAD_FADE_PAD;
  const halfD = slab.depth / 2 + OVERHEAD_FADE_PAD;
  return (
    playerX >= slab.x - halfW &&
    playerX <= slab.x + halfW &&
    playerZ >= slab.z - halfD &&
    playerZ <= slab.z + halfD
  );
}

/**
 * Returns true when a `darkInterior` building's blackout mask should engage
 * (inside footprint or within doorway peek radius on Floor 0).
 */
export function isBlackoutEngaged(
  playerX: number,
  playerZ: number,
  floor: FloorLevel,
  building: BuildingCutawayDef,
): boolean {
  if (!building.darkInterior) return false;

  const { minX, maxX, minZ, maxZ } = building.footprint;
  if (
    playerX >= minX &&
    playerX <= maxX &&
    playerZ >= minZ &&
    playerZ <= maxZ
  ) {
    return true;
  }

  if (floor === 0 && building.doorways && building.doorways.length > 0) {
    const peekRadiusSq = DOOR_PEEK_RADIUS * DOOR_PEEK_RADIUS;
    for (const door of building.doorways) {
      const dx = playerX - door.x;
      const dz = playerZ - door.z;
      if (dx * dx + dz * dz <= peekRadiusSq) {
        return true;
      }
    }
  }

  return false;
}
