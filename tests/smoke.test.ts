import { describe, expect, it } from 'vitest';
import {
  computeSmokePreview,
  createSmokeSystem,
  SMOKE_BLOOM_SEC,
  SMOKE_COOLDOWN_SEC,
  SMOKE_DURATION_SEC,
  SMOKE_MAX_RANGE,
  SMOKE_RADIUS,
} from '../src/game/smoke';
import type { AABBCollider, RectBounds } from '../src/types/compound';

const BOUNDS: RectBounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };

describe('Smoke Canister simulation & preview', () => {
  it('computes parabolic arc clearing low cover and stopping before tall walls', () => {
    const colliders: AABBCollider[] = [
      { id: 'low-crate', minX: -1, maxX: 1, minZ: 2.5, maxZ: 3.5, floor: 0, height: 1.1, blocksSight: true },
      { id: 'tall-wall', minX: -2, maxX: 2, minZ: 6.0, maxZ: 6.5, floor: 0, height: 3.2, blocksSight: true },
    ];

    // Aim past tall wall -> clips cleanly in front of wall
    const wallPreview = computeSmokePreview(0, 0, 0, 0, 0, 12, colliders, BOUNDS);
    expect(wallPreview.targetZ).toBeLessThan(6.0);
    expect(wallPreview.targetZ).toBeGreaterThan(5.0);
    expect(wallPreview.smokeRadius).toBe(SMOKE_RADIUS);
    expect(wallPreview.arcPoints.length).toBe(21);

    // Aim open direction beyond max range -> clamped to SMOKE_MAX_RANGE
    const openPreview = computeSmokePreview(0, 0, 0, 0, 15, 0, [], BOUNDS);
    expect(openPreview.targetX).toBeCloseTo(SMOKE_MAX_RANGE, 2);
  });

  it('tracks charges, cooldown, flight -> bloom -> full occlusion -> fade lifecycle, and reset', () => {
    const sys = createSmokeSystem(2);
    expect(sys.charges).toBe(2);
    expect(sys.canThrow()).toBe(true);

    const threw1 = sys.throwSmoke(0, 0, 0, 0, 4, 0, [], BOUNDS);
    expect(threw1).toBe(true);
    expect(sys.charges).toBe(1);
    expect(sys.canThrow()).toBe(false);

    // Step until canister lands and deploys
    let deployCount = 0;
    for (let i = 0; i < 20; i++) {
      deployCount += sys.update(0.05).length;
    }
    expect(deployCount).toBe(1);
    expect(sys.clouds.length).toBe(1);
    expect(sys.projectiles.length).toBe(0);

    // Advance past bloom so density reaches 1 and occluder is active
    sys.update(SMOKE_BLOOM_SEC + 0.2);
    const occ = sys.getOccluders();
    expect(occ.length).toBe(1);
    expect(occ[0].radius).toBeCloseTo(SMOKE_RADIUS, 1);
    expect(sys.clouds[0].density).toBeCloseTo(1, 2);

    // Second throw allowed after cooldown expires
    sys.update(SMOKE_COOLDOWN_SEC);
    expect(sys.canThrow()).toBe(true);
    expect(sys.throwSmoke(0, 0, 0, 0, -4, 0, [], BOUNDS)).toBe(true);
    expect(sys.charges).toBe(0);
    sys.update(SMOKE_COOLDOWN_SEC + 0.1);
    expect(sys.canThrow()).toBe(false);
    expect(sys.throwSmoke(0, 0, 0, 0, 0, 4, [], BOUNDS)).toBe(false);

    // Advance past full duration -> first cloud expires and fades out
    sys.update(SMOKE_DURATION_SEC + 1.0);
    expect(sys.clouds.length).toBe(0);
    expect(sys.getOccluders().length).toBe(0);

    // Reset restores charges and clears state
    sys.reset();
    expect(sys.charges).toBe(2);
    expect(sys.canThrow()).toBe(true);
  });
});
