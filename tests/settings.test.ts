import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../src/game/campaign';
import {
  DEFAULT_SETTINGS,
  HUD_MODE_LABELS,
  SETTINGS_STORAGE_KEY,
  cycleHudVisibilityMode,
  loadSettings,
  resetSettings,
  saveSettings,
  updateSettings,
} from '../src/game/settings';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('settings persistence', () => {
  it('returns default settings when storage is empty', () => {
    const storage = createMemoryStorage();
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('roundtrips saved settings and clamps volumes', () => {
    const storage = createMemoryStorage();
    saveSettings(
      {
        visualMode: 'cleanInk',
        postFx: false,
        musicVolume: 1.4,
        sfxVolume: -0.2,
        hud: {
          vitals: 'alwaysOn',
          weapon: 'dynamic',
          objective: 'alwaysOff',
        },
      },
      storage,
    );

    expect(loadSettings(storage)).toEqual({
      visualMode: 'cleanInk',
      postFx: false,
      musicVolume: 1,
      sfxVolume: 0,
      hud: {
        vitals: 'alwaysOn',
        weapon: 'dynamic',
        objective: 'alwaysOff',
      },
    });
  });

  it('falls back per field on corrupt or partial JSON', () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_STORAGE_KEY, '{not-valid-json');
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);

    storage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        visualMode: 'neon',
        postFx: 'yes',
        musicVolume: 'loud',
        sfxVolume: 0.45,
        hud: { weapon: 'bogus', objective: 'dynamic' },
      }),
    );
    expect(loadSettings(storage)).toEqual({
      visualMode: DEFAULT_SETTINGS.visualMode,
      postFx: DEFAULT_SETTINGS.postFx,
      musicVolume: DEFAULT_SETTINGS.musicVolume,
      sfxVolume: 0.45,
      hud: {
        vitals: DEFAULT_SETTINGS.hud.vitals,
        weapon: DEFAULT_SETTINGS.hud.weapon,
        objective: 'dynamic',
      },
    });
  });

  it('deep-merges partial hud patches with updateSettings', () => {
    const storage = createMemoryStorage();
    updateSettings({ hud: { vitals: 'alwaysOn' }, musicVolume: 0.3 }, storage);
    const updated = updateSettings({ hud: { weapon: 'alwaysOff' } }, storage);

    expect(updated).toEqual({
      visualMode: 'retro',
      postFx: true,
      musicVolume: 0.3,
      sfxVolume: 0.9,
      hud: {
        vitals: 'alwaysOn',
        weapon: 'alwaysOff',
        objective: 'alwaysOn',
      },
    });
  });

  it('resets settings back to defaults and removes storage key', () => {
    const storage = createMemoryStorage();
    updateSettings({ visualMode: 'cleanInk', sfxVolume: 0.2 }, storage);
    const reset = resetSettings(storage);
    expect(reset).toEqual(DEFAULT_SETTINGS);
    expect(storage.getItem(SETTINGS_STORAGE_KEY)).toBeNull();
  });

  it('cycles HUD visibility modes in order with readable labels', () => {
    expect(cycleHudVisibilityMode('dynamic')).toBe('alwaysOn');
    expect(cycleHudVisibilityMode('alwaysOn')).toBe('alwaysOff');
    expect(cycleHudVisibilityMode('alwaysOff')).toBe('dynamic');
    expect(HUD_MODE_LABELS.dynamic).toBe('DYNAMIC');
    expect(HUD_MODE_LABELS.alwaysOn).toBe('ALWAYS ON');
    expect(HUD_MODE_LABELS.alwaysOff).toBe('ALWAYS OFF');
  });
});
