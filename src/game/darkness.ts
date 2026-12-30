import type {
  BuildingCutawayDef,
  CompoundData,
  FloorLevel,
} from '../types/compound';

export const DARK_FOCUS_MULTIPLIER = 0.28;
export const DARK_PROXIMITY_REVEAL_RADIUS = 2.2;
const DARK_PROXIMITY_FULL_RADIUS = 1.2;

export function getDarkInteriorAt(
  x: number,
  z: number,
  compound: Pick<CompoundData, 'buildings'>,
): BuildingCutawayDef | null {
  for (let i = 0; i < compound.buildings.length; i++) {
    const b = compound.buildings[i];
    if (!b.darkInterior) continue;
    const fp = b.footprint;
    if (x >= fp.minX && x <= fp.maxX && z >= fp.minZ && z <= fp.maxZ) {
      return b;
    }
  }
  return null;
}

export function isPointLitByCandle(
  x: number,
  z: number,
  buildingId: string,
  compound: Pick<CompoundData, 'lights'>,
  radiusMargin = 0,
): boolean {
  for (let i = 0; i < compound.lights.length; i++) {
    const l = compound.lights[i];
    if (l.kind !== 'candle' || l.buildingId !== buildingId) continue;
    const r = (l.radius ?? l.distance ?? 3.0) + radiusMargin;
    const dx = x - l.x;
    const dz = z - l.z;
    if (dx * dx + dz * dz <= r * r) {
      return true;
    }
  }
  return false;
}

export function canSeeAcrossDarkness(
  observerX: number,
  observerZ: number,
  targetX: number,
  targetZ: number,
  floor: FloorLevel,
  compound: Pick<CompoundData, 'buildings' | 'lights'>,
): boolean {
  if (floor !== 0) return true;
  const obsDark = getDarkInteriorAt(observerX, observerZ, compound);
  const tgtDark = getDarkInteriorAt(targetX, targetZ, compound);
  if (!obsDark && !tgtDark) return true;
  if (tgtDark) {
    return isPointLitByCandle(targetX, targetZ, tgtDark.id, compound, 0.2);
  }
  return true;
}

export function computeDarkEntityVisibility(
  entityX: number,
  entityZ: number,
  entityFloor: FloorLevel,
  playerX: number,
  playerZ: number,
  playerFloor: FloorLevel,
  compound: Pick<CompoundData, 'buildings' | 'lights'>,
  forceLit = false,
): number {
  if (entityFloor !== 0) return 1;
  const darkB = getDarkInteriorAt(entityX, entityZ, compound);
  if (!darkB) return 1;
  if (forceLit) return 1;
  if (isPointLitByCandle(entityX, entityZ, darkB.id, compound, 0.25)) return 1;

  if (playerFloor === 0) {
    const dist = Math.hypot(entityX - playerX, entityZ - playerZ);
    if (dist <= DARK_PROXIMITY_FULL_RADIUS) return 1;
    if (dist <= DARK_PROXIMITY_REVEAL_RADIUS) {
      return (
        1 -
        (dist - DARK_PROXIMITY_FULL_RADIUS) /
          (DARK_PROXIMITY_REVEAL_RADIUS - DARK_PROXIMITY_FULL_RADIUS)
      );
    }
  }
  return 0;
}

export function computeEffectiveFocusBlend(
  rawFocusBlend: number,
  playerX: number,
  playerZ: number,
  compound: Pick<CompoundData, 'buildings'>,
): number {
  return getDarkInteriorAt(playerX, playerZ, compound)
    ? rawFocusBlend * DARK_FOCUS_MULTIPLIER
    : rawFocusBlend;
}
