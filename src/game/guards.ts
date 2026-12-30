import type {
  AABBCollider,
  CompoundData,
  EscalationState,
  FloorLevel,
  GuardRole,
  GuardSpawnDef,
  Vec2,
} from '../types/compound';
import { getAcousticMaskZoneAt } from './breakers';
import { extractCompoundColliders, resolveCircleAABBs, sampleElevation } from './collision';
import { canSeeAcrossDarkness } from './darkness';
import type { SnowFootprint } from './footprints';
import type { CompoundNavGrids, NavWaypoint } from './navGrid';
import { buildCompoundNavGrids } from './navGrid';
import {
  hasLineOfSight,
  isPointInVisionCone,
  type SmokeOccluder,
} from './visibility';

export const GUARD_RADIUS = 0.42;
export const GUARD_FOV_RAD = (72 * Math.PI) / 180;
export const GUARD_SIGHT_RANGE = 11.5;
export const GUARD_FIRE_RANGE = 12.2;
export const GUARD_MELEE_RANGE = 1.25;

export const GUARD_SPEED_PATROL = 2.15;
export const GUARD_SPEED_INVESTIGATE = 2.95;
export const GUARD_SPEED_ALERT = 4.05;

export const AWARENESS_STAGE1 = 40;
export const AWARENESS_STAGE2 = 100;

export const SUSPICIOUS_PAUSE_SEC = 0.42;
export const INVESTIGATE_SWEEP_SEC = 3.0;
export const ALERT_SEARCH_SEC = 9.0;
export const FIRST_SHOT_TELEGRAPH_SEC = 0.45;
export const FOLLOWUP_SHOT_INTERVAL_SEC = 0.85;
export const GUNSHOT_NOISE_RADIUS = 14.0;

export const BUMP_RADIUS = 0.92;
export const FOOTSTEP_HEAR_RADIUS = 3.1;
export const SPRINT_HEAR_RADIUS = 6.2;

export const EVIDENCE_ALERT_RADIUS = 9.0;

export const RADIO_DEFAULT_CHECKIN_SEC = 24.0;
export const RADIO_PULSE_DURATION_SEC = 1.4;
export const RADIO_ALERT_CALL_RADIUS = 16.0;

export const DMS_DEFAULT_TIMEOUT_SEC = 18.0;
export const DMS_SPOOF_RANGE = 2.25;
export const INTERROGATE_RANGE = 2.05;
export const INTERROGATE_DURATION_SEC = 4.6;
export const INTERROGATE_CANCEL_DIST = 3.2;

export type RadioEvent =
  | {
      kind: 'checkIn';
      guardId: string;
      guardName: string;
      x: number;
      y: number;
      z: number;
      floor: FloorLevel;
    }
  | {
      kind: 'missedCheckIn';
      guardId: string;
      guardName: string;
      responderId: string;
      x: number;
      z: number;
      floor: FloorLevel;
    }
  | {
      kind: 'alertCallout';
      guardId: string;
      responderId: string;
      x: number;
      z: number;
      floor: FloorLevel;
    }
  | {
      kind: 'dmsStarted';
      guardId: string;
      guardName: string;
      timeoutSec: number;
      x: number;
      z: number;
      floor: FloorLevel;
    }
  | {
      kind: 'dmsExpired';
      guardId: string;
      guardName: string;
      responderIds: string[];
      x: number;
      z: number;
      floor: FloorLevel;
    };

export interface EvidenceItem {
  id: string;
  kind: 'body' | 'brokenCamera';
  x: number;
  z: number;
  floor: FloorLevel;
}

export interface GuardEvidenceDiscovery {
  guardId: string;
  evidenceId: string;
  kind: 'body' | 'brokenCamera';
  x: number;
  z: number;
  floor: FloorLevel;
}

export interface GuardDamageResult {
  hit: boolean;
  neutralized: boolean;
  guard: GuardRuntime | null;
}

export interface PlayerPerceptionInput {
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  crouched: boolean;
  moving: boolean;
  sprinting?: boolean;
  noiseMasked?: boolean;
  sightRangeMult?: number;
  alive: boolean;
}

export interface GuardShotEvent {
  guardId: string;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  floor: FloorLevel;
  hitPlayer: boolean;
  noiseRadius: number;
  melee?: boolean;
  practice?: boolean;
}

export interface GuardStepResult {
  shots: GuardShotEvent[];
  radioEvents: RadioEvent[];
  highestState: EscalationState;
  anySpotted: boolean;
  interrogationCompletedGuardId: string | null;
  interrogationInterruptedGuardId: string | null;
}

export interface GuardRuntime {
  id: string;
  name: string;
  role: GuardRole;
  unarmed: boolean;
  dropsWeapon: boolean;
  keyholderCandidate: boolean;
  isKeyholder: boolean;
  alive: boolean;
  hp: number;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  homeFloor: FloorLevel;
  onRamp: boolean;
  yaw: number;
  buildingId?: string;
  state: EscalationState;
  awareness: number;
  canSeePlayer: boolean;
  lastKnownPos: (Vec2 & { floor: FloorLevel }) | null;
  investigateTarget: (Vec2 & { floor: FloorLevel }) | null;
  aimProgress: number;
  aimTarget: Vec2 | null;
  fovRad: number;
  sightRange: number;
  waypoints: Vec2[];
  waypointIndex: number;
  patrolWaitSec: number;
  initialYaw: number;
  // Internal navigation & state timers
  path: NavWaypoint[];
  stateTimer: number;
  waitTimer: number;
  sweepBaseYaw: number;
  alertTimer: number;
  shotTimer: number;
  hasFiredFirstShot: boolean;
  hitStaggerTimer: number;
  stuckTimer: number;
  stuckAnchor: Vec2;
  stuckRepaths: number;
  repathCooldown: number;
  lastPathGoal: (Vec2 & { floor: FloorLevel }) | null;
  discoveredEvidenceIds: Set<string>;
  footprintCooldown: number;
  firingRangeTarget?: Vec2;
  rangePracticeTimer: number;
  // Radio Officer state
  radioCheckInInterval: number;
  radioCheckInTimer: number;
  radioTransmitPulse: number;
  radioMissedReported: boolean;
  radioAlertCalled: boolean;
  lastAlivePos: Vec2 & { floor: FloorLevel };
  // Dead-Man's-Switch (DMS) officer state
  dmsOfficer: boolean;
  dmsTimeoutSec: number;
  dmsTimer: number;
  dmsActive: boolean;
  dmsSpoofed: boolean;
  dmsTriggered: boolean;
  // Site Commander real-time interrogation state
  commander: boolean;
  interrogated: boolean;
  beingInterrogated: boolean;
  interrogationTimer: number;
  vossTarget: boolean;
}

export interface GuardSnapshotEntry {
  id: string;
  alive: boolean;
  hp: number;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  yaw: number;
  state: EscalationState;
  awareness: number;
  waypointIndex?: number;
  discoveredEvidenceIds?: string[];
  dmsTimer?: number;
  dmsActive?: boolean;
  dmsSpoofed?: boolean;
  dmsTriggered?: boolean;
  interrogated?: boolean;
}

export interface GuardManager {
  readonly guards: readonly GuardRuntime[];
  reset(rng?: () => number): void;
  rebuildNavGrids(nextGrids: CompoundNavGrids): void;
  getSnapshot(): GuardSnapshotEntry[];
  restoreSnapshot(snap: readonly GuardSnapshotEntry[]): void;
  setKeyholder(guardId: string | null): void;
  getSecurityGuard(): GuardRuntime | null;
  damageGuard(
    guardId: string,
    shooterX: number,
    shooterZ: number,
    opts?: { lethalOneShot?: boolean },
  ): GuardDamageResult;
  neutralizeGuard(guardId: string): GuardRuntime | null;
  dispatchGuard(
    guardId: string,
    x: number,
    z: number,
    escalateToAlert?: boolean,
    floor?: FloorLevel,
  ): boolean;
  dispatchNearestGuardTo(
    x: number,
    z: number,
    floor: FloorLevel,
    maxRadius: number,
  ): GuardRuntime | null;
  triggerGlobalAlarm(x: number, z: number, floor: FloorLevel): string[];
  checkEvidenceSightings(
    items: readonly EvidenceItem[],
    smokeClouds?: readonly SmokeOccluder[],
  ): GuardEvidenceDiscovery[];
  checkFootprints(
    prints: readonly SnowFootprint[],
    smokeClouds?: readonly SmokeOccluder[],
  ): string[];
  findLureTargetGuard(x: number, z: number, floor: FloorLevel, radius: number): GuardRuntime | null;
  notifyLure(x: number, z: number, floor: FloorLevel, radius: number): string | null;
  notifyNoise(
    x: number,
    z: number,
    floor: FloorLevel,
    radius: number,
    excludeGuardId?: string,
  ): string[];
  findSpoofableDmsGuard(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): GuardRuntime | null;
  spoofDmsRadio(guardId: string): boolean;
  getActiveDmsAlerts(): {
    guardId: string;
    guardName: string;
    remainingSec: number;
    x: number;
    z: number;
    floor: FloorLevel;
  }[];
  findInterrogatableCommander(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): GuardRuntime | null;
  startInterrogation(guardId: string): boolean;
  getAliveGuardCount(): number;
  update(
    dt: number,
    player: PlayerPerceptionInput,
    smokeClouds?: readonly SmokeOccluder[],
  ): GuardStepResult;
}

const STATE_RANK: Record<EscalationState, number> = {
  Patrol: 0,
  Suspicious: 1,
  Investigating: 2,
  Alert: 3,
};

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

function floorElevationY(compound: CompoundData, floor: FloorLevel): number {
  if (floor === 0) return 0;
  return compound.buildings[0]?.upperFloorY ?? 3.5;
}

function createGuardFromDef(
  def: GuardSpawnDef,
  compound: CompoundData,
  rng: () => number = Math.random,
  radioIdx = 0,
): GuardRuntime {
  const role: GuardRole = def.role ?? 'patrol';
  let chosenWaypoints: Vec2[] = def.waypoints;
  let spawnX = def.x;
  let spawnZ = def.z;

  if (role !== 'security' && def.patrolVariants && def.patrolVariants.length > 0) {
    const idx = Math.min(
      def.patrolVariants.length - 1,
      Math.max(0, Math.floor(rng() * def.patrolVariants.length)),
    );
    const variant = def.patrolVariants[idx];
    if (variant && variant.length > 0) {
      chosenWaypoints = variant;
      spawnX = variant[0].x;
      spawnZ = variant[0].z;
    }
  }

  const waypoints =
    chosenWaypoints.length > 0
      ? chosenWaypoints.map((p) => ({ x: p.x, z: p.z }))
      : [{ x: spawnX, z: spawnZ }];

  let initialYaw = def.yaw ?? 0;
  if (def.yaw === undefined && waypoints.length > 1) {
    const next = waypoints[1];
    initialYaw = Math.atan2(next.x - spawnX, next.z - spawnZ);
  }

  const radioCheckInInterval = def.radioCheckInSec ?? RADIO_DEFAULT_CHECKIN_SEC;
  const radioStagger = Math.min(1, 0.72 + (radioIdx % 3) * 0.14);

  return {
    id: def.id,
    name: def.name ?? def.id,
    role,
    unarmed: Boolean(def.unarmed),
    dropsWeapon: def.dropsWeapon ?? !def.unarmed,
    keyholderCandidate: Boolean(def.keyholderCandidate),
    isKeyholder: false,
    alive: true,
    hp: 2,
    x: spawnX,
    y: floorElevationY(compound, def.floor),
    z: spawnZ,
    floor: def.floor,
    homeFloor: def.floor,
    onRamp: false,
    yaw: initialYaw,
    buildingId: def.buildingId,
    state: 'Patrol',
    awareness: 0,
    canSeePlayer: false,
    lastKnownPos: null,
    investigateTarget: null,
    aimProgress: 0,
    aimTarget: null,
    fovRad: GUARD_FOV_RAD,
    sightRange: GUARD_SIGHT_RANGE,
    waypoints,
    waypointIndex: waypoints.length > 1 ? 1 : 0,
    patrolWaitSec: def.patrolWaitSec ?? 1.8,
    initialYaw,
    path: [],
    stateTimer: 0,
    waitTimer: 0.4,
    sweepBaseYaw: initialYaw,
    alertTimer: 0,
    shotTimer: 0,
    hasFiredFirstShot: false,
    hitStaggerTimer: 0,
    stuckTimer: 0,
    stuckAnchor: { x: spawnX, z: spawnZ },
    stuckRepaths: 0,
    repathCooldown: 0,
    lastPathGoal: null,
    discoveredEvidenceIds: new Set<string>(),
    footprintCooldown: 0,
    firingRangeTarget: def.firingRangeTarget ? { ...def.firingRangeTarget } : undefined,
    rangePracticeTimer: def.firingRangeTarget ? 0.6 + rng() * 1.1 : 0,
    radioCheckInInterval,
    radioCheckInTimer: role === 'radio' ? radioCheckInInterval * radioStagger : 0,
    radioTransmitPulse: 0,
    radioMissedReported: false,
    radioAlertCalled: false,
    lastAlivePos: { x: spawnX, z: spawnZ, floor: def.floor },
    dmsOfficer: Boolean(def.dmsOfficer),
    dmsTimeoutSec: def.dmsTimeoutSec ?? DMS_DEFAULT_TIMEOUT_SEC,
    dmsTimer: 0,
    dmsActive: false,
    dmsSpoofed: false,
    dmsTriggered: false,
    commander: Boolean(def.commander),
    interrogated: false,
    beingInterrogated: false,
    interrogationTimer: 0,
    vossTarget: Boolean(def.vossTarget),
  };
}

function waypointPathLength(start: Vec2, pts: readonly NavWaypoint[]): number {
  let total = 0;
  let prev = start;
  for (const p of pts) {
    total += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
  }
  return total;
}

export function createGuardManager(
  compound: CompoundData,
  colliders?: readonly AABBCollider[],
  navGrids?: CompoundNavGrids,
): GuardManager {
  const resolvedColliders = colliders ?? extractCompoundColliders(compound);
  let grids = navGrids ?? buildCompoundNavGrids(compound, resolvedColliders, GUARD_RADIUS);

  const guards: GuardRuntime[] = [];
  const pendingRadioEvents: RadioEvent[] = [];

  const isInsideAnyRamp = (x: number, z: number): boolean => {
    for (const r of compound.ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        return true;
      }
    }
    return false;
  };

  const reset = (rng: () => number = Math.random) => {
    guards.length = 0;
    pendingRadioEvents.length = 0;
    let radioIdx = 0;
    for (const def of compound.guards) {
      const idx = (def.role ?? 'patrol') === 'radio' ? radioIdx++ : 0;
      guards.push(createGuardFromDef(def, compound, rng, idx));
    }
  };

  reset();

  const requestPath = (g: GuardRuntime, goal: Vec2 & { floor: FloorLevel }, force = false) => {
    if (
      !force &&
      g.repathCooldown > 0 &&
      g.lastPathGoal &&
      g.lastPathGoal.floor === goal.floor &&
      Math.hypot(goal.x - g.lastPathGoal.x, goal.z - g.lastPathGoal.z) < 0.75
    ) {
      return;
    }
    const path = grids.findCrossFloorPath({ x: g.x, z: g.z, floor: g.floor }, goal);
    g.path = path ?? [];
    g.lastPathGoal = { x: goal.x, z: goal.z, floor: goal.floor };
    g.repathCooldown = 0.35;
    g.stuckTimer = 0;
    g.stuckAnchor = { x: g.x, z: g.z };
  };

  const enterState = (g: GuardRuntime, next: EscalationState) => {
    if (g.state === next) return;
    g.state = next;
    g.stateTimer = 0;
    g.stuckTimer = 0;
    g.stuckRepaths = 0;
    g.stuckAnchor = { x: g.x, z: g.z };

    if (next === 'Patrol') {
      g.aimProgress = 0;
      g.aimTarget = null;
      g.investigateTarget = null;
      g.hasFiredFirstShot = false;
      g.shotTimer = 0;
      g.radioAlertCalled = false;
      g.path = [];
      g.lastPathGoal = null;
      g.waitTimer = 0.2;
    } else if (next === 'Suspicious') {
      g.aimProgress = 0;
      g.aimTarget = null;
      g.path = [];
      g.lastPathGoal = null;
    } else if (next === 'Investigating') {
      g.aimProgress = 0;
      g.aimTarget = null;
      g.waitTimer = 0;
      if (g.investigateTarget) {
        requestPath(g, g.investigateTarget, true);
      }
    } else if (next === 'Alert') {
      g.awareness = AWARENESS_STAGE2;
      g.alertTimer = ALERT_SEARCH_SEC;
      g.aimProgress = 0;
      g.shotTimer = 0;
      g.hasFiredFirstShot = false;
      g.waitTimer = 0;
      if (g.lastKnownPos) {
        requestPath(g, g.lastKnownPos, true);
      }
    }
  };

  const steerAlongPath = (
    g: GuardRuntime,
    speed: number,
    turnSpeed: number,
    dt: number,
  ): 'moving' | 'arrived' | 'stalled' => {
    while (g.path.length > 0) {
      const target = g.path[0];
      const dist = Math.hypot(target.x - g.x, target.z - g.z);
      const reachThreshold = Math.max(0.28, speed * dt * 1.15);
      if (dist <= reachThreshold && (g.floor === target.floor || Boolean(target.rampId))) {
        g.path.shift();
      } else {
        break;
      }
    }

    if (g.path.length === 0) {
      return 'arrived';
    }

    const nextPt = g.path[0];
    const dx = nextPt.x - g.x;
    const dz = nextPt.z - g.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-5) {
      const desiredYaw = Math.atan2(dx, dz);
      g.yaw = moveTowardsAngle(g.yaw, desiredYaw, turnSpeed * dt);

      const step = Math.min(dist, speed * dt);
      const nx = g.x + (dx / dist) * step;
      const nz = g.z + (dz / dist) * step;
      const resolved = resolveCircleAABBs(
        nx,
        nz,
        GUARD_RADIUS,
        resolvedColliders,
        g.floor,
        compound.bounds,
      );
      g.x = resolved.x;
      g.z = resolved.z;

      if (nextPt.rampId || g.onRamp || isInsideAnyRamp(g.x, g.z)) {
        const elev = sampleElevation(
          g.x,
          g.z,
          g.y,
          g.floor,
          compound.ramps,
          compound.slabs,
        );
        g.y = elev.y;
        g.floor = elev.floor;
        g.onRamp = elev.onRamp;
      }
    }

    // Stuck detector: ensure steady progress toward waypoint
    g.stuckTimer += dt;
    if (g.stuckTimer >= 1.6) {
      const moved = Math.hypot(g.x - g.stuckAnchor.x, g.z - g.stuckAnchor.z);
      g.stuckTimer = 0;
      g.stuckAnchor = { x: g.x, z: g.z };
      if (moved < 0.35) {
        g.stuckRepaths += 1;
        return 'stalled';
      }
    }

    return 'moving';
  };

  const notifyNoise = (
    x: number,
    z: number,
    floor: FloorLevel,
    radius: number,
    excludeGuardId?: string,
  ): string[] => {
    const alerted: string[] = [];
    const radiusSq = radius * radius;
    const grid = grids[floor];
    const sourceMaskZone = getAcousticMaskZoneAt(x, z, floor, compound.acousticMaskZones);

    for (const g of guards) {
      if (!g.alive) continue;
      if (g.id === excludeGuardId) continue;
      if (g.floor !== floor) continue;
      if (g.state === 'Alert') continue;

      if (sourceMaskZone) {
        const distFromZone = Math.hypot(g.x - sourceMaskZone.x, g.z - sourceMaskZone.z);
        if (distFromZone > sourceMaskZone.radius) continue;
      }

      const dSq = (g.x - x) * (g.x - x) + (g.z - z) * (g.z - z);
      if (dSq > radiusSq) continue;

      // Verify reachable on this floor's navGrid before pulling
      const testPath = grid.findPath({ x: g.x, z: g.z }, { x, z });
      if (!testPath) continue;

      g.investigateTarget = { x, z, floor };
      g.awareness = Math.max(g.awareness, AWARENESS_STAGE1);
      if (g.state === 'Patrol') {
        enterState(g, 'Suspicious');
      } else if (g.state === 'Investigating') {
        g.waitTimer = 0;
        requestPath(g, g.investigateTarget, true);
      }
      alerted.push(g.id);
    }

    return alerted;
  };

  const findLureTargetGuard = (
    x: number,
    z: number,
    floor: FloorLevel,
    radius: number,
  ): GuardRuntime | null => {
    const radiusSq = radius * radius;
    const grid = grids[floor];

    let bestGuard: GuardRuntime | null = null;
    let bestDistSq = Infinity;

    for (const g of guards) {
      if (!g.alive) continue;
      if (g.floor !== floor) continue;
      if (g.state === 'Alert') continue;

      const dSq = (g.x - x) * (g.x - x) + (g.z - z) * (g.z - z);
      if (dSq > radiusSq || dSq >= bestDistSq) continue;

      const testPath = grid.findPath({ x: g.x, z: g.z }, { x, z });
      if (!testPath) continue;

      bestDistSq = dSq;
      bestGuard = g;
    }

    return bestGuard;
  };

  const notifyLure = (
    x: number,
    z: number,
    floor: FloorLevel,
    radius: number,
  ): string | null => {
    const bestGuard = findLureTargetGuard(x, z, floor, radius);
    if (!bestGuard) return null;

    bestGuard.investigateTarget = { x, z, floor };
    bestGuard.awareness = Math.max(bestGuard.awareness, AWARENESS_STAGE1);
    if (bestGuard.state === 'Patrol') {
      enterState(bestGuard, 'Suspicious');
    } else if (bestGuard.state === 'Investigating') {
      bestGuard.waitTimer = 0;
      requestPath(bestGuard, bestGuard.investigateTarget, true);
    }

    return bestGuard.id;
  };

  const setKeyholder = (guardId: string | null) => {
    for (const g of guards) {
      g.isKeyholder = guardId !== null && g.id === guardId;
    }
  };

  const getSecurityGuard = (): GuardRuntime | null => {
    return guards.find((g) => g.alive && g.role === 'security') ?? null;
  };

  const neutralizeGuard = (guardId: string): GuardRuntime | null => {
    const g = guards.find((item) => item.id === guardId);
    if (!g || !g.alive) return null;
    g.lastAlivePos = { x: g.x, z: g.z, floor: g.floor };
    g.alive = false;
    g.hp = 0;
    g.canSeePlayer = false;
    g.aimProgress = 0;
    g.aimTarget = null;
    g.path = [];
    g.state = 'Patrol';
    g.awareness = 0;
    g.beingInterrogated = false;
    g.interrogationTimer = 0;
    if (g.dmsOfficer && !g.dmsSpoofed && !g.dmsTriggered) {
      g.dmsActive = true;
      g.dmsTimer = g.dmsTimeoutSec;
      pendingRadioEvents.push({
        kind: 'dmsStarted',
        guardId: g.id,
        guardName: g.name,
        timeoutSec: g.dmsTimeoutSec,
        x: g.x,
        z: g.z,
        floor: g.floor,
      });
    }
    return g;
  };

  const damageGuard = (
    guardId: string,
    shooterX: number,
    shooterZ: number,
    opts?: { lethalOneShot?: boolean },
  ): GuardDamageResult => {
    const g = guards.find((item) => item.id === guardId);
    if (!g || !g.alive) {
      return { hit: false, neutralized: false, guard: null };
    }

    // Heavy rounds (.45) one-shot neutralize all guards regardless of alert state / armor
    if (opts?.lethalOneShot) {
      neutralizeGuard(g.id);
      return { hit: true, neutralized: true, guard: g };
    }

    // Option A: Patrol/Suspicious = 1-shot neutralize; Investigating/Alert = 2-shot
    const unaware = g.state === 'Patrol' || g.state === 'Suspicious';
    if (unaware) {
      neutralizeGuard(g.id);
      return { hit: true, neutralized: true, guard: g };
    }

    g.hp = Math.max(0, g.hp - 1);
    if (g.hp <= 0) {
      neutralizeGuard(g.id);
      return { hit: true, neutralized: true, guard: g };
    }

    // Survived first shot while heightened: stagger briefly and snap Alert toward shooter
    g.hitStaggerTimer = 0.24;
    g.lastKnownPos = { x: shooterX, z: shooterZ, floor: g.floor };
    g.investigateTarget = { x: shooterX, z: shooterZ, floor: g.floor };
    g.yaw = Math.atan2(shooterX - g.x, shooterZ - g.z);
    enterState(g, 'Alert');
    return { hit: true, neutralized: false, guard: g };
  };

  const dispatchGuard = (
    guardId: string,
    x: number,
    z: number,
    escalateToAlert = false,
    floor?: FloorLevel,
  ): boolean => {
    const g = guards.find((item) => item.id === guardId);
    if (!g || !g.alive) return false;

    const targetFloor: FloorLevel = floor ?? g.floor;
    const target = { x, z, floor: targetFloor };
    g.investigateTarget = target;
    g.lastKnownPos = target;
    g.awareness = Math.max(
      g.awareness,
      escalateToAlert ? AWARENESS_STAGE2 : AWARENESS_STAGE1,
    );

    if (escalateToAlert) {
      if (g.state !== 'Alert') {
        enterState(g, 'Alert');
      } else {
        g.alertTimer = ALERT_SEARCH_SEC;
        requestPath(g, target, true);
      }
    } else if (g.state !== 'Alert') {
      g.waitTimer = 0;
      if (g.state !== 'Investigating') {
        enterState(g, 'Investigating');
      } else {
        requestPath(g, target, true);
      }
    }
    return true;
  };

  const triggerGlobalAlarm = (x: number, z: number, floor: FloorLevel): string[] => {
    const alertedIds: string[] = [];
    for (const g of guards) {
      if (!g.alive) continue;
      const crossPath = grids.findCrossFloorPath(
        { x: g.x, z: g.z, floor: g.floor },
        { x, z, floor },
      );
      if (crossPath) {
        g.lastKnownPos = { x, z, floor };
        g.investigateTarget = { x, z, floor };
        g.awareness = AWARENESS_STAGE2;
        if (g.state !== 'Alert') {
          enterState(g, 'Alert');
        } else {
          g.alertTimer = ALERT_SEARCH_SEC;
        }
        g.path = crossPath;
        g.lastPathGoal = { x, z, floor };
      } else {
        // Fallback: heighten to active Alert sweep on guard's current floor
        g.lastKnownPos = { x: g.x, z: g.z, floor: g.floor };
        g.investigateTarget = { x: g.x, z: g.z, floor: g.floor };
        g.awareness = AWARENESS_STAGE2;
        if (g.state !== 'Alert') {
          enterState(g, 'Alert');
        } else {
          g.alertTimer = ALERT_SEARCH_SEC;
        }
      }
      alertedIds.push(g.id);
    }
    return alertedIds;
  };

  const checkEvidenceSightings = (
    items: readonly EvidenceItem[],
    smokeClouds?: readonly SmokeOccluder[],
  ): GuardEvidenceDiscovery[] => {
    const discoveries: GuardEvidenceDiscovery[] = [];
    if (items.length === 0) return discoveries;

    for (const g of guards) {
      if (!g.alive) continue;
      for (const item of items) {
        if (item.floor !== g.floor) continue;
        if (g.discoveredEvidenceIds.has(item.id)) continue;

        const inCone = isPointInVisionCone(
          g.x,
          g.z,
          g.yaw,
          g.fovRad,
          g.sightRange,
          item.x,
          item.z,
        );
        if (!inCone) continue;

        // Bodies lie on the floor (hidden behind low cover); broken cameras are wall-mounted
        const lowCoverBlocks = item.kind === 'body';
        if (
          !hasLineOfSight(
            g.x,
            g.z,
            item.x,
            item.z,
            resolvedColliders,
            g.floor,
            lowCoverBlocks,
            smokeClouds,
          ) ||
          !canSeeAcrossDarkness(g.x, g.z, item.x, item.z, g.floor, compound)
        ) {
          continue;
        }

        g.discoveredEvidenceIds.add(item.id);
        discoveries.push({
          guardId: g.id,
          evidenceId: item.id,
          kind: item.kind,
          x: item.x,
          z: item.z,
          floor: item.floor,
        });

        g.investigateTarget = { x: item.x, z: item.z, floor: item.floor };
        g.lastKnownPos = { x: item.x, z: item.z, floor: item.floor };
        g.awareness = Math.max(g.awareness, AWARENESS_STAGE1 + 25);
        if (g.state !== 'Alert') {
          g.waitTimer = 0;
          enterState(g, 'Investigating');
        }
        // Alert nearby floor peers to the discovered Evidence
        notifyNoise(item.x, item.z, item.floor, EVIDENCE_ALERT_RADIUS, g.id);
      }
    }

    return discoveries;
  };

  const findBestRadioResponder = (
    excludeId: string,
    target: Vec2 & { floor: FloorLevel },
    maxDist?: number,
  ): GuardRuntime | null => {
    let bestGuard: GuardRuntime | null = null;
    let bestLen = Infinity;

    const searchPool = (includeSecurity: boolean) => {
      for (const cand of guards) {
        if (!cand.alive || cand.id === excludeId) continue;
        if (cand.state === 'Alert') continue;
        if (!includeSecurity && cand.role === 'security') continue;
        if (maxDist !== undefined) {
          const d = Math.hypot(cand.x - target.x, cand.z - target.z);
          if (d > maxDist) continue;
        }
        const path = grids.findCrossFloorPath(
          { x: cand.x, z: cand.z, floor: cand.floor },
          target,
        );
        if (!path) continue;
        const len = waypointPathLength({ x: cand.x, z: cand.z }, path);
        if (len < bestLen) {
          bestLen = len;
          bestGuard = cand;
        }
      }
    };

    searchPool(false);
    if (!bestGuard) {
      searchPool(true);
    }
    return bestGuard;
  };

  const update = (
    dt: number,
    player: PlayerPerceptionInput,
    smokeClouds?: readonly SmokeOccluder[],
  ): GuardStepResult => {
    const safeDt = Math.max(0, dt);
    const shots: GuardShotEvent[] = [];
    let highestState: EscalationState = 'Patrol';
    const radioEvents: RadioEvent[] = pendingRadioEvents.splice(0);
    let anySpotted = false;
    let interrogationCompletedGuardId: string | null = null;
    let interrogationInterruptedGuardId: string | null = null;

    for (const g of guards) {
      // Dead-Man's-Switch (DMS) countdown on neutralized officers
      if (!g.alive && g.dmsOfficer && g.dmsActive && !g.dmsSpoofed && !g.dmsTriggered) {
        g.dmsTimer -= safeDt;
        if (g.dmsTimer <= 0) {
          g.dmsTimer = 0;
          g.dmsActive = false;
          g.dmsTriggered = true;
          const candidates = guards
            .filter((o) => o.alive && o.id !== g.id && o.role !== 'security')
            .map((o) => ({
              guard: o,
              dist:
                Math.hypot(o.x - g.lastAlivePos.x, o.z - g.lastAlivePos.z) +
                (o.floor === g.lastAlivePos.floor ? 0 : 14),
            }))
            .sort((a, b) => a.dist - b.dist)
            .slice(0, 2);
          const responderIds: string[] = [];
          for (const c of candidates) {
            dispatchGuard(
              c.guard.id,
              g.lastAlivePos.x,
              g.lastAlivePos.z,
              false,
              g.lastAlivePos.floor,
            );
            responderIds.push(c.guard.id);
          }
          radioEvents.push({
            kind: 'dmsExpired',
            guardId: g.id,
            guardName: g.name,
            responderIds,
            x: g.lastAlivePos.x,
            z: g.lastAlivePos.z,
            floor: g.lastAlivePos.floor,
          });
        }
      }

      // Radio Officer periodic check-in / missed check-in monitoring
      if (g.role === 'radio') {
        if (g.radioTransmitPulse > 0) {
          g.radioTransmitPulse = Math.max(0, g.radioTransmitPulse - safeDt);
        }
        if (g.alive) {
          g.lastAlivePos = { x: g.x, z: g.z, floor: g.floor };
          g.radioCheckInTimer -= safeDt;
          if (g.radioCheckInTimer <= 0) {
            g.radioCheckInTimer = g.radioCheckInInterval;
            g.radioTransmitPulse = RADIO_PULSE_DURATION_SEC;
            radioEvents.push({
              kind: 'checkIn',
              guardId: g.id,
              guardName: g.name,
              x: g.x,
              y: g.y,
              z: g.z,
              floor: g.floor,
            });
          }
        } else if (!g.radioMissedReported) {
          g.radioCheckInTimer -= safeDt;
          if (g.radioCheckInTimer <= 0) {
            g.radioMissedReported = true;
            const responder = findBestRadioResponder(g.id, g.lastAlivePos);
            if (responder) {
              dispatchGuard(
                responder.id,
                g.lastAlivePos.x,
                g.lastAlivePos.z,
                false,
                g.lastAlivePos.floor,
              );
              radioEvents.push({
                kind: 'missedCheckIn',
                guardId: g.id,
                guardName: g.name,
                responderId: responder.id,
                x: g.lastAlivePos.x,
                z: g.lastAlivePos.z,
                floor: g.lastAlivePos.floor,
              });
            }
          }
        }
      }

      if (!g.alive) continue;

      // Director Voss stays calm & unarmed at his desk, turning smoothly to face Ghost inside his office
      if (g.vossTarget) {
        g.state = 'Patrol';
        g.awareness = 0;
        g.aimProgress = 0;
        g.aimTarget = null;
        if (player.alive && Math.hypot(player.x - g.x, player.z - g.z) <= 10.5) {
          const desiredYaw = Math.atan2(player.x - g.x, player.z - g.z);
          g.yaw = moveTowardsAngle(g.yaw, desiredYaw, safeDt * 4.2);
        }
        continue;
      }

      // Site Commander held in real-time interrogation or post-interrogation kneeling stun
      if (g.beingInterrogated) {
        g.canSeePlayer = false;
        g.aimProgress = 0;
        g.aimTarget = null;
        g.awareness = 0;
        g.path = [];
        g.yaw = moveTowardsAngle(
          g.yaw,
          Math.atan2(player.x - g.x, player.z - g.z),
          8.0 * safeDt,
        );
        const distToPlayer = Math.hypot(player.x - g.x, player.z - g.z);
        if (!player.alive || player.floor !== g.floor || distToPlayer > INTERROGATE_CANCEL_DIST) {
          g.beingInterrogated = false;
          g.interrogationTimer = 0;
          g.lastKnownPos = { x: player.x, z: player.z, floor: player.floor };
          g.investigateTarget = { x: player.x, z: player.z, floor: player.floor };
          g.awareness = AWARENESS_STAGE1;
          enterState(g, 'Suspicious');
          interrogationInterruptedGuardId = g.id;
          continue;
        }
        g.interrogationTimer += safeDt;
        if (g.interrogationTimer >= INTERROGATE_DURATION_SEC) {
          g.interrogationTimer = INTERROGATE_DURATION_SEC;
          g.beingInterrogated = false;
          g.interrogated = true;
          g.state = 'Patrol';
          g.awareness = 0;
          interrogationCompletedGuardId = g.id;
        }
        continue;
      }

      if (g.interrogated) {
        // Broken Site Commander stays kneeling/stunned until player performs takedown or shot
        g.canSeePlayer = false;
        g.aimProgress = 0;
        g.aimTarget = null;
        g.path = [];
        continue;
      }

      if (g.repathCooldown > 0) {
        g.repathCooldown = Math.max(0, g.repathCooldown - safeDt);
      }
      if (g.footprintCooldown > 0) {
        g.footprintCooldown = Math.max(0, g.footprintCooldown - safeDt);
      }
      if (g.hitStaggerTimer > 0) {
        g.hitStaggerTimer = Math.max(0, g.hitStaggerTimer - safeDt);
        if (STATE_RANK[g.state] > STATE_RANK[highestState]) {
          highestState = g.state;
        }
        continue;
      }

      // --- 1. PERCEPTION (Vision + Close Standing Footsteps + Physical Bump) ---
      let canSee = false;
      let distToPlayer = Infinity;
      const samePlane =
        player.alive &&
        (player.floor === g.floor ||
          (Math.abs(player.y - g.y) <= 1.65 &&
            (g.onRamp || isInsideAnyRamp(player.x, player.z))));
      const sameFloor = player.alive && player.floor === g.floor;

      if (samePlane) {
        distToPlayer = Math.hypot(player.x - g.x, player.z - g.z);
        const sightMult = player.sightRangeMult ?? 1;
        const sightDist =
          (g.state === 'Alert' ? GUARD_FIRE_RANGE : g.sightRange) * sightMult;
        if (
          isPointInVisionCone(
            g.x,
            g.z,
            g.yaw,
            g.fovRad,
            sightDist,
            player.x,
            player.z,
          ) &&
          hasLineOfSight(
            g.x,
            g.z,
            player.x,
            player.z,
            resolvedColliders,
            g.floor,
            player.crouched,
            smokeClouds,
          ) &&
          canSeeAcrossDarkness(g.x, g.z, player.x, player.z, g.floor, compound)
        ) {
          canSee = true;
        }
      }

      g.canSeePlayer = canSee;
      if (canSee) {
        anySpotted = true;
        g.lastKnownPos = { x: player.x, z: player.z, floor: player.floor };
        g.investigateTarget = { x: player.x, z: player.z, floor: player.floor };

        // Awareness climbs faster when close and standing, slower when far and crouched
        const distFactor = clamp(1.8 - (distToPlayer / g.sightRange) * 1.15, 0.58, 1.85);
        const postureFactor = player.crouched ? 0.64 : 1.0;
        const baseRate = 95;
        g.awareness = clamp(
          g.awareness + baseRate * distFactor * postureFactor * safeDt,
          0,
          AWARENESS_STAGE2,
        );
      } else if (sameFloor && distToPlayer < BUMP_RADIUS) {
        // Physical bump behind guard: instant turn & suspicion
        g.lastKnownPos = { x: player.x, z: player.z, floor: player.floor };
        g.investigateTarget = { x: player.x, z: player.z, floor: player.floor };
        g.awareness = Math.max(g.awareness, 55);
        if (g.state === 'Patrol') {
          enterState(g, 'Suspicious');
        }
      } else if (
        sameFloor &&
        !player.crouched &&
        player.moving &&
        (!player.noiseMasked || player.sprinting) &&
        distToPlayer <=
          (player.sprinting
            ? player.noiseMasked
              ? SPRINT_HEAR_RADIUS * 0.55
              : SPRINT_HEAR_RADIUS
            : FOOTSTEP_HEAR_RADIUS) &&
        hasLineOfSight(g.x, g.z, player.x, player.z, resolvedColliders, g.floor, false)
      ) {
        // Close standing footsteps (3.1m) or louder sprint footsteps (6.2m) alert guard to turn & investigate
        // Generator hum masks standing footsteps and halves sprint hearing distance
        g.lastKnownPos = { x: player.x, z: player.z, floor: player.floor };
        g.investigateTarget = { x: player.x, z: player.z, floor: player.floor };
        const footRate = player.sprinting ? 140 : 85;
        g.awareness = clamp(g.awareness + footRate * safeDt, 0, AWARENESS_STAGE2 - 1);
        if (g.state === 'Patrol' && g.awareness >= (player.sprinting ? 20 : 26)) {
          enterState(g, 'Suspicious');
        }
      } else {
        // Out of sight: decay awareness smoothly
        const decayRate = g.state === 'Alert' ? 0 : 22;
        g.awareness = Math.max(0, g.awareness - decayRate * safeDt);
      }

      // --- 2. STATE MACHINE DECISIONS & EXECUTION ---
      g.stateTimer += safeDt;

      // Global Stage 2 escalation whenever awareness fills to 100%
      if (g.awareness >= AWARENESS_STAGE2 && g.state !== 'Alert') {
        enterState(g, 'Alert');
      }

      // Radio Officer calls in nearest backup once when entering Alert
      if (g.role === 'radio' && g.state === 'Alert' && !g.radioAlertCalled && g.lastKnownPos) {
        g.radioAlertCalled = true;
        g.radioTransmitPulse = 1.2;
        const backup = findBestRadioResponder(g.id, g.lastKnownPos, RADIO_ALERT_CALL_RADIUS);
        if (backup) {
          dispatchGuard(
            backup.id,
            g.lastKnownPos.x,
            g.lastKnownPos.z,
            false,
            g.lastKnownPos.floor,
          );
          radioEvents.push({
            kind: 'alertCallout',
            guardId: g.id,
            responderId: backup.id,
            x: g.lastKnownPos.x,
            z: g.lastKnownPos.z,
            floor: g.lastKnownPos.floor,
          });
        }
      }

      if (g.state === 'Patrol') {
        if (g.awareness >= AWARENESS_STAGE1 && g.investigateTarget) {
          enterState(g, 'Suspicious');
        } else if (g.waypoints.length === 1) {
          // Stationary post: stay on waypoint (on homeFloor) and gently scan around initialYaw
          const post = { ...g.waypoints[0], floor: g.homeFloor };
          if (g.floor !== g.homeFloor || Math.hypot(post.x - g.x, post.z - g.z) > 0.45) {
            if (g.path.length === 0) requestPath(g, post);
            steerAlongPath(g, GUARD_SPEED_PATROL, 4.5, safeDt);
          } else {
            const scanYaw = g.initialYaw + Math.sin(g.stateTimer * 0.65) * 0.42;
            g.yaw = moveTowardsAngle(g.yaw, scanYaw, 2.6 * safeDt);
          }
        } else {
          if (g.waitTimer > 0) {
            g.waitTimer = Math.max(0, g.waitTimer - safeDt);
            if (g.firingRangeTarget) {
              const aimYaw = Math.atan2(
                g.firingRangeTarget.x - g.x,
                g.firingRangeTarget.z - g.z,
              );
              g.yaw = moveTowardsAngle(g.yaw, aimYaw, 5.2 * safeDt);
              g.rangePracticeTimer -= safeDt;
              if (g.rangePracticeTimer <= 0) {
                g.rangePracticeTimer = 1.3 + Math.random() * 0.8;
                shots.push({
                  guardId: g.id,
                  fromX: g.x + Math.sin(g.yaw) * 0.48,
                  fromY: g.y + 1.12,
                  fromZ: g.z + Math.cos(g.yaw) * 0.48,
                  toX: g.firingRangeTarget.x + (Math.random() - 0.5) * 0.25,
                  toY: g.y + 1.0 + (Math.random() - 0.5) * 0.25,
                  toZ: g.firingRangeTarget.z,
                  floor: g.floor,
                  hitPlayer: false,
                  noiseRadius: 0,
                  practice: true,
                });
              }
            } else {
              const scanYaw = g.sweepBaseYaw + Math.sin(g.waitTimer * 1.9) * 0.36;
              g.yaw = moveTowardsAngle(g.yaw, scanYaw, 3.0 * safeDt);
            }
          } else {
            const targetWp = { ...g.waypoints[g.waypointIndex], floor: g.homeFloor };
            if (g.path.length === 0) {
              requestPath(g, targetWp, true);
            }
            const status = steerAlongPath(g, GUARD_SPEED_PATROL, 4.8, safeDt);
            if (status === 'arrived') {
              g.waitTimer = g.patrolWaitSec;
              g.sweepBaseYaw = g.yaw;
              g.waypointIndex = (g.waypointIndex + 1) % g.waypoints.length;
              g.path = [];
            } else if (status === 'stalled') {
              if (g.stuckRepaths >= 2) {
                g.waypointIndex = (g.waypointIndex + 1) % g.waypoints.length;
                g.path = [];
                g.stuckRepaths = 0;
              } else {
                requestPath(g, targetWp, true);
              }
            }
          }
        }
      } else if (g.state === 'Suspicious') {
        // Turn in place toward glimpse/sound for SUSPICIOUS_PAUSE_SEC, then investigate
        if (g.investigateTarget) {
          const lookYaw = Math.atan2(
            g.investigateTarget.x - g.x,
            g.investigateTarget.z - g.z,
          );
          g.yaw = moveTowardsAngle(g.yaw, lookYaw, 7.5 * safeDt);
        }
        if (g.stateTimer >= SUSPICIOUS_PAUSE_SEC) {
          if (g.investigateTarget) {
            enterState(g, 'Investigating');
          } else {
            enterState(g, 'Patrol');
          }
        }
      } else if (g.state === 'Investigating') {
        if (!g.investigateTarget) {
          enterState(g, 'Patrol');
        } else {
          if (g.canSeePlayer) {
            // Keep eyes locked on player while closing in during Investigation
            const lookYaw = Math.atan2(player.x - g.x, player.z - g.z);
            g.yaw = moveTowardsAngle(g.yaw, lookYaw, 7.5 * safeDt);
            requestPath(g, g.investigateTarget, false);
          }

          if (g.waitTimer > 0) {
            // Sweeping the last known spot left and right
            g.waitTimer = Math.max(0, g.waitTimer - safeDt);
            const sweepPhase = (INVESTIGATE_SWEEP_SEC - g.waitTimer) * 1.65;
            const scanYaw = g.sweepBaseYaw + Math.sin(sweepPhase) * 1.05;
            g.yaw = moveTowardsAngle(g.yaw, scanYaw, 4.2 * safeDt);
            if (g.waitTimer <= 0 && !g.canSeePlayer) {
              g.awareness = Math.min(g.awareness, 15);
              enterState(g, 'Patrol');
            }
          } else {
            if (g.path.length === 0) {
              requestPath(g, g.investigateTarget, true);
            }
            const status = steerAlongPath(g, GUARD_SPEED_INVESTIGATE, 6.2, safeDt);
            if (status === 'arrived') {
              g.waitTimer = INVESTIGATE_SWEEP_SEC;
              g.sweepBaseYaw = g.yaw;
              g.path = [];
            } else if (status === 'stalled') {
              if (g.stuckRepaths >= 2) {
                g.waitTimer = INVESTIGATE_SWEEP_SEC * 0.65;
                g.sweepBaseYaw = g.yaw;
                g.path = [];
              } else {
                requestPath(g, g.investigateTarget, true);
              }
            }
          }
        }
      } else if (g.state === 'Alert') {
        if (!player.alive) {
          g.aimProgress = 0;
          g.aimTarget = null;
        } else if (g.canSeePlayer) {
          g.alertTimer = ALERT_SEARCH_SEC;
          const aimYaw = Math.atan2(player.x - g.x, player.z - g.z);
          g.yaw = moveTowardsAngle(g.yaw, aimYaw, 10.5 * safeDt);
          g.aimTarget = g.unarmed ? null : { x: player.x, z: player.z };

          if (g.unarmed) {
            // Unarmed orderlies sprint straight in for a close melee hit (zero gunfire)
            if (distToPlayer > GUARD_MELEE_RANGE && g.lastKnownPos) {
              requestPath(g, g.lastKnownPos, false);
              steerAlongPath(g, GUARD_SPEED_ALERT * 0.92, 10.5, safeDt);
              g.shotTimer = Math.max(0, g.shotTimer - safeDt);
              g.aimProgress = 0;
            } else {
              g.shotTimer += safeDt;
              const meleeWindup = 0.28;
              g.aimProgress = clamp(g.shotTimer / meleeWindup, 0, 1);
              if (g.shotTimer >= meleeWindup) {
                g.shotTimer = 0;
                g.aimProgress = 0;
                shots.push({
                  guardId: g.id,
                  fromX: g.x,
                  fromY: g.y + 1.05,
                  fromZ: g.z,
                  toX: player.x,
                  toY: player.y + 1.0,
                  toZ: player.z,
                  floor: g.floor,
                  hitPlayer: true,
                  noiseRadius: 0,
                  melee: true,
                });
              }
            }
          } else {
            // Advance slightly if near max range, otherwise plant feet and telegraph shot
            if (distToPlayer > GUARD_FIRE_RANGE * 0.88 && g.lastKnownPos) {
              requestPath(g, g.lastKnownPos, false);
              steerAlongPath(g, GUARD_SPEED_ALERT * 0.75, 10.5, safeDt);
            }

            const requiredCharge = g.hasFiredFirstShot
              ? FOLLOWUP_SHOT_INTERVAL_SEC
              : FIRST_SHOT_TELEGRAPH_SEC;
            g.shotTimer += safeDt;
            g.aimProgress = clamp(g.shotTimer / requiredCharge, 0, 1);

            if (g.shotTimer >= requiredCharge) {
              g.shotTimer = 0;
              g.aimProgress = 0;
              g.hasFiredFirstShot = true;

              // Verify LOS at fire instant so ducking behind cover or smoke cleanly avoids the shot
              const stillVisible = hasLineOfSight(
                g.x,
                g.z,
                player.x,
                player.z,
                resolvedColliders,
                g.floor,
                player.crouched,
                smokeClouds,
              );
              if (stillVisible) {
                shots.push({
                  guardId: g.id,
                  fromX: g.x + Math.sin(g.yaw) * 0.45,
                  fromY: g.y + 1.15,
                  fromZ: g.z + Math.cos(g.yaw) * 0.45,
                  toX: player.x,
                  toY: player.y + (player.crouched ? 0.72 : 1.08),
                  toZ: player.z,
                  floor: g.floor,
                  hitPlayer: true,
                  noiseRadius: GUNSHOT_NOISE_RADIUS,
                });
                // Pull nearby guards on the same floor to investigate gunshots
                notifyNoise(g.x, g.z, g.floor, GUNSHOT_NOISE_RADIUS, g.id);
              }
            }
          }
        } else {
          // Lost LOS: cancel telegraph quickly and hunt lastKnownPos
          g.aimProgress = Math.max(0, g.aimProgress - safeDt * 3.5);
          g.shotTimer = Math.max(0, g.shotTimer - safeDt * 2.0);
          g.aimTarget = null;
          g.alertTimer = Math.max(0, g.alertTimer - safeDt);

          if (g.lastKnownPos) {
            if (g.path.length === 0 && Math.hypot(g.lastKnownPos.x - g.x, g.lastKnownPos.z - g.z) > 0.65) {
              requestPath(g, g.lastKnownPos, false);
            }
            const status = steerAlongPath(g, GUARD_SPEED_ALERT, 8.2, safeDt);
            if (status === 'arrived' || status === 'stalled') {
              // Sweep aggressively at last known position until alertTimer runs down
              const scanYaw = g.sweepBaseYaw + Math.sin(g.stateTimer * 2.5) * 1.25;
              g.yaw = moveTowardsAngle(g.yaw, scanYaw, 5.5 * safeDt);
              if (status === 'stalled' && g.stuckRepaths < 2 && g.lastKnownPos) {
                requestPath(g, g.lastKnownPos, true);
              }
            } else {
              g.sweepBaseYaw = g.yaw;
            }
          }

          if (g.alertTimer <= 0) {
            g.awareness = AWARENESS_STAGE1;
            g.investigateTarget = g.lastKnownPos ? { ...g.lastKnownPos } : null;
            enterState(g, 'Investigating');
            g.waitTimer = 2.2;
            g.sweepBaseYaw = g.yaw;
          }
        }
      }

      if (STATE_RANK[g.state] > STATE_RANK[highestState]) {
        highestState = g.state;
      }
    }

    // --- 3. SOFT GUARD-TO-GUARD SEPARATION (same floor, skip guards on ramps) ---
    const minSep = GUARD_RADIUS * 2.25;
    const minSepSq = minSep * minSep;
    for (let i = 0; i < guards.length; i++) {
      if (!guards[i].alive || guards[i].onRamp) continue;
      for (let j = i + 1; j < guards.length; j++) {
        if (!guards[j].alive || guards[j].onRamp) continue;
        const a = guards[i];
        const b = guards[j];
        if (a.floor !== b.floor) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq >= minSepSq || dSq < 1e-8) continue;
        const dist = Math.sqrt(dSq);
        const push = (minSep - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;

        const resA = resolveCircleAABBs(
          a.x - nx * push,
          a.z - nz * push,
          GUARD_RADIUS,
          resolvedColliders,
          a.floor,
          compound.bounds,
        );
        a.x = resA.x;
        a.z = resA.z;

        const resB = resolveCircleAABBs(
          b.x + nx * push,
          b.z + nz * push,
          GUARD_RADIUS,
          resolvedColliders,
          b.floor,
          compound.bounds,
        );
        b.x = resB.x;
        b.z = resB.z;
      }
    }

    // If any other live guard spotted the player in Alert during an active interrogation, interrupt it
    if (anySpotted) {
      for (const g of guards) {
        if (!g.alive || !g.beingInterrogated) continue;
        const otherSpottedAlert = guards.some(
          (o) => o.alive && o.id !== g.id && o.canSeePlayer && o.state === 'Alert',
        );
        if (otherSpottedAlert) {
          g.beingInterrogated = false;
          g.interrogationTimer = 0;
          g.lastKnownPos = { x: player.x, z: player.z, floor: player.floor };
          g.investigateTarget = { x: player.x, z: player.z, floor: player.floor };
          g.awareness = AWARENESS_STAGE2;
          enterState(g, 'Alert');
          interrogationInterruptedGuardId = g.id;
        }
      }
    }

    return {
      shots,
      radioEvents,
      highestState,
      anySpotted,
      interrogationCompletedGuardId,
      interrogationInterruptedGuardId,
    };
  };

  return {
    get guards() {
      return guards;
    },
    reset,
    rebuildNavGrids(nextGrids: CompoundNavGrids) {
      grids = nextGrids;
      for (const g of guards) {
        g.path = [];
      }
    },
    getSnapshot(): GuardSnapshotEntry[] {
      return guards.map((g) => ({
        id: g.id,
        alive: g.alive,
        hp: g.hp,
        x: g.x,
        y: g.y,
        z: g.z,
        floor: g.floor,
        yaw: g.yaw,
        state: g.state,
        awareness: g.awareness,
        waypointIndex: g.waypointIndex,
        discoveredEvidenceIds: Array.from(g.discoveredEvidenceIds),
        dmsTimer: g.dmsTimer,
        dmsActive: g.dmsActive,
        dmsSpoofed: g.dmsSpoofed,
        dmsTriggered: g.dmsTriggered,
        interrogated: g.interrogated,
      }));
    },
    restoreSnapshot(snap: readonly GuardSnapshotEntry[]) {
      const byId = new Map(snap.map((s) => [s.id, s]));
      for (const g of guards) {
        const s = byId.get(g.id);
        if (!s) continue;
        g.alive = s.alive;
        g.hp = s.hp;
        g.x = s.x;
        g.y = s.y;
        g.z = s.z;
        g.floor = s.floor;
        g.yaw = s.yaw;
        g.state = s.state;
        g.awareness = s.awareness;
        if (s.waypointIndex !== undefined) {
          g.waypointIndex = s.waypointIndex;
        }
        g.discoveredEvidenceIds.clear();
        if (s.discoveredEvidenceIds) {
          for (const eid of s.discoveredEvidenceIds) g.discoveredEvidenceIds.add(eid);
        }
        g.path = [];
        g.lastPathGoal = null;
        g.canSeePlayer = false;
        g.aimProgress = 0;
        g.aimTarget = null;
        g.shotTimer = 0;
        g.waitTimer = 0;
        g.stateTimer = 0;
        g.investigateTarget = null;
        g.lastKnownPos = null;
        g.alertTimer = 0;
        g.hasFiredFirstShot = false;
        g.hitStaggerTimer = 0;
        g.stuckTimer = 0;
        g.stuckRepaths = 0;
        g.repathCooldown = 0;
        g.footprintCooldown = 0;
        g.radioTransmitPulse = 0;
        g.radioMissedReported = false;
        g.radioAlertCalled = false;
        g.onRamp = false;
        g.stuckAnchor = { x: s.x, z: s.z };
        g.lastAlivePos = { x: s.x, z: s.z, floor: s.floor };
        g.dmsTimer = s.dmsTimer ?? 0;
        g.dmsActive = Boolean(s.dmsActive);
        g.dmsSpoofed = Boolean(s.dmsSpoofed);
        g.dmsTriggered = Boolean(s.dmsTriggered);
        g.interrogated = Boolean(s.interrogated);
        g.beingInterrogated = false;
        g.interrogationTimer = 0;
      }
    },
    setKeyholder,
    getSecurityGuard,
    damageGuard,
    neutralizeGuard,
    dispatchGuard,
    dispatchNearestGuardTo(
      x: number,
      z: number,
      floor: FloorLevel,
      maxRadius: number,
    ): GuardRuntime | null {
      let best: GuardRuntime | null = null;
      let bestDistSq = maxRadius * maxRadius;
      for (const g of guards) {
        if (!g.alive || g.role === 'security' || g.floor !== floor) continue;
        if (g.state === 'Alert') continue;
        const dx = g.x - x;
        const dz = g.z - z;
        const dSq = dx * dx + dz * dz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = g;
        }
      }
      if (!best) return null;
      dispatchGuard(best.id, x, z, false, floor);
      return best;
    },
    triggerGlobalAlarm,
    checkEvidenceSightings,
    checkFootprints(
      prints: readonly SnowFootprint[],
      smokeClouds?: readonly SmokeOccluder[],
    ): string[] {
      const alerted: string[] = [];
      if (prints.length === 0) return alerted;
      for (const g of guards) {
        if (!g.alive || g.state === 'Alert' || g.footprintCooldown > 0) continue;
        let freshest: SnowFootprint | null = null;
        const maxR = Math.min(g.sightRange, 8.5);
        const maxRSq = maxR * maxR;
        for (const p of prints) {
          if (!p.isPlayer) continue;
          if (!p.permanent && p.age >= p.fadeSec) continue;
          if (p.floor !== g.floor) continue;
          const dx = p.x - g.x;
          const dz = p.z - g.z;
          if (dx * dx + dz * dz > maxRSq) continue;
          if (!isPointInVisionCone(g.x, g.z, g.yaw, g.fovRad, maxR, p.x, p.z)) {
            continue;
          }
          if (!hasLineOfSight(g.x, g.z, p.x, p.z, resolvedColliders, g.floor, true, smokeClouds)) {
            continue;
          }
          if (!freshest || p.id > freshest.id) {
            freshest = p;
          }
        }
        if (freshest) {
          g.investigateTarget = { x: freshest.x, z: freshest.z, floor: freshest.floor };
          g.awareness = Math.max(g.awareness, AWARENESS_STAGE1);
          g.footprintCooldown = 5.5;
          if (g.state === 'Patrol') {
            enterState(g, 'Suspicious');
          } else if (g.state === 'Investigating') {
            g.waitTimer = 0;
            requestPath(g, g.investigateTarget, true);
          }
          alerted.push(g.id);
        }
      }
      return alerted;
    },
    findLureTargetGuard,
    notifyLure,
    notifyNoise,
    findSpoofableDmsGuard(playerX, playerZ, playerFloor) {
      let best: GuardRuntime | null = null;
      let bestDist = DMS_SPOOF_RANGE;
      for (const g of guards) {
        if (g.alive || !g.dmsOfficer || !g.dmsActive || g.dmsSpoofed || g.dmsTriggered) {
          continue;
        }
        if (g.floor !== playerFloor) continue;
        const d = Math.hypot(playerX - g.x, playerZ - g.z);
        if (d <= bestDist) {
          bestDist = d;
          best = g;
        }
      }
      return best;
    },
    spoofDmsRadio(guardId: string) {
      const g = guards.find((item) => item.id === guardId);
      if (!g || g.alive || !g.dmsOfficer || !g.dmsActive || g.dmsSpoofed || g.dmsTriggered) {
        return false;
      }
      g.dmsActive = false;
      g.dmsSpoofed = true;
      g.dmsTimer = 0;
      return true;
    },
    getActiveDmsAlerts() {
      const list: {
        guardId: string;
        guardName: string;
        remainingSec: number;
        x: number;
        z: number;
        floor: FloorLevel;
      }[] = [];
      for (const g of guards) {
        if (g.alive || !g.dmsOfficer || !g.dmsActive || g.dmsSpoofed || g.dmsTriggered) {
          continue;
        }
        list.push({
          guardId: g.id,
          guardName: g.name,
          remainingSec: Math.max(0, g.dmsTimer),
          x: g.lastAlivePos.x,
          z: g.lastAlivePos.z,
          floor: g.lastAlivePos.floor,
        });
      }
      list.sort((a, b) => a.remainingSec - b.remainingSec);
      return list;
    },
    findInterrogatableCommander(playerX, playerZ, playerFloor) {
      let best: GuardRuntime | null = null;
      let bestDist = INTERROGATE_RANGE;
      for (const g of guards) {
        if (!g.alive || !g.commander || g.interrogated || g.beingInterrogated) continue;
        if (g.state === 'Alert') continue;
        if (g.floor !== playerFloor) continue;
        const d = Math.hypot(playerX - g.x, playerZ - g.z);
        if (d <= bestDist) {
          bestDist = d;
          best = g;
        }
      }
      return best;
    },
    startInterrogation(guardId: string) {
      const g = guards.find((item) => item.id === guardId);
      if (!g || !g.alive || !g.commander || g.interrogated || g.beingInterrogated) {
        return false;
      }
      if (g.state === 'Alert') return false;
      g.beingInterrogated = true;
      g.interrogationTimer = 0;
      g.canSeePlayer = false;
      g.aimProgress = 0;
      g.aimTarget = null;
      g.path = [];
      g.awareness = 0;
      g.state = 'Patrol';
      return true;
    },
    getAliveGuardCount() {
      let count = 0;
      for (const g of guards) {
        if (g.alive) count += 1;
      }
      return count;
    },
    update,
  };
}
