import type {
  AABBCollider,
  CameraDef,
  CompoundData,
  FloorLevel,
  Vec2,
} from '../types/compound';
import type { BodyRuntime } from './bodies';
import { extractCompoundColliders } from './collision';
import type { EvidenceItem } from './guards';
import { hasLineOfSight, isPointInVisionCone, type SmokeOccluder } from './visibility';

export const CAMERA_DEFAULT_RANGE = 11.5;
export const CAMERA_DEFAULT_FOV_RAD = (56 * Math.PI) / 180;
export const CAMERA_DEFAULT_SWEEP_SPEED_RAD = (23 * Math.PI) / 180;
export const CAMERA_ENDPOINT_PAUSE_SEC = 1.15;
export const CAMERA_SUSPICIOUS_THRESHOLD = 35;
export const CAMERA_ALARM_THRESHOLD = 100;
export const CAMERA_ALARM_COOLDOWN_SEC = 6.0;
export const CAMERA_CALLOUT_INTERVAL_SEC = 3.0;
export const CAMERA_LOCAL_SIREN_RADIUS = 12.0;

export type CameraState = 'Active' | 'Suspicious' | 'Alarm' | 'Looped' | 'Broken' | 'Disabled';

export interface CameraPlayerInput {
  x: number;
  z: number;
  floor: FloorLevel;
  crouched: boolean;
  alive: boolean;
}

export interface CameraRuntime {
  id: string;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  buildingId?: string;
  terminalId?: string;
  baseYaw: number;
  currentYaw: number;
  sweepHalfRad: number;
  sweepDir: 1 | -1;
  pauseTimer: number;
  sweepSpeedRad: number;
  fovRad: number;
  range: number;
  hardened: boolean;
  state: CameraState;
  awareness: number;
  alarmTimer: number;
  calloutTimer: number;
  localAlarmPulseTimer: number;
  trackingPlayer: boolean;
  lastSpottedPos: Vec2 | null;
  flaggedBodyIds: Set<string>;
}

export interface CameraLocalBodyAlarm {
  cameraId: string;
  bodyGuardId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  sirenRadius: number;
}

export interface CameraDispatchEvent {
  cameraId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  reason: 'player' | 'body' | 'broken';
  tamperAlarm?: boolean;
}

export interface CameraStepResult {
  globalAlarmActive: boolean;
  globalAlarmTriggered: boolean;
  globalAlarmTarget: (Vec2 & { floor: FloorLevel }) | null;
  localBodyAlarms: CameraLocalBodyAlarm[];
  securityDispatches: CameraDispatchEvent[];
}

export interface CameraManager {
  readonly cameras: readonly CameraRuntime[];
  readonly globalAlarmActive: boolean;
  reset(): void;
  update(
    dt: number,
    player: CameraPlayerInput,
    visibleBodies: readonly BodyRuntime[],
    smokeClouds?: readonly SmokeOccluder[],
  ): CameraStepResult;
  shootCamera(cameraId: string): CameraDispatchEvent | null;
  loopCamera(cameraId: string): boolean;
  disableTerminal(terminalId: string): number;
  disableCameras(cameraIds: readonly string[]): number;
  isTerminalDisabled(terminalId: string): boolean;
  getDisabledTerminalIds(): string[];
  getSnapshot(): {
    cameras: { id: string; state: CameraState }[];
    disabledTerminalIds: string[];
  };
  restoreSnapshot(snap: {
    cameras: readonly { id: string; state: CameraState }[];
    disabledTerminalIds: readonly string[];
  }): void;
  getBrokenCameraEvidence(): EvidenceItem[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function moveTowardsAngle(current: number, target: number, maxDelta: number): number {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxDelta) return normalizeAngle(target);
  return normalizeAngle(current + Math.sign(diff) * maxDelta);
}

function createCameraFromDef(def: CameraDef): CameraRuntime {
  const sweepHalfRad = ((def.sweepDeg ?? 70) * Math.PI) / 360;
  return {
    id: def.id,
    x: def.x,
    y: def.y,
    z: def.z,
    floor: def.floor ?? 0,
    buildingId: def.buildingId,
    terminalId: def.terminalId,
    baseYaw: def.yaw,
    currentYaw: def.yaw,
    sweepHalfRad,
    sweepDir: 1,
    pauseTimer: 0.35,
    sweepSpeedRad:
      def.sweepSpeedDeg !== undefined
        ? (def.sweepSpeedDeg * Math.PI) / 180
        : CAMERA_DEFAULT_SWEEP_SPEED_RAD,
    fovRad:
      def.fovDeg !== undefined
        ? (def.fovDeg * Math.PI) / 180
        : CAMERA_DEFAULT_FOV_RAD,
    range: def.range ?? CAMERA_DEFAULT_RANGE,
    hardened: Boolean(def.hardened),
    state: 'Active',
    awareness: 0,
    alarmTimer: 0,
    calloutTimer: 0,
    localAlarmPulseTimer: 0,
    trackingPlayer: false,
    lastSpottedPos: null,
    flaggedBodyIds: new Set<string>(),
  };
}

export function createCameraManager(
  compound: CompoundData,
  colliders?: readonly AABBCollider[],
): CameraManager {
  const resolvedColliders = colliders ?? extractCompoundColliders(compound);
  const cameras: CameraRuntime[] = [];
  const disabledTerminals = new Set<string>();

  const reset = () => {
    cameras.length = 0;
    disabledTerminals.clear();
    for (const def of compound.cameras) {
      cameras.push(createCameraFromDef(def));
    }
  };

  reset();

  const isAnyGlobalAlarmActive = () =>
    cameras.some((c) => c.state === 'Alarm' && c.alarmTimer > 0);

  return {
    get cameras() {
      return cameras;
    },

    get globalAlarmActive() {
      return isAnyGlobalAlarmActive();
    },

    reset,

    update(dt, player, visibleBodies, smokeClouds): CameraStepResult {
      const safeDt = Math.max(0, dt);
      let globalAlarmTriggered = false;
      let globalAlarmTarget: (Vec2 & { floor: FloorLevel }) | null = null;
      const localBodyAlarms: CameraLocalBodyAlarm[] = [];
      const securityDispatches: CameraDispatchEvent[] = [];

      for (const cam of cameras) {
        if (cam.localAlarmPulseTimer > 0) {
          cam.localAlarmPulseTimer = Math.max(0, cam.localAlarmPulseTimer - safeDt);
        }

        if (cam.state === 'Broken' || cam.state === 'Disabled' || cam.state === 'Looped') {
          cam.trackingPlayer = false;
          continue;
        }

        // 1. Check player visibility in camera cone
        let seesPlayer = false;
        let distToPlayer = Infinity;
        if (player.alive && player.floor === cam.floor) {
          distToPlayer = Math.hypot(player.x - cam.x, player.z - cam.z);
          if (
            isPointInVisionCone(
              cam.x,
              cam.z,
              cam.currentYaw,
              cam.fovRad,
              cam.range,
              player.x,
              player.z,
            ) &&
            hasLineOfSight(
              cam.x,
              cam.z,
              player.x,
              player.z,
              resolvedColliders,
              cam.floor,
              player.crouched,
              smokeClouds,
            )
          ) {
            seesPlayer = true;
          }
        }

        cam.trackingPlayer = seesPlayer;

        if (seesPlayer) {
          cam.lastSpottedPos = { x: player.x, z: player.z };
          // Smoothly track the player within an extended sweep limit
          const desiredYaw = Math.atan2(player.x - cam.x, player.z - cam.z);
          const rel = normalizeAngle(desiredYaw - cam.baseYaw);
          const maxTrack = cam.sweepHalfRad + 0.35;
          const clampedTarget = normalizeAngle(
            cam.baseYaw + clamp(rel, -maxTrack, maxTrack),
          );
          cam.currentYaw = moveTowardsAngle(cam.currentYaw, clampedTarget, 3.2 * safeDt);

          const distFactor = clamp(1.65 - (distToPlayer / cam.range) * 0.95, 0.65, 1.7);
          const postureFactor = player.crouched ? 0.68 : 1.0;
          const prevState = cam.state;
          cam.awareness = clamp(
            cam.awareness + 82 * distFactor * postureFactor * safeDt,
            0,
            CAMERA_ALARM_THRESHOLD,
          );

          if (cam.awareness >= CAMERA_ALARM_THRESHOLD) {
            cam.state = 'Alarm';
            cam.alarmTimer = CAMERA_ALARM_COOLDOWN_SEC;
            if (prevState !== 'Alarm') {
              globalAlarmTriggered = true;
              globalAlarmTarget = { x: player.x, z: player.z, floor: cam.floor };
              cam.calloutTimer = CAMERA_CALLOUT_INTERVAL_SEC;
              securityDispatches.push({
                cameraId: cam.id,
                x: player.x,
                z: player.z,
                floor: cam.floor,
                reason: 'player',
              });
            } else {
              cam.calloutTimer -= safeDt;
              if (cam.calloutTimer <= 0) {
                cam.calloutTimer = CAMERA_CALLOUT_INTERVAL_SEC;
                globalAlarmTriggered = true;
                globalAlarmTarget = { x: player.x, z: player.z, floor: cam.floor };
              }
            }
          } else if (cam.awareness >= CAMERA_SUSPICIOUS_THRESHOLD && cam.state === 'Active') {
            cam.state = 'Suspicious';
          }
        } else {
          // Player not visible: handle Alarm cooldown or sweep
          if (cam.state === 'Alarm') {
            cam.alarmTimer = Math.max(0, cam.alarmTimer - safeDt);
            if (cam.alarmTimer <= 0) {
              cam.state = 'Active';
              cam.awareness = 0;
              cam.calloutTimer = 0;
            }
          } else {
            cam.awareness = Math.max(0, cam.awareness - 28 * safeDt);
            if (cam.state === 'Suspicious' && cam.awareness < CAMERA_SUSPICIOUS_THRESHOLD * 0.5) {
              cam.state = 'Active';
            }

            // Standard back-and-forth sweep with endpoint pause
            if (cam.sweepHalfRad > 0.01) {
              if (cam.pauseTimer > 0) {
                cam.pauseTimer = Math.max(0, cam.pauseTimer - safeDt);
              } else {
                const rel = normalizeAngle(cam.currentYaw - cam.baseYaw);
                const nextRel = rel + cam.sweepDir * cam.sweepSpeedRad * safeDt;
                if (nextRel >= cam.sweepHalfRad) {
                  cam.currentYaw = normalizeAngle(cam.baseYaw + cam.sweepHalfRad);
                  cam.sweepDir = -1;
                  cam.pauseTimer = CAMERA_ENDPOINT_PAUSE_SEC;
                } else if (nextRel <= -cam.sweepHalfRad) {
                  cam.currentYaw = normalizeAngle(cam.baseYaw - cam.sweepHalfRad);
                  cam.sweepDir = 1;
                  cam.pauseTimer = CAMERA_ENDPOINT_PAUSE_SEC;
                } else {
                  cam.currentYaw = normalizeAngle(cam.baseYaw + nextRel);
                }
              }
            }
          }
        }

        // 2. Check unhidden bodies in camera cone (Local Siren + Security Room dispatch)
        for (const body of visibleBodies) {
          if (body.hidden || body.floor !== cam.floor) continue;
          if (cam.flaggedBodyIds.has(body.guardId)) continue;

          if (
            isPointInVisionCone(
              cam.x,
              cam.z,
              cam.currentYaw,
              cam.fovRad,
              cam.range,
              body.x,
              body.z,
            ) &&
            hasLineOfSight(
              cam.x,
              cam.z,
              body.x,
              body.z,
              resolvedColliders,
              cam.floor,
              true,
              smokeClouds,
            )
          ) {
            cam.flaggedBodyIds.add(body.guardId);
            cam.localAlarmPulseTimer = 3.6;
            if (cam.state === 'Active') {
              cam.state = 'Suspicious';
              cam.awareness = Math.max(cam.awareness, 65);
            }
            localBodyAlarms.push({
              cameraId: cam.id,
              bodyGuardId: body.guardId,
              x: body.x,
              z: body.z,
              floor: body.floor,
              sirenRadius: CAMERA_LOCAL_SIREN_RADIUS,
            });
            securityDispatches.push({
              cameraId: cam.id,
              x: body.x,
              z: body.z,
              floor: body.floor,
              reason: 'body',
            });
          }
        }
      }

      return {
        globalAlarmActive: isAnyGlobalAlarmActive(),
        globalAlarmTriggered,
        globalAlarmTarget,
        localBodyAlarms,
        securityDispatches,
      };
    },

    loopCamera(cameraId: string): boolean {
      const cam = cameras.find((c) => c.id === cameraId);
      if (!cam || cam.state === 'Broken' || cam.state === 'Disabled' || cam.state === 'Looped') {
        return false;
      }
      cam.state = 'Looped';
      cam.awareness = 0;
      cam.alarmTimer = 0;
      cam.calloutTimer = 0;
      cam.localAlarmPulseTimer = 0;
      cam.trackingPlayer = false;
      return true;
    },

    shootCamera(cameraId: string): CameraDispatchEvent | null {
      const cam = cameras.find((c) => c.id === cameraId);
      if (!cam || cam.state === 'Broken' || cam.state === 'Disabled') {
        return null;
      }
      cam.state = 'Broken';
      cam.awareness = 0;
      cam.alarmTimer = 0;
      cam.calloutTimer = 0;
      cam.localAlarmPulseTimer = cam.hardened ? 4.5 : 0;
      cam.trackingPlayer = false;
      return {
        cameraId: cam.id,
        x: cam.x,
        z: cam.z,
        floor: cam.floor,
        reason: 'broken',
        tamperAlarm: cam.hardened ? true : undefined,
      };
    },

    disableTerminal(terminalId: string): number {
      const link = compound.terminalLinks.find((t) => t.id === terminalId);
      disabledTerminals.add(terminalId);
      let count = 0;
      for (const cam of cameras) {
        const linked =
          cam.terminalId === terminalId ||
          (link?.cameraIds.includes(cam.id) ?? false);
        if (!linked) continue;
        if (cam.state === 'Broken' || cam.state === 'Disabled') continue;
        cam.state = 'Disabled';
        cam.awareness = 0;
        cam.alarmTimer = 0;
        cam.calloutTimer = 0;
        cam.localAlarmPulseTimer = 0;
        cam.trackingPlayer = false;
        count += 1;
      }
      return count;
    },

    disableCameras(cameraIds: readonly string[]): number {
      let count = 0;
      for (const cam of cameras) {
        if (!cameraIds.includes(cam.id)) continue;
        if (cam.state === 'Broken' || cam.state === 'Disabled') continue;
        cam.state = 'Disabled';
        cam.awareness = 0;
        cam.alarmTimer = 0;
        cam.calloutTimer = 0;
        cam.localAlarmPulseTimer = 0;
        cam.trackingPlayer = false;
        cam.lastSpottedPos = null;
        count += 1;
      }
      return count;
    },

    isTerminalDisabled(terminalId: string): boolean {
      return disabledTerminals.has(terminalId);
    },

    getDisabledTerminalIds(): string[] {
      return Array.from(disabledTerminals);
    },

    getSnapshot() {
      return {
        cameras: cameras.map((c) => ({ id: c.id, state: c.state })),
        disabledTerminalIds: Array.from(disabledTerminals),
      };
    },

    restoreSnapshot(snap) {
      disabledTerminals.clear();
      for (const id of snap.disabledTerminalIds) disabledTerminals.add(id);
      const byId = new Map(snap.cameras.map((c) => [c.id, c.state]));
      for (const cam of cameras) {
        cam.state = byId.get(cam.id) ?? 'Active';
        cam.awareness = 0;
        cam.alarmTimer = 0;
        cam.calloutTimer = 0;
        cam.localAlarmPulseTimer = 0;
        cam.trackingPlayer = false;
        cam.lastSpottedPos = null;
      }
    },

    getBrokenCameraEvidence(): EvidenceItem[] {
      const items: EvidenceItem[] = [];
      for (const cam of cameras) {
        if (cam.state !== 'Broken') continue;
        items.push({
          id: `cam:${cam.id}`,
          kind: 'brokenCamera',
          x: cam.x,
          z: cam.z,
          floor: cam.floor,
        });
      }
      return items;
    },
  };
}
