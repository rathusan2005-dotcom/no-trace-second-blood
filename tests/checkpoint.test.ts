import { describe, expect, it } from 'vitest';
import {
  createCheckpointManager,
  type CheckpointSnapshot,
} from '../src/game/checkpoint';

function makeSnapshot(overrides: Partial<CheckpointSnapshot> = {}): CheckpointSnapshot {
  return {
    spawn: { x: -30, z: -18, floor: 0, yaw: 0 },
    playerHp: 1,
    hunched: true,
    loadout: {
      startsUnarmed: true,
      hasSilenced9mm: true,
      silenced9mmAmmo: 8,
      hasLoud45: false,
      loud45Ammo: 0,
      loud45Suppressed: false,
      hasPendingSuppressor: false,
      hasWireCutters: true,
      hasLighter: true,
      hasReconDrone: true,
      hasSniper: true,
      sniperAmmo: 3,
      collectedToolIds: ['tool-signature-9mm', 'tool-recon-drone', 'tool-sniper'],
      collectedAmmoBoxIds: [],
      collectedSuppressorIds: [],
    },
    empCharges: 0,
    empMaxCharges: 0,
    smokeCharges: 0,
    smokeMaxCharges: 0,
    objectives: {
      keyholderGuardId: null,
      briefcaseSecured: false,
      securedObjectiveIds: ['obj-erased'],
      extracted: false,
      unlockedDoorIds: [],
      pickedUpKeyIds: [],
    },
    breaches: [{ id: 'breach-inner-wire', state: 'open', fuseRemaining: 0 }],
    guards: [],
    bodies: { bodies: [], draggedBodyId: null, spotCounts: [] },
    cameras: [],
    searchlights: [{ id: 'sl-1', active: false }],
    disabledTerminalIds: ['term-central'],
    sabotagedBreakerIds: [],
    mercyDone: true,
    runStats: {
      elapsedSeconds: 85,
      guardsNeutralized: 3,
      bodiesHidden: 2,
      camerasDestroyed: 0,
      camerasDisabledViaTerminal: 1,
      alertsTriggered: 0,
      globalAlarmsTriggered: 0,
      evidenceDiscovered: 0,
      shotsFired: 0,
    },
    ...overrides,
  };
}

describe('Checkpoint 1 snapshot manager', () => {
  it('captures hp=1 when signature9mm collected before firstAid, leaves firstAid uncollected, preserves drone/sniper, and clears on reset', () => {
    const mgr = createCheckpointManager();
    expect(mgr.hasCheckpoint()).toBe(false);
    expect(mgr.get()).toBeNull();

    const snap = makeSnapshot();
    mgr.capture(snap);
    expect(mgr.hasCheckpoint()).toBe(true);

    const restored = mgr.get()!;
    expect(restored.playerHp).toBe(1);
    expect(restored.hunched).toBe(true);
    expect(restored.loadout.collectedToolIds).not.toContain('tool-first-aid');
    expect(restored.loadout.hasReconDrone).toBe(true);
    expect(restored.loadout.hasSniper).toBe(true);
    expect(restored.loadout.sniperAmmo).toBe(3);

    // Mutating returned object does not corrupt stored snapshot
    restored.playerHp = 3;
    restored.loadout.collectedToolIds.push('tool-first-aid');
    expect(mgr.get()!.playerHp).toBe(1);
    expect(mgr.get()!.loadout.collectedToolIds).not.toContain('tool-first-aid');

    // Patching updates First-Aid heal/hunched/tool list cleanly without wiping guards/weapons
    mgr.patch((s) => {
      s.playerHp = 3;
      s.hunched = false;
      if (!s.loadout.collectedToolIds.includes('tool-first-aid')) {
        s.loadout.collectedToolIds.push('tool-first-aid');
      }
    });
    const patched = mgr.get()!;
    expect(patched.playerHp).toBe(3);
    expect(patched.hunched).toBe(false);
    expect(patched.loadout.collectedToolIds).toContain('tool-first-aid');
    expect(patched.loadout.hasSilenced9mm).toBe(true);

    // Clearing simulates full restart / compound switch
    mgr.clear();
    expect(mgr.hasCheckpoint()).toBe(false);
    expect(mgr.get()).toBeNull();
  });
});
