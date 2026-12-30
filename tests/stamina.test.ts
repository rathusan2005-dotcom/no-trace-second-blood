import { describe, expect, it } from 'vitest';
import {
  createStaminaController,
  SPRINT_DURATION_SEC,
  STAMINA_REGEN_DELAY_SEC,
} from '../src/game/stamina';

describe('StaminaController', () => {
  it('drains smoothly while sprinting and enters exhausted state at zero', () => {
    const ctrl = createStaminaController();
    expect(ctrl.stamina).toBe(1);

    const mid = ctrl.update(true, true, SPRINT_DURATION_SEC * 0.5);
    expect(mid.sprinting).toBe(true);
    expect(mid.stamina).toBeCloseTo(0.5, 2);
    expect(mid.exhausted).toBe(false);

    const empty = ctrl.update(true, true, SPRINT_DURATION_SEC * 0.6);
    expect(empty.stamina).toBe(0);
    expect(empty.exhausted).toBe(true);
    expect(empty.sprinting).toBe(false);
  });

  it('waits for regen delay before refilling and clears exhaustion past recovery threshold', () => {
    const ctrl = createStaminaController();
    ctrl.update(true, true, SPRINT_DURATION_SEC + 0.1);
    expect(ctrl.exhausted).toBe(true);

    // During regen delay stamina stays 0
    const waiting = ctrl.update(false, false, STAMINA_REGEN_DELAY_SEC * 0.5);
    expect(waiting.stamina).toBe(0);

    // Past delay -> refills and clears exhaustion
    ctrl.update(false, false, STAMINA_REGEN_DELAY_SEC);
    const recovered = ctrl.update(false, false, 1.0);
    expect(recovered.stamina).toBeGreaterThan(0.2);
    expect(recovered.exhausted).toBe(false);

    // Reset restores full stamina immediately
    ctrl.reset();
    expect(ctrl.stamina).toBe(1);
    expect(ctrl.exhausted).toBe(false);
  });
});
