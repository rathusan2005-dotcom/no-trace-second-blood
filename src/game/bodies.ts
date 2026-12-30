import type { AABBCollider, FloorLevel, HidingSpotDef, RectBounds } from '../types/compound';
import { resolveCircleAABBs } from './collision';
import type { EvidenceItem, GuardRuntime } from './guards';

export const HIDING_SPOT_CAPACITY = 2;
export const BODY_INTERACT_RANGE = 1.65;
export const HIDING_SPOT_RANGE = 2.05;
export const BODY_DRAG_OFFSET = 0.85;
export const BODY_RADIUS = 0.38;
export const BODY_FALL_DURATION = 0.42;
export const BLOOD_TRAIL_MIN_STEP = 0.28;

export type KillMethod = 'takedown' | '9mm' | '45' | 'sniper';

export interface BloodDragSegment {
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  dirX: number;
  dirZ: number;
}

export interface BodyRuntime {
  guardId: string;
  name: string;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  yaw: number;
  hidden: boolean;
  hiddenInSpotId: string | null;
  beingDragged: boolean;
  /** 0 = just neutralized (standing), 1 = fully prone on the floor. */
  fallProgress: number;
  fallImpactTriggered: boolean;
  killedBy: KillMethod;
  lastTrailX: number;
  lastTrailZ: number;
}

export interface BodyManagerSnapshot {
  bodies: BodyRuntime[];
  draggedBodyId: string | null;
  spotCounts: [string, number][];
}

export interface BodyManager {
  readonly bodies: readonly BodyRuntime[];
  readonly draggedBodyId: string | null;
  spawnBody(
    guard: Pick<GuardRuntime, 'id' | 'name' | 'x' | 'y' | 'z' | 'floor' | 'yaw'>,
    killedBy?: KillMethod,
  ): BodyRuntime;
  updateFalls(dt: number): BodyRuntime[];
  startDrag(guardId: string): boolean;
  dropDrag(): boolean;
  updateDrag(
    playerX: number,
    playerY: number,
    playerZ: number,
    playerFloor: FloorLevel,
    playerYaw: number,
    colliders: readonly AABBCollider[],
    bounds?: RectBounds,
    dt?: number,
  ): BloodDragSegment[];
  findDraggableBody(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    maxRange?: number,
  ): BodyRuntime | null;
  findAvailableHidingSpot(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    maxRange?: number,
  ): HidingSpotDef | null;
  hideDraggedBody(spotId: string): boolean;
  getSpotCount(spotId: string): number;
  getVisibleEvidence(): EvidenceItem[];
  getSnapshot(): BodyManagerSnapshot;
  restoreSnapshot(snap: BodyManagerSnapshot): void;
  reset(): void;
}

export function createBodyManager(hidingSpots: readonly HidingSpotDef[]): BodyManager {
  const bodies: BodyRuntime[] = [];
  const spotCounts = new Map<string, number>();
  let draggedBodyId: string | null = null;

  const getSpotCount = (spotId: string): number => spotCounts.get(spotId) ?? 0;

  return {
    get bodies() {
      return bodies;
    },

    get draggedBodyId() {
      return draggedBodyId;
    },

    spawnBody(guard, killedBy: KillMethod = 'takedown') {
      const existing = bodies.find((b) => b.guardId === guard.id);
      if (existing) return existing;
      const body: BodyRuntime = {
        guardId: guard.id,
        name: guard.name,
        x: guard.x,
        y: guard.y,
        z: guard.z,
        floor: guard.floor,
        yaw: guard.yaw,
        hidden: false,
        hiddenInSpotId: null,
        beingDragged: false,
        fallProgress: 0,
        fallImpactTriggered: false,
        killedBy,
        lastTrailX: guard.x,
        lastTrailZ: guard.z,
      };
      bodies.push(body);
      return body;
    },

    updateFalls(dt: number) {
      const impacted: BodyRuntime[] = [];
      if (dt <= 0) return impacted;
      const step = dt / BODY_FALL_DURATION;
      for (const b of bodies) {
        if (b.hidden || b.fallProgress >= 1) continue;
        b.fallProgress = Math.min(1, b.fallProgress + step);
        if (!b.fallImpactTriggered && b.fallProgress >= 0.82) {
          b.fallImpactTriggered = true;
          impacted.push(b);
        }
      }
      return impacted;
    },

    startDrag(guardId: string) {
      if (draggedBodyId !== null) return false;
      const body = bodies.find((b) => b.guardId === guardId && !b.hidden);
      if (!body) return false;
      body.beingDragged = true;
      body.fallProgress = 1;
      body.fallImpactTriggered = true;
      body.lastTrailX = body.x;
      body.lastTrailZ = body.z;
      draggedBodyId = body.guardId;
      return true;
    },

    dropDrag() {
      if (draggedBodyId === null) return false;
      const body = bodies.find((b) => b.guardId === draggedBodyId);
      if (body) {
        body.beingDragged = false;
      }
      draggedBodyId = null;
      return true;
    },

    updateDrag(
      playerX,
      playerY,
      playerZ,
      playerFloor,
      playerYaw,
      colliders,
      bounds,
      dt = 1 / 60,
    ): BloodDragSegment[] {
      const segments: BloodDragSegment[] = [];
      if (draggedBodyId === null) return segments;
      const body = bodies.find((b) => b.guardId === draggedBodyId);
      if (!body || body.hidden) {
        draggedBodyId = null;
        return segments;
      }

      // Trail smoothly behind the player's current position along the vector from player to body
      const dx = body.x - playerX;
      const dz = body.z - playerZ;
      const dist = Math.hypot(dx, dz);
      let targetX: number;
      let targetZ: number;
      if (dist > 0.08) {
        targetX = playerX + (dx / dist) * BODY_DRAG_OFFSET;
        targetZ = playerZ + (dz / dist) * BODY_DRAG_OFFSET;
        body.yaw = Math.atan2(playerX - body.x, playerZ - body.z);
      } else {
        targetX = playerX - Math.sin(playerYaw) * BODY_DRAG_OFFSET;
        targetZ = playerZ - Math.cos(playerYaw) * BODY_DRAG_OFFSET;
        body.yaw = playerYaw;
      }

      const alpha = 1 - Math.exp(-14 * Math.max(0.001, dt));
      const nextX = body.x + (targetX - body.x) * alpha;
      const nextZ = body.z + (targetZ - body.z) * alpha;

      const resolved = resolveCircleAABBs(
        nextX,
        nextZ,
        BODY_RADIUS,
        colliders,
        playerFloor,
        bounds,
      );
      body.x = resolved.x;
      body.z = resolved.z;
      body.y = playerY;
      body.floor = playerFloor;

      if (body.killedBy === '45') {
        const moveDx = body.x - body.lastTrailX;
        const moveDz = body.z - body.lastTrailZ;
        const moveDist = Math.hypot(moveDx, moveDz);
        if (moveDist >= BLOOD_TRAIL_MIN_STEP) {
          segments.push({
            x: body.lastTrailX,
            y: body.y,
            z: body.lastTrailZ,
            floor: body.floor,
            dirX: moveDx / moveDist,
            dirZ: moveDz / moveDist,
          });
          body.lastTrailX = body.x;
          body.lastTrailZ = body.z;
        }
      }

      return segments;
    },

    findDraggableBody(playerX, playerZ, playerFloor, maxRange = BODY_INTERACT_RANGE) {
      if (draggedBodyId !== null) return null;
      let best: BodyRuntime | null = null;
      let bestDistSq = maxRange * maxRange;

      for (const b of bodies) {
        if (b.hidden || b.floor !== playerFloor) continue;
        const dSq = (b.x - playerX) * (b.x - playerX) + (b.z - playerZ) * (b.z - playerZ);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = b;
        }
      }
      return best;
    },

    findAvailableHidingSpot(playerX, playerZ, playerFloor, maxRange = HIDING_SPOT_RANGE) {
      let best: HidingSpotDef | null = null;
      let bestDistSq = maxRange * maxRange;

      for (const spot of hidingSpots) {
        if (spot.floor !== playerFloor) continue;
        if (getSpotCount(spot.id) >= HIDING_SPOT_CAPACITY) continue;
        const dSq =
          (spot.x - playerX) * (spot.x - playerX) + (spot.z - playerZ) * (spot.z - playerZ);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = spot;
        }
      }
      return best;
    },

    hideDraggedBody(spotId: string) {
      if (draggedBodyId === null) return false;
      const spot = hidingSpots.find((s) => s.id === spotId);
      if (!spot) return false;
      const count = getSpotCount(spotId);
      if (count >= HIDING_SPOT_CAPACITY) return false;

      const body = bodies.find((b) => b.guardId === draggedBodyId);
      if (!body || body.hidden) return false;

      body.hidden = true;
      body.hiddenInSpotId = spotId;
      body.beingDragged = false;
      spotCounts.set(spotId, count + 1);
      draggedBodyId = null;
      return true;
    },

    getSpotCount,

    getVisibleEvidence(): EvidenceItem[] {
      const items: EvidenceItem[] = [];
      for (const b of bodies) {
        if (b.hidden) continue;
        items.push({
          id: `body:${b.guardId}`,
          kind: 'body',
          x: b.x,
          z: b.z,
          floor: b.floor,
        });
      }
      return items;
    },

    getSnapshot(): BodyManagerSnapshot {
      return {
        bodies: bodies.map((b) => ({ ...b })),
        draggedBodyId,
        spotCounts: Array.from(spotCounts.entries()),
      };
    },

    restoreSnapshot(snap: BodyManagerSnapshot) {
      bodies.length = 0;
      for (const b of snap.bodies) {
        bodies.push({ ...b, beingDragged: false });
      }
      spotCounts.clear();
      for (const [id, count] of snap.spotCounts) {
        spotCounts.set(id, count);
      }
      draggedBodyId = null;
    },

    reset() {
      bodies.length = 0;
      spotCounts.clear();
      draggedBodyId = null;
    },
  };
}
