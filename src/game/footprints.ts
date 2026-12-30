import type { FloorLevel } from '../types/compound';

export const WALK_FOOTPRINT_FADE_SEC = 14.0;
export const GUARD_FOOTPRINT_FADE_SEC = 10.0;
export const FOOTPRINT_STRIDE_DIST = 0.62;
export const MAX_FOOTPRINTS = 220;

export type FootprintStance = 'crouch' | 'walk' | 'sprint';

export interface SnowFootprint {
  id: number;
  x: number;
  z: number;
  yaw: number;
  floor: FloorLevel;
  permanent: boolean;
  age: number;
  fadeSec: number;
  isPlayer: boolean;
  side: -1 | 1;
  opacity: number;
}

export interface FootprintManager {
  recordPlayerStep(
    x: number,
    z: number,
    yaw: number,
    floor: FloorLevel,
    stance: FootprintStance,
    onSnow: boolean,
  ): SnowFootprint | null;
  recordGuardStep(
    guardId: string,
    x: number,
    z: number,
    yaw: number,
    floor: FloorLevel,
    onSnow: boolean,
  ): SnowFootprint | null;
  update(dt: number): void;
  getDetectablePlayerPrints(): readonly SnowFootprint[];
  getAllPrints(): readonly SnowFootprint[];
  reset(): void;
}

export function createFootprintManager(): FootprintManager {
  let nextId = 1;
  const prints: SnowFootprint[] = [];
  let playerLastX = NaN;
  let playerLastZ = NaN;
  let playerSide: -1 | 1 = 1;
  const guardLast = new Map<string, { x: number; z: number; side: -1 | 1 }>();

  const pushPrint = (print: SnowFootprint) => {
    if (prints.length >= MAX_FOOTPRINTS) {
      // Evict oldest non-permanent print first so sprint tracks remain permanent
      const fadeIdx = prints.findIndex((p) => !p.permanent);
      if (fadeIdx >= 0) {
        prints.splice(fadeIdx, 1);
      } else {
        prints.shift();
      }
    }
    prints.push(print);
  };

  return {
    recordPlayerStep(x, z, yaw, floor, stance, onSnow) {
      if (!onSnow || stance === 'crouch') {
        playerLastX = NaN;
        playerLastZ = NaN;
        return null;
      }

      if (!Number.isNaN(playerLastX)) {
        const d = Math.hypot(x - playerLastX, z - playerLastZ);
        if (d < FOOTPRINT_STRIDE_DIST) return null;
      }

      playerLastX = x;
      playerLastZ = z;
      playerSide = playerSide === 1 ? -1 : 1;

      const latX = Math.cos(yaw) * 0.17 * playerSide;
      const latZ = -Math.sin(yaw) * 0.17 * playerSide;
      const print: SnowFootprint = {
        id: nextId++,
        x: x + latX,
        z: z + latZ,
        yaw,
        floor,
        permanent: stance === 'sprint',
        age: 0,
        fadeSec: WALK_FOOTPRINT_FADE_SEC,
        isPlayer: true,
        side: playerSide,
        opacity: stance === 'sprint' ? 0.85 : 0.65,
      };
      pushPrint(print);
      return print;
    },

    recordGuardStep(guardId, x, z, yaw, floor, onSnow) {
      if (!onSnow) return null;
      const prev = guardLast.get(guardId);
      if (prev && Math.hypot(x - prev.x, z - prev.z) < FOOTPRINT_STRIDE_DIST * 1.15) {
        return null;
      }
      const nextSide: -1 | 1 = prev ? (prev.side === 1 ? -1 : 1) : 1;
      guardLast.set(guardId, { x, z, side: nextSide });
      const latX = Math.cos(yaw) * 0.13 * nextSide;
      const latZ = -Math.sin(yaw) * 0.13 * nextSide;
      const print: SnowFootprint = {
        id: nextId++,
        x: x + latX,
        z: z + latZ,
        yaw,
        floor,
        permanent: false,
        age: 0,
        fadeSec: GUARD_FOOTPRINT_FADE_SEC,
        isPlayer: false,
        side: nextSide,
        opacity: 0.42,
      };
      pushPrint(print);
      return print;
    },

    update(dt) {
      const safeDt = Math.max(0, dt);
      for (let i = prints.length - 1; i >= 0; i--) {
        const p = prints[i];
        if (p.permanent) continue;
        p.age += safeDt;
        if (p.age >= p.fadeSec) {
          prints.splice(i, 1);
          continue;
        }
        const remain = 1 - p.age / p.fadeSec;
        p.opacity = (p.isPlayer ? 0.65 : 0.42) * Math.min(1, remain * 1.35);
      }
    },

    getDetectablePlayerPrints() {
      return prints.filter((p) => p.isPlayer && (p.permanent || p.age < p.fadeSec));
    },

    getAllPrints() {
      return prints;
    },

    reset() {
      prints.length = 0;
      playerLastX = NaN;
      playerLastZ = NaN;
      playerSide = 1;
      guardLast.clear();
    },
  };
}
