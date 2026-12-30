import type { AABBCollider, FloorLevel, RectBounds } from '../types/compound';
import type { Vec3Point } from './lure';
import { castSightRay, type SmokeOccluder } from './visibility';

export const SMOKE_MAX_RANGE = 9.0;
export const SMOKE_RADIUS = 3.6;
export const SMOKE_DURATION_SEC = 10.0;
export const SMOKE_BLOOM_SEC = 1.0;
export const SMOKE_FADE_SEC = 1.5;
export const SMOKE_DEPLOY_NOISE_RADIUS = 3.2;
export const SMOKE_COOLDOWN_SEC = 1.2;

export interface SmokePreview {
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  arcPeak: number;
  duration: number;
  smokeRadius: number;
  arcPoints: Vec3Point[];
}

export interface ActiveSmokeProjectile {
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

export interface ActiveSmokeCloud {
  id: number;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  elapsed: number;
  duration: number;
  maxRadius: number;
  radius: number;
  density: number;
}

export interface SmokeDeployEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  radius: number;
  noiseRadius: number;
}

export interface SmokeSystem {
  readonly charges: number;
  readonly maxCharges: number;
  readonly cooldownRemaining: number;
  readonly projectiles: readonly ActiveSmokeProjectile[];
  readonly clouds: readonly ActiveSmokeCloud[];
  canThrow(): boolean;
  throwSmoke(
    originX: number,
    originZ: number,
    originY: number,
    floor: FloorLevel,
    aimX: number,
    aimZ: number,
    colliders: readonly AABBCollider[],
    bounds: RectBounds,
  ): boolean;
  update(dt: number): SmokeDeployEvent[];
  getOccluders(): SmokeOccluder[];
  addCharges(n: number): void;
  restoreCharges(charges: number, maxCharges: number): void;
  reset(charges?: number): void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sampleArcY(baseY: number, arcPeak: number, t: number): number {
  const launchHeight = 1.05 * (1 - t);
  return baseY + launchHeight + 4 * arcPeak * t * (1 - t);
}

/**
 * Computes exact Smoke Canister landing point and parabolic arc
 * (clears low crates/cars, stops cleanly in front of tall walls & containers).
 */
export function computeSmokePreview(
  originX: number,
  originZ: number,
  originY: number,
  floor: FloorLevel,
  aimX: number,
  aimZ: number,
  colliders: readonly AABBCollider[],
  bounds: RectBounds,
  segments = 20,
): SmokePreview {
  let dx = aimX - originX;
  let dz = aimZ - originZ;
  let dist = Math.hypot(dx, dz);
  if (dist < 0.15) {
    dx = 0;
    dz = -1;
    dist = 2.5;
  }

  const clampedDist = Math.min(dist, SMOKE_MAX_RANGE);
  const normLen = Math.hypot(dx, dz);
  const ndx = dx / normLen;
  const ndz = dz / normLen;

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
  const landDist = hit.hit ? Math.max(0.45, hit.dist - 0.5) : clampedDist;

  const margin = 0.6;
  const targetX = clamp(originX + ndx * landDist, bounds.minX + margin, bounds.maxX - margin);
  const targetZ = clamp(originZ + ndz * landDist, bounds.minZ + margin, bounds.maxZ - margin);
  const actualDist = Math.hypot(targetX - originX, targetZ - originZ);

  const arcPeak = 2.4 + clamp(actualDist * 0.25, 0.35, 1.9);
  const duration = clamp(0.32 + actualDist * 0.038, 0.32, 0.64);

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
    smokeRadius: SMOKE_RADIUS,
    arcPoints,
  };
}

export function createSmokeSystem(initialCharges = 2): SmokeSystem {
  let nextId = 1;
  let maxCharges = Math.max(0, Math.floor(initialCharges));
  let charges = maxCharges;
  let cooldownRemaining = 0;
  const projectiles: ActiveSmokeProjectile[] = [];
  const clouds: ActiveSmokeCloud[] = [];

  return {
    get charges() {
      return charges;
    },
    get maxCharges() {
      return maxCharges;
    },
    get cooldownRemaining() {
      return cooldownRemaining;
    },
    get projectiles() {
      return projectiles;
    },
    get clouds() {
      return clouds;
    },

    canThrow() {
      return charges > 0 && cooldownRemaining <= 0;
    },

    throwSmoke(originX, originZ, originY, floor, aimX, aimZ, colliders, bounds) {
      if (charges <= 0 || cooldownRemaining > 0) return false;

      const preview = computeSmokePreview(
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

      charges -= 1;
      cooldownRemaining = SMOKE_COOLDOWN_SEC;
      return true;
    },

    update(dt: number): SmokeDeployEvent[] {
      const safeDt = Math.max(0, dt);
      if (cooldownRemaining > 0) {
        cooldownRemaining = Math.max(0, cooldownRemaining - safeDt);
      }

      const deployed: SmokeDeployEvent[] = [];

      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.elapsed += safeDt;
        const t = clamp(p.elapsed / p.duration, 0, 1);
        p.x = p.startX + (p.targetX - p.startX) * t;
        p.z = p.startZ + (p.targetZ - p.startZ) * t;
        p.y = sampleArcY(p.startY, p.arcPeak, t);

        if (t >= 1) {
          const cloudId = nextId++;
          clouds.push({
            id: cloudId,
            x: p.targetX,
            y: p.startY,
            z: p.targetZ,
            floor: p.floor,
            elapsed: 0,
            duration: SMOKE_DURATION_SEC,
            maxRadius: SMOKE_RADIUS,
            radius: SMOKE_RADIUS * 0.35,
            density: 0,
          });
          deployed.push({
            id: cloudId,
            x: p.targetX,
            y: p.startY,
            z: p.targetZ,
            floor: p.floor,
            radius: SMOKE_RADIUS,
            noiseRadius: SMOKE_DEPLOY_NOISE_RADIUS,
          });
          projectiles.splice(i, 1);
        }
      }

      for (let i = clouds.length - 1; i >= 0; i--) {
        const c = clouds[i];
        c.elapsed += safeDt;
        if (c.elapsed >= c.duration) {
          clouds.splice(i, 1);
          continue;
        }

        const bloomT = clamp(c.elapsed / SMOKE_BLOOM_SEC, 0, 1);
        const easedBloom = 1 - Math.pow(1 - bloomT, 2.4);
        c.radius = c.maxRadius * (0.35 + 0.65 * easedBloom);

        const timeRemaining = c.duration - c.elapsed;
        if (c.elapsed < SMOKE_BLOOM_SEC) {
          c.density = easedBloom;
        } else if (timeRemaining < SMOKE_FADE_SEC) {
          c.density = clamp(timeRemaining / SMOKE_FADE_SEC, 0, 1);
        } else {
          c.density = 1;
        }
      }

      return deployed;
    },

    getOccluders(): SmokeOccluder[] {
      const occluders: SmokeOccluder[] = [];
      for (const c of clouds) {
        if (c.density >= 0.35) {
          occluders.push({
            x: c.x,
            z: c.z,
            radius: c.radius,
            floor: c.floor,
            active: true,
          });
        }
      }
      return occluders;
    },

    addCharges(n: number) {
      const delta = Math.max(0, Math.floor(n));
      charges += delta;
      maxCharges = Math.max(maxCharges, charges);
    },

    restoreCharges(nextCharges: number, nextMaxCharges: number) {
      maxCharges = Math.max(0, Math.floor(nextMaxCharges));
      charges = Math.max(0, Math.floor(nextCharges));
      cooldownRemaining = 0;
    },

    reset(nextCharges?: number) {
      if (nextCharges !== undefined) {
        maxCharges = Math.max(0, Math.floor(nextCharges));
      }
      charges = maxCharges;
      cooldownRemaining = 0;
      projectiles.length = 0;
      clouds.length = 0;
    },
  };
}
