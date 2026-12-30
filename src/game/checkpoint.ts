import type { FloorLevel } from '../types/compound';
import type { BodyManagerSnapshot } from './bodies';
import type { BreachSnapshotEntry } from './breaches';
import type { GuardSnapshotEntry } from './guards';
import type { LoadoutSnapshot } from './loadout';
import type { ObjectiveSnapshot } from './objectives';
import type { RunTelemetry } from './ratings';
import type { SearchlightSnapshotEntry } from './searchlights';

export interface CameraSnapshotEntry {
  id: string;
  state: 'Active' | 'Suspicious' | 'Alarm' | 'Looped' | 'Broken' | 'Disabled';
}

export interface CheckpointSnapshot {
  spawn: { x: number; z: number; floor: FloorLevel; yaw: number };
  playerHp: number;
  hunched: boolean;
  loadout: LoadoutSnapshot;
  empCharges: number;
  empMaxCharges: number;
  smokeCharges: number;
  smokeMaxCharges: number;
  objectives: ObjectiveSnapshot;
  breaches: BreachSnapshotEntry[];
  guards: GuardSnapshotEntry[];
  bodies: BodyManagerSnapshot;
  cameras: CameraSnapshotEntry[];
  searchlights: SearchlightSnapshotEntry[];
  disabledTerminalIds: string[];
  sabotagedBreakerIds: string[];
  blastedDrumIds?: string[];
  mercyDone: boolean;
  mercySpeechFinished?: boolean;
  runStats: Omit<RunTelemetry, 'unhiddenBodies'>;
}

export interface CheckpointManager {
  hasCheckpoint(): boolean;
  capture(snapshot: CheckpointSnapshot): void;
  patch(mutator: (snap: CheckpointSnapshot) => void): void;
  get(): CheckpointSnapshot | null;
  clear(): void;
}

function cloneSnapshot(snap: CheckpointSnapshot): CheckpointSnapshot {
  return JSON.parse(JSON.stringify(snap)) as CheckpointSnapshot;
}

export function createCheckpointManager(): CheckpointManager {
  let saved: CheckpointSnapshot | null = null;

  return {
    hasCheckpoint() {
      return saved !== null;
    },

    capture(snapshot) {
      saved = cloneSnapshot(snapshot);
    },

    patch(mutator) {
      if (!saved) return;
      const next = cloneSnapshot(saved);
      mutator(next);
      saved = next;
    },

    get() {
      return saved ? cloneSnapshot(saved) : null;
    },

    clear() {
      saved = null;
    },
  };
}
