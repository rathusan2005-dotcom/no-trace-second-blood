import type {
  AABBCollider,
  CompoundData,
  FenceBreachDef,
  FloorLevel,
} from '../types/compound';

export const BREACH_INTERACT_RANGE = 2.4;
export const PROPANE_HIT_RADIUS = 0.78;
export const DEFAULT_PROPANE_FUSE_SEC = 2.5;
export const PROPANE_NOISE_RADIUS = 18.0;

export type BreachState = 'intact' | 'fusing' | 'open';

export interface BreachRuntime {
  def: FenceBreachDef;
  state: BreachState;
  fuseRemaining: number;
}

export interface BreachPromptCandidate {
  id: string;
  label: string;
  actionable: boolean;
  kind: 'wireCut' | 'propane' | 'hatch';
}

export interface BreachDetonationEvent {
  breachId: string;
  wallId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  noiseRadius: number;
  maskedByRange: boolean;
}

export interface BreachSnapshotEntry {
  id: string;
  state: BreachState;
  fuseRemaining: number;
}

export interface BreachManager {
  readonly breaches: readonly BreachRuntime[];
  findInteractableBreach(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    inventory: { hasWireCutters: boolean; hasLighter: boolean },
  ): BreachPromptCandidate | null;
  triggerWireCut(breachId: string): boolean;
  triggerHatchOpen(breachId: string): boolean;
  startPropaneFuse(breachId: string): boolean;
  hitByBullet(x: number, z: number, floor: FloorLevel): string | null;
  update(dt: number): BreachDetonationEvent[];
  isOpen(breachId: string): boolean;
  getState(breachId: string): BreachState;
  getSnapshot(): BreachSnapshotEntry[];
  restoreSnapshot(snap: readonly BreachSnapshotEntry[]): void;
  reset(): void;
}

function isInsideMaskZone(
  breach: FenceBreachDef,
  compound: Pick<CompoundData, 'acousticMaskZones'>,
): boolean {
  const zones = compound.acousticMaskZones ?? [];
  for (const z of zones) {
    if (breach.noiseMaskZoneId && z.id === breach.noiseMaskZoneId) {
      return true;
    }
    if (z.floor !== breach.floor) continue;
    if (Math.hypot(breach.x - z.x, breach.z - z.z) <= z.radius) {
      return true;
    }
  }
  return false;
}

export function createBreachManager(
  compound: Pick<CompoundData, 'breaches' | 'acousticMaskZones'>,
  colliders: AABBCollider[],
): BreachManager {
  const runtimes: BreachRuntime[] = (compound.breaches ?? []).map((def) => ({
    def,
    state: 'intact',
    fuseRemaining: 0,
  }));

  const setWallActive = (wallId: string, active: boolean) => {
    for (const c of colliders) {
      if (c.id === wallId) {
        c.active = active;
      }
    }
  };

  return {
    get breaches() {
      return runtimes;
    },

    findInteractableBreach(playerX, playerZ, playerFloor, inventory) {
      let best: BreachRuntime | null = null;
      let bestDistSq = BREACH_INTERACT_RANGE * BREACH_INTERACT_RANGE;
      for (const r of runtimes) {
        if (r.state !== 'intact') continue;
        if (r.def.floor !== playerFloor) continue;
        const dSq =
          (r.def.x - playerX) * (r.def.x - playerX) +
          (r.def.z - playerZ) * (r.def.z - playerZ);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = r;
        }
      }
      if (!best) return null;

      if (best.def.kind === 'hatch') {
        return {
          id: best.def.id,
          label: 'OPEN SERVICE HATCH',
          actionable: true,
          kind: 'hatch',
        };
      }

      if (best.def.kind === 'wireCut') {
        if (inventory.hasWireCutters) {
          return {
            id: best.def.id,
            label: 'CUT FENCE',
            actionable: true,
            kind: 'wireCut',
          };
        }
        return {
          id: best.def.id,
          label: 'NEED WIRE CUTTERS',
          actionable: false,
          kind: 'wireCut',
        };
      }

      const fuseSec = best.def.fuseSec ?? DEFAULT_PROPANE_FUSE_SEC;
      if (inventory.hasLighter) {
        return {
          id: best.def.id,
          label: `IGNITE TANK (${fuseSec.toFixed(1)}s)`,
          actionable: true,
          kind: 'propane',
        };
      }
      return {
        id: best.def.id,
        label: 'NEED LIGHTER',
        actionable: false,
        kind: 'propane',
      };
    },

    triggerWireCut(breachId) {
      const r = runtimes.find((b) => b.def.id === breachId);
      if (!r || r.def.kind !== 'wireCut' || r.state === 'open') return false;
      r.state = 'open';
      r.fuseRemaining = 0;
      setWallActive(r.def.wallId, false);
      return true;
    },

    triggerHatchOpen(breachId) {
      const r = runtimes.find((b) => b.def.id === breachId);
      if (!r || r.def.kind !== 'hatch' || r.state === 'open') return false;
      r.state = 'open';
      r.fuseRemaining = 0;
      setWallActive(r.def.wallId, false);
      return true;
    },

    startPropaneFuse(breachId) {
      const r = runtimes.find((b) => b.def.id === breachId);
      if (!r || r.def.kind !== 'propane' || r.state !== 'intact') return false;
      r.state = 'fusing';
      r.fuseRemaining = r.def.fuseSec ?? DEFAULT_PROPANE_FUSE_SEC;
      return true;
    },

    hitByBullet(x, z, floor) {
      for (const r of runtimes) {
        if (r.def.kind !== 'propane' || r.state !== 'intact') continue;
        if (r.def.floor !== floor) continue;
        if (Math.hypot(x - r.def.x, z - r.def.z) <= PROPANE_HIT_RADIUS) {
          r.state = 'fusing';
          r.fuseRemaining = r.def.fuseSec ?? DEFAULT_PROPANE_FUSE_SEC;
          return r.def.id;
        }
      }
      return null;
    },

    update(dt) {
      const events: BreachDetonationEvent[] = [];
      const safeDt = Math.max(0, dt);
      for (const r of runtimes) {
        if (r.state !== 'fusing') continue;
        r.fuseRemaining = Math.max(0, r.fuseRemaining - safeDt);
        if (r.fuseRemaining <= 0) {
          r.state = 'open';
          setWallActive(r.def.wallId, false);
          events.push({
            breachId: r.def.id,
            wallId: r.def.wallId,
            x: r.def.x,
            z: r.def.z,
            floor: r.def.floor,
            noiseRadius: PROPANE_NOISE_RADIUS,
            maskedByRange: isInsideMaskZone(r.def, compound),
          });
        }
      }
      return events;
    },

    isOpen(breachId) {
      return runtimes.find((b) => b.def.id === breachId)?.state === 'open';
    },

    getState(breachId) {
      return runtimes.find((b) => b.def.id === breachId)?.state ?? 'intact';
    },

    getSnapshot() {
      return runtimes.map((r) => ({
        id: r.def.id,
        state: r.state,
        fuseRemaining: r.fuseRemaining,
      }));
    },

    restoreSnapshot(snap) {
      const byId = new Map(snap.map((s) => [s.id, s]));
      for (const r of runtimes) {
        const s = byId.get(r.def.id);
        if (s) {
          r.state = s.state;
          r.fuseRemaining = s.fuseRemaining;
          setWallActive(r.def.wallId, s.state !== 'open');
        } else {
          r.state = 'intact';
          r.fuseRemaining = 0;
          setWallActive(r.def.wallId, true);
        }
      }
    },

    reset() {
      for (const r of runtimes) {
        r.state = 'intact';
        r.fuseRemaining = 0;
        setWallActive(r.def.wallId, true);
      }
    },
  };
}
