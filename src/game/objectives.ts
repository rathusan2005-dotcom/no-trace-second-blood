import type {
  AmmoBoxDef,
  BreakerDef,
  CompoundData,
  FloorLevel,
  HidingSpotDef,
  KeyPickupDef,
  LockedDoorDef,
  LoreItemDef,
  ObjectiveDef,
  SuppressorPickupDef,
  TerminalLinkDef,
  ToolPickupDef,
} from '../types/compound';
import type { BodyRuntime } from './bodies';
import type { GuardRuntime } from './guards';

export const BRIEFCASE_INTERACT_RANGE = 2.25;
export const TERMINAL_INTERACT_RANGE = 2.35;
export const KEY_PICKUP_RANGE = 2.15;
export const LOCKED_DOOR_HINT_RANGE = 2.15;

export type InteractActionKind =
  | 'hideBody'
  | 'dropBody'
  | 'interrogate'
  | 'takedown'
  | 'spoofDms'
  | 'mercy'
  | 'pickupTool'
  | 'breachFence'
  | 'pickupBriefcase'
  | 'disableTerminal'
  | 'pickupKey'
  | 'pickupSuppressor'
  | 'pickupAmmo'
  | 'sabotageBreaker'
  | 'toggleEscort'
  | 'triggerBurn'
  | 'dragBody'
  | 'readLore'
  | 'lockedDoorInfo';

export interface InteractPrompt {
  kind: InteractActionKind;
  label: string;
  targetId: string;
  actionable: boolean;
  holdKey?: boolean;
}

export interface KeyholderUnlockEvent {
  unlockedOffice: boolean;
  doorIds: string[];
}

export interface KeyPickupResult {
  pickedUp: boolean;
  doorIds: string[];
  label: string;
}

export interface ObjectiveSnapshot {
  keyholderGuardId: string | null;
  briefcaseSecured: boolean;
  securedObjectiveIds: string[];
  extracted: boolean;
  unlockedDoorIds: string[];
  pickedUpKeyIds: string[];
}

export interface ObjectiveController {
  readonly keyholderGuardId: string | null;
  readonly officeUnlocked: boolean;
  readonly briefcaseSecured: boolean;
  readonly allObjectivesSecured: boolean;
  readonly securedObjectiveIds: readonly string[];
  readonly extracted: boolean;
  reset(guards: readonly GuardRuntime[], rng?: () => number): string | null;
  onGuardNeutralized(guardId: string): KeyholderUnlockEvent;
  isDoorUnlocked(doorId: string): boolean;
  unlockDoors(doorIds: readonly string[]): string[];
  isKeyPickedUp(keyId: string): boolean;
  isObjectiveSecured(id: string): boolean;
  getObjectives(): readonly ObjectiveDef[];
  findInteractableKeyPickup(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): KeyPickupDef | null;
  findInteractableObjective(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): ObjectiveDef | null;
  pickupObjective(id: string): boolean;
  markObjectiveSecured(id: string): boolean;
  pickupKey(keyId: string): KeyPickupResult;
  canPickupBriefcase(playerX: number, playerZ: number, playerFloor: FloorLevel): boolean;
  pickupBriefcase(): boolean;
  findNearbyLockedDoor(playerX: number, playerZ: number, playerFloor: FloorLevel): LockedDoorDef | null;
  findInteractableTerminal(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    isDisabled: (terminalId: string) => boolean,
  ): TerminalLinkDef | null;
  checkExtraction(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    opts?: { aliveGuards?: number; escortReady?: boolean },
  ): boolean;
  getObjectiveBanner(opts?: {
    aliveGuards?: number;
    totalGuards?: number;
    escortState?: string;
  }): string;
  getSnapshot(): ObjectiveSnapshot;
  restoreSnapshot(snap: ObjectiveSnapshot): void;
  resolveInteractPrompt(ctx: {
    playerX: number;
    playerZ: number;
    playerFloor: FloorLevel;
    draggedBodyId: string | null;
    availableHidingSpot: HidingSpotDef | null;
    takedownTarget: GuardRuntime | null;
    draggableBody: BodyRuntime | null;
    nearbyMercy?: { id: string; label: string } | null;
    nearbyTool?: ToolPickupDef | null;
    nearbyBreach?: { id: string; label: string; actionable: boolean } | null;
    nearbyAmmoBox?: AmmoBoxDef | null;
    nearbySuppressor?: SuppressorPickupDef | null;
    interactableBreaker?: BreakerDef | null;
    nearbyLore?: LoreItemDef | null;
    interrogateTarget?: GuardRuntime | null;
    spoofDmsTarget?: { id: string; remainingSec: number } | null;
    escortTarget?: { id: string; state: 'following' | 'holding' | 'spotted' } | null;
    nearbyBurnTarget?: { id: string; label: string } | null;
    isTerminalDisabled: (terminalId: string) => boolean;
  }): InteractPrompt | null;
}

export function createObjectiveController(compound: CompoundData): ObjectiveController {
  let keyholderGuardId: string | null = null;
  let briefcaseSecured = false;
  let extracted = false;
  const unlockedDoorIds = new Set<string>();
  const pickedUpKeyIds = new Set<string>();
  const securedObjectiveIds = new Set<string>();

  const objectiveList: ObjectiveDef[] =
    compound.objectives && compound.objectives.length > 0
      ? compound.objectives
      : compound.objective
        ? [compound.objective]
        : [];

  const isMultiObjective = Boolean(compound.objectives && compound.objectives.length > 0);

  const getAllObjectivesSecured = (): boolean => {
    if (objectiveList.length === 0) return briefcaseSecured;
    return objectiveList.every((o) => securedObjectiveIds.has(o.id));
  };

  const getKeyholderDoors = (): LockedDoorDef[] =>
    (compound.lockedDoors ?? []).filter(
      (d) => (d.unlockBy ?? 'keyholder') === 'keyholder',
    );

  const isOfficeUnlocked = (): boolean => {
    const khDoors = getKeyholderDoors();
    if (khDoors.length === 0) return true;
    return khDoors.every((d) => unlockedDoorIds.has(d.id));
  };

  const findInteractableObjective = (
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): ObjectiveDef | null => {
    if (!isOfficeUnlocked()) return null;
    for (const o of objectiveList) {
      if (o.linkedToolId) continue;
      if (securedObjectiveIds.has(o.id)) continue;
      if (o.floor !== playerFloor) continue;
      const dist = Math.hypot(playerX - o.x, playerZ - o.z);
      if (dist <= BRIEFCASE_INTERACT_RANGE) return o;
    }
    return null;
  };

  const canPickupBriefcase = (
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): boolean => {
    if (briefcaseSecured && !isMultiObjective) return false;
    return findInteractableObjective(playerX, playerZ, playerFloor) !== null;
  };

  const findNearbyLockedDoor = (
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): LockedDoorDef | null => {
    for (const d of compound.lockedDoors ?? []) {
      if (unlockedDoorIds.has(d.id)) continue;
      if (d.floor !== playerFloor) continue;
      const dist = Math.hypot(playerX - d.x, playerZ - d.z);
      if (dist <= LOCKED_DOOR_HINT_RANGE) return d;
    }
    return null;
  };

  const findInteractableTerminal = (
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    isDisabled: (terminalId: string) => boolean,
  ): TerminalLinkDef | null => {
    for (const t of compound.terminalLinks) {
      if (t.floor !== playerFloor) continue;
      if (isDisabled(t.id)) continue;
      const dist = Math.hypot(playerX - t.x, playerZ - t.z);
      if (dist <= TERMINAL_INTERACT_RANGE) return t;
    }
    return null;
  };

  const findInteractableKeyPickup = (
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): KeyPickupDef | null => {
    for (const k of compound.keyPickups ?? []) {
      if (pickedUpKeyIds.has(k.id)) continue;
      if (k.floor !== playerFloor) continue;
      const dist = Math.hypot(playerX - k.x, playerZ - k.z);
      if (dist <= KEY_PICKUP_RANGE) return k;
    }
    return null;
  };

  const unlockDoors = (doorIds: readonly string[]): string[] => {
    const newlyUnlocked: string[] = [];
    for (const id of doorIds) {
      if (!unlockedDoorIds.has(id)) {
        unlockedDoorIds.add(id);
        newlyUnlocked.push(id);
      }
    }
    return newlyUnlocked;
  };

  const officeLabel = compound.officeLabel ?? '2F OFFICE';
  const extractionLabel = compound.extractionLabel ?? 'VAN · SOUTH GATE';

  return {
    get keyholderGuardId() {
      return keyholderGuardId;
    },

    get officeUnlocked() {
      return isOfficeUnlocked();
    },

    get briefcaseSecured() {
      return briefcaseSecured;
    },

    get allObjectivesSecured() {
      return getAllObjectivesSecured();
    },

    get securedObjectiveIds() {
      return Array.from(securedObjectiveIds);
    },

    get extracted() {
      return extracted;
    },

    reset(guards: readonly GuardRuntime[], rng: () => number = Math.random) {
      briefcaseSecured = false;
      extracted = false;
      unlockedDoorIds.clear();
      pickedUpKeyIds.clear();
      securedObjectiveIds.clear();

      const khDoors = getKeyholderDoors();
      if (khDoors.length === 0 || guards.length === 0) {
        keyholderGuardId = null;
        return null;
      }

      const marked = guards.filter(
        (g) => g.role !== 'security' && g.keyholderCandidate === true,
      );
      const nonSecurity = guards.filter((g) => g.role !== 'security');
      const pool = marked.length > 0 ? marked : nonSecurity.length > 0 ? nonSecurity : guards;
      const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
      keyholderGuardId = pool[idx].id;
      return keyholderGuardId;
    },

    onGuardNeutralized(guardId: string): KeyholderUnlockEvent {
      if (!isOfficeUnlocked() && keyholderGuardId !== null && guardId === keyholderGuardId) {
        const doorIds = getKeyholderDoors().map((d) => d.id);
        unlockDoors(doorIds);
        return {
          unlockedOffice: true,
          doorIds,
        };
      }
      return { unlockedOffice: false, doorIds: [] };
    },

    isDoorUnlocked(doorId: string) {
      return unlockedDoorIds.has(doorId);
    },

    unlockDoors,

    isKeyPickedUp(keyId: string) {
      return pickedUpKeyIds.has(keyId);
    },

    isObjectiveSecured(id: string) {
      return securedObjectiveIds.has(id);
    },

    getObjectives() {
      return objectiveList;
    },

    findInteractableKeyPickup,
    findInteractableObjective,

    pickupObjective(id: string) {
      if (!isOfficeUnlocked()) return false;
      const target = objectiveList.find((o) => o.id === id);
      if (!target || securedObjectiveIds.has(id)) return false;
      securedObjectiveIds.add(id);
      if (getAllObjectivesSecured()) {
        briefcaseSecured = true;
      }
      return true;
    },

    markObjectiveSecured(id: string) {
      const target = objectiveList.find((o) => o.id === id);
      if (!target || securedObjectiveIds.has(id)) return false;
      securedObjectiveIds.add(id);
      if (getAllObjectivesSecured()) {
        briefcaseSecured = true;
      }
      return true;
    },

    pickupKey(keyId: string): KeyPickupResult {
      const def = (compound.keyPickups ?? []).find((k) => k.id === keyId);
      if (!def || pickedUpKeyIds.has(keyId)) {
        return { pickedUp: false, doorIds: [], label: '' };
      }
      pickedUpKeyIds.add(keyId);
      const newlyUnlocked = unlockDoors(def.doorIds);
      return {
        pickedUp: true,
        doorIds: newlyUnlocked,
        label: def.label,
      };
    },

    canPickupBriefcase,

    pickupBriefcase() {
      if (!compound.objective || !isOfficeUnlocked()) return false;
      if (securedObjectiveIds.has(compound.objective.id)) return false;
      securedObjectiveIds.add(compound.objective.id);
      if (getAllObjectivesSecured()) {
        briefcaseSecured = true;
      }
      return true;
    },

    findNearbyLockedDoor,
    findInteractableTerminal,

    checkExtraction(playerX: number, playerZ: number, playerFloor: FloorLevel, opts?: { aliveGuards?: number; escortReady?: boolean }) {
      if (!getAllObjectivesSecured() || extracted || !compound.extraction) return false;
      if (compound.clearAllGuardsToExtract) {
        if ((opts?.aliveGuards ?? 0) > 0) return false;
        if (opts?.escortReady === false) return false;
      }
      if (playerFloor !== 0) return false;
      const dist = Math.hypot(
        playerX - compound.extraction.x,
        playerZ - compound.extraction.z,
      );
      if (dist <= compound.extraction.radius) {
        extracted = true;
        return true;
      }
      return false;
    },

    getObjectiveBanner(opts?: { aliveGuards?: number; totalGuards?: number; escortState?: string }) {
      if (extracted) return 'INFILTRATION COMPLETE';
      if (compound.clearAllGuardsToExtract) {
        const alive = opts?.aliveGuards ?? compound.guards.length;
        const total = opts?.totalGuards ?? compound.guards.length;
        if (!isOfficeUnlocked()) {
          return `INTERROGATE COMMANDER · UNLOCK ${officeLabel} · HOSTILES ${alive}/${total}`;
        }
        if (!getAllObjectivesSecured()) {
          return `FREE DR. HASSAN (${officeLabel}) · HOSTILES ${alive}/${total}`;
        }
        if (alive > 0) {
          return `CLEAR HOSTILES (${alive} LEFT) · PROTECT DR. HASSAN`;
        }
        return `ESCORT DR. HASSAN TO ${extractionLabel}`;
      }
      if (getAllObjectivesSecured()) return `EXTRACT AT ${extractionLabel}`;
      if (isMultiObjective) {
        const remaining = objectiveList.filter((o) => !securedObjectiveIds.has(o.id));
        return `OBJECTIVES ${securedObjectiveIds.size}/${objectiveList.length} · ${remaining[0].label}`;
      }
      if (!isOfficeUnlocked()) return `NEUTRALIZE KEYHOLDER · UNLOCK ${officeLabel}`;
      return `SECURE BRIEFCASE · ${officeLabel}`;
    },

    getSnapshot(): ObjectiveSnapshot {
      return {
        keyholderGuardId,
        briefcaseSecured,
        securedObjectiveIds: Array.from(securedObjectiveIds),
        extracted,
        unlockedDoorIds: Array.from(unlockedDoorIds),
        pickedUpKeyIds: Array.from(pickedUpKeyIds),
      };
    },

    restoreSnapshot(snap: ObjectiveSnapshot) {
      keyholderGuardId = snap.keyholderGuardId;
      briefcaseSecured = snap.briefcaseSecured;
      extracted = snap.extracted;
      securedObjectiveIds.clear();
      for (const id of snap.securedObjectiveIds) securedObjectiveIds.add(id);
      unlockedDoorIds.clear();
      for (const id of snap.unlockedDoorIds) unlockedDoorIds.add(id);
      pickedUpKeyIds.clear();
      for (const id of snap.pickedUpKeyIds) pickedUpKeyIds.add(id);
    },

    resolveInteractPrompt(ctx): InteractPrompt | null {
      // 1. If currently dragging a body: Hide Body (if near Hiding Spot) or Drop Body
      if (ctx.draggedBodyId !== null) {
        if (ctx.availableHidingSpot) {
          return {
            kind: 'hideBody',
            label: 'HIDE BODY',
            targetId: ctx.availableHidingSpot.id,
            actionable: true,
          };
        }
        return {
          kind: 'dropBody',
          label: 'DROP BODY',
          targetId: ctx.draggedBodyId,
          actionable: true,
        };
      }

      // 2. Real-time Site Commander Interrogation (takes precedence over Takedown)
      if (ctx.interrogateTarget) {
        return {
          kind: 'interrogate',
          label: 'INTERROGATE COMMANDER',
          targetId: ctx.interrogateTarget.id,
          actionable: true,
        };
      }

      // 2a. Silent Takedown (highest combat priority when not dragging)
      if (ctx.takedownTarget) {
        return {
          kind: 'takedown',
          label: ctx.takedownTarget.vossTarget ? 'ELIMINATE TARGET' : 'SILENT TAKEDOWN',
          targetId: ctx.takedownTarget.id,
          actionable: true,
        };
      }

      // 2a-ii. Mission 5 Burn Level 42 incendiary UPS trigger
      if (ctx.nearbyBurnTarget) {
        return {
          kind: 'triggerBurn',
          label: ctx.nearbyBurnTarget.label,
          targetId: ctx.nearbyBurnTarget.id,
          actionable: true,
        };
      }

      // 2b. Urgent DMS radio spoof on neutralized officer
      if (ctx.spoofDmsTarget) {
        return {
          kind: 'spoofDms',
          label: `SPOOF DMS RADIO (${Math.ceil(ctx.spoofDmsTarget.remainingSec)}s)`,
          targetId: ctx.spoofDmsTarget.id,
          actionable: true,
        };
      }

      // 2a. Mercy interaction (Cell 4 dying former Ghost — quiet, non-violent)
      if (ctx.nearbyMercy) {
        return {
          kind: 'mercy',
          label: ctx.nearbyMercy.label.toUpperCase(),
          targetId: ctx.nearbyMercy.id,
          actionable: true,
        };
      }

      // 2b. Tool / Weapon / First-Aid pickups
      if (ctx.nearbyTool) {
        return {
          kind: 'pickupTool',
          label: `TAKE ${ctx.nearbyTool.label.toUpperCase()}`,
          targetId: ctx.nearbyTool.id,
          actionable: true,
        };
      }

      // 2c. Fence breaches (Wire Cutters / Propane Tank)
      if (ctx.nearbyBreach && ctx.nearbyBreach.actionable) {
        return {
          kind: 'breachFence',
          label: ctx.nearbyBreach.label,
          targetId: ctx.nearbyBreach.id,
          actionable: true,
        };
      }

      // 3. Primary Objective(s)
      const nearbyObj = findInteractableObjective(
        ctx.playerX,
        ctx.playerZ,
        ctx.playerFloor,
      );
      if (nearbyObj) {
        return {
          kind: 'pickupBriefcase',
          label: isMultiObjective
            ? `TAKE ${nearbyObj.label.toUpperCase()}`
            : 'TAKE BRIEFCASE',
          targetId: nearbyObj.id,
          actionable: true,
        };
      }

      // 4. Security Terminal
      const term = findInteractableTerminal(
        ctx.playerX,
        ctx.playerZ,
        ctx.playerFloor,
        ctx.isTerminalDisabled,
      );
      if (term) {
        return {
          kind: 'disableTerminal',
          label: 'DISABLE CAMERAS',
          targetId: term.id,
          actionable: true,
        };
      }

      // 5. Key pickup (e.g. Workshop shortcut key)
      const keyPickup = findInteractableKeyPickup(
        ctx.playerX,
        ctx.playerZ,
        ctx.playerFloor,
      );
      if (keyPickup) {
        return {
          kind: 'pickupKey',
          label: `TAKE ${keyPickup.label.toUpperCase()}`,
          targetId: keyPickup.id,
          actionable: true,
        };
      }

      // 5a. Suppressor pickup (unarmed / M3 hook)
      if (ctx.nearbySuppressor) {
        return {
          kind: 'pickupSuppressor',
          label: 'PICK UP SUPPRESSOR',
          targetId: ctx.nearbySuppressor.id,
          actionable: true,
        };
      }

      // 5b. Placed Ammo Box
      if (ctx.nearbyAmmoBox) {
        const cal = ctx.nearbyAmmoBox.caliber === '9mm' ? '9MM' : '.45';
        return {
          kind: 'pickupAmmo',
          label: `LOOT +${ctx.nearbyAmmoBox.amount} ${cal} AMMO`,
          targetId: ctx.nearbyAmmoBox.id,
          actionable: true,
        };
      }

      // 5c. Electrical Breaker Box sabotage
      if (ctx.interactableBreaker) {
        return {
          kind: 'sabotageBreaker',
          label: 'CUT POWER',
          targetId: ctx.interactableBreaker.id,
          actionable: true,
        };
      }

      // 6. Drag nearby unhidden body
      if (ctx.draggableBody) {
        return {
          kind: 'dragBody',
          label: 'DRAG BODY',
          targetId: ctx.draggableBody.guardId,
          actionable: true,
        };
      }

      // 6b. Interactable lore prop (note / manifest / crate / newspaper)
      if (ctx.nearbyLore) {
        return {
          kind: 'readLore',
          label: `READ ${ctx.nearbyLore.label.toUpperCase()}`,
          targetId: ctx.nearbyLore.id,
          actionable: true,
        };
      }

      // 6c. Dr. Hassan Hold-E toggle (lowest actionable priority so Tap-E never shadows world interactions)
      if (ctx.escortTarget) {
        return {
          kind: 'toggleEscort',
          label:
            ctx.escortTarget.state === 'holding'
              ? 'FOLLOW ME · DR. HASSAN'
              : 'HOLD POSITION · DR. HASSAN',
          targetId: ctx.escortTarget.id,
          actionable: true,
          holdKey: true,
        };
      }

      // 7. Non-actionable breach hint or locked door hint
      if (ctx.nearbyBreach && !ctx.nearbyBreach.actionable) {
        return {
          kind: 'breachFence',
          label: ctx.nearbyBreach.label,
          targetId: ctx.nearbyBreach.id,
          actionable: false,
        };
      }

      const lockedDoor = findNearbyLockedDoor(ctx.playerX, ctx.playerZ, ctx.playerFloor);
      if (lockedDoor) {
        return {
          kind: 'lockedDoorInfo',
          label: `LOCKED · ${(lockedDoor.label ?? 'NEED KEY').toUpperCase()}`,
          targetId: lockedDoor.id,
          actionable: false,
        };
      }

      return null;
    },
  };
}
