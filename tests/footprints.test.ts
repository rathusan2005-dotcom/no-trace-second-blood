import { describe, expect, it } from 'vitest';
import {
  createFootprintManager,
  WALK_FOOTPRINT_FADE_SEC,
} from '../src/game/footprints';

describe('3-tier snow footprint system', () => {
  it('crouch emits none, walk fades at 14s and stops being detectable, sprint is permanent and detectable, guard prints are never detectable', () => {
    const fm = createFootprintManager();

    // Crouching emits zero footprints
    fm.recordPlayerStep(0, 0, 0, 0, 'crouch', true);
    fm.recordPlayerStep(0, 2, 0, 0, 'crouch', true);
    expect(fm.getAllPrints()).toHaveLength(0);

    // Walking emits fading detectable prints
    fm.recordPlayerStep(0, 0, 0, 0, 'walk', true);
    fm.recordPlayerStep(0, 1.0, 0, 0, 'walk', true);
    expect(fm.getDetectablePlayerPrints().length).toBeGreaterThanOrEqual(1);

    // Sprint emits permanent detectable prints
    fm.recordPlayerStep(5, 0, 0, 0, 'sprint', true);
    fm.recordPlayerStep(5, 1.0, 0, 0, 'sprint', true);

    // Guard prints are visual-only (never detectable)
    fm.recordGuardStep('g1', 10, 0, 0, 0, true);
    fm.recordGuardStep('g1', 10, 1.0, 0, 0, true);
    expect(fm.getDetectablePlayerPrints().every((p) => p.isPlayer)).toBe(true);

    // Off-snow emits zero prints
    const countBefore = fm.getAllPrints().length;
    fm.recordPlayerStep(20, 0, 0, 0, 'sprint', false);
    fm.recordPlayerStep(20, 1.0, 0, 0, 'sprint', false);
    expect(fm.getAllPrints().length).toBe(countBefore);

    // Advance past walking fade window: walking & guard prints vanish; sprint prints stay permanently detectable
    fm.update(WALK_FOOTPRINT_FADE_SEC + 0.5);
    const remaining = fm.getDetectablePlayerPrints();
    expect(remaining.length).toBeGreaterThanOrEqual(1);
    expect(remaining.every((p) => p.permanent)).toBe(true);
    expect(remaining.every((p) => Math.abs(p.x - 5) < 0.25)).toBe(true);

    fm.reset();
    expect(fm.getAllPrints()).toHaveLength(0);
  });
});
