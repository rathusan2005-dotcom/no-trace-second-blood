export const GUN_KILL_HITSTOP_9MM = 0.08;
export const GUN_KILL_HITSTOP_45 = 0.1;
export const TAKEDOWN_HITSTOP = 0.05;
export const SIN_CITY_HOLD_TAKEDOWN = 0.05;
export const SIN_CITY_FADE_TAKEDOWN = 0.09;
export const SIN_CITY_HOLD_9MM = 0.08;
export const SIN_CITY_FADE_9MM = 0.13;
export const SIN_CITY_HOLD_45 = 0.1;
export const SIN_CITY_FADE_45 = 0.15;
export const SIN_CITY_COOLDOWN_SEC = 0.36;

export interface ImpactFeelState {
  simScale: number;
  hitStopActive: boolean;
  sinCity: number;
  punch: number;
}

export interface ImpactFeelController {
  triggerGunKill(heavy: boolean): void;
  triggerTakedown(): void;
  update(realDt: number): ImpactFeelState;
  reset(): void;
}

/**
 * Real-time impact feel owner for hit-stop and tiered Sin City kill impact frames:
 * - Silent takedown: 50ms
 * - Silenced 9MM kill: 80ms
 * - Loud/Heavy .45 kill: 100ms
 * Always ticked with unscaled dt so hit-stop never freezes itself or breaks Focus slow-mo.
 */
export function createImpactFeelController(): ImpactFeelController {
  let hitStopRemaining = 0;
  let sinCityHold = 0;
  let sinCityFade = 0;
  let sinCityFadeDuration = SIN_CITY_FADE_9MM;
  let sinCityCooldown = 0;

  const triggerSinCity = (holdSec: number, fadeSec: number) => {
    // Eye-safe WCAG cap: at most ~2.7 Sin City flips per second
    if (sinCityCooldown <= 0) {
      sinCityHold = holdSec;
      sinCityFadeDuration = fadeSec;
      sinCityFade = fadeSec;
      sinCityCooldown = SIN_CITY_COOLDOWN_SEC;
    }
  };

  return {
    triggerGunKill(heavy: boolean) {
      const stopDuration = heavy ? GUN_KILL_HITSTOP_45 : GUN_KILL_HITSTOP_9MM;
      hitStopRemaining = Math.max(hitStopRemaining, stopDuration);
      triggerSinCity(
        heavy ? SIN_CITY_HOLD_45 : SIN_CITY_HOLD_9MM,
        heavy ? SIN_CITY_FADE_45 : SIN_CITY_FADE_9MM,
      );
    },

    triggerTakedown() {
      hitStopRemaining = Math.max(hitStopRemaining, TAKEDOWN_HITSTOP);
      triggerSinCity(SIN_CITY_HOLD_TAKEDOWN, SIN_CITY_FADE_TAKEDOWN);
    },

    update(realDt: number): ImpactFeelState {
      const dt = Math.max(0, realDt);

      hitStopRemaining = Math.max(0, hitStopRemaining - dt);
      const hitStopActive = hitStopRemaining > 0;

      if (sinCityCooldown > 0) {
        sinCityCooldown = Math.max(0, sinCityCooldown - dt);
      }

      let sinCity = 0;
      if (sinCityHold > 0) {
        if (dt < sinCityHold) {
          sinCityHold -= dt;
          sinCity = 1;
        } else {
          const overflow = dt - sinCityHold;
          sinCityHold = 0;
          sinCityFade = Math.max(0, sinCityFade - overflow);
          const t = sinCityFadeDuration > 0 ? sinCityFade / sinCityFadeDuration : 0;
          sinCity = t * t;
        }
      } else if (sinCityFade > 0) {
        sinCityFade = Math.max(0, sinCityFade - dt);
        const t = sinCityFadeDuration > 0 ? sinCityFade / sinCityFadeDuration : 0;
        sinCity = t * t;
      }

      return {
        simScale: hitStopActive ? 0.04 : 1.0,
        hitStopActive,
        sinCity,
        punch: 0,
      };
    },

    reset() {
      hitStopRemaining = 0;
      sinCityHold = 0;
      sinCityFade = 0;
      sinCityFadeDuration = SIN_CITY_FADE_9MM;
      sinCityCooldown = 0;
    },
  };
}
