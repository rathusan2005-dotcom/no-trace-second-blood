import type { AABBCollider, FloorLevel, Vec2 } from '../types/compound';

export const FULL_COVER_HEIGHT = 1.8;
export const LOW_COVER_HEIGHT = 0.85;

export type SightCoverMode = 'full' | 'crouched';

export interface SmokeOccluder {
  x: number;
  z: number;
  radius: number;
  floor: FloorLevel;
  active?: boolean;
}

export interface SightRayHit {
  dist: number;
  hit: boolean;
  colliderId: string | null;
}

export interface VisionConeSample {
  x: number;
  z: number;
  dist: number;
  /** Fraction of max range in [0, 1]. */
  frac: number;
}

/**
 * 2D ray vs circle intersection along normalized direction (dx, dz).
 * Returns entry distance `t` in [0, maxDist] (0 if origin starts inside) or null.
 */
export function raycastCircle2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  cx: number,
  cz: number,
  radius: number,
): number | null {
  const fx = ox - cx;
  const fz = oz - cz;
  const c = fx * fx + fz * fz - radius * radius;
  if (c <= 0) {
    return 0;
  }
  const b = 2 * (fx * dx + fz * dz);
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) * 0.5;
  if (t1 >= 0 && t1 <= maxDist) return t1;
  return null;
}

export function colliderBlocksSight(
  box: AABBCollider,
  floor: FloorLevel,
  mode: SightCoverMode,
): boolean {
  if (box.active === false) {
    return false;
  }
  if (box.blocksSight === false) {
    return false;
  }
  if (box.floor !== 'all' && box.floor !== floor) {
    return false;
  }
  const height = box.height ?? 3.0;
  return mode === 'crouched'
    ? height >= LOW_COVER_HEIGHT
    : height >= FULL_COVER_HEIGHT;
}

/**
 * 2D ray vs AABB slab intersection along normalized direction (dx, dz).
 * Returns distance `t` in [0, maxDist] or null if no hit.
 */
export function raycastAABB2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  box: AABBCollider,
): number | null {
  let tMin = 0;
  let tMax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < box.minX || ox > box.maxX) return null;
  } else {
    const invDx = 1 / dx;
    let t1 = (box.minX - ox) * invDx;
    let t2 = (box.maxX - ox) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < box.minZ || oz > box.maxZ) return null;
  } else {
    const invDz = 1 / dz;
    let t1 = (box.minZ - oz) * invDz;
    let t2 = (box.maxZ - oz) * invDz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= maxDist ? tMin : null;
}

export function castSightRay(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  colliders: readonly AABBCollider[],
  floor: FloorLevel,
  mode: SightCoverMode = 'full',
  smokeClouds?: readonly SmokeOccluder[],
): SightRayHit {
  let bestDist = maxDist;
  let hitId: string | null = null;

  for (const box of colliders) {
    if (!colliderBlocksSight(box, floor, mode)) continue;
    const t = raycastAABB2D(ox, oz, dx, dz, bestDist, box);
    if (t !== null && t < bestDist) {
      bestDist = t;
      hitId = box.id;
    }
  }

  if (smokeClouds && smokeClouds.length > 0) {
    for (const cloud of smokeClouds) {
      if (cloud.active === false || cloud.floor !== floor || cloud.radius <= 0.25) {
        continue;
      }
      const distSq = (ox - cloud.x) * (ox - cloud.x) + (oz - cloud.z) * (oz - cloud.z);
      if (distSq < cloud.radius * cloud.radius) {
        const insideCap = Math.min(maxDist, 0.85);
        if (insideCap < bestDist) {
          bestDist = insideCap;
          hitId = 'smoke';
        }
        continue;
      }
      const t = raycastCircle2D(ox, oz, dx, dz, bestDist, cloud.x, cloud.z, cloud.radius);
      if (t !== null && t < bestDist) {
        bestDist = t;
        hitId = 'smoke';
      }
    }
  }

  return {
    dist: bestDist,
    hit: hitId !== null,
    colliderId: hitId,
  };
}

export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  colliders: readonly AABBCollider[],
  floor: FloorLevel,
  targetCrouched: boolean,
  smokeClouds?: readonly SmokeOccluder[],
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-5) return true;

  const inv = 1 / dist;
  const mode: SightCoverMode = targetCrouched ? 'crouched' : 'full';
  // Tiny epsilon so a target standing right next to a wall isn't clipped by the wall behind them
  const checkDist = Math.max(0, dist - 0.04);
  const ray = castSightRay(
    ax,
    az,
    dx * inv,
    dz * inv,
    checkDist,
    colliders,
    floor,
    mode,
    smokeClouds,
  );
  return !ray.hit;
}

/**
 * Checks whether point (tx, tz) lies within a cone centered on `yaw`
 * using the project's yaw convention: forward = (sin(yaw), cos(yaw)).
 */
export function isPointInVisionCone(
  ox: number,
  oz: number,
  yaw: number,
  fovRad: number,
  range: number,
  tx: number,
  tz: number,
): boolean {
  const dx = tx - ox;
  const dz = tz - oz;
  const distSq = dx * dx + dz * dz;
  if (distSq > range * range) return false;
  if (distSq < 1e-8) return true;

  const invDist = 1 / Math.sqrt(distSq);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const dot = (dx * invDist) * fx + (dz * invDist) * fz;
  return dot >= Math.cos(fovRad * 0.5);
}

export function computeVisionConeSamples(
  ox: number,
  oz: number,
  yaw: number,
  fovRad: number,
  range: number,
  rayCount: number,
  colliders: readonly AABBCollider[],
  floor: FloorLevel,
  mode: SightCoverMode = 'full',
  smokeClouds?: readonly SmokeOccluder[],
): VisionConeSample[] {
  const safeSegments = Math.max(4, Math.floor(rayCount));
  const halfFov = fovRad * 0.5;
  const samples: VisionConeSample[] = new Array(safeSegments + 1);

  for (let i = 0; i <= safeSegments; i++) {
    const t = i / safeSegments;
    const angle = yaw - halfFov + t * fovRad;
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    const hit = castSightRay(
      ox,
      oz,
      dx,
      dz,
      range,
      colliders,
      floor,
      mode,
      smokeClouds,
    );
    samples[i] = {
      x: ox + dx * hit.dist,
      z: oz + dz * hit.dist,
      dist: hit.dist,
      frac: range > 0 ? hit.dist / range : 0,
    };
  }

  return samples;
}

/**
 * Checks if a segment between two points is unobstructed by any solid collider
 * inflated by `radius` on `floor`. Used for path string-pulling.
 */
export function hasClearWalkSegment(
  a: Vec2,
  b: Vec2,
  colliders: readonly AABBCollider[],
  floor: FloorLevel,
  radius: number,
): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-5) return true;
  const ndx = dx / dist;
  const ndz = dz / dist;

  for (const box of colliders) {
    if (box.active === false) continue;
    if (box.floor !== 'all' && box.floor !== floor) continue;
    const inflated: AABBCollider = {
      id: box.id,
      minX: box.minX - radius,
      maxX: box.maxX + radius,
      minZ: box.minZ - radius,
      maxZ: box.maxZ + radius,
      floor: box.floor,
    };
    const t = raycastAABB2D(a.x, a.z, ndx, ndz, dist, inflated);
    if (t !== null) return false;
  }

  return true;
}
