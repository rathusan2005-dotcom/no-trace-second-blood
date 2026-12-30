import type {
  AABBCollider,
  CompoundData,
  EscortNpcDef,
  FloorLevel,
  Vec2,
} from '../types/compound';
import {
  extractCompoundColliders,
  resolveCircleAABBs,
  sampleElevation,
} from './collision';
import type { GuardRuntime } from './guards';
import {
  hasLineOfSight,
  isPointInVisionCone,
  type SmokeOccluder,
} from './visibility';

export const ESCORT_RADIUS = 0.36;
export const ESCORT_INTERACT_RANGE = 2.4;
export const ESCORT_FOLLOW_GAP = 1.45;
export const ESCORT_REUNION_RANGE = 3.4;
export const ESCORT_SPEED_WALK = 5.4;
export const ESCORT_SPEED_CROUCH = 2.85;
export const ESCORT_COMPROMISE_SEC = 5.5;
export const ESCORT_EXTRACT_PROXIMITY = 5.5;
const BREADCRUMB_MIN_STEP = 0.45;
const MAX_BREADCRUMBS = 180;

export type EscortState =
  | 'waiting_locked'
  | 'following'
  | 'holding'
  | 'spotted'
  | 'captured'
  | 'extracted';

export interface EscortRuntime {
  id: string;
  name: string;
  buildingId?: string;
  doorId?: string;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  yaw: number;
  state: EscortState;
  crouched: boolean;
  concealed: boolean;
  compromiseTimer: number;
  reunionTriggered: boolean;
}

export interface EscortStepResult {
  reunionJustTriggered: boolean;
  captured: boolean;
  spottedActive: boolean;
}

export interface EscortController {
  readonly enabled: boolean;
  readonly runtime: EscortRuntime | null;
  reset(): void;
  recordPlayerBreadcrumb(x: number, z: number, floor: FloorLevel): void;
  update(
    dt: number,
    player: { x: number; y: number; z: number; floor: FloorLevel; crouched: boolean; alive: boolean },
    guards: readonly GuardRuntime[],
    doorUnlocked: boolean,
    smokeClouds?: readonly SmokeOccluder[],
  ): EscortStepResult;
  toggleHold(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): 'following' | 'holding' | null;
  canInteract(playerX: number, playerZ: number, playerFloor: FloorLevel): boolean;
  isNearExtraction(exX: number, exZ: number): boolean;
  markExtracted(): void;
}

interface Breadcrumb extends Vec2 {
  floor: FloorLevel;
}

function isInsideOfficeSafeZone(x: number, z: number, floor: FloorLevel): boolean {
  return floor === 1 && x >= 14.1 && x <= 18.8 && z >= -15.8 && z <= -4.6;
}

function makeInitialRuntime(def: EscortNpcDef, compound: CompoundData): EscortRuntime {
  const startElev = sampleElevation(
    def.x,
    def.z,
    def.floor === 1 ? 3.5 : 0,
    def.floor,
    compound.ramps,
    compound.slabs,
  );
  return {
    id: def.id,
    name: def.name,
    buildingId: def.buildingId,
    doorId: def.doorId,
    x: def.x,
    y: startElev.y,
    z: def.z,
    floor: startElev.floor,
    yaw: Math.PI,
    state: 'waiting_locked',
    crouched: false,
    concealed: true,
    compromiseTimer: 0,
    reunionTriggered: false,
  };
}

export function createEscortController(
  compound: CompoundData,
  colliders?: readonly AABBCollider[],
): EscortController {
  const def = compound.escortNpc ?? null;
  const resolvedColliders = colliders ?? extractCompoundColliders(compound);

  let runtime: EscortRuntime | null = def ? makeInitialRuntime(def, compound) : null;
  let breadcrumbs: Breadcrumb[] = [];
  let resumeState: 'following' | 'holding' = 'following';

  const reset = () => {
    runtime = def ? makeInitialRuntime(def, compound) : null;
    breadcrumbs = [];
    resumeState = 'following';
  };

  const recordPlayerBreadcrumb = (x: number, z: number, floor: FloorLevel) => {
    if (!runtime || runtime.state === 'waiting_locked' || runtime.state === 'captured' || runtime.state === 'extracted') {
      return;
    }
    const last = breadcrumbs[breadcrumbs.length - 1];
    if (!last || last.floor !== floor || Math.hypot(x - last.x, z - last.z) >= BREADCRUMB_MIN_STEP) {
      breadcrumbs.push({ x, z, floor });
      if (breadcrumbs.length > MAX_BREADCRUMBS) {
        breadcrumbs.shift();
      }
    }
  };

  const checkAlertGuardSeesEscort = (
    r: EscortRuntime,
    guards: readonly GuardRuntime[],
    smokeClouds?: readonly SmokeOccluder[],
  ): boolean => {
    for (const g of guards) {
      if (!g.alive || g.floor !== r.floor) continue;
      if (g.state !== 'Alert') continue;
      if (!isPointInVisionCone(g.x, g.z, g.yaw, g.fovRad, g.sightRange, r.x, r.z)) {
        continue;
      }
      if (hasLineOfSight(g.x, g.z, r.x, r.z, resolvedColliders, g.floor, r.crouched, smokeClouds)) {
        return true;
      }
    }
    return false;
  };

  const checkAnyGuardSeesEscort = (
    r: EscortRuntime,
    guards: readonly GuardRuntime[],
    smokeClouds?: readonly SmokeOccluder[],
  ): boolean => {
    for (const g of guards) {
      if (!g.alive || g.floor !== r.floor) continue;
      if (!isPointInVisionCone(g.x, g.z, g.yaw, g.fovRad, g.sightRange, r.x, r.z)) {
        continue;
      }
      if (hasLineOfSight(g.x, g.z, r.x, r.z, resolvedColliders, g.floor, r.crouched, smokeClouds)) {
        return true;
      }
    }
    return false;
  };

  return {
    get enabled() {
      return def !== null;
    },

    get runtime() {
      return runtime;
    },

    reset,
    recordPlayerBreadcrumb,

    update(dt, player, guards, doorUnlocked, smokeClouds): EscortStepResult {
      if (!runtime || runtime.state === 'captured' || runtime.state === 'extracted') {
        return { reunionJustTriggered: false, captured: false, spottedActive: false };
      }
      const safeDt = Math.max(0, dt);

      // Waiting inside locked 2F Detention Office until unlocked & Ghost approaches
      if (runtime.state === 'waiting_locked') {
        runtime.concealed = true;
        runtime.crouched = true;
        const dist = Math.hypot(player.x - runtime.x, player.z - runtime.z);
        if (doorUnlocked && player.alive && player.floor === runtime.floor && dist <= ESCORT_REUNION_RANGE) {
          runtime.state = 'following';
          resumeState = 'following';
          runtime.reunionTriggered = true;
          runtime.concealed = false;
          runtime.crouched = player.crouched;
          breadcrumbs = [{ x: player.x, z: player.z, floor: player.floor }];
          return { reunionJustTriggered: true, captured: false, spottedActive: false };
        }
        return { reunionJustTriggered: false, captured: false, spottedActive: false };
      }

      // Holding position: crouch & stay concealed inside 2F Office or out of all vision cones
      if (runtime.state === 'holding') {
        runtime.crouched = true;
        const inOffice = isInsideOfficeSafeZone(runtime.x, runtime.z, runtime.floor);
        runtime.concealed = inOffice || !checkAnyGuardSeesEscort(runtime, guards, smokeClouds);
      } else if (runtime.state === 'following') {
        runtime.crouched = player.crouched;
        runtime.concealed = false;

        // Track player trail cleanly around corners & across ramps
        const target =
          breadcrumbs.length > 0
            ? breadcrumbs[0]
            : { x: player.x, z: player.z, floor: player.floor };

        const distToPlayer = Math.hypot(player.x - runtime.x, player.z - runtime.z);
        const needMove =
          runtime.floor !== player.floor ||
          breadcrumbs.length > 1 ||
          distToPlayer > ESCORT_FOLLOW_GAP;

        if (needMove) {
          const dx = target.x - runtime.x;
          const dz = target.z - runtime.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.42 && breadcrumbs.length > 1) {
            breadcrumbs.shift();
          } else if (dist > 0.05) {
            const speed = runtime.crouched ? ESCORT_SPEED_CROUCH : ESCORT_SPEED_WALK;
            const step = Math.min(dist, speed * safeDt);
            const nx = runtime.x + (dx / dist) * step;
            const nz = runtime.z + (dz / dist) * step;

            const prevY = runtime.y;
            const prevFloor = runtime.floor;
            const nextElev = sampleElevation(
              nx,
              nz,
              prevY,
              prevFloor,
              compound.ramps,
              compound.slabs,
            );
            const resolved = nextElev.onRamp
              ? { x: nx, z: nz }
              : resolveCircleAABBs(
                  nx,
                  nz,
                  ESCORT_RADIUS,
                  resolvedColliders,
                  nextElev.floor,
                  compound.bounds,
                );
            const finalElev = sampleElevation(
              resolved.x,
              resolved.z,
              nextElev.y,
              nextElev.floor,
              compound.ramps,
              compound.slabs,
            );
            runtime.x = resolved.x;
            runtime.z = resolved.z;
            runtime.y = finalElev.y;
            runtime.floor = finalElev.floor;
            runtime.yaw = Math.atan2(dx, dz);

            if (Math.hypot(target.x - runtime.x, target.z - runtime.z) < 0.45 && breadcrumbs.length > 0) {
              breadcrumbs.shift();
            }
          }
        }
      }

      // Spot / compromise check: never instant off-screen death
      const spottedByAlert = !runtime.concealed && checkAlertGuardSeesEscort(runtime, guards, smokeClouds);
      if (spottedByAlert) {
        if (runtime.state !== 'spotted') {
          resumeState = runtime.state === 'holding' ? 'holding' : 'following';
          runtime.state = 'spotted';
        }
        runtime.crouched = true;
        runtime.compromiseTimer += safeDt;
        if (runtime.compromiseTimer >= ESCORT_COMPROMISE_SEC) {
          runtime.compromiseTimer = ESCORT_COMPROMISE_SEC;
          runtime.state = 'captured';
          return { reunionJustTriggered: false, captured: true, spottedActive: true };
        }
        return { reunionJustTriggered: false, captured: false, spottedActive: true };
      }

      if (runtime.compromiseTimer > 0) {
        runtime.compromiseTimer = Math.max(0, runtime.compromiseTimer - 1.8 * safeDt);
      }
      if (runtime.state === 'spotted') {
        runtime.state = resumeState;
      }

      return { reunionJustTriggered: false, captured: false, spottedActive: false };
    },

    toggleHold(playerX, playerZ, playerFloor) {
      if (
        !runtime ||
        runtime.state === 'waiting_locked' ||
        runtime.state === 'captured' ||
        runtime.state === 'extracted'
      ) {
        return null;
      }
      if (runtime.floor !== playerFloor) return null;
      const dist = Math.hypot(playerX - runtime.x, playerZ - runtime.z);
      if (dist > ESCORT_INTERACT_RANGE) return null;
      if (runtime.state === 'holding' || (runtime.state === 'spotted' && resumeState === 'holding')) {
        runtime.state = 'following';
        resumeState = 'following';
        runtime.concealed = false;
        breadcrumbs = [{ x: playerX, z: playerZ, floor: playerFloor }];
        return 'following';
      }
      runtime.state = 'holding';
      resumeState = 'holding';
      runtime.crouched = true;
      return 'holding';
    },

    canInteract(playerX, playerZ, playerFloor) {
      if (
        !runtime ||
        runtime.state === 'waiting_locked' ||
        runtime.state === 'captured' ||
        runtime.state === 'extracted'
      ) {
        return false;
      }
      if (runtime.floor !== playerFloor) return false;
      return Math.hypot(playerX - runtime.x, playerZ - runtime.z) <= ESCORT_INTERACT_RANGE;
    },

    isNearExtraction(exX, exZ) {
      if (!runtime || runtime.state === 'waiting_locked' || runtime.state === 'captured') {
        return false;
      }
      if (runtime.floor !== 0) return false;
      return Math.hypot(runtime.x - exX, runtime.z - exZ) <= ESCORT_EXTRACT_PROXIMITY;
    },

    markExtracted() {
      if (runtime) {
        runtime.state = 'extracted';
      }
    },
  };
}
