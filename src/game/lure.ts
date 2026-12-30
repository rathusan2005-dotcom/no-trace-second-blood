import type { AABBCollider, FloorLevel, RectBounds } from '../types/compound';
import { castSightRay } from './visibility';

export const LURE_COOLDOWN_SEC = 1.5;
export const LURE_MAX_RANGE = 8.0;
export const LURE_SOUND_RADIUS = 8.5;
export const LURE_RING_DURATION_SEC = 0.85;

export interface Vec3Point {
  x: number;
  y: number;
  z: number;
}

export interface LurePreview {
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  arcPeak: number;
  duration: number;
  soundRadius: number;
  arcPoints: Vec3Point[];
}

export interface ActiveLureProjectile {
  id: number;
  startX: number;
  startZ: number;
  startY: number;
  targetX: number;
  targetZ: number;
  arcPeak: number;
  floor: FloorLevel;
  elapsed: number;
  duration: number;
  x: number;
  y: number;
  z: number;
}

export type SoundRingKind = 'lure' | 'gunshot' | 'footstep' | 'emp';

export interface ActiveSoundRing {
  id: number;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  maxRadius: number;
  elapsed: number;
  duration: number;
  currentRadius: number;
  opacity: number;
  kind: SoundRingKind;
}

export interface LureImpactEvent {
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  radius: number;
}

export interface LureSystem {
  readonly projectiles: readonly ActiveLureProjectile[];
  readonly rings: readonly ActiveSoundRing[];
  readonly cooldownRemaining: number;
  readonly cooldownRatio: number;
  canThrow(): boolean;
  throwLure(
    originX: number,
    originZ: number,
    originY: number,
    floor: FloorLevel,
    aimX: number,
    aimZ: number,
    colliders: readonly AABBCollider[],
    bounds: RectBounds,
  ): boolean;
  spawnSoundRing(
    x: number,
    y: number,
    z: number,
    floor: FloorLevel,
    maxRadius: number,
    kind: SoundRingKind,
  ): void;
  update(dt: number): LureImpactEvent[];
  reset(): void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sampleArcY(baseY: number, arcPeak: number, t: number): number {
  const launchHeight = 1.05 * (1 - t);
  return baseY + launchHeight + 4 * arcPeak * t * (1 - t);
}

/**
 * Computes exact lure landing point and high-clearance parabolic arc (clears low crates/cars,
 * stops cleanly in front of tall walls & containers). Shared by Hold-Q preview and live flight.
 */
export function computeLurePreview(
  originX: number,
  originZ: number,
  originY: number,
  floor: FloorLevel,
  aimX: number,
  aimZ: number,
  colliders: readonly AABBCollider[],
  bounds: RectBounds,
  segments = 20,
): LurePreview {
  let dx = aimX - originX;
  let dz = aimZ - originZ;
  let dist = Math.hypot(dx, dz);
  if (dist < 0.15) {
    dx = 0;
    dz = -1;
    dist = 2.5;
  }

  const clampedDist = Math.min(dist, LURE_MAX_RANGE);
  const normLen = Math.hypot(dx, dz);
  const ndx = dx / normLen;
  const ndz = dz / normLen;

  // Clip against full cover (>=1.8m) so lures arc over low crates/cars but bounce off tall walls
  const hit = castSightRay(
    originX,
    originZ,
    ndx,
    ndz,
    clampedDist,
    colliders,
    floor,
    'full',
  );
  const landDist = hit.hit ? Math.max(0.45, hit.dist - 0.45) : clampedDist;

  const margin = 0.55;
  const targetX = clamp(originX + ndx * landDist, bounds.minX + margin, bounds.maxX - margin);
  const targetZ = clamp(originZ + ndz * landDist, bounds.minZ + margin, bounds.maxZ - margin);
  const actualDist = Math.hypot(targetX - originX, targetZ - originZ);

  // Higher lob arc so lures visibly clear crates, sedans, and dumpsters
  const arcPeak = 2.75 + clamp(actualDist * 0.28, 0.35, 2.05);
  const duration = clamp(0.28 + actualDist * 0.035, 0.28, 0.56);

  const arcPoints: Vec3Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    arcPoints.push({
      x: originX + (targetX - originX) * t,
      y: sampleArcY(originY, arcPeak, t),
      z: originZ + (targetZ - originZ) * t,
    });
  }

  return {
    startX: originX,
    startY: originY,
    startZ: originZ,
    targetX,
    targetY: originY,
    targetZ,
    arcPeak,
    duration,
    soundRadius: LURE_SOUND_RADIUS,
    arcPoints,
  };
}

export function createLureSystem(): LureSystem {
  let nextId = 1;
  let cooldownRemaining = 0;
  const projectiles: ActiveLureProjectile[] = [];
  const rings: ActiveSoundRing[] = [];

  const spawnSoundRing = (
    x: number,
    y: number,
    z: number,
    floor: FloorLevel,
    maxRadius: number,
    kind: SoundRingKind,
  ) => {
    const duration =
      kind === 'gunshot'
        ? 0.55
        : kind === 'footstep'
          ? 0.48
          : kind === 'emp'
            ? 0.45
            : LURE_RING_DURATION_SEC;
    rings.push({
      id: nextId++,
      x,
      y,
      z,
      floor,
      maxRadius,
      elapsed: 0,
      duration,
      currentRadius: 0.35,
      opacity: 1,
      kind,
    });
  };

  return {
    get projectiles() {
      return projectiles;
    },
    get rings() {
      return rings;
    },
    get cooldownRemaining() {
      return cooldownRemaining;
    },
    get cooldownRatio() {
      return LURE_COOLDOWN_SEC > 0 ? clamp(cooldownRemaining / LURE_COOLDOWN_SEC, 0, 1) : 0;
    },

    canThrow() {
      return cooldownRemaining <= 0;
    },

    throwLure(originX, originZ, originY, floor, aimX, aimZ, colliders, bounds) {
      if (cooldownRemaining > 0) return false;

      const preview = computeLurePreview(
        originX,
        originZ,
        originY,
        floor,
        aimX,
        aimZ,
        colliders,
        bounds,
        4,
      );

      projectiles.push({
        id: nextId++,
        startX: preview.startX,
        startZ: preview.startZ,
        startY: preview.startY,
        targetX: preview.targetX,
        targetZ: preview.targetZ,
        arcPeak: preview.arcPeak,
        floor,
        elapsed: 0,
        duration: preview.duration,
        x: preview.startX,
        y: preview.startY + 1.05,
        z: preview.startZ,
      });

      cooldownRemaining = LURE_COOLDOWN_SEC;
      return true;
    },

    spawnSoundRing,

    update(dt: number): LureImpactEvent[] {
      const safeDt = Math.max(0, dt);
      if (cooldownRemaining > 0) {
        cooldownRemaining = Math.max(0, cooldownRemaining - safeDt);
      }

      const impacts: LureImpactEvent[] = [];

      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.elapsed += safeDt;
        const t = clamp(p.elapsed / p.duration, 0, 1);
        p.x = p.startX + (p.targetX - p.startX) * t;
        p.z = p.startZ + (p.targetZ - p.startZ) * t;
        p.y = sampleArcY(p.startY, p.arcPeak, t);

        if (t >= 1) {
          impacts.push({
            x: p.targetX,
            y: p.startY,
            z: p.targetZ,
            floor: p.floor,
            radius: LURE_SOUND_RADIUS,
          });
          spawnSoundRing(p.targetX, p.startY, p.targetZ, p.floor, LURE_SOUND_RADIUS, 'lure');
          projectiles.splice(i, 1);
        }
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.elapsed += safeDt;
        const t = clamp(r.elapsed / r.duration, 0, 1);
        const eased = 1 - Math.pow(1 - t, 2.2);
        r.currentRadius = 0.35 + (r.maxRadius - 0.35) * eased;
        r.opacity = Math.pow(1 - t, 1.35);

        if (t >= 1) {
          rings.splice(i, 1);
        }
      }

      return impacts;
    },

    reset() {
      cooldownRemaining = 0;
      projectiles.length = 0;
      rings.length = 0;
    },
  };
}
