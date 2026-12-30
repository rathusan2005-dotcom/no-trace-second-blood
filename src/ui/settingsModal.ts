import {
  DEFAULT_SETTINGS,
  HUD_MODE_LABELS,
  cycleHudVisibilityMode,
  type GameSettings,
  type HudVisibilityMode,
} from '../game/settings';
import type { VisualStyleMode } from '../scene/postProcessing';

export interface SettingsModalOptions {
  initialSettings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose?: () => void;
}

export interface SettingsModalController {
  open(current?: GameSettings): void;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

function cloneSettings(s: GameSettings): GameSettings {
  return {
    visualMode: s.visualMode,
    postFx: s.postFx,
    musicVolume: s.musicVolume,
    sfxVolume: s.sfxVolume,
    hud: { ...s.hud },
  };
}

export function createSettingsModal(
  container: HTMLElement,
  options: SettingsModalOptions,
): SettingsModalController {
  let state = cloneSettings(options.initialSettings);
  let opened = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'settings-modal-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.innerHTML = `
    <div class="settings-modal-card" role="dialog" aria-modal="true" aria-label="Settings">
      <div class="settings-modal-header">
        <div>
          <div class="settings-modal-kicker">SYSTEM PREFERENCES</div>
          <h2 class="settings-modal-title">SETTINGS</h2>
        </div>
        <button type="button" class="settings-close-x" data-role="close" aria-label="Close settings">ESC</button>
      </div>

      <div class="settings-section">
        <div class="settings-row">
          <div class="settings-row-meta">
            <span class="settings-row-label">VISUAL STYLE</span>
            <span class="settings-row-sub">Post-processing pass (hotkey V)</span>
          </div>
          <div class="settings-segmented" role="group" aria-label="Visual style">
            <button type="button" class="settings-seg-btn" data-style="retro">RETRO</button>
            <button type="button" class="settings-seg-btn" data-style="cleanInk">CLEAN INK</button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-row-meta">
            <span class="settings-row-label">BLOOM &amp; GRAIN</span>
            <span class="settings-row-sub">Emissive glow, vignette &amp; film grain</span>
          </div>
          <div class="settings-segmented" role="group" aria-label="Bloom and grain">
            <button type="button" class="settings-seg-btn" data-postfx="on">ON</button>
            <button type="button" class="settings-seg-btn" data-postfx="off">OFF</button>
          </div>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-row">
          <div class="settings-row-meta">
            <span class="settings-row-label">MUSIC VOLUME</span>
            <span class="settings-row-sub">Stealth ambience &amp; noir score</span>
          </div>
          <div class="settings-slider-wrap">
            <input type="range" min="0" max="100" step="1" class="settings-slider" data-role="music-slider" aria-label="Music volume" />
            <span class="settings-slider-val" data-role="music-val">75%</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-row-meta">
            <span class="settings-row-label">SFX VOLUME</span>
            <span class="settings-row-sub">Shots, footsteps, gadgets &amp; cues</span>
          </div>
          <div class="settings-slider-wrap">
            <input type="range" min="0" max="100" step="1" class="settings-slider" data-role="sfx-slider" aria-label="SFX volume" />
            <span class="settings-slider-val" data-role="sfx-val">90%</span>
          </div>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-row">
          <div class="settings-row-meta">
            <span class="settings-row-label">HUD · VITALS</span>
            <span class="settings-row-sub">Health, Focus &amp; Stamina bars</span>
          </div>
          <button type="button" class="settings-mode-btn" data-hud="vitals">DYNAMIC</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-meta">
            <span class="settings-row-label">HUD · WEAPON</span>
            <span class="settings-row-sub">Weapon card, ammo &amp; tool slots</span>
          </div>
          <button type="button" class="settings-mode-btn" data-hud="weapon">ALWAYS ON</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-meta">
            <span class="settings-row-label">HUD · OBJECTIVE</span>
            <span class="settings-row-sub">Objective banner, timer &amp; location</span>
          </div>
          <button type="button" class="settings-mode-btn" data-hud="objective">ALWAYS ON</button>
        </div>
      </div>

      <div class="settings-footer">
        <button type="button" class="settings-reset-btn" data-role="reset">RESET DEFAULTS</button>
        <button type="button" class="settings-done-btn" data-role="done">DONE</button>
      </div>
    </div>
  `;

  container.appendChild(backdrop);

  const retroBtn = backdrop.querySelector<HTMLButtonElement>('[data-style="retro"]')!;
  const cleanInkBtn = backdrop.querySelector<HTMLButtonElement>('[data-style="cleanInk"]')!;
  const postFxOnBtn = backdrop.querySelector<HTMLButtonElement>('[data-postfx="on"]')!;
  const postFxOffBtn = backdrop.querySelector<HTMLButtonElement>('[data-postfx="off"]')!;
  const musicSlider = backdrop.querySelector<HTMLInputElement>('[data-role="music-slider"]')!;
  const musicVal = backdrop.querySelector<HTMLElement>('[data-role="music-val"]')!;
  const sfxSlider = backdrop.querySelector<HTMLInputElement>('[data-role="sfx-slider"]')!;
  const sfxVal = backdrop.querySelector<HTMLElement>('[data-role="sfx-val"]')!;
  const vitalsBtn = backdrop.querySelector<HTMLButtonElement>('[data-hud="vitals"]')!;
  const weaponBtn = backdrop.querySelector<HTMLButtonElement>('[data-hud="weapon"]')!;
  const objectiveBtn = backdrop.querySelector<HTMLButtonElement>('[data-hud="objective"]')!;
  const resetBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="reset"]')!;
  const doneBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="done"]')!;
  const closeBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="close"]')!;

  const applyModeBtn = (btn: HTMLButtonElement, mode: HudVisibilityMode) => {
    btn.textContent = HUD_MODE_LABELS[mode];
    btn.dataset.mode = mode;
  };

  const syncUi = () => {
    retroBtn.classList.toggle('settings-seg-btn--active', state.visualMode === 'retro');
    cleanInkBtn.classList.toggle('settings-seg-btn--active', state.visualMode === 'cleanInk');
    postFxOnBtn.classList.toggle('settings-seg-btn--active', state.postFx);
    postFxOffBtn.classList.toggle('settings-seg-btn--active', !state.postFx);

    const musicPct = Math.round(state.musicVolume * 100);
    const sfxPct = Math.round(state.sfxVolume * 100);
    musicSlider.value = String(musicPct);
    musicVal.textContent = `${musicPct}%`;
    sfxSlider.value = String(sfxPct);
    sfxVal.textContent = `${sfxPct}%`;

    applyModeBtn(vitalsBtn, state.hud.vitals);
    applyModeBtn(weaponBtn, state.hud.weapon);
    applyModeBtn(objectiveBtn, state.hud.objective);
  };

  const emitChange = () => {
    syncUi();
    options.onChange(cloneSettings(state));
  };

  const setStyle = (mode: VisualStyleMode) => {
    if (state.visualMode === mode) return;
    state.visualMode = mode;
    emitChange();
  };

  const setPostFx = (enabled: boolean) => {
    if (state.postFx === enabled) return;
    state.postFx = enabled;
    emitChange();
  };

  retroBtn.addEventListener('click', () => setStyle('retro'));
  cleanInkBtn.addEventListener('click', () => setStyle('cleanInk'));
  postFxOnBtn.addEventListener('click', () => setPostFx(true));
  postFxOffBtn.addEventListener('click', () => setPostFx(false));

  musicSlider.addEventListener('input', () => {
    state.musicVolume = Math.max(0, Math.min(1, Number(musicSlider.value) / 100));
    emitChange();
  });

  sfxSlider.addEventListener('input', () => {
    state.sfxVolume = Math.max(0, Math.min(1, Number(sfxSlider.value) / 100));
    emitChange();
  });

  vitalsBtn.addEventListener('click', () => {
    state.hud.vitals = cycleHudVisibilityMode(state.hud.vitals);
    emitChange();
  });

  weaponBtn.addEventListener('click', () => {
    state.hud.weapon = cycleHudVisibilityMode(state.hud.weapon);
    emitChange();
  });

  objectiveBtn.addEventListener('click', () => {
    state.hud.objective = cycleHudVisibilityMode(state.hud.objective);
    emitChange();
  });

  resetBtn.addEventListener('click', () => {
    state = cloneSettings(DEFAULT_SETTINGS);
    emitChange();
  });

  const close = () => {
    if (!opened) return;
    opened = false;
    backdrop.classList.remove('settings-modal-backdrop--open');
    backdrop.setAttribute('aria-hidden', 'true');
    options.onClose?.();
  };

  doneBtn.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  syncUi();

  return {
    open(current?: GameSettings) {
      if (current) state = cloneSettings(current);
      syncUi();
      opened = true;
      backdrop.classList.add('settings-modal-backdrop--open');
      backdrop.setAttribute('aria-hidden', 'false');
    },
    close,
    isOpen() {
      return opened;
    },
    dispose() {
      backdrop.remove();
    },
  };
}
