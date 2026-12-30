import type { CompoundData } from '../types/compound';

export type Mission5Phase =
  | 'stealth'
  | 'voss_confrontation'
  | 'voss_silence'
  | 'burn_objective'
  | 'burn_escape'
  | 'ending_blackout'
  | 'done';

export interface Mission5TickResult {
  pivotDialogueReady: boolean;
  endingFinished: boolean;
}

export interface Mission5Controller {
  readonly active: boolean;
  readonly phase: Mission5Phase;
  readonly vossEntered: boolean;
  readonly vossDead: boolean;
  readonly burnTriggered: boolean;
  readonly endingElapsed: number;
  onPlayerPosition(x: number, z: number): { enteredVossOffice: boolean };
  onVossEliminated(): boolean;
  triggerBurn(): boolean;
  startEnding(): boolean;
  update(dt: number): Mission5TickResult;
  getAudioPhase(): 'stealth' | 'voss' | 'escape';
  getBanner(opts: { hatchOpen: boolean; airlockOpen: boolean }): string;
  reset(): void;
}

export const VOSS_SILENCE_SEC = 1.0;
export const ENDING_BLACKOUT_SEC = 3.0;
export const BURN_INTERACT_RANGE = 2.8;

export function createMission5Controller(compound: CompoundData): Mission5Controller {
  const cfg = compound.mission5Burn ?? null;
  const active = cfg !== null;

  let phase: Mission5Phase = 'stealth';
  let vossEntered = false;
  let vossDead = false;
  let burnTriggered = false;
  let silenceElapsed = 0;
  let endingElapsed = 0;

  return {
    get active() {
      return active;
    },
    get phase() {
      return phase;
    },
    get vossEntered() {
      return vossEntered;
    },
    get vossDead() {
      return vossDead;
    },
    get burnTriggered() {
      return burnTriggered;
    },
    get endingElapsed() {
      return endingElapsed;
    },

    onPlayerPosition(x: number, z: number) {
      if (!active || !cfg || vossEntered || vossDead || burnTriggered) {
        return { enteredVossOffice: false };
      }
      const b = cfg.vossOfficeBounds;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        vossEntered = true;
        phase = 'voss_confrontation';
        return { enteredVossOffice: true };
      }
      return { enteredVossOffice: false };
    },

    onVossEliminated() {
      if (!active || vossDead) return false;
      vossDead = true;
      silenceElapsed = 0;
      phase = 'voss_silence';
      return true;
    },

    triggerBurn() {
      if (!active || burnTriggered || (phase !== 'burn_objective' && !vossDead)) {
        return false;
      }
      burnTriggered = true;
      phase = 'burn_escape';
      return true;
    },

    startEnding() {
      if (!active || !burnTriggered || phase === 'ending_blackout' || phase === 'done') {
        return false;
      }
      endingElapsed = 0;
      phase = 'ending_blackout';
      return true;
    },

    update(dt: number): Mission5TickResult {
      const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
      let pivotDialogueReady = false;
      let endingFinished = false;

      if (!active) return { pivotDialogueReady, endingFinished };

      if (phase === 'voss_silence') {
        silenceElapsed += safeDt;
        if (silenceElapsed >= VOSS_SILENCE_SEC) {
          phase = 'burn_objective';
          pivotDialogueReady = true;
        }
      } else if (phase === 'ending_blackout') {
        endingElapsed += safeDt;
        if (endingElapsed >= ENDING_BLACKOUT_SEC) {
          phase = 'done';
          endingFinished = true;
        }
      }

      return { pivotDialogueReady, endingFinished };
    },

    getAudioPhase(): 'stealth' | 'voss' | 'escape' {
      if (phase === 'burn_escape' || phase === 'ending_blackout' || phase === 'done') {
        return 'escape';
      }
      if (
        phase === 'voss_confrontation' ||
        phase === 'voss_silence' ||
        phase === 'burn_objective'
      ) {
        return 'voss';
      }
      return 'stealth';
    },

    getBanner(opts: { hatchOpen: boolean; airlockOpen: boolean }): string {
      if (phase === 'burn_escape') {
        return 'LEVEL 42 BURNING · ESCAPE TO SERVICE ELEVATOR';
      }
      if (phase === 'burn_objective') {
        return 'BURN LEVEL 42 · OVERLOAD UPS CORE (CRIMSON HUB)';
      }
      if (phase === 'voss_confrontation' || phase === 'voss_silence') {
        return 'CONFRONT VOSS · CORNER OFFICE';
      }
      if (!opts.hatchOpen) {
        return 'OPEN SERVICE HATCH · LEVEL 42';
      }
      if (!opts.airlockOpen) {
        return 'UNLOCK EXECUTIVE AIRLOCK (INTERROGATE CHIEF OR HACK CORE)';
      }
      return 'CONFRONT VOSS · EXECUTIVE WING';
    },

    reset() {
      phase = 'stealth';
      vossEntered = false;
      vossDead = false;
      burnTriggered = false;
      silenceElapsed = 0;
      endingElapsed = 0;
    },
  };
}
