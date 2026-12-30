import type {
  AmmoBoxDef,
  CompoundData,
  FloorLevel,
  SuppressorPickupDef,
  ToolPickupDef,
} from '../types/compound';

export const LOUD_PISTOL_NOISE_RADIUS = 16.0;
export const SILENCED_PISTOL_NOISE_RADIUS = 4.2;
export const SNIPER_NOISE_RADIUS = 4.2;
export const SNIPER_START_AMMO = 3;
export const SIGNATURE_9MM_AMMO = 8;
export const DEFAULT_SILENCED_AMMO = 6;
export const GUARD_FIRST_PISTOL_AMMO = 4;
export const GUARD_EXTRA_AMMO = 3;
export const GUARD_DROP_PICKUP_RADIUS = 0.95;
export const GUARD_DROP_GRACE_SEC = 0.35;
export const AMMO_BOX_INTERACT_RANGE = 2.15;
export const SUPPRESSOR_INTERACT_RANGE = 2.15;
export const TOOL_INTERACT_RANGE = 2.15;

export type ActiveTool =
  | 'silenced9mm'
  | 'loud45'
  | 'emp'
  | 'smoke'
  | 'drone'
  | 'sniper'
  | 'unarmed';

export type PickupFeedTone =
  | 'silenced9mm'
  | 'loud45'
  | 'suppressor'
  | 'key'
  | 'tool'
  | 'sniper'
  | 'drone'
  | 'heal';

export interface PickupFeedEvent {
  id: number;
  text: string;
  tone: PickupFeedTone;
}

export interface GuardAmmoDrop {
  id: string;
  guardId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  amount: number;
  ageSec: number;
  collected: boolean;
}

export type FireAttemptResult =
  | {
      ok: true;
      suppressed: boolean;
      noiseRadius: number;
      weapon: 'silenced9mm' | 'loud45' | 'sniper';
      remainingAmmo: number;
    }
  | {
      ok: false;
      reason: 'unarmed' | 'empty';
      weapon: 'silenced9mm' | 'loud45' | 'sniper' | 'unarmed';
    };

export interface LoadoutSnapshot {
  startsUnarmed: boolean;
  hasSilenced9mm: boolean;
  silenced9mmAmmo: number;
  hasLoud45: boolean;
  loud45Ammo: number;
  loud45Suppressed: boolean;
  hasPendingSuppressor: boolean;
  hasWireCutters: boolean;
  hasLighter: boolean;
  hasReconDrone: boolean;
  hasSniper: boolean;
  sniperAmmo: number;
  collectedToolIds: string[];
  collectedAmmoBoxIds: string[];
  collectedSuppressorIds: string[];
  drops?: GuardAmmoDrop[];
}

export interface LoadoutController {
  getDefaultTool(): ActiveTool;
  toggleOrSelectPrimaryFirearm(currentTool: ActiveTool): ActiveTool;
  consumeFirearmShot(tool: ActiveTool): FireAttemptResult;
  spawnGuardDrop(guard: { id: string; x: number; z: number; floor: FloorLevel }): GuardAmmoDrop;
  updateAndCollectWalkedOverDrops(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    dt: number,
  ): { events: PickupFeedEvent[]; autoEquipLoud45: boolean };
  findInteractableAmmoBox(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): AmmoBoxDef | null;
  collectAmmoBox(boxId: string): PickupFeedEvent | null;
  getActiveSuppressorPickups(): readonly SuppressorPickupDef[];
  findInteractableSuppressor(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): SuppressorPickupDef | null;
  collectSuppressor(id: string): PickupFeedEvent | null;
  findInteractableTool(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): ToolPickupDef | null;
  collectTool(toolId: string): PickupFeedEvent | null;
  isAmmoBoxCollected(id: string): boolean;
  isSuppressorCollected(id: string): boolean;
  isToolCollected(id: string): boolean;
  getDrops(): readonly GuardAmmoDrop[];
  getSnapshot(): LoadoutSnapshot;
  restoreSnapshot(snap: LoadoutSnapshot): void;
  reset(): void;
}

export function createLoadoutController(
  compound: CompoundData,
  opts?: { forceUnarmed?: boolean },
): LoadoutController {
  const startsUnarmed = Boolean(opts?.forceUnarmed || compound.loadout?.startsUnarmed);
  const ammoBoxes = compound.ammoBoxes ?? [];
  const toolPickups = compound.tools ?? [];
  const activeSuppressors: SuppressorPickupDef[] = (compound.suppressorPickups ?? []).filter(
    (p) => !p.onlyWhenUnarmed || startsUnarmed,
  );

  let hasSilenced9mm = false;
  let silenced9mmAmmo = 0;
  let hasLoud45 = false;
  let loud45Ammo = 0;
  let loud45Suppressed = false;
  let hasPendingSuppressor = false;
  let hasWireCutters = false;
  let hasLighter = false;
  let hasReconDrone = false;
  let hasSniper = false;
  let sniperAmmo = 0;
  let nextEventId = 1;

  const collectedAmmoBoxes = new Set<string>();
  const collectedSuppressors = new Set<string>();
  const collectedTools = new Set<string>();
  const drops: GuardAmmoDrop[] = [];

  const pushEvent = (text: string, tone: PickupFeedTone): PickupFeedEvent => ({
    id: nextEventId++,
    text,
    tone,
  });

  const initState = () => {
    collectedAmmoBoxes.clear();
    collectedSuppressors.clear();
    collectedTools.clear();
    drops.length = 0;
    loud45Suppressed = false;
    hasPendingSuppressor = false;
    hasWireCutters = false;
    hasLighter = false;
    hasReconDrone = Boolean(!startsUnarmed && compound.loadout?.hasReconDrone);
    hasSniper = false;
    sniperAmmo = 0;

    if (startsUnarmed) {
      hasSilenced9mm = false;
      silenced9mmAmmo = 0;
      hasLoud45 = false;
      loud45Ammo = 0;
    } else {
      hasSilenced9mm = true;
      silenced9mmAmmo = Math.max(0, compound.loadout?.silencedAmmo ?? DEFAULT_SILENCED_AMMO);
      const startingLoud = Math.max(0, compound.loadout?.loudAmmo ?? 0);
      hasLoud45 = startingLoud > 0;
      loud45Ammo = startingLoud;
    }
  };

  initState();

  return {
    getDefaultTool(): ActiveTool {
      if (hasSilenced9mm) return 'silenced9mm';
      if (hasLoud45) return 'loud45';
      return 'unarmed';
    },

    toggleOrSelectPrimaryFirearm(currentTool: ActiveTool): ActiveTool {
      if (!hasSilenced9mm && !hasLoud45) return 'unarmed';
      if (hasSilenced9mm && hasLoud45) {
        if (currentTool === 'silenced9mm') return 'loud45';
        if (currentTool === 'loud45') return 'silenced9mm';
        return 'silenced9mm';
      }
      return hasSilenced9mm ? 'silenced9mm' : 'loud45';
    },

    consumeFirearmShot(tool: ActiveTool): FireAttemptResult {
      if (tool === 'silenced9mm' && hasSilenced9mm) {
        if (silenced9mmAmmo <= 0) {
          return { ok: false, reason: 'empty', weapon: 'silenced9mm' };
        }
        silenced9mmAmmo -= 1;
        return {
          ok: true,
          suppressed: true,
          noiseRadius: SILENCED_PISTOL_NOISE_RADIUS,
          weapon: 'silenced9mm',
          remainingAmmo: silenced9mmAmmo,
        };
      }
      if (tool === 'loud45' && hasLoud45) {
        if (loud45Ammo <= 0) {
          return { ok: false, reason: 'empty', weapon: 'loud45' };
        }
        loud45Ammo -= 1;
        const suppressed = loud45Suppressed;
        return {
          ok: true,
          suppressed,
          noiseRadius: suppressed ? SILENCED_PISTOL_NOISE_RADIUS : LOUD_PISTOL_NOISE_RADIUS,
          weapon: 'loud45',
          remainingAmmo: loud45Ammo,
        };
      }
      if (tool === 'sniper' && hasSniper) {
        if (sniperAmmo <= 0) {
          return { ok: false, reason: 'empty', weapon: 'sniper' };
        }
        sniperAmmo -= 1;
        return {
          ok: true,
          suppressed: true,
          noiseRadius: SNIPER_NOISE_RADIUS,
          weapon: 'sniper',
          remainingAmmo: sniperAmmo,
        };
      }
      return { ok: false, reason: 'unarmed', weapon: 'unarmed' };
    },

    spawnGuardDrop(guard) {
      const existing = drops.find((d) => d.guardId === guard.id);
      if (existing) return existing;
      const drop: GuardAmmoDrop = {
        id: `drop:${guard.id}`,
        guardId: guard.id,
        x: guard.x,
        z: guard.z,
        floor: guard.floor,
        amount: hasLoud45 ? GUARD_EXTRA_AMMO : GUARD_FIRST_PISTOL_AMMO,
        ageSec: 0,
        collected: false,
      };
      drops.push(drop);
      return drop;
    },

    updateAndCollectWalkedOverDrops(playerX, playerZ, playerFloor, dt) {
      const events: PickupFeedEvent[] = [];
      let autoEquipLoud45 = false;
      const safeDt = Math.max(0, dt);

      for (const drop of drops) {
        if (drop.collected) continue;
        drop.ageSec += safeDt;
        if (drop.floor !== playerFloor) continue;
        if (drop.ageSec < GUARD_DROP_GRACE_SEC) continue;

        const dist = Math.hypot(playerX - drop.x, playerZ - drop.z);
        if (dist > GUARD_DROP_PICKUP_RADIUS) continue;

        drop.collected = true;
        if (!hasLoud45) {
          hasLoud45 = true;
          loud45Ammo += GUARD_FIRST_PISTOL_AMMO;
          drop.amount = GUARD_FIRST_PISTOL_AMMO;
          if (hasPendingSuppressor) {
            loud45Suppressed = true;
            hasPendingSuppressor = false;
            events.push(pushEvent(`LOOTED .45 · SUPPRESSED (${GUARD_FIRST_PISTOL_AMMO})`, 'loud45'));
          } else {
            events.push(pushEvent(`LOOTED .45 PISTOL (${GUARD_FIRST_PISTOL_AMMO})`, 'loud45'));
          }
          autoEquipLoud45 = true;
        } else {
          loud45Ammo += GUARD_EXTRA_AMMO;
          drop.amount = GUARD_EXTRA_AMMO;
          events.push(
            pushEvent(
              `+${GUARD_EXTRA_AMMO} .45 · ${loud45Suppressed ? 'SUPPRESSED' : 'LOUD'}`,
              'loud45',
            ),
          );
        }
      }

      return { events, autoEquipLoud45 };
    },

    findInteractableAmmoBox(playerX, playerZ, playerFloor) {
      for (const box of ammoBoxes) {
        if (collectedAmmoBoxes.has(box.id)) continue;
        if (box.floor !== playerFloor) continue;
        if (Math.hypot(playerX - box.x, playerZ - box.z) <= AMMO_BOX_INTERACT_RANGE) {
          return box;
        }
      }
      return null;
    },

    collectAmmoBox(boxId) {
      if (collectedAmmoBoxes.has(boxId)) return null;
      const box = ammoBoxes.find((b) => b.id === boxId);
      if (!box) return null;
      collectedAmmoBoxes.add(boxId);
      if (box.caliber === '9mm') {
        if (!hasSilenced9mm) hasSilenced9mm = true;
        silenced9mmAmmo += box.amount;
        return pushEvent(`+${box.amount} 9MM · SILENCED`, 'silenced9mm');
      }
      if (!hasLoud45) hasLoud45 = true;
      loud45Ammo += box.amount;
      return pushEvent(
        `+${box.amount} .45 · ${loud45Suppressed ? 'SUPPRESSED' : 'LOUD'}`,
        'loud45',
      );
    },

    getActiveSuppressorPickups() {
      return activeSuppressors;
    },

    findInteractableSuppressor(playerX, playerZ, playerFloor) {
      for (const sup of activeSuppressors) {
        if (collectedSuppressors.has(sup.id)) continue;
        if (sup.floor !== playerFloor) continue;
        if (Math.hypot(playerX - sup.x, playerZ - sup.z) <= SUPPRESSOR_INTERACT_RANGE) {
          return sup;
        }
      }
      return null;
    },

    collectSuppressor(id) {
      if (collectedSuppressors.has(id)) return null;
      const sup = activeSuppressors.find((s) => s.id === id);
      if (!sup) return null;
      collectedSuppressors.add(id);
      if (hasLoud45) {
        loud45Suppressed = true;
        return pushEvent('SUPPRESSOR ATTACHED · .45', 'suppressor');
      }
      hasPendingSuppressor = true;
      return pushEvent('SUPPRESSOR STASHED', 'suppressor');
    },

    findInteractableTool(playerX, playerZ, playerFloor) {
      for (const tool of toolPickups) {
        if (collectedTools.has(tool.id)) continue;
        if (tool.floor !== playerFloor) continue;
        if (Math.hypot(playerX - tool.x, playerZ - tool.z) <= TOOL_INTERACT_RANGE) {
          return tool;
        }
      }
      return null;
    },

    collectTool(toolId) {
      if (collectedTools.has(toolId)) return null;
      const tool = toolPickups.find((t) => t.id === toolId);
      if (!tool) return null;
      collectedTools.add(toolId);

      switch (tool.kind) {
        case 'wireCutters':
          hasWireCutters = true;
          return pushEvent('WIRE CUTTERS ACQUIRED', 'tool');
        case 'lighter':
          hasLighter = true;
          return pushEvent('LIGHTER ACQUIRED', 'tool');
        case 'firstAid':
          return pushEvent('FIRST-AID KIT · FULL HP', 'heal');
        case 'signature9mm':
          hasSilenced9mm = true;
          silenced9mmAmmo += SIGNATURE_9MM_AMMO;
          return pushEvent(`RECOVERED 9MM · ${SIGNATURE_9MM_AMMO} RDS`, 'silenced9mm');
        case 'reconDrone':
          hasReconDrone = true;
          return pushEvent('RECON DRONE · [5]', 'drone');
        case 'sniper':
          hasSniper = true;
          sniperAmmo = SNIPER_START_AMMO;
          return pushEvent(`SUPPRESSED SNIPER · ${SNIPER_START_AMMO} RDS [6]`, 'sniper');
        case 'gadgetCrate':
          return pushEvent('OIS CRATE · +1 EMP +2 SMOKE', 'tool');
      }
    },

    isAmmoBoxCollected(id) {
      return collectedAmmoBoxes.has(id);
    },

    isSuppressorCollected(id) {
      return collectedSuppressors.has(id);
    },

    isToolCollected(id) {
      return collectedTools.has(id);
    },

    getDrops() {
      return drops;
    },

    getSnapshot(): LoadoutSnapshot {
      return {
        startsUnarmed,
        hasSilenced9mm,
        silenced9mmAmmo,
        hasLoud45,
        loud45Ammo,
        loud45Suppressed,
        hasPendingSuppressor,
        hasWireCutters,
        hasLighter,
        hasReconDrone,
        hasSniper,
        sniperAmmo,
        collectedToolIds: Array.from(collectedTools),
        collectedAmmoBoxIds: Array.from(collectedAmmoBoxes),
        collectedSuppressorIds: Array.from(collectedSuppressors),
        drops: drops.map((d) => ({ ...d })),
      };
    },

    restoreSnapshot(snap: LoadoutSnapshot) {
      hasSilenced9mm = snap.hasSilenced9mm;
      silenced9mmAmmo = snap.silenced9mmAmmo;
      hasLoud45 = snap.hasLoud45;
      loud45Ammo = snap.loud45Ammo;
      loud45Suppressed = snap.loud45Suppressed;
      hasPendingSuppressor = snap.hasPendingSuppressor;
      hasWireCutters = snap.hasWireCutters;
      hasLighter = snap.hasLighter;
      hasReconDrone = snap.hasReconDrone;
      hasSniper = snap.hasSniper;
      sniperAmmo = snap.sniperAmmo;

      collectedTools.clear();
      for (const id of snap.collectedToolIds) collectedTools.add(id);
      collectedAmmoBoxes.clear();
      for (const id of snap.collectedAmmoBoxIds) collectedAmmoBoxes.add(id);
      collectedSuppressors.clear();
      for (const id of snap.collectedSuppressorIds) collectedSuppressors.add(id);

      drops.length = 0;
      if (snap.drops) {
        for (const d of snap.drops) drops.push({ ...d });
      }
    },

    reset: initState,
  };
}
