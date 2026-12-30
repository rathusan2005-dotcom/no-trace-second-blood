import { describe, expect, it } from 'vitest';
import {
  computeLurePreview,
  createLureSystem,
  LURE_COOLDOWN_SEC,
  LURE_MAX_RANGE,
  LURE_SOUND_RADIUS,
} from '../src/game/lure';
import type { AABBCollider, RectBounds } from '../src/types/compound';

const bounds: RectBounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };

describe('Lure system', () => {
  it('enforces cooldown and clamps throws to max range', () => {
    const lures = createLureSystem();
    expect(lures.canThrow()).toBe(true);

    const threw = lures.throwLure(0, 0, 0, 0, 0, 25, [], bounds);
    expect(threw).toBe(true);
    expect(lures.canThrow()).toBe(false);
    expect(lures.throwLure(0, 0, 0, 0, 0, 5, [], bounds)).toBe(false);

    // Target should be clamped to LURE_MAX_RANGE
    expect(lures.projectiles.length).toBe(1);
    expect(lures.projectiles[0].targetZ).toBeCloseTo(LURE_MAX_RANGE, 3);

    // Step until impact
    let impacts = 0;
    for (let i = 0; i < 60; i++) {
      const ev = lures.update(0.05);
      impacts += ev.length;
    }
    expect(impacts).toBe(1);
    expect(lures.projectiles.length).toBe(0);
    expect(lures.canThrow()).toBe(true);
    expect(lures.cooldownRemaining).toBe(0);
  });

  it('clips throw target in front of full-cover walls so lures never land inside containers', () => {
    const wall: AABBCollider = {
      id: 'container',
      minX: -2,
      maxX: 2,
      minZ: 5,
      maxZ: 7,
      floor: 0,
      height: 2.6,
      blocksSight: true,
    };
    const lures = createLureSystem();
    lures.throwLure(0, 0, 0, 0, 0, 9, [wall], bounds);
    expect(lures.projectiles[0].targetZ).toBeLessThan(5);
    expect(lures.projectiles[0].targetZ).toBeGreaterThan(4);
  });

  it('emits impact event and spawns expanding sound ring on landing', () => {
    const lures = createLureSystem();
    lures.throwLure(0, 0, 0, 0, 4, 0, [], bounds);

    const allImpacts = [];
    for (let i = 0; i < 20; i++) {
      allImpacts.push(...lures.update(0.05));
    }

    expect(allImpacts.length).toBe(1);
    expect(allImpacts[0].x).toBeCloseTo(4, 2);
    expect(allImpacts[0].radius).toBe(LURE_SOUND_RADIUS);
    expect(lures.rings.length).toBe(1);

    // Cooldown resets cleanly on reset()
    lures.reset();
    expect(lures.canThrow()).toBe(true);
    expect(lures.rings.length).toBe(0);
    expect(LURE_COOLDOWN_SEC).toBeGreaterThan(0);
  });

  it('computes high-clearance preview arc over low crates while stopping at tall walls', () => {
    const lowCrate: AABBCollider = {
      id: 'crate',
      minX: -1,
      maxX: 1,
      minZ: 3,
      maxZ: 4,
      floor: 0,
      height: 1.35,
      blocksSight: true,
    };
    const preview = computeLurePreview(0, 0, 0, 0, 0, 6.5, [lowCrate], bounds);
    // Clears the low crate and lands at z = 6.5
    expect(preview.targetZ).toBeCloseTo(6.5, 2);
    // Arc midpoint rises cleanly above 1.35m crate height
    const mid = preview.arcPoints[Math.floor(preview.arcPoints.length / 2)];
    expect(mid.y).toBeGreaterThan(2.4);
  });
});
