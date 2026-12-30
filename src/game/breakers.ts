import type {
  AcousticMaskZoneDef,
  BreakerDef,
  CompoundData,
  FloorLevel,
  LightDef,
  PropDef,
} from '../types/compound';

export const BREAKER_INTERACT_RANGE = 2.05;
export const BREAKER_DISPATCH_RADIUS = 16.0;
export const BREAKER_DARK_SIGHT_MULT = 0.78;
export const GENERATOR_MASK_RADIUS = 5.5;

export interface BreakerSabotageResult {
  breaker: BreakerDef;
  lightIds: string[];
  cameraIds: string[];
}

export interface BreakerManager {
  findInteractableBreaker(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    maxRange?: number,
  ): BreakerDef | null;
  sabotageBreaker(breakerId: string): BreakerSabotageResult | null;
  isSabotaged(breakerId: string): boolean;
  isLightSabotaged(lightId: string): boolean;
  computeDarknessSightMult(x: number, z: number): number;
  getSabotagedIds(): string[];
  restoreSabotagedIds(ids: readonly string[]): void;
  reset(): void;
}

export function createBreakerManager(
  compound: Pick<CompoundData, 'breakers' | 'lights'>,
): BreakerManager {
  const breakers = compound.breakers ?? [];
  const lightById = new Map<string, LightDef>();
  for (const l of compound.lights) {
    lightById.set(l.id, l);
  }

  const sabotagedBreakers = new Set<string>();
  const sabotagedLights = new Set<string>();

  return {
    findInteractableBreaker(
      playerX: number,
      playerZ: number,
      playerFloor: FloorLevel,
      maxRange = BREAKER_INTERACT_RANGE,
    ): BreakerDef | null {
      let best: BreakerDef | null = null;
      let bestDistSq = maxRange * maxRange;
      for (const b of breakers) {
        if (sabotagedBreakers.has(b.id) || b.floor !== playerFloor) continue;
        const dx = b.x - playerX;
        const dz = b.z - playerZ;
        const dSq = dx * dx + dz * dz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = b;
        }
      }
      return best;
    },

    sabotageBreaker(breakerId: string): BreakerSabotageResult | null {
      const def = breakers.find((b) => b.id === breakerId);
      if (!def || sabotagedBreakers.has(breakerId)) return null;
      sabotagedBreakers.add(breakerId);
      const newlyOff: string[] = [];
      for (const lightId of def.lightIds) {
        if (!sabotagedLights.has(lightId)) {
          sabotagedLights.add(lightId);
          newlyOff.push(lightId);
        }
      }
      return {
        breaker: def,
        lightIds: newlyOff,
        cameraIds: [...(def.cameraIds ?? [])],
      };
    },

    isSabotaged(breakerId: string): boolean {
      return sabotagedBreakers.has(breakerId);
    },

    isLightSabotaged(lightId: string): boolean {
      return sabotagedLights.has(lightId);
    },

    computeDarknessSightMult(x: number, z: number): number {
      if (sabotagedLights.size === 0) return 1.0;
      for (const lightId of sabotagedLights) {
        const light = lightById.get(lightId);
        if (!light) continue;
        const effectiveRadius = Math.min(11, light.distance * 0.65);
        const dx = x - light.x;
        const dz = z - light.z;
        if (dx * dx + dz * dz <= effectiveRadius * effectiveRadius) {
          return BREAKER_DARK_SIGHT_MULT;
        }
      }
      return 1.0;
    },

    getSabotagedIds(): string[] {
      return Array.from(sabotagedBreakers);
    },

    restoreSabotagedIds(ids: readonly string[]): void {
      sabotagedBreakers.clear();
      sabotagedLights.clear();
      for (const id of ids) {
        const def = breakers.find((b) => b.id === id);
        if (!def) continue;
        sabotagedBreakers.add(id);
        for (const lid of def.lightIds) sabotagedLights.add(lid);
      }
    },

    reset(): void {
      sabotagedBreakers.clear();
      sabotagedLights.clear();
    },
  };
}

export function isMaskedByGenerator(
  x: number,
  z: number,
  floor: FloorLevel,
  props: readonly PropDef[],
): boolean {
  for (const p of props) {
    if (p.kind !== 'generator') continue;
    if (p.floor !== 'all' && p.floor !== floor) continue;
    const radius = p.noiseMaskRadius ?? GENERATOR_MASK_RADIUS;
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz <= radius * radius) {
      return true;
    }
  }
  return false;
}

export function getNearestGeneratorDistance(
  x: number,
  z: number,
  floor: FloorLevel,
  props: readonly PropDef[],
): number {
  let nearest = Infinity;
  for (const p of props) {
    if (p.kind !== 'generator') continue;
    if (p.floor !== 'all' && p.floor !== floor) continue;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < nearest) nearest = d;
  }
  return nearest;
}

export function getAcousticMaskZoneAt(
  x: number,
  z: number,
  floor: FloorLevel,
  zones: readonly AcousticMaskZoneDef[] | undefined,
): AcousticMaskZoneDef | null {
  if (!zones || zones.length === 0) return null;
  for (const zone of zones) {
    if (zone.floor !== floor) continue;
    const dx = x - zone.x;
    const dz = z - zone.z;
    if (dx * dx + dz * dz <= zone.radius * zone.radius) {
      return zone;
    }
  }
  return null;
}

export function isMaskedByAcousticZone(
  x: number,
  z: number,
  floor: FloorLevel,
  zones: readonly AcousticMaskZoneDef[] | undefined,
): boolean {
  return getAcousticMaskZoneAt(x, z, floor, zones) !== null;
}
