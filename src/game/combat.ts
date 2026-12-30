import type { AABBCollider, FloorLevel } from '../types/compound';
import type { GuardRuntime } from './guards';
import { castSightRay, hasLineOfSight } from './visibility';

export const PISTOL_MAX_RANGE = 18.0;
export const PISTOL_COOLDOWN_SEC = 0.28;
export const PISTOL_SHOT_NOISE_RADIUS = 4.2;
export const PISTOL_IMPACT_NOISE_RADIUS = 2.5;
export const TAKEDOWN_RANGE = 1.55;

export const EMP_DART_MAX_RANGE = 16.0;
export const EMP_DART_COOLDOWN_SEC = 0.45;
export const EMP_SHOT_NOISE_RADIUS = 1.6;

export const GUARD_HIT_RADIUS_9MM = 0.45;
export const GUARD_HIT_RADIUS_45 = 0.56;
export const SNIPER_MAX_RANGE = 28.0;
export const SNIPER_GUARD_HIT_RADIUS = 0.52;
export const SNIPER_COOLDOWN_SEC = 0.65;
const CAMERA_HIT_RADIUS = 0.55;

export interface ShootableCamera {
  id: string;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  state: 'Active' | 'Suspicious' | 'Alarm' | 'Looped' | 'Broken' | 'Disabled';
}

export interface ShootableDrum {
  id: string;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  blasted: boolean;
  radius?: number;
}

export type AimHitKind = 'none' | 'cover' | 'guard' | 'camera' | 'drum';

export interface AimLaserResult {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  hitKind: AimHitKind;
  targetId: string | null;
  dist: number;
}

export interface PistolFireResult extends AimLaserResult {
  fired: boolean;
  shotNoiseRadius: number;
  impactNoiseRadius: number;
}

export interface CombatController {
  canFire(): boolean;
  update(dt: number): void;
  reset(): void;
  fire(
    originX: number,
    originY: number,
    originZ: number,
    yaw: number,
    floor: FloorLevel,
    crouched: boolean,
    colliders: readonly AABBCollider[],
    guards: readonly GuardRuntime[],
    cameras: readonly ShootableCamera[],
    maxRange?: number,
    shotNoiseRadius?: number,
    guardHitRadius?: number,
    cooldownOverride?: number,
    drums?: readonly ShootableDrum[],
  ): PistolFireResult;
}

/**
 * 2D ray vs circle intersection along normalized direction (dx, dz).
 * Returns smallest non-negative distance t <= maxDist or null.
 */
function raycastCircle2D(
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
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - radius * radius;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) * 0.5;
  const t2 = (-b + sqrtDisc) * 0.5;
  if (t1 >= 0 && t1 <= maxDist) return t1;
  if (t2 >= 0 && t2 <= maxDist) return t2;
  return null;
}

export function computeAimLaser(
  originX: number,
  originY: number,
  originZ: number,
  yaw: number,
  floor: FloorLevel,
  crouched: boolean,
  colliders: readonly AABBCollider[],
  guards: readonly GuardRuntime[],
  cameras: readonly ShootableCamera[],
  maxRange = PISTOL_MAX_RANGE,
  guardHitRadius = GUARD_HIT_RADIUS_9MM,
  drums?: readonly ShootableDrum[],
): AimLaserResult {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const muzzleOffset = 0.52;
  const muzzleY = originY + (crouched ? 0.72 : 1.07);
  const fromX = originX + dx * muzzleOffset;
  const fromZ = originZ + dz * muzzleOffset;

  // Player posture controls cover mode: crouched shots & laser stop at low cover
  const coverMode = crouched ? 'crouched' : 'full';
  const coverHit = castSightRay(
    originX,
    originZ,
    dx,
    dz,
    maxRange,
    colliders,
    floor,
    coverMode,
  );

  let bestDist = coverHit.dist;
  let hitKind: AimHitKind = coverHit.hit ? 'cover' : 'none';
  let targetId: string | null = coverHit.colliderId;
  let hitY = muzzleY;

  for (const g of guards) {
    if (!g.alive || g.floor !== floor) continue;
    const t = raycastCircle2D(
      originX,
      originZ,
      dx,
      dz,
      bestDist,
      g.x,
      g.z,
      guardHitRadius,
    );
    if (t !== null && t < bestDist) {
      bestDist = t;
      hitKind = 'guard';
      targetId = g.id;
      hitY = g.y + 1.08;
    }
  }

  for (const cam of cameras) {
    if (cam.floor !== floor) continue;
    if (cam.state === 'Looped' || cam.state === 'Broken' || cam.state === 'Disabled') continue;
    // Allow aiming slightly past a wall-mounted camera's backing wall if unobstructed up to camera face
    const t = raycastCircle2D(
      originX,
      originZ,
      dx,
      dz,
      Math.min(maxRange, bestDist + 0.35),
      cam.x,
      cam.z,
      CAMERA_HIT_RADIUS,
    );
    if (t !== null && t <= bestDist + 0.25) {
      // Ensure no solid cover blocks before the camera
      const checkCamCover = castSightRay(
        originX,
        originZ,
        dx,
        dz,
        Math.max(0, t - 0.15),
        colliders,
        floor,
        coverMode,
      );
      if (!checkCamCover.hit && t < bestDist + 0.25) {
        bestDist = t;
        hitKind = 'camera';
        targetId = cam.id;
        hitY = cam.y;
      }
    }
  }

  if (drums && drums.length > 0) {
    for (const drum of drums) {
      if (drum.blasted || drum.floor !== floor) continue;
      const dRad = drum.radius ?? 0.52;
      const t = raycastCircle2D(
        originX,
        originZ,
        dx,
        dz,
        Math.min(maxRange, bestDist + 0.25),
        drum.x,
        drum.z,
        dRad,
      );
      if (t !== null && t <= bestDist + 0.25) {
        const hitOwnCollider = hitKind === 'cover' && targetId === `prop-${drum.id}`;
        const blockedBefore =
          !hitOwnCollider &&
          castSightRay(
            originX,
            originZ,
            dx,
            dz,
            Math.max(0, t - dRad - 0.08),
            colliders,
            floor,
            coverMode,
          ).hit;
        if (!blockedBefore && (hitOwnCollider || t < bestDist + 0.25)) {
          bestDist = t;
          hitKind = 'drum';
          targetId = drum.id;
          hitY = drum.y + 0.65;
        }
      }
    }
  }

  const endDist = Math.max(muzzleOffset, bestDist);
  return {
    fromX,
    fromY: muzzleY,
    fromZ,
    toX: originX + dx * endDist,
    toY: hitY,
    toZ: originZ + dz * endDist,
    hitKind,
    targetId,
    dist: bestDist,
  };
}

export function createCombatController(): CombatController {
  let cooldown = 0;

  return {
    canFire() {
      return cooldown <= 0;
    },

    update(dt: number) {
      if (cooldown > 0) {
        cooldown = Math.max(0, cooldown - Math.max(0, dt));
      }
    },

    reset() {
      cooldown = 0;
    },

    fire(
      originX,
      originY,
      originZ,
      yaw,
      floor,
      crouched,
      colliders,
      guards,
      cameras,
      maxRange = PISTOL_MAX_RANGE,
      shotNoiseRadius = PISTOL_SHOT_NOISE_RADIUS,
      guardHitRadius = GUARD_HIT_RADIUS_9MM,
      cooldownOverride = PISTOL_COOLDOWN_SEC,
      drums?: readonly ShootableDrum[],
    ): PistolFireResult {
      const laser = computeAimLaser(
        originX,
        originY,
        originZ,
        yaw,
        floor,
        crouched,
        colliders,
        guards,
        cameras,
        maxRange,
        guardHitRadius,
        drums,
      );

      if (cooldown > 0) {
        return {
          ...laser,
          fired: false,
          shotNoiseRadius: 0,
          impactNoiseRadius: 0,
        };
      }

      cooldown = cooldownOverride;
      return {
        ...laser,
        fired: true,
        shotNoiseRadius,
        impactNoiseRadius: laser.hitKind === 'cover' ? PISTOL_IMPACT_NOISE_RADIUS : 0,
      };
    },
  };
}

export interface EmpDartController {
  readonly charges: number;
  readonly maxCharges: number;
  canFire(): boolean;
  update(dt: number): void;
  addCharges(n: number): void;
  restoreState(charges: number, maxCharges: number): void;
  reset(charges?: number): void;
  fire(
    originX: number,
    originY: number,
    originZ: number,
    yaw: number,
    floor: FloorLevel,
    crouched: boolean,
    colliders: readonly AABBCollider[],
    guards: readonly GuardRuntime[],
    cameras: readonly ShootableCamera[],
  ): PistolFireResult;
}

export function createEmpDartController(initialCharges = 1): EmpDartController {
  let maxCharges = Math.max(0, Math.floor(initialCharges));
  let charges = maxCharges;
  let cooldown = 0;

  return {
    get charges() {
      return charges;
    },
    get maxCharges() {
      return maxCharges;
    },
    canFire() {
      return charges > 0 && cooldown <= 0;
    },
    update(dt: number) {
      if (cooldown > 0) {
        cooldown = Math.max(0, cooldown - Math.max(0, dt));
      }
    },
    addCharges(n: number) {
      const delta = Math.max(0, Math.floor(n));
      charges += delta;
      maxCharges = Math.max(maxCharges, charges);
    },
    restoreState(nextCharges: number, nextMaxCharges: number) {
      maxCharges = Math.max(0, Math.floor(nextMaxCharges));
      charges = Math.max(0, Math.floor(nextCharges));
      cooldown = 0;
    },
    reset(nextCharges?: number) {
      if (nextCharges !== undefined) {
        maxCharges = Math.max(0, Math.floor(nextCharges));
      }
      charges = maxCharges;
      cooldown = 0;
    },
    fire(
      originX,
      originY,
      originZ,
      yaw,
      floor,
      crouched,
      colliders,
      guards,
      cameras,
    ): PistolFireResult {
      const laser = computeAimLaser(
        originX,
        originY,
        originZ,
        yaw,
        floor,
        crouched,
        colliders,
        guards,
        cameras,
        EMP_DART_MAX_RANGE,
      );

      if (charges <= 0 || cooldown > 0) {
        return {
          ...laser,
          fired: false,
          shotNoiseRadius: 0,
          impactNoiseRadius: 0,
        };
      }

      charges -= 1;
      cooldown = EMP_DART_COOLDOWN_SEC;
      return {
        ...laser,
        fired: true,
        shotNoiseRadius: EMP_SHOT_NOISE_RADIUS,
        impactNoiseRadius: 0,
      };
    },
  };
}

export function findTakedownCandidate(
  playerX: number,
  playerZ: number,
  playerFloor: FloorLevel,
  guards: readonly GuardRuntime[],
  colliders: readonly AABBCollider[],
  maxRange = TAKEDOWN_RANGE,
): GuardRuntime | null {
  let best: GuardRuntime | null = null;
  let bestDistSq = maxRange * maxRange;

  for (const g of guards) {
    if (!g.alive || g.floor !== playerFloor) continue;
    if (g.state === 'Alert') continue;

    const dx = g.x - playerX;
    const dz = g.z - playerZ;
    const dSq = dx * dx + dz * dz;
    if (dSq > bestDistSq) continue;

    if (!hasLineOfSight(playerX, playerZ, g.x, g.z, colliders, playerFloor, false)) {
      continue;
    }

    bestDistSq = dSq;
    best = g;
  }

  return best;
}
