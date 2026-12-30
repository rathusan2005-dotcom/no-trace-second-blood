import type { RectBounds } from '../types/compound';

export const DRONE_MAX_RANGE = 36.0;
export const DRONE_SPEED = 11.5;
export const DRONE_ALTITUDE_Y = 3.6;

export interface DroneState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  signalStrength: number;
}

export interface DroneController {
  readonly state: DroneState;
  enter(playerX: number, playerZ: number, playerYaw: number): void;
  exit(): void;
  update(
    dt: number,
    moveX: number,
    moveZ: number,
    anchorX: number,
    anchorZ: number,
  ): DroneState;
  reset(): void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createDroneController(bounds: RectBounds): DroneController {
  const state: DroneState = {
    active: false,
    x: 0,
    y: DRONE_ALTITUDE_Y,
    z: 0,
    yaw: 0,
    signalStrength: 1,
  };

  return {
    get state() {
      return state;
    },

    enter(playerX, playerZ, playerYaw) {
      state.active = true;
      state.x = playerX;
      state.y = DRONE_ALTITUDE_Y;
      state.z = playerZ;
      state.yaw = playerYaw;
      state.signalStrength = 1;
    },

    exit() {
      state.active = false;
    },

    update(dt, moveX, moveZ, anchorX, anchorZ) {
      if (!state.active) return state;
      const safeDt = Math.max(0, dt);
      const len = Math.hypot(moveX, moveZ);
      if (len > 0.01) {
        const nx = moveX / len;
        const nz = moveZ / len;
        state.x += nx * DRONE_SPEED * safeDt;
        state.z += nz * DRONE_SPEED * safeDt;
        state.yaw = Math.atan2(nx, nz);
      }

      // Clamp to compound bounds
      const margin = 1.0;
      state.x = clamp(state.x, bounds.minX + margin, bounds.maxX - margin);
      state.z = clamp(state.z, bounds.minZ + margin, bounds.maxZ - margin);

      // Clamp radial distance from stationary player anchor
      const dx = state.x - anchorX;
      const dz = state.z - anchorZ;
      const dist = Math.hypot(dx, dz);
      if (dist > DRONE_MAX_RANGE) {
        state.x = anchorX + (dx / dist) * DRONE_MAX_RANGE;
        state.z = anchorZ + (dz / dist) * DRONE_MAX_RANGE;
        state.signalStrength = 0.25;
      } else {
        const ratio = dist / DRONE_MAX_RANGE;
        state.signalStrength = ratio < 0.65 ? 1 : clamp(1 - ((ratio - 0.65) / 0.35) * 0.75, 0.25, 1);
      }

      state.y = DRONE_ALTITUDE_Y;
      return state;
    },

    reset() {
      state.active = false;
      state.x = 0;
      state.y = DRONE_ALTITUDE_Y;
      state.z = 0;
      state.yaw = 0;
      state.signalStrength = 1;
    },
  };
}
