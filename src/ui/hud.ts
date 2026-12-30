import type { ActiveTool, PickupFeedTone } from '../game/loadout';
import type { InteractPrompt } from '../game/objectives';
import { formatCompactTimer, type RunSummary } from '../game/ratings';
import type { HudVisibilitySettings } from '../game/settings';
import {
  VISUAL_MODE_LABELS,
  type VisualStyleMode,
} from '../scene/postProcessing';
import type { EscalationState, FloorLevel } from '../types/compound';

export interface HudState {
  compoundName: string;
  floor: FloorLevel;
  crouched: boolean;
  sprinting: boolean;
  draggingBody: boolean;
  stamina: number;
  staminaExhausted: boolean;
  insideBuildingName: string | null;
  locationBannerText?: string | null;
  resetActive: boolean;
  resetProgress: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  extracted: boolean;
  runSummary: RunSummary | null;
  elapsedSeconds: number;
  muted: boolean;
  escalation: EscalationState;
  globalAlarmActive: boolean;
  focusBlend: number;
  concentration?: number;
  concentrationDepleted?: boolean;
  focusActive?: boolean;
  godMode?: boolean;
  visualMode?: VisualStyleMode;
  activeTool?: ActiveTool;
  hasSilenced9mm?: boolean;
  silenced9mmAmmo?: number;
  hasLoud45?: boolean;
  loud45Ammo?: number;
  loud45Suppressed?: boolean;
  hasSniper?: boolean;
  sniperAmmo?: number;
  hasReconDrone?: boolean;
  droneActive?: boolean;
  droneSignal?: number;
  hasWireCutters?: boolean;
  hasLighter?: boolean;
  checkpointActive?: boolean;
  statusOverride?: string;
  empCharges?: number;
  empMaxCharges?: number;
  smokeCharges?: number;
  smokeMaxCharges?: number;
  smokeReady?: boolean;
  lureReady: boolean;
  aimingLure: boolean;
  hitFlash: number;
  objectiveText: string;
  interactPrompt: InteractPrompt | null;
  toastText: string | null;
  toastTone: 'info' | 'warn' | 'alert';
  introActive: boolean;
  storyBlocking?: boolean;
  erasedOverride?: boolean;
  finaleEndingOverride?: boolean;
  dmsCountdownSec?: number | null;
  escortHudLabel?: string | null;
  escortHudAlert?: boolean;
  escortHoldProgress?: number;
  downedTitle?: string;
  hudSettings?: HudVisibilitySettings;
  weaponHudActive?: boolean;
  objectiveHudActive?: boolean;
}

export interface HudCallbacks {
  compoundId?: string;
  compounds?: readonly { id: string; name: string }[];
  onSelectCompound?: (compoundId: string) => void;
  onCycleVisualMode?: () => void;
  onSelectTool?: (tool: 'silenced9mm' | 'loud45' | 'emp' | 'smoke' | 'drone' | 'sniper') => void;
  onToggleMute?: () => void;
  onOpenDossier?: () => void;
  onOpenPause?: () => void;
}

export interface HudController {
  element: HTMLElement;
  update(state: HudState): void;
  pushPickupFeed(event: { text: string; tone: PickupFeedTone }): void;
  clearPickupFeed(): void;
  destroy(): void;
}

type WeaponCardIcon =
  | 'silenced9mm'
  | 'loud45'
  | 'loud45_suppressed'
  | 'emp'
  | 'smoke'
  | 'lure'
  | 'sniper'
  | 'drone'
  | 'unarmed';

const WEAPON_SVGS: Record<WeaponCardIcon, string> = {
  silenced9mm: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <rect x="64" y="10" width="42" height="7.5" rx="1.2" fill="currentColor"/>
    <rect x="60" y="11" width="5" height="5.5" fill="currentColor" opacity="0.6"/>
    <path d="M18 9 H60 V19 H38 L34 32 H21 L25 19 H18 Z" fill="currentColor"/>
    <path d="M36 19 H45 V24 C45 25.5 43.5 26.5 41.5 26.5 H35" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <line x1="21" y1="12" x2="55" y2="12" stroke="#080d12" stroke-width="1.2" opacity="0.55"/>
    <rect x="96" y="10" width="2" height="7.5" fill="#080d12" opacity="0.45"/>
    <rect x="90" y="10" width="2" height="7.5" fill="#080d12" opacity="0.45"/>
  </svg>`,
  loud45: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <path d="M30 8 H79 V19 H55 L50 33 H34 L39 19 H30 Z" fill="currentColor"/>
    <path d="M53 19 H63 V24.5 C63 26.2 61.5 27.2 59.4 27.2 H51.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="33" y1="12.5" x2="75" y2="12.5" stroke="#080d12" stroke-width="1.4" opacity="0.6"/>
    <rect x="77" y="9.5" width="3" height="5.5" fill="currentColor"/>
  </svg>`,
  loud45_suppressed: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <rect x="70" y="9.5" width="38" height="8.5" rx="1.2" fill="currentColor"/>
    <rect x="65" y="11" width="6" height="5.5" fill="currentColor" opacity="0.65"/>
    <path d="M18 8 H66 V19 H42 L37 33 H21 L26 19 H18 Z" fill="currentColor"/>
    <path d="M40 19 H50 V24.5 C50 26.2 48.5 27.2 46.4 27.2 H38.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="21" y1="12.5" x2="61" y2="12.5" stroke="#080d12" stroke-width="1.4" opacity="0.6"/>
  </svg>`,
  emp: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <path d="M26 11 H76 L88 14.5 L76 18 H52 L47 32 H34 L38 19 H26 Z" fill="currentColor"/>
    <path d="M58 6 L53 13.5 H59 L55 21" fill="none" stroke="#080d12" stroke-width="2" stroke-linecap="round"/>
    <circle cx="88" cy="14.5" r="2.2" fill="currentColor"/>
  </svg>`,
  smoke: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <rect x="46" y="12" width="20" height="22" rx="3" fill="currentColor"/>
    <rect x="46" y="20" width="20" height="4" fill="#080d12" opacity="0.45"/>
    <rect x="51" y="7" width="10" height="5" fill="currentColor"/>
    <path d="M61 9 H69 L72 15" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="46" cy="9.5" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/>
  </svg>`,
  lure: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <circle cx="56" cy="20" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="56" cy="20" r="2.6" fill="currentColor"/>
    <path d="M40 12 A18 18 0 0 0 40 28" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.7"/>
    <path d="M72 12 A18 18 0 0 1 72 28" fill="none" stroke="currentColor" stroke-width="1.8" opacity="0.7"/>
    <path d="M32 7 A26 26 0 0 0 32 33" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.4"/>
    <path d="M80 7 A26 26 0 0 1 80 33" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.4"/>
  </svg>`,
  sniper: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <rect x="68" y="13" width="40" height="5" rx="1" fill="currentColor"/>
    <rect x="14" y="13" width="54" height="6" fill="currentColor"/>
    <rect x="34" y="7" width="22" height="5" rx="1" fill="currentColor"/>
    <path d="M12 13 L6 23 L16 23 L22 19 Z" fill="currentColor"/>
    <path d="M38 19 L34 29 L41 29 L44 19 Z" fill="currentColor"/>
  </svg>`,
  drone: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <rect x="48" y="15" width="16" height="10" rx="2" fill="currentColor"/>
    <line x1="28" y1="12" x2="48" y2="18" stroke="currentColor" stroke-width="2.5"/>
    <line x1="84" y1="12" x2="64" y2="18" stroke="currentColor" stroke-width="2.5"/>
    <line x1="28" y1="28" x2="48" y2="22" stroke="currentColor" stroke-width="2.5"/>
    <line x1="84" y1="28" x2="64" y2="22" stroke="currentColor" stroke-width="2.5"/>
    <ellipse cx="28" cy="12" rx="10" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <ellipse cx="84" cy="12" rx="10" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <ellipse cx="28" cy="28" rx="10" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <ellipse cx="84" cy="28" rx="10" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>
  </svg>`,
  unarmed: `<svg viewBox="0 0 112 40" class="hud-weapon-svg" aria-hidden="true">
    <rect x="38" y="13" width="36" height="14" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="47" y1="13" x2="47" y2="27" stroke="currentColor" stroke-width="1.6"/>
    <line x1="56" y1="13" x2="56" y2="27" stroke="currentColor" stroke-width="1.6"/>
    <line x1="65" y1="13" x2="65" y2="27" stroke="currentColor" stroke-width="1.6"/>
  </svg>`,
};

export function createHud(
  container: HTMLElement,
  compoundName: string,
  callbacks: HudCallbacks = {},
): HudController {
  const showSwitcher =
    Boolean(callbacks.onSelectCompound) &&
    (callbacks.compounds?.length ?? 0) > 1;
  const optionsHtml = (callbacks.compounds ?? [])
    .map(
      (c) =>
        `<option value="${c.id}"${c.id === callbacks.compoundId ? ' selected' : ''}>${c.name.toUpperCase()}</option>`,
    )
    .join('');
  const nextEntry = showSwitcher
    ? callbacks.compounds!.find((c) => c.id !== callbacks.compoundId) ?? null
    : null;

  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <div class="hud-focus-vignette" data-role="focus-vignette"></div>
    <div class="hud-hit-flash" data-role="hit-flash"></div>
    <div class="hud-top">
      <div class="hud-brand-stack">
        <div class="hud-objective" data-role="objective"></div>
        <div class="hud-location" data-role="location" aria-hidden="true"></div>
        <div class="hud-mission-pills" data-role="mission-pills">
          <div class="hud-mission-pill hud-mission-pill--dms" data-role="dms-pill" style="display:none"></div>
          <div class="hud-mission-pill hud-mission-pill--escort" data-role="escort-pill" style="display:none"></div>
        </div>
      </div>
      <div class="hud-status">
        ${callbacks.onOpenPause ? `<button type="button" class="hud-badge hud-pause-btn" data-role="pause-btn" title="Pause / Settings (Esc)">ESC</button>` : ''}
        ${callbacks.onOpenDossier ? `<button type="button" class="hud-badge hud-dossier-btn" data-role="dossier-btn" title="Open Campaign Dossier">DOSSIER</button>` : ''}
        ${showSwitcher ? `<select class="hud-badge hud-map-select" data-role="map-select" aria-label="Select compound">${optionsHtml}</select>` : ''}
        ${callbacks.onCycleVisualMode ? `<button type="button" class="hud-badge hud-style-btn" data-role="style-btn" title="Cycle visual style (V)">RETRO</button>` : ''}
        <div class="hud-badge hud-badge--god" data-role="god-badge" aria-hidden="true">GOD MODE</div>
        <div class="hud-badge hud-badge--timer" data-role="timer">00:00</div>
      </div>
    </div>
    <div class="hud-pickup-feed" data-role="pickup-feed" aria-live="polite"></div>
    <div class="hud-toast" data-role="toast" aria-hidden="true"></div>
    <div class="hud-intro-hint" data-role="intro-hint" aria-hidden="true">
      KEYHOLDER LOCATED · PRESS <kbd>SPACE</kbd> / <kbd>CLICK</kbd> TO SKIP
    </div>
    <div class="hud-interact" data-role="interact-pill" aria-hidden="true">
      <kbd data-role="interact-key">E</kbd>
      <span data-role="interact-label">INTERACT</span>
    </div>
    <div class="hud-downed" data-role="downed-overlay" aria-hidden="true">
      <div class="hud-downed-card">
        <div class="hud-downed-kicker">INFILTRATION COMPROMISED</div>
        <div class="hud-downed-title" data-role="downed-title">AGENT DOWN</div>
        <div class="hud-downed-prompt">Press <kbd>R</kbd> to restart Compound</div>
      </div>
    </div>
    <div class="hud-extracted" data-role="extracted-overlay" aria-hidden="true">
      <div class="hud-extracted-card" data-role="extracted-card">
        <div class="hud-extracted-kicker" data-role="extracted-kicker">INFILTRATION REPORT</div>
        <div class="hud-extracted-rating" data-role="extracted-rating">NO TRACE</div>
        <div class="hud-extracted-subtitle" data-role="extracted-subtitle">ZERO EVIDENCE · GHOST PROTOCOL PERFECTED</div>
        <div class="hud-extracted-note" data-role="extracted-note"></div>
        <div class="hud-dossier-grid">
          <div class="hud-dossier-stat">
            <span class="hud-dossier-label">TIME</span>
            <span class="hud-dossier-value" data-stat="time">00:00.0</span>
          </div>
          <div class="hud-dossier-stat">
            <span class="hud-dossier-label">ALERTS</span>
            <span class="hud-dossier-value" data-stat="alerts">0</span>
          </div>
          <div class="hud-dossier-stat">
            <span class="hud-dossier-label">NEUTRALIZED</span>
            <span class="hud-dossier-value" data-stat="neutralized">0</span>
          </div>
          <div class="hud-dossier-stat">
            <span class="hud-dossier-label">UNHIDDEN BODIES</span>
            <span class="hud-dossier-value" data-stat="unhidden">0</span>
          </div>
          <div class="hud-dossier-stat">
            <span class="hud-dossier-label">BROKEN CAMERAS</span>
            <span class="hud-dossier-value" data-stat="broken-cams">0</span>
          </div>
          <div class="hud-dossier-stat">
            <span class="hud-dossier-label">SHOTS FIRED</span>
            <span class="hud-dossier-value" data-stat="shots">0</span>
          </div>
        </div>
        <div class="hud-extracted-prompt">Press <kbd>R</kbd> to replay Compound</div>
        <div class="hud-extracted-actions">
          ${callbacks.onOpenDossier ? `<button type="button" class="hud-dossier-switch hud-dossier-switch--primary" data-role="extracted-dossier">CAMPAIGN DOSSIER</button>` : ''}
          ${nextEntry ? `<button type="button" class="hud-dossier-switch" data-role="dossier-switch">PLAY ${nextEntry.name.toUpperCase()}</button>` : ''}
        </div>
      </div>
    </div>
    <div class="hud-vitals">
      <div class="hud-health" data-role="health" aria-label="Health" aria-hidden="true">
        <span class="hud-pip" data-pip="0"></span>
        <span class="hud-pip" data-pip="1"></span>
        <span class="hud-pip" data-pip="2"></span>
      </div>
      <div class="hud-focus-meter" data-role="focus-box" aria-hidden="true">
        <div class="hud-focus-label">FOCUS</div>
        <div class="hud-focus-track">
          <div class="hud-focus-fill" data-role="focus-fill"></div>
        </div>
      </div>
      <div class="hud-stamina" data-role="stamina-box" aria-hidden="true">
        <div class="hud-stamina-track">
          <div class="hud-stamina-fill" data-role="stamina-fill"></div>
        </div>
      </div>
    </div>
    <div class="hud-reset" data-role="reset-box" aria-hidden="true">
      <div class="hud-reset-label">
        <span>HOLD R · RESET</span>
        <span data-role="reset-pct">0%</span>
      </div>
      <div class="hud-reset-track">
        <div class="hud-reset-fill" data-role="reset-fill"></div>
      </div>
    </div>
    <div class="hud-bottom">
      <div class="hud-aim-hint" data-role="aim-hint" aria-hidden="true">
        RELEASE <kbd>Q</kbd> THROW LURE · <kbd>ESC</kbd> / <kbd>RMB</kbd> CANCEL
      </div>
      <div class="hud-bottom-right" data-role="weapon-hud">
        <div class="hud-weapon-card" data-role="weapon-card">
          <div class="hud-weapon-art" data-role="weapon-art"></div>
          <div class="hud-weapon-readout">
            <span class="hud-weapon-ammo" data-role="weapon-ammo">06</span>
            <span class="hud-weapon-name" data-role="weapon-name">9MM · SILENCED</span>
          </div>
        </div>
        <div class="hud-loadout" data-role="loadout">
          <button type="button" class="hud-loadout-pill hud-loadout-pill--active" data-tool="silenced9mm">
            <kbd>1</kbd><span data-role="pistol-label">9MM · 6</span>
          </button>
          <button type="button" class="hud-loadout-pill" data-tool="loud45" style="display:none">
            <kbd>4</kbd><span data-role="loud45-label">.45 · 4</span>
          </button>
          <button type="button" class="hud-loadout-pill" data-tool="emp">
            <kbd>2/X</kbd><span data-role="emp-label">EMP · 1</span>
          </button>
          <button type="button" class="hud-loadout-pill" data-tool="smoke">
            <kbd>3/Z</kbd><span data-role="smoke-label">SMOKE · 2</span>
          </button>
          <div class="hud-loadout-pill" data-role="lure-pill">
            <kbd>Q</kbd><span>LURE</span>
          </div>
        </div>
      </div>
    </div>
  `;

  container.appendChild(hud);

  const topEl = hud.querySelector<HTMLElement>('.hud-top')!;
  const pickupFeedEl = hud.querySelector<HTMLElement>('[data-role="pickup-feed"]')!;
  const locationEl = hud.querySelector<HTMLElement>('[data-role="location"]')!;
  const objectiveEl = hud.querySelector<HTMLElement>('[data-role="objective"]')!;
  const timerEl = hud.querySelector<HTMLElement>('[data-role="timer"]')!;
  const godBadgeEl = hud.querySelector<HTMLElement>('[data-role="god-badge"]')!;
  const healthEl = hud.querySelector<HTMLElement>('[data-role="health"]')!;
  const focusVignetteEl = hud.querySelector<HTMLElement>('[data-role="focus-vignette"]')!;
  const hitFlashEl = hud.querySelector<HTMLElement>('[data-role="hit-flash"]')!;
  const downedEl = hud.querySelector<HTMLElement>('[data-role="downed-overlay"]')!;
  const downedTitleEl = hud.querySelector<HTMLElement>('[data-role="downed-title"]')!;
  const dmsPillEl = hud.querySelector<HTMLElement>('[data-role="dms-pill"]')!;
  const escortPillEl = hud.querySelector<HTMLElement>('[data-role="escort-pill"]')!;
  const extractedEl = hud.querySelector<HTMLElement>('[data-role="extracted-overlay"]')!;
  const extractedCardEl = hud.querySelector<HTMLElement>('[data-role="extracted-card"]')!;
  const extractedKickerEl = hud.querySelector<HTMLElement>('[data-role="extracted-kicker"]')!;
  const extractedRatingEl = hud.querySelector<HTMLElement>('[data-role="extracted-rating"]')!;
  const extractedSubtitleEl = hud.querySelector<HTMLElement>('[data-role="extracted-subtitle"]')!;
  const extractedNoteEl = hud.querySelector<HTMLElement>('[data-role="extracted-note"]')!;
  const statTimeEl = hud.querySelector<HTMLElement>('[data-stat="time"]')!;
  const statAlertsEl = hud.querySelector<HTMLElement>('[data-stat="alerts"]')!;
  const statNeutralizedEl = hud.querySelector<HTMLElement>('[data-stat="neutralized"]')!;
  const statUnhiddenEl = hud.querySelector<HTMLElement>('[data-stat="unhidden"]')!;
  const statBrokenCamsEl = hud.querySelector<HTMLElement>('[data-stat="broken-cams"]')!;
  const statShotsEl = hud.querySelector<HTMLElement>('[data-stat="shots"]')!;
  const interactPillEl = hud.querySelector<HTMLElement>('[data-role="interact-pill"]')!;
  const interactKeyEl = hud.querySelector<HTMLElement>('[data-role="interact-key"]')!;
  const interactLabelEl = hud.querySelector<HTMLElement>('[data-role="interact-label"]')!;
  const toastEl = hud.querySelector<HTMLElement>('[data-role="toast"]')!;
  const introHintEl = hud.querySelector<HTMLElement>('[data-role="intro-hint"]')!;
  const aimHintEl = hud.querySelector<HTMLElement>('[data-role="aim-hint"]')!;
  const weaponHudEl = hud.querySelector<HTMLElement>('[data-role="weapon-hud"]')!;
  const weaponCardEl = hud.querySelector<HTMLElement>('[data-role="weapon-card"]')!;
  const weaponArtEl = hud.querySelector<HTMLElement>('[data-role="weapon-art"]')!;
  const weaponAmmoEl = hud.querySelector<HTMLElement>('[data-role="weapon-ammo"]')!;
  const weaponNameEl = hud.querySelector<HTMLElement>('[data-role="weapon-name"]')!;
  const staminaBoxEl = hud.querySelector<HTMLElement>('[data-role="stamina-box"]')!;
  const staminaFillEl = hud.querySelector<HTMLElement>('[data-role="stamina-fill"]')!;
  const focusBoxEl = hud.querySelector<HTMLElement>('[data-role="focus-box"]')!;
  const focusFillEl = hud.querySelector<HTMLElement>('[data-role="focus-fill"]')!;
  const resetBoxEl = hud.querySelector<HTMLElement>('[data-role="reset-box"]')!;
  const resetPctEl = hud.querySelector<HTMLElement>('[data-role="reset-pct"]')!;
  const resetFillEl = hud.querySelector<HTMLElement>('[data-role="reset-fill"]')!;
  const pipEls = Array.from(hud.querySelectorAll<HTMLElement>('[data-pip]'));
  const mapSelectEl = hud.querySelector<HTMLSelectElement>('[data-role="map-select"]');
  const styleBtnEl = hud.querySelector<HTMLButtonElement>('[data-role="style-btn"]');
  const pauseBtnEl = hud.querySelector<HTMLButtonElement>('[data-role="pause-btn"]');
  const dossierBtnEl = hud.querySelector<HTMLButtonElement>('[data-role="dossier-btn"]');
  const extractedDossierEl = hud.querySelector<HTMLButtonElement>('[data-role="extracted-dossier"]');
  const dossierSwitchEl = hud.querySelector<HTMLButtonElement>('[data-role="dossier-switch"]');
  const pistolPillEl = hud.querySelector<HTMLButtonElement>('[data-tool="silenced9mm"]')!;
  const pistolLabelEl = hud.querySelector<HTMLElement>('[data-role="pistol-label"]')!;
  const loud45PillEl = hud.querySelector<HTMLButtonElement>('[data-tool="loud45"]')!;
  const loud45LabelEl = hud.querySelector<HTMLElement>('[data-role="loud45-label"]')!;
  const empPillEl = hud.querySelector<HTMLButtonElement>('[data-tool="emp"]')!;
  const empLabelEl = hud.querySelector<HTMLElement>('[data-role="emp-label"]')!;
  const smokePillEl = hud.querySelector<HTMLButtonElement>('[data-tool="smoke"]')!;
  const smokeLabelEl = hud.querySelector<HTMLElement>('[data-role="smoke-label"]')!;
  const lurePillEl = hud.querySelector<HTMLElement>('[data-role="lure-pill"]')!;

  if (mapSelectEl && callbacks.onSelectCompound) {
    mapSelectEl.addEventListener('change', () => {
      const nextId = mapSelectEl.value;
      mapSelectEl.blur();
      callbacks.onSelectCompound?.(nextId);
    });
  }
  if (pauseBtnEl && callbacks.onOpenPause) {
    pauseBtnEl.addEventListener('click', () => {
      pauseBtnEl.blur();
      callbacks.onOpenPause?.();
    });
  }
  if (styleBtnEl && callbacks.onCycleVisualMode) {
    styleBtnEl.addEventListener('click', () => {
      styleBtnEl.blur();
      callbacks.onCycleVisualMode?.();
    });
  }
  if (dossierBtnEl && callbacks.onOpenDossier) {
    dossierBtnEl.addEventListener('click', () => {
      dossierBtnEl.blur();
      callbacks.onOpenDossier?.();
    });
  }
  if (extractedDossierEl && callbacks.onOpenDossier) {
    extractedDossierEl.addEventListener('click', () => {
      if (!lastExtracted) return;
      callbacks.onOpenDossier?.();
    });
  }
  if (callbacks.onSelectTool) {
    pistolPillEl.addEventListener('click', () => {
      pistolPillEl.blur();
      callbacks.onSelectTool?.('silenced9mm');
    });
    loud45PillEl.addEventListener('click', () => {
      loud45PillEl.blur();
      callbacks.onSelectTool?.('loud45');
    });
    empPillEl.addEventListener('click', () => {
      empPillEl.blur();
      callbacks.onSelectTool?.('emp');
    });
    smokePillEl.addEventListener('click', () => {
      smokePillEl.blur();
      callbacks.onSelectTool?.('smoke');
    });
  }
  if (dossierSwitchEl && nextEntry && callbacks.onSelectCompound) {
    dossierSwitchEl.addEventListener('click', () => {
      if (!lastExtracted) return;
      callbacks.onSelectCompound?.(nextEntry.id);
    });
  }

  extractedKickerEl.textContent = `INFILTRATION REPORT · ${compoundName.toUpperCase()}`;

  let lastLocationKey = '';
  let lastObjective = '';
  let lastTimerText = '';
  let lastSummaryKey = '';
  let lastResetActive: boolean | null = null;
  let lastResetPct = -1;
  let lastHp = -1;
  let lastHealthVisible: boolean | null = null;
  let lastAlive: boolean | null = null;
  let lastExtracted: boolean | null = null;
  let lastAimHintMode = '';
  let lastLoadoutKey = '';
  let lastGodVisible: boolean | null = null;
  let lastVisualMode = '';
  let lastStaminaVisible: boolean | null = null;
  let lastStaminaPct = -1;
  let lastExhausted: boolean | null = null;
  let lastFocusVisible: boolean | null = null;
  let lastFocusPct = -1;
  let lastFocusDepleted: boolean | null = null;
  let lastInteractKey = '';
  let lastToastKey = '';
  let lastIntroActive: boolean | null = null;
  let lastWeaponCardKey = '';
  let lastTopVisible: boolean | null = null;
  let lastWeaponHudVisible: boolean | null = null;
  const feedTimeouts = new Set<number>();

  const pushPickupFeed = (event: { text: string; tone: PickupFeedTone }) => {
    const item = document.createElement('div');
    item.className = `hud-feed-item hud-feed-item--${event.tone}`;
    item.textContent = event.text;
    pickupFeedEl.appendChild(item);

    while (pickupFeedEl.children.length > 4) {
      pickupFeedEl.firstElementChild?.remove();
    }

    const fadeTimer = window.setTimeout(() => {
      item.classList.add('hud-feed-item--fading');
      feedTimeouts.delete(fadeTimer);
    }, 2100);
    const removeTimer = window.setTimeout(() => {
      item.remove();
      feedTimeouts.delete(removeTimer);
    }, 2650);
    feedTimeouts.add(fadeTimer);
    feedTimeouts.add(removeTimer);
  };

  const clearPickupFeed = () => {
    for (const id of feedTimeouts) window.clearTimeout(id);
    feedTimeouts.clear();
    pickupFeedEl.innerHTML = '';
  };

  return {
    element: hud,
    pushPickupFeed,
    clearPickupFeed,

    update(state: HudState) {
      const vitalsMode = state.hudSettings?.vitals ?? 'dynamic';
      const weaponMode = state.hudSettings?.weapon ?? 'alwaysOn';
      const objectiveMode = state.hudSettings?.objective ?? 'alwaysOn';

      const topVisible =
        objectiveMode === 'alwaysOn'
          ? true
          : objectiveMode === 'alwaysOff'
            ? false
            : Boolean(state.objectiveHudActive);
      if (topVisible !== lastTopVisible) {
        topEl.classList.toggle('hud-top--hidden', !topVisible);
        topEl.setAttribute('aria-hidden', topVisible ? 'false' : 'true');
        lastTopVisible = topVisible;
      }

      if (state.objectiveText !== lastObjective) {
        objectiveEl.textContent = state.objectiveText;
        lastObjective = state.objectiveText;
      }

      const locBanner = state.locationBannerText ?? '';
      if (locBanner !== lastLocationKey) {
        if (locBanner) {
          locationEl.textContent = locBanner;
          locationEl.classList.add('hud-location--visible');
          locationEl.setAttribute('aria-hidden', 'false');
        } else {
          locationEl.classList.remove('hud-location--visible');
          locationEl.setAttribute('aria-hidden', 'true');
        }
        lastLocationKey = locBanner;
      }

      const nextTimer = formatCompactTimer(state.elapsedSeconds);
      if (nextTimer !== lastTimerText) {
        timerEl.textContent = nextTimer;
        lastTimerText = nextTimer;
      }

      const godActive = Boolean(state.godMode);
      if (godActive !== lastGodVisible) {
        godBadgeEl.classList.toggle('hud-badge--god-active', godActive);
        godBadgeEl.setAttribute('aria-hidden', godActive ? 'false' : 'true');
        lastGodVisible = godActive;
      }

      if (styleBtnEl && state.visualMode && state.visualMode !== lastVisualMode) {
        styleBtnEl.textContent = VISUAL_MODE_LABELS[state.visualMode];
        lastVisualMode = state.visualMode;
      }

      const healthVisible =
        state.alive &&
        !state.extracted &&
        vitalsMode !== 'alwaysOff' &&
        (vitalsMode === 'alwaysOn' || state.hp < state.maxHp || state.hitFlash > 0.02);
      if (healthVisible !== lastHealthVisible) {
        healthEl.classList.toggle('hud-health--visible', healthVisible);
        healthEl.setAttribute('aria-hidden', healthVisible ? 'false' : 'true');
        lastHealthVisible = healthVisible;
      }

      if (state.hp !== lastHp) {
        for (let i = 0; i < pipEls.length; i++) {
          const filled = i < state.hp;
          pipEls[i].classList.toggle('hud-pip--filled', filled);
          pipEls[i].classList.toggle('hud-pip--critical', filled && state.hp === 1);
        }
        lastHp = state.hp;
      }

      focusVignetteEl.style.opacity = String(
        Math.max(0, Math.min(1, state.focusBlend)).toFixed(3),
      );

      hitFlashEl.style.opacity = String(
        Math.max(0, Math.min(1, state.hitFlash)).toFixed(3),
      );

      if (state.alive !== lastAlive) {
        downedEl.classList.toggle('hud-downed--visible', !state.alive);
        downedEl.setAttribute('aria-hidden', state.alive ? 'true' : 'false');
        lastAlive = state.alive;
      }

      if (state.extracted !== lastExtracted) {
        extractedEl.classList.toggle('hud-extracted--visible', state.extracted);
        extractedEl.setAttribute('aria-hidden', state.extracted ? 'false' : 'true');
        lastExtracted = state.extracted;
      }

      const summary = state.runSummary;
      const erasedOverride = Boolean(state.erasedOverride);
      const finaleOverride = Boolean(state.finaleEndingOverride);
      const statusOverride = state.statusOverride ?? '';
      const summaryKey = summary
        ? `${erasedOverride}:${finaleOverride}:${statusOverride}:${summary.rating}:${summary.formattedTime}:${summary.alertsTriggered}:${summary.unhiddenBodies}:${summary.camerasDestroyed}:${summary.shotsFired}`
        : '';
      if (summary && summaryKey !== lastSummaryKey) {
        extractedCardEl.classList.toggle(
          'hud-extracted-card--no-trace',
          finaleOverride || (!erasedOverride && summary.rating === 'NO_TRACE'),
        );
        extractedCardEl.classList.toggle(
          'hud-extracted-card--unseen',
          !finaleOverride && !erasedOverride && summary.rating === 'UNSEEN',
        );
        extractedCardEl.classList.toggle(
          'hud-extracted-card--compromised',
          !finaleOverride && (erasedOverride || summary.rating === 'COMPROMISED'),
        );
        extractedCardEl.classList.toggle('hud-extracted-card--erased', erasedOverride);
        if (finaleOverride) {
          extractedKickerEl.textContent = 'ZERO TRACE · CONTRACT CLOSED';
          extractedRatingEl.textContent = 'CONTRACT: CLOSED.';
          extractedSubtitleEl.textContent = `EVIDENCE: TOTAL LOSS. · ${summary.title}`;
          extractedNoteEl.textContent = 'OIS TOWER LEVEL 42 — DESTROYED.';
          if (dossierSwitchEl) dossierSwitchEl.style.display = '';
        } else if (erasedOverride) {
          extractedKickerEl.textContent = `FILE CLOSED · ${compoundName.toUpperCase()}`;
          extractedRatingEl.textContent = 'ERASED.';
          extractedSubtitleEl.textContent = `ACTUAL RATING: ${summary.title} · BETRAYED BY OIS`;
          extractedNoteEl.textContent = 'TO BE CONTINUED · MISSION 03: SALTGATE ANNEX';
          if (dossierSwitchEl) dossierSwitchEl.style.display = 'none';
        } else if (statusOverride) {
          extractedKickerEl.textContent = `INFILTRATION REPORT · ${compoundName.toUpperCase()}`;
          extractedRatingEl.textContent = summary.title;
          extractedSubtitleEl.textContent = `STATUS: ${statusOverride} · ${summary.subtitle}`;
          extractedNoteEl.textContent = summary.note;
          if (dossierSwitchEl) dossierSwitchEl.style.display = '';
        } else {
          extractedKickerEl.textContent = `INFILTRATION REPORT · ${compoundName.toUpperCase()}`;
          extractedRatingEl.textContent = summary.title;
          extractedSubtitleEl.textContent = summary.subtitle;
          extractedNoteEl.textContent = summary.note;
          if (dossierSwitchEl) dossierSwitchEl.style.display = '';
        }

        statTimeEl.textContent = summary.formattedTime;
        const totalAlerts = summary.alertsTriggered + summary.globalAlarmsTriggered;
        statAlertsEl.textContent = String(totalAlerts);
        statAlertsEl.classList.toggle('hud-dossier-value--alert', totalAlerts > 0);
        statNeutralizedEl.textContent = String(summary.guardsNeutralized);
        statUnhiddenEl.textContent = String(summary.unhiddenBodies);
        statUnhiddenEl.classList.toggle('hud-dossier-value--warn', summary.unhiddenBodies > 0);
        statBrokenCamsEl.textContent = String(summary.camerasDestroyed);
        statBrokenCamsEl.classList.toggle('hud-dossier-value--warn', summary.camerasDestroyed > 0);
        statShotsEl.textContent = String(summary.shotsFired);
        lastSummaryKey = summaryKey;
      }

      if (state.introActive !== lastIntroActive) {
        introHintEl.classList.toggle('hud-intro-hint--visible', state.introActive && !state.storyBlocking);
        introHintEl.setAttribute('aria-hidden', state.introActive && !state.storyBlocking ? 'false' : 'true');
        lastIntroActive = state.introActive;
      }

      const prompt =
        state.alive && !state.extracted && !state.introActive && !state.storyBlocking
          ? state.interactPrompt
          : null;
      const interactKey = prompt
        ? `${prompt.kind}:${prompt.label}:${prompt.actionable}:${Boolean(prompt.holdKey)}`
        : '';
      if (interactKey !== lastInteractKey) {
        if (prompt) {
          interactPillEl.classList.add('hud-interact--visible');
          interactPillEl.classList.toggle('hud-interact--locked', !prompt.actionable);
          interactPillEl.setAttribute('aria-hidden', 'false');
          interactKeyEl.style.display = prompt.actionable ? 'inline-block' : 'none';
          interactKeyEl.textContent = prompt.holdKey ? 'HOLD E' : 'E';
          interactLabelEl.textContent = prompt.label;
        } else {
          interactPillEl.classList.remove('hud-interact--visible');
          interactPillEl.setAttribute('aria-hidden', 'true');
        }
        lastInteractKey = interactKey;
      }

      const toastKey = state.toastText ? `${state.toastTone}:${state.toastText}` : '';
      if (toastKey !== lastToastKey) {
        if (state.toastText) {
          toastEl.textContent = state.toastText;
          toastEl.classList.add('hud-toast--visible');
          toastEl.classList.toggle('hud-toast--warn', state.toastTone === 'warn');
          toastEl.classList.toggle('hud-toast--alert', state.toastTone === 'alert');
          toastEl.setAttribute('aria-hidden', 'false');
        } else {
          toastEl.classList.remove('hud-toast--visible');
          toastEl.setAttribute('aria-hidden', 'true');
        }
        lastToastKey = toastKey;
      }

      if (state.downedTitle) {
        downedTitleEl.textContent = state.downedTitle;
      } else {
        downedTitleEl.textContent = 'AGENT DOWN';
      }

      if (state.alive && !state.extracted && state.dmsCountdownSec != null && state.dmsCountdownSec > 0) {
        dmsPillEl.style.display = '';
        dmsPillEl.textContent = `DMS CHECK-IN ${Math.ceil(state.dmsCountdownSec)}s · SPOOF [E]`;
      } else {
        dmsPillEl.style.display = 'none';
      }

      if (state.alive && !state.extracted && state.escortHudLabel) {
        escortPillEl.style.display = '';
        const holdPct = Math.round(Math.max(0, Math.min(1, state.escortHoldProgress ?? 0)) * 100);
        escortPillEl.innerHTML =
          holdPct > 0
            ? `${state.escortHudLabel}<div class="hud-escort-hold-track"><div class="hud-escort-hold-fill" style="width:${holdPct}%"></div></div>`
            : state.escortHudLabel;
        escortPillEl.classList.toggle('hud-mission-pill--escort-alert', Boolean(state.escortHudAlert));
      } else {
        escortPillEl.style.display = 'none';
      }

      const activeTool: ActiveTool = state.activeTool ?? 'silenced9mm';
      const hasSilenced9mm = state.hasSilenced9mm ?? true;
      const silenced9mmAmmo = state.silenced9mmAmmo ?? 0;
      const hasLoud45 = Boolean(state.hasLoud45);
      const loud45Ammo = state.loud45Ammo ?? 0;
      const loud45Suppressed = Boolean(state.loud45Suppressed);
      const empCharges = state.empCharges ?? 0;
      const smokeCharges = state.smokeCharges ?? 0;
      const smokeReady = state.smokeReady ?? smokeCharges > 0;

      const weaponHudVisible =
        state.alive &&
        !state.extracted &&
        weaponMode !== 'alwaysOff' &&
        (weaponMode === 'alwaysOn' || Boolean(state.weaponHudActive));
      if (weaponHudVisible !== lastWeaponHudVisible) {
        weaponHudEl.classList.toggle('hud-bottom-right--hidden', !weaponHudVisible);
        weaponHudEl.setAttribute('aria-hidden', weaponHudVisible ? 'false' : 'true');
        lastWeaponHudVisible = weaponHudVisible;
      }

      const aimHintMode = state.droneActive
        ? `drone:${Math.round((state.droneSignal ?? 1) * 100)}`
        : state.aimingLure
          ? 'lure'
          : activeTool === 'smoke' && state.alive && !state.extracted
            ? 'smoke'
            : '';
      if (aimHintMode !== lastAimHintMode) {
        aimHintEl.classList.toggle('hud-aim-hint--visible', aimHintMode !== '');
        aimHintEl.setAttribute('aria-hidden', aimHintMode !== '' ? 'false' : 'true');
        if (aimHintMode.startsWith('drone:')) {
          const pctSig = aimHintMode.split(':')[1];
          aimHintEl.innerHTML =
            `RECON DRONE LIVE · SIGNAL ${pctSig}% · <kbd>5</kbd> / <kbd>ESC</kbd> EXIT`;
        } else if (aimHintMode === 'smoke') {
          aimHintEl.innerHTML =
            'CLICK <kbd>LMB</kbd> THROW SMOKE · <kbd>ESC</kbd> / <kbd>RMB</kbd> CANCEL';
        } else if (aimHintMode === 'lure') {
          aimHintEl.innerHTML =
            'RELEASE <kbd>Q</kbd> THROW LURE · <kbd>ESC</kbd> / <kbd>RMB</kbd> CANCEL';
        }
        lastAimHintMode = aimHintMode;
      }

      // Update downed hint copy when Checkpoint 1 is active
      if (!state.alive) {
        const subEl = downedEl.querySelector('.hud-downed-sub');
        if (subEl) {
          subEl.innerHTML = state.checkpointActive
            ? 'PRESS <kbd>R</kbd> CHECKPOINT 1 · HOLD <kbd>R</kbd> FULL RESTART'
            : 'PRESS <kbd>R</kbd> TO RETRY';
        }
      }

      // GTA-style bottom-right weapon card
      let cardIcon: WeaponCardIcon = 'unarmed';
      let cardAmmoText = '—';
      let cardName = 'UNARMED';
      let cardTone: 'normal' | 'loud' | 'emp' | 'smoke' | 'low' | 'empty' = 'normal';

      if (state.aimingLure) {
        cardIcon = 'lure';
        cardAmmoText = '∞';
        cardName = 'LURE · SOUND';
      } else if (activeTool === 'silenced9mm') {
        cardIcon = 'silenced9mm';
        cardAmmoText = String(silenced9mmAmmo).padStart(2, '0');
        cardName = '9MM · SILENCED';
        cardTone = silenced9mmAmmo === 0 ? 'empty' : silenced9mmAmmo <= 2 ? 'low' : 'normal';
      } else if (activeTool === 'loud45') {
        cardIcon = loud45Suppressed ? 'loud45_suppressed' : 'loud45';
        cardAmmoText = String(loud45Ammo).padStart(2, '0');
        cardName = loud45Suppressed ? '.45 · SUPPRESSED' : '.45 · LOUD';
        cardTone =
          loud45Ammo === 0
            ? 'empty'
            : loud45Ammo <= 2
              ? 'low'
              : loud45Suppressed
                ? 'normal'
                : 'loud';
      } else if (activeTool === 'emp') {
        cardIcon = 'emp';
        cardAmmoText = String(empCharges).padStart(2, '0');
        cardName = 'EMP DART';
        cardTone = empCharges === 0 ? 'empty' : 'emp';
      } else if (activeTool === 'smoke') {
        cardIcon = 'smoke';
        cardAmmoText = String(smokeCharges).padStart(2, '0');
        cardName = 'SMOKE CANISTER';
        cardTone = smokeCharges === 0 ? 'empty' : 'smoke';
      } else if (activeTool === 'sniper') {
        const sa = state.sniperAmmo ?? 0;
        cardIcon = 'sniper';
        cardAmmoText = String(sa).padStart(2, '0');
        cardName = 'SNIPER · SUPPRESSED';
        cardTone = sa === 0 ? 'empty' : sa === 1 ? 'low' : 'normal';
      } else if (activeTool === 'drone' || state.droneActive) {
        cardIcon = 'drone';
        cardAmmoText = `${Math.round((state.droneSignal ?? 1) * 100)}%`;
        cardName = 'RECON DRONE';
        cardTone = 'emp';
      }

      const weaponCardKey = `${cardIcon}:${cardAmmoText}:${cardName}:${cardTone}`;
      if (weaponCardKey !== lastWeaponCardKey) {
        weaponArtEl.innerHTML = WEAPON_SVGS[cardIcon];
        weaponAmmoEl.textContent = cardAmmoText;
        weaponNameEl.textContent = cardName;
        weaponCardEl.classList.toggle('hud-weapon-card--loud', cardTone === 'loud');
        weaponCardEl.classList.toggle('hud-weapon-card--emp', cardTone === 'emp');
        weaponCardEl.classList.toggle('hud-weapon-card--smoke', cardTone === 'smoke');
        weaponCardEl.classList.toggle('hud-weapon-card--low', cardTone === 'low');
        weaponCardEl.classList.toggle('hud-weapon-card--empty', cardTone === 'empty');
        lastWeaponCardKey = weaponCardKey;
      }

      const loadoutKey = `${activeTool}:${hasSilenced9mm}:${silenced9mmAmmo}:${hasLoud45}:${loud45Ammo}:${loud45Suppressed}:${empCharges}:${smokeCharges}:${smokeReady}:${state.lureReady}:${state.aimingLure}`;
      if (loadoutKey !== lastLoadoutKey) {
        const showSlot1 = hasSilenced9mm || !hasLoud45;
        pistolPillEl.style.display = showSlot1 ? '' : 'none';
        pistolPillEl.classList.toggle(
          'hud-loadout-pill--active',
          activeTool === 'silenced9mm' || (!hasSilenced9mm && !hasLoud45 && activeTool === 'unarmed'),
        );
        pistolPillEl.classList.toggle(
          'hud-loadout-pill--empty',
          hasSilenced9mm ? silenced9mmAmmo <= 0 : true,
        );
        pistolLabelEl.textContent = hasSilenced9mm ? `9MM · ${silenced9mmAmmo}` : 'UNARMED';

        loud45PillEl.style.display = hasLoud45 ? '' : 'none';
        loud45PillEl.classList.toggle('hud-loadout-pill--active', activeTool === 'loud45');
        loud45PillEl.classList.toggle(
          'hud-loadout-pill--loud',
          activeTool === 'loud45' && !loud45Suppressed,
        );
        loud45PillEl.classList.toggle('hud-loadout-pill--empty', loud45Ammo <= 0);
        loud45LabelEl.textContent = `.45 · ${loud45Ammo}`;

        empPillEl.classList.toggle('hud-loadout-pill--active', activeTool === 'emp');
        empPillEl.classList.toggle('hud-loadout-pill--emp', activeTool === 'emp');
        empPillEl.classList.toggle('hud-loadout-pill--empty', empCharges <= 0);
        empLabelEl.textContent = `EMP · ${empCharges}`;

        smokePillEl.classList.toggle('hud-loadout-pill--active', activeTool === 'smoke');
        smokePillEl.classList.toggle('hud-loadout-pill--smoke', activeTool === 'smoke');
        smokePillEl.classList.toggle('hud-loadout-pill--empty', smokeCharges <= 0);
        smokeLabelEl.textContent = `SMOKE · ${smokeCharges}`;

        lurePillEl.classList.toggle('hud-loadout-pill--active', state.aimingLure);
        lurePillEl.classList.toggle('hud-loadout-pill--empty', !state.lureReady);
        lastLoadoutKey = loadoutKey;
      }

      const staminaVisible =
        state.alive &&
        !state.extracted &&
        vitalsMode !== 'alwaysOff' &&
        (vitalsMode === 'alwaysOn' || state.stamina < 0.99 || state.sprinting);
      if (staminaVisible !== lastStaminaVisible) {
        staminaBoxEl.classList.toggle('hud-stamina--visible', staminaVisible);
        staminaBoxEl.setAttribute('aria-hidden', staminaVisible ? 'false' : 'true');
        lastStaminaVisible = staminaVisible;
      }

      const stamPct = Math.round(Math.max(0, Math.min(1, state.stamina)) * 100);
      if (stamPct !== lastStaminaPct) {
        staminaFillEl.style.width = `${stamPct}%`;
        lastStaminaPct = stamPct;
      }

      if (state.staminaExhausted !== lastExhausted) {
        staminaFillEl.classList.toggle('hud-stamina-fill--exhausted', state.staminaExhausted);
        lastExhausted = state.staminaExhausted;
      }

      const conc = state.concentration ?? 1;
      const concDepleted = Boolean(state.concentrationDepleted);
      const focusVisible =
        state.alive &&
        !state.extracted &&
        vitalsMode !== 'alwaysOff' &&
        (vitalsMode === 'alwaysOn' ||
          conc < 0.995 ||
          Boolean(state.focusActive) ||
          concDepleted);
      if (focusVisible !== lastFocusVisible) {
        focusBoxEl.classList.toggle('hud-focus-meter--visible', focusVisible);
        focusBoxEl.setAttribute('aria-hidden', focusVisible ? 'false' : 'true');
        lastFocusVisible = focusVisible;
      }
      const focusPct = Math.round(Math.max(0, Math.min(1, conc)) * 100);
      if (focusPct !== lastFocusPct) {
        focusFillEl.style.width = `${focusPct}%`;
        lastFocusPct = focusPct;
      }
      if (concDepleted !== lastFocusDepleted) {
        focusFillEl.classList.toggle('hud-focus-fill--depleted', concDepleted);
        lastFocusDepleted = concDepleted;
      }

      if (state.resetActive !== lastResetActive) {
        resetBoxEl.classList.toggle('hud-reset--visible', state.resetActive);
        resetBoxEl.setAttribute('aria-hidden', state.resetActive ? 'false' : 'true');
        lastResetActive = state.resetActive;
      }

      const pct = Math.round(Math.max(0, Math.min(1, state.resetProgress)) * 100);
      if (pct !== lastResetPct) {
        resetPctEl.textContent = `${pct}%`;
        resetFillEl.style.width = `${pct}%`;
        lastResetPct = pct;
      }
    },

    destroy() {
      clearPickupFeed();
      hud.remove();
    },
  };
}
