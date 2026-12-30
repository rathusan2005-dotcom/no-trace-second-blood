import type { VoiceId } from '../types/compound';
import type { DialogueLine } from './dialogue';
import type { RunRating } from './ratings';

// NT1-specific story/dialogue lines stripped for No Trace: Second Blood (NT2).
// Exported function signatures are preserved for engine compatibility.

export function getMissionIntroLines(_compoundId: string): DialogueLine[] {
  return [];
}

export function getM5ChiefInterrogationLines(_guardId: string): DialogueLine[] {
  return [];
}

export function getVossConfrontationLines(_vossGuardId: string): DialogueLine[] {
  return [];
}

export function getM5BurnPivotLines(): DialogueLine[] {
  return [];
}

export function getCommanderInterrogationLines(_guardId: string): DialogueLine[] {
  return [];
}

export function getHassanReunionLines(_x: number, _z: number): DialogueLine[] {
  return [];
}

export function getObjectivePickupLines(
  _compoundId: string,
  _objectiveId: string,
): DialogueLine[] {
  return [];
}

export function getArmoryRecoveryLines(_hasFullHp: boolean): DialogueLine[] {
  return [];
}

export function getFiringRangeNoLighterLines(): DialogueLine[] {
  return [];
}

export function getFiringRangeAccidentLines(_x: number, _z: number): DialogueLine[] {
  return [];
}

export function getVaultPickupLines(_compoundId: string): DialogueLine[] {
  return [];
}

export function getMissionOutroLines(
  _compoundId: string,
  _rating: RunRating,
): DialogueLine[] {
  return [];
}

export type BetrayalPhase =
  | 'idle'
  | 'tally'
  | 'ghost_line'
  | 'silence'
  | 'voss_reply'
  | 'ambush'
  | 'crt_static'
  | 'erased_stamp'
  | 'done';

export type BetrayalSfxEvent = 'takedown' | 'bag_crinkle' | 'radio_static' | 'crt_static';

export interface BetrayalTickResult {
  garbleVoices: VoiceId[];
  sfxEvents: BetrayalSfxEvent[];
  bgmDuckMode: 'none' | 'duck' | 'silence';
  finished: boolean;
}

export interface BetrayalStateSnapshot {
  active: boolean;
  phase: BetrayalPhase;
  phaseElapsed: number;
  evidenceCount: number;
  speaker: string;
  fullText: string;
  visibleText: string;
  tone: 'normal' | 'ominous' | 'whisper';
  vignetteClose: number;
  crtIntensity: number;
  stampSlammed: boolean;
  done: boolean;
}

export interface BetrayalCutsceneController {
  readonly state: BetrayalStateSnapshot;
  start(evidenceCount: number): void;
  update(dt: number): BetrayalTickResult;
  advance(): void;
  skipToEnd(): void;
  reset(): void;
}

export function createBetrayalCutscene(): BetrayalCutsceneController {
  let evidenceCount = 0;
  let phase: BetrayalPhase = 'idle';

  const getState = (): BetrayalStateSnapshot => ({
    active: phase !== 'idle' && phase !== 'done',
    phase,
    phaseElapsed: 0,
    evidenceCount,
    speaker: '',
    fullText: '',
    visibleText: '',
    tone: 'normal',
    vignetteClose: 0,
    crtIntensity: 0,
    stampSlammed: phase === 'done',
    done: phase === 'done',
  });

  return {
    get state() {
      return getState();
    },
    start(count: number) {
      evidenceCount = Math.max(0, Math.floor(count));
      phase = 'done';
    },
    update(_dt: number) {
      return {
        garbleVoices: [],
        sfxEvents: [],
        bgmDuckMode: 'none',
        finished: phase === 'done',
      };
    },
    advance() {
      phase = 'done';
    },
    skipToEnd() {
      phase = 'done';
    },
    reset() {
      phase = 'idle';
      evidenceCount = 0;
    },
  };
}
