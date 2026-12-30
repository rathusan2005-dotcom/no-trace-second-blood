import { describe, expect, it } from 'vitest';
import {
  createFocusController,
  FOCUS_COMBAT_DRAIN_MULT,
  FOCUS_DEPLETED_RECOVERY,
  FOCUS_DURATION_CALM_SEC,
  FOCUS_REGEN_DELAY_SEC,
} from '../src/game/focus';

describe('createFocusController', () => {
  it('drains steadily while calm and faster in active combat', () => {
    const calm = createFocusController();
    const s1 = calm.update(true, false, 1.0);
    expect(s1.active).toBe(true);
    expect(s1.concentration).toBeCloseTo(1 - 1 / FOCUS_DURATION_CALM_SEC, 4);
    expect(s1.blend).toBeGreaterThan(0.9);

    const combat = createFocusController();
    const s2 = combat.update(true, true, 1.0);
    expect(s2.active).toBe(true);
    expect(s2.concentration).toBeCloseTo(
      1 - FOCUS_COMBAT_DRAIN_MULT / FOCUS_DURATION_CALM_SEC,
      4,
    );
  });

  it('locks out focus on depletion until concentration recovers past threshold', () => {
    const ctrl = createFocusController();
    // Drain to zero
    const drained = ctrl.update(true, false, FOCUS_DURATION_CALM_SEC + 0.5);
    expect(drained.concentration).toBe(0);
    expect(drained.depleted).toBe(true);
    expect(drained.active).toBe(false);

    // Still locked out during regen delay
    const delaying = ctrl.update(true, false, FOCUS_REGEN_DELAY_SEC * 0.5);
    expect(delaying.depleted).toBe(true);
    expect(delaying.active).toBe(false);

    // Wait long enough to cross FOCUS_DEPLETED_RECOVERY
    ctrl.update(false, false, FOCUS_REGEN_DELAY_SEC + 0.1);
    const recovered = ctrl.update(false, false, 1.2);
    expect(recovered.concentration).toBeGreaterThanOrEqual(FOCUS_DEPLETED_RECOVERY);
    expect(recovered.depleted).toBe(false);

    const reactivated = ctrl.update(true, false, 0.1);
    expect(reactivated.active).toBe(true);
  });

  it('resets concentration, depletion, and blend cleanly', () => {
    const ctrl = createFocusController();
    ctrl.update(true, true, 4.0);
    ctrl.reset();
    expect(ctrl.concentration).toBe(1);
    expect(ctrl.depleted).toBe(false);
    expect(ctrl.blend).toBe(0);
  });
});
