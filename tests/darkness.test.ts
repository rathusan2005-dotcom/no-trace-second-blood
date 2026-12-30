import { describe, expect, it } from 'vitest';
import {
  canSeeAcrossDarkness,
  computeDarkEntityVisibility,
  computeEffectiveFocusBlend,
  DARK_FOCUS_MULTIPLIER,
  getDarkInteriorAt,
  isPointLitByCandle,
} from '../src/game/darkness';
import type { CompoundData } from '../src/types/compound';

const chapelCompound: Pick<CompoundData, 'buildings' | 'lights'> = {
  buildings: [
    {
      id: 'chapel',
      name: 'Abandoned Chapel',
      footprint: { minX: -10, maxX: 10, minZ: -8, maxZ: 8 },
      upperFloorY: 3.5,
      roofY: 5.5,
      darkInterior: true,
    },
    {
      id: 'bodega',
      name: 'Bodega',
      footprint: { minX: 20, maxX: 30, minZ: -5, maxZ: 5 },
      upperFloorY: 3.5,
      roofY: 3.5,
    },
  ],
  lights: [
    {
      id: 'candle-1',
      kind: 'candle',
      x: 5,
      y: 0.7,
      z: 0,
      color: '#ff9e42',
      intensity: 2.2,
      distance: 3.0,
      radius: 2.8,
      buildingId: 'chapel',
    },
  ],
};

describe('darkness mechanics for darkInterior buildings', () => {
  it('identifies darkInterior buildings by footprint only', () => {
    expect(getDarkInteriorAt(0, 0, chapelCompound)?.id).toBe('chapel');
    expect(getDarkInteriorAt(25, 0, chapelCompound)).toBeNull();
    expect(getDarkInteriorAt(-20, 0, chapelCompound)).toBeNull();
  });

  it('checks candle light radii accurately inside the chapel', () => {
    expect(isPointLitByCandle(5.5, 0.5, 'chapel', chapelCompound)).toBe(true);
    expect(isPointLitByCandle(-2, 0, 'chapel', chapelCompound)).toBe(false);
    expect(isPointLitByCandle(5, 0, 'bodega', chapelCompound)).toBe(false);
  });

  it('blocks mutual sight across dark interiors unless the target stands in a candle pool', () => {
    // Both inside chapel, target in pitch dark
    expect(canSeeAcrossDarkness(-4, 0, 0, 0, 0, chapelCompound)).toBe(false);
    // Inside chapel, target steps into candle-1 radius
    expect(canSeeAcrossDarkness(-4, 0, 5.2, 0, 0, chapelCompound)).toBe(true);
    // Outside dark interior (bodega / exterior) -> unaffected
    expect(canSeeAcrossDarkness(21, 0, 29, 0, 0, chapelCompound)).toBe(true);
    // Guard inside chapel looking out into lit street
    expect(canSeeAcrossDarkness(0, 0, 15, 0, 0, chapelCompound)).toBe(true);
    // Floor 1 unaffected
    expect(canSeeAcrossDarkness(-4, 0, 0, 0, 1, chapelCompound)).toBe(true);
  });

  it('hides dark unlit entities except in candle pools, point-blank proximity, or forced Alert flash', () => {
    // Far away in dark gap
    expect(computeDarkEntityVisibility(0, 0, 0, -8, 0, 0, chapelCompound)).toBe(0);
    // Inside candle radius
    expect(computeDarkEntityVisibility(5.2, 0, 0, -8, 0, 0, chapelCompound)).toBe(1);
    // Point-blank proximity reveal (1.5m <= 2.2m)
    const proxVis = computeDarkEntityVisibility(0, 0, 0, -1.5, 0, 0, chapelCompound);
    expect(proxVis).toBeGreaterThan(0.6);
    expect(proxVis).toBeLessThanOrEqual(1);
    // Alert firing flash override
    expect(computeDarkEntityVisibility(0, 0, 0, -8, 0, 0, chapelCompound, true)).toBe(1);
    // Outside chapel always visible
    expect(computeDarkEntityVisibility(25, 0, 0, -8, 0, 0, chapelCompound)).toBe(1);
  });

  it('dampens Tactical Focus blend strictly inside darkInterior buildings', () => {
    expect(computeEffectiveFocusBlend(1.0, 0, 0, chapelCompound)).toBeCloseTo(
      DARK_FOCUS_MULTIPLIER,
      4,
    );
    expect(computeEffectiveFocusBlend(1.0, 25, 0, chapelCompound)).toBeCloseTo(1.0, 4);
    expect(computeEffectiveFocusBlend(0.5, 0, 0, chapelCompound)).toBeCloseTo(
      0.5 * DARK_FOCUS_MULTIPLIER,
      4,
    );
  });
});
