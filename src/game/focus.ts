export const FOCUS_DURATION_CALM_SEC = 5.5;
export const FOCUS_COMBAT_DRAIN_MULT = 1.85;
export const FOCUS_REGEN_DELAY_SEC = 0.75;
export const FOCUS_REGEN_DURATION_SEC = 4.2;
export const FOCUS_DEPLETED_RECOVERY = 0.22;

export interface FocusState {
  concentration: number;
  active: boolean;
  depleted: boolean;
  blend: number;
}

export interface FocusController {
  update(wantFocus: boolean, inCombat: boolean, dt: number): FocusState;
  reset(): void;
  readonly concentration: number;
  readonly depleted: boolean;
  readonly blend: number;
}

export function createFocusController(): FocusController {
  let concentration = 1;
  let regenDelay = 0;
  let depleted = false;
  let blend = 0;

  const calmDrainRate = 1 / FOCUS_DURATION_CALM_SEC;
  const regenRate = 1 / FOCUS_REGEN_DURATION_SEC;

  return {
    get concentration() {
      return concentration;
    },
    get depleted() {
      return depleted;
    },
    get blend() {
      return blend;
    },

    update(wantFocus: boolean, inCombat: boolean, dt: number): FocusState {
      const safeDt = Math.max(0, dt);
      let active = false;

      if (wantFocus && !depleted && concentration > 0) {
        active = true;
        const drainMult = inCombat ? FOCUS_COMBAT_DRAIN_MULT : 1;
        concentration = Math.max(0, concentration - calmDrainRate * drainMult * safeDt);
        regenDelay = FOCUS_REGEN_DELAY_SEC;
        if (concentration <= 0) {
          depleted = true;
          active = false;
        }
      } else {
        if (regenDelay > 0) {
          regenDelay = Math.max(0, regenDelay - safeDt);
        } else if (concentration < 1) {
          concentration = Math.min(1, concentration + regenRate * safeDt);
          if (depleted && concentration >= FOCUS_DEPLETED_RECOVERY) {
            depleted = false;
          }
        }
      }

      const targetBlend = active ? 1 : 0;
      const alpha = 1 - Math.exp(-12 * safeDt);
      blend += (targetBlend - blend) * alpha;
      if (blend < 0.002 && targetBlend === 0) {
        blend = 0;
      }

      return { concentration, active, depleted, blend };
    },

    reset() {
      concentration = 1;
      regenDelay = 0;
      depleted = false;
      blend = 0;
    },
  };
}
