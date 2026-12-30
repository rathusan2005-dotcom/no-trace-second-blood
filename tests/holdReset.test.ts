import { describe, expect, it } from 'vitest';
import { HoldResetController } from '../src/game/holdReset';

describe('HoldResetController', () => {
  it('tracks progress smoothly while held and cancels cleanly on early release', () => {
    const ctrl = new HoldResetController(0.6);

    const s1 = ctrl.update(true, 0.3);
    expect(s1.active).toBe(true);
    expect(s1.triggered).toBe(false);
    expect(s1.progress).toBeCloseTo(0.5, 4);

    // Release before threshold -> cancels without triggering
    const s2 = ctrl.update(false, 0.016);
    expect(s2.active).toBe(false);
    expect(s2.triggered).toBe(false);
    expect(s2.progress).toBe(0);
  });

  it('triggers exactly once at 0.6s and requires key release to re-arm', () => {
    const ctrl = new HoldResetController(0.6);

    ctrl.update(true, 0.4);
    const triggerStep = ctrl.update(true, 0.25);
    expect(triggerStep.triggered).toBe(true);
    expect(triggerStep.progress).toBe(1);

    // Continued hold after trigger does not re-trigger
    const stillHeld = ctrl.update(true, 0.5);
    expect(stillHeld.triggered).toBe(false);
    expect(stillHeld.active).toBe(false);

    // Release re-arms the controller
    const released = ctrl.update(false, 0.016);
    expect(released.active).toBe(false);
    expect(released.progress).toBe(0);

    // Second hold works cleanly
    const secondHold = ctrl.update(true, 0.6);
    expect(secondHold.triggered).toBe(true);
  });

  it('reset() clears active hold progress cleanly', () => {
    const ctrl = new HoldResetController(0.6);
    ctrl.update(true, 0.3);
    ctrl.reset();
    const after = ctrl.update(false, 0.016);
    expect(after).toEqual({ progress: 0, triggered: false, active: false });
  });
});
