import type {
  AABBCollider,
  CompoundData,
  FloorLevel,
  SearchlightDef,
} from '../types/compound';
import {
  hasLineOfSight,
  isPointInVisionCone,
  type SmokeOccluder,
} from './visibility';

export interface SearchlightRuntime {
  def: SearchlightDef;
  currentYaw: number;
  fovRad: number;
  active: boolean;
  detectionProgress: number; // 0..1
  suspiciousDispatched: boolean;
  alertDispatched: boolean;
  sweepPhase: number;
}

export interface SearchlightDispatchEvent {
  searchlightId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  alert: boolean;
}

export interface SearchlightStepResult {
  highestDetection: number;
  dispatchEvents: SearchlightDispatchEvent[];
}

export interface SearchlightSnapshotEntry {
  id: string;
  active: boolean;
}

export interface SearchlightManager {
  readonly lights: readonly SearchlightRuntime[];
  update(
    dt: number,
    player: { x: number; z: number; floor: FloorLevel; alive: boolean; crouched: boolean },
    smokeClouds?: readonly SmokeOccluder[],
  ): SearchlightStepResult;
  disableByTerminal(terminalId: string): string[];
  disableByBreaker(breakerId: string): string[];
  getSnapshot(): SearchlightSnapshotEntry[];
  restoreSnapshot(snap: readonly SearchlightSnapshotEntry[]): void;
  reset(): void;
}

const DETECT_RAMP_SEC = 1.25;
const DETECT_DECAY_RATE = 0.55;

export function createSearchlightManager(
  compound: Pick<CompoundData, 'searchlights'>,
  colliders: readonly AABBCollider[],
): SearchlightManager {
  const lights: SearchlightRuntime[] = (compound.searchlights ?? []).map((def, idx) => ({
    def,
    currentYaw: def.yaw,
    fovRad: (def.fovDeg * Math.PI) / 180,
    active: true,
    detectionProgress: 0,
    suspiciousDispatched: false,
    alertDispatched: false,
    sweepPhase: idx * 1.4,
  }));

  return {
    get lights() {
      return lights;
    },

    update(dt, player, smokeClouds) {
      const safeDt = Math.max(0, dt);
      let highestDetection = 0;
      const dispatchEvents: SearchlightDispatchEvent[] = [];

      for (const l of lights) {
        if (!l.active) {
          l.detectionProgress = 0;
          continue;
        }

        if (l.def.sweepDeg > 0 && l.def.sweepSpeedDeg > 0) {
          const omega = (l.def.sweepSpeedDeg * Math.PI) / 180 / Math.max(0.25, (l.def.sweepDeg * Math.PI) / 180);
          l.sweepPhase += safeDt * omega;
          const halfSweep = ((l.def.sweepDeg * 0.5) * Math.PI) / 180;
          l.currentYaw = l.def.yaw + Math.sin(l.sweepPhase) * halfSweep;
        } else {
          l.currentYaw = l.def.yaw;
        }

        let spotted = false;
        if (player.alive && player.floor === l.def.floor) {
          const inCone = isPointInVisionCone(
            l.def.x,
            l.def.z,
            l.currentYaw,
            l.fovRad,
            l.def.range,
            player.x,
            player.z,
          );
          if (
            inCone &&
            hasLineOfSight(
              l.def.x,
              l.def.z,
              player.x,
              player.z,
              colliders,
              l.def.floor,
              player.crouched,
              smokeClouds,
            )
          ) {
            spotted = true;
          }
        }

        if (spotted) {
          l.detectionProgress = Math.min(1, l.detectionProgress + safeDt / DETECT_RAMP_SEC);
          if (l.detectionProgress >= 0.45 && !l.suspiciousDispatched) {
            l.suspiciousDispatched = true;
            dispatchEvents.push({
              searchlightId: l.def.id,
              x: player.x,
              z: player.z,
              floor: player.floor,
              alert: false,
            });
          }
          if (l.detectionProgress >= 1 && !l.alertDispatched) {
            l.alertDispatched = true;
            dispatchEvents.push({
              searchlightId: l.def.id,
              x: player.x,
              z: player.z,
              floor: player.floor,
              alert: true,
            });
          }
        } else {
          l.detectionProgress = Math.max(0, l.detectionProgress - DETECT_DECAY_RATE * safeDt);
          if (l.detectionProgress < 0.1) {
            l.suspiciousDispatched = false;
            l.alertDispatched = false;
          }
        }

        if (l.detectionProgress > highestDetection) {
          highestDetection = l.detectionProgress;
        }
      }

      return { highestDetection, dispatchEvents };
    },

    disableByTerminal(terminalId) {
      const disabled: string[] = [];
      for (const l of lights) {
        if (l.active && l.def.terminalId === terminalId) {
          l.active = false;
          l.detectionProgress = 0;
          disabled.push(l.def.id);
        }
      }
      return disabled;
    },

    disableByBreaker(breakerId) {
      const disabled: string[] = [];
      for (const l of lights) {
        if (l.active && l.def.breakerId === breakerId) {
          l.active = false;
          l.detectionProgress = 0;
          disabled.push(l.def.id);
        }
      }
      return disabled;
    },

    getSnapshot() {
      return lights.map((l) => ({ id: l.def.id, active: l.active }));
    },

    restoreSnapshot(snap) {
      const byId = new Map(snap.map((s) => [s.id, s]));
      for (const l of lights) {
        const s = byId.get(l.def.id);
        l.active = s ? s.active : true;
        l.detectionProgress = 0;
        l.suspiciousDispatched = false;
        l.alertDispatched = false;
      }
    },

    reset() {
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        l.active = true;
        l.currentYaw = l.def.yaw;
        l.detectionProgress = 0;
        l.suspiciousDispatched = false;
        l.alertDispatched = false;
        l.sweepPhase = i * 1.4;
      }
    },
  };
}
