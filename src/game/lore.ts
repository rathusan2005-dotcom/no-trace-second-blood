import type { FloorLevel, LoreItemDef } from '../types/compound';

export const LORE_INTERACT_RANGE = 2.25;

export interface LoreManager {
  readonly items: readonly LoreItemDef[];
  findNearbyLore(
    playerX: number,
    playerZ: number,
    playerFloor: FloorLevel,
  ): LoreItemDef | null;
  getItemById(id: string): LoreItemDef | null;
  markRead(id: string): void;
  isRead(id: string): boolean;
  getReadIds(): string[];
  reset(): void;
}

export function createLoreManager(items: readonly LoreItemDef[]): LoreManager {
  const readIds = new Set<string>();
  const byId = new Map<string, LoreItemDef>();
  for (const item of items) {
    byId.set(item.id, item);
  }

  return {
    items,

    findNearbyLore(playerX, playerZ, playerFloor) {
      let best: LoreItemDef | null = null;
      let bestDist = LORE_INTERACT_RANGE;
      for (const item of items) {
        if (item.floor !== playerFloor) continue;
        const dist = Math.hypot(playerX - item.x, playerZ - item.z);
        if (dist <= bestDist) {
          bestDist = dist;
          best = item;
        }
      }
      return best;
    },

    getItemById(id) {
      return byId.get(id) ?? null;
    },

    markRead(id) {
      if (byId.has(id)) {
        readIds.add(id);
      }
    },

    isRead(id) {
      return readIds.has(id);
    },

    getReadIds() {
      return Array.from(readIds);
    },

    reset() {
      readIds.clear();
    },
  };
}
