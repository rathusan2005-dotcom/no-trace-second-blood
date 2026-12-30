import type { VisualStyleMode } from '../scene/postProcessing';
import type { StorageLike } from './campaign';

export const SETTINGS_STORAGE_KEY = 'no-trace:settings:v1';

export type HudVisibilityMode = 'dynamic' | 'alwaysOn' | 'alwaysOff';

export interface HudVisibilitySettings {
  vitals: HudVisibilityMode;
  weapon: HudVisibilityMode;
  objective: HudVisibilityMode;
}

export interface GameSettings {
  visualMode: VisualStyleMode;
  postFx: boolean;
  musicVolume: number;
  sfxVolume: number;
  hud: HudVisibilitySettings;
}

export const HUD_MODE_LABELS: Record<HudVisibilityMode, string> = {
  dynamic: 'DYNAMIC',
  alwaysOn: 'ALWAYS ON',
  alwaysOff: 'ALWAYS OFF',
};

export const DEFAULT_SETTINGS: GameSettings = {
  visualMode: 'retro',
  postFx: true,
  musicVolume: 0.75,
  sfxVolume: 0.9,
  hud: {
    vitals: 'dynamic',
    weapon: 'alwaysOn',
    objective: 'alwaysOn',
  },
};

function defaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function normalizeVisualMode(value: unknown, fallback: VisualStyleMode): VisualStyleMode {
  if (value === 'retro' || value === 'cleanInk') return value;
  return fallback;
}

function normalizeHudMode(value: unknown, fallback: HudVisibilityMode): HudVisibilityMode {
  if (value === 'dynamic' || value === 'alwaysOn' || value === 'alwaysOff') return value;
  return fallback;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  return fallback;
}

function cloneDefaults(): GameSettings {
  return {
    visualMode: DEFAULT_SETTINGS.visualMode,
    postFx: DEFAULT_SETTINGS.postFx,
    musicVolume: DEFAULT_SETTINGS.musicVolume,
    sfxVolume: DEFAULT_SETTINGS.sfxVolume,
    hud: { ...DEFAULT_SETTINGS.hud },
  };
}

export function loadSettings(storage: StorageLike | null = defaultStorage()): GameSettings {
  if (!storage) return cloneDefaults();
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw) as Partial<GameSettings> & {
      hud?: Partial<HudVisibilitySettings>;
    };
    if (!parsed || typeof parsed !== 'object') return cloneDefaults();
    const hudRaw: Partial<HudVisibilitySettings> =
      parsed.hud && typeof parsed.hud === 'object' ? parsed.hud : {};
    return {
      visualMode: normalizeVisualMode(parsed.visualMode, DEFAULT_SETTINGS.visualMode),
      postFx: normalizeBoolean(parsed.postFx, DEFAULT_SETTINGS.postFx),
      musicVolume: clampVolume(parsed.musicVolume, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clampVolume(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      hud: {
        vitals: normalizeHudMode(hudRaw.vitals, DEFAULT_SETTINGS.hud.vitals),
        weapon: normalizeHudMode(hudRaw.weapon, DEFAULT_SETTINGS.hud.weapon),
        objective: normalizeHudMode(hudRaw.objective, DEFAULT_SETTINGS.hud.objective),
      },
    };
  } catch {
    return cloneDefaults();
  }
}

export function saveSettings(
  settings: GameSettings,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const sanitized: GameSettings = {
      visualMode: normalizeVisualMode(settings.visualMode, DEFAULT_SETTINGS.visualMode),
      postFx: normalizeBoolean(settings.postFx, DEFAULT_SETTINGS.postFx),
      musicVolume: clampVolume(settings.musicVolume, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clampVolume(settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      hud: {
        vitals: normalizeHudMode(settings.hud.vitals, DEFAULT_SETTINGS.hud.vitals),
        weapon: normalizeHudMode(settings.hud.weapon, DEFAULT_SETTINGS.hud.weapon),
        objective: normalizeHudMode(settings.hud.objective, DEFAULT_SETTINGS.hud.objective),
      },
    };
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export interface SettingsPatch {
  visualMode?: VisualStyleMode;
  postFx?: boolean;
  musicVolume?: number;
  sfxVolume?: number;
  hud?: Partial<HudVisibilitySettings>;
}

export function updateSettings(
  patch: SettingsPatch,
  storage: StorageLike | null = defaultStorage(),
): GameSettings {
  const current = loadSettings(storage);
  const next: GameSettings = {
    visualMode:
      patch.visualMode !== undefined
        ? normalizeVisualMode(patch.visualMode, current.visualMode)
        : current.visualMode,
    postFx:
      patch.postFx !== undefined
        ? normalizeBoolean(patch.postFx, current.postFx)
        : current.postFx,
    musicVolume:
      patch.musicVolume !== undefined
        ? clampVolume(patch.musicVolume, current.musicVolume)
        : current.musicVolume,
    sfxVolume:
      patch.sfxVolume !== undefined
        ? clampVolume(patch.sfxVolume, current.sfxVolume)
        : current.sfxVolume,
    hud: {
      vitals:
        patch.hud?.vitals !== undefined
          ? normalizeHudMode(patch.hud.vitals, current.hud.vitals)
          : current.hud.vitals,
      weapon:
        patch.hud?.weapon !== undefined
          ? normalizeHudMode(patch.hud.weapon, current.hud.weapon)
          : current.hud.weapon,
      objective:
        patch.hud?.objective !== undefined
          ? normalizeHudMode(patch.hud.objective, current.hud.objective)
          : current.hud.objective,
    },
  };
  saveSettings(next, storage);
  return next;
}

export function resetSettings(storage: StorageLike | null = defaultStorage()): GameSettings {
  if (storage) {
    try {
      storage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return cloneDefaults();
}

export function cycleHudVisibilityMode(mode: HudVisibilityMode): HudVisibilityMode {
  if (mode === 'dynamic') return 'alwaysOn';
  if (mode === 'alwaysOn') return 'alwaysOff';
  return 'dynamic';
}
