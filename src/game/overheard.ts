import type { FloorLevel, OverheardDialogueDef } from '../types/compound';
import type { DialogueLine } from './dialogue';
import type { GuardRuntime } from './guards';

export interface OverheardTriggerResult {
  defId: string;
  lines: DialogueLine[];
}

export interface OverheardManager {
  update(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
    guards: readonly Pick<GuardRuntime, 'id' | 'alive' | 'state'>[],
  ): OverheardTriggerResult | null;
  shouldAbortActiveOverheard(
    activeDefId: string | null,
    guards: readonly Pick<GuardRuntime, 'id' | 'alive' | 'state'>[],
  ): boolean;
  hasTriggered(defId: string): boolean;
  reset(): void;
}

function hasUsableRequiredGuard(
  def: OverheardDialogueDef,
  guards: readonly Pick<GuardRuntime, 'id' | 'alive' | 'state'>[],
): boolean {
  if (!def.requiresGuardIds || def.requiresGuardIds.length === 0) {
    return true;
  }
  return def.requiresGuardIds.some((reqId) => {
    const g = guards.find((cand) => cand.id === reqId);
    return g !== undefined && g.alive && g.state !== 'Alert';
  });
}

export function createOverheardManager(
  defs: readonly OverheardDialogueDef[],
): OverheardManager {
  const triggered = new Set<string>();
  const byId = new Map<string, OverheardDialogueDef>();
  for (const d of defs) {
    byId.set(d.id, d);
  }

  return {
    update(playerX, playerZ, playerFloor, guards) {
      for (const def of defs) {
        if (triggered.has(def.id)) continue;
        if (def.floor !== playerFloor) continue;
        const dist = Math.hypot(playerX - def.x, playerZ - def.z);
        if (dist > def.triggerRadius) continue;
        if (!hasUsableRequiredGuard(def, guards)) continue;

        triggered.add(def.id);
        const lines: DialogueLine[] = def.lines.map((line) => ({
          speaker: line.speaker,
          voice: line.voice,
          text: line.text,
          holdSec: line.holdSec ?? 2.7,
          tone: line.tone === 'whisper' ? 'whisper' : 'normal',
          anchor: line.guardId
            ? { kind: 'guard', guardId: line.guardId }
            : { kind: 'world', x: def.x, y: 1.9, z: def.z },
        }));
        return { defId: def.id, lines };
      }
      return null;
    },

    shouldAbortActiveOverheard(activeDefId, guards) {
      if (!activeDefId) return false;
      const def = byId.get(activeDefId);
      if (!def) return false;
      return !hasUsableRequiredGuard(def, guards);
    },

    hasTriggered(defId) {
      return triggered.has(defId);
    },

    reset() {
      triggered.clear();
    },
  };
}
