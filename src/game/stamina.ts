export const SPRINT_DURATION_SEC = 3.2;
export const STAMINA_REGEN_DELAY_SEC = 0.6;
export const STAMINA_REGEN_DURATION_SEC = 2.4;
export const STAMINA_EXHAUST_RECOVERY = 0.2;

export interface StaminaState {
  stamina: number;
  sprinting: boolean;
  exhausted: boolean;
}

export interface StaminaController {
  update(wantSprint: boolean, moving: boolean, dt: number): StaminaState;
  reset(): void;
  readonly stamina: number;
  readonly exhausted: boolean;
}

export function createStaminaController(): StaminaController {
  let stamina = 1;
  let regenDelay = 0;
  let exhausted = false;

  const drainRate = 1 / SPRINT_DURATION_SEC;
  const regenRate = 1 / STAMINA_REGEN_DURATION_SEC;

  return {
    get stamina() {
      return stamina;
    },
    get exhausted() {
      return exhausted;
    },

    update(wantSprint: boolean, moving: boolean, dt: number): StaminaState {
      const safeDt = Math.max(0, dt);
      let sprinting = false;

      if (wantSprint && moving && !exhausted && stamina > 0) {
        sprinting = true;
        stamina = Math.max(0, stamina - drainRate * safeDt);
        regenDelay = STAMINA_REGEN_DELAY_SEC;
        if (stamina <= 0) {
          exhausted = true;
          sprinting = false;
        }
      } else {
        if (regenDelay > 0) {
          regenDelay = Math.max(0, regenDelay - safeDt);
        } else if (stamina < 1) {
          stamina = Math.min(1, stamina + regenRate * safeDt);
          if (exhausted && stamina >= STAMINA_EXHAUST_RECOVERY) {
            exhausted = false;
          }
        }
      }

      return { stamina, sprinting, exhausted };
    },

    reset() {
      stamina = 1;
      regenDelay = 0;
      exhausted = false;
    },
  };
}
