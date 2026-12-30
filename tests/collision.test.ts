import { describe, expect, it } from 'vitest';
import {
  extractCompoundColliders,
  resolveCircleAABBs,
  sampleElevation,
} from '../src/game/collision';
import type {
  AABBCollider,
  CompoundData,
  RampDef,
  RectBounds,
  SlabDef,
} from '../src/types/compound';

const bounds: RectBounds = { minX: -25, maxX: 25, minZ: -19, maxZ: 23 };

describe('resolveCircleAABBs', () => {
  it('slides smoothly along unobstructed axis when pushing diagonally into a wall', () => {
    const wall: AABBCollider = {
      id: 'w1',
      minX: -5,
      maxX: 5,
      minZ: 0,
      maxZ: 1,
      floor: 0,
    };
    // Circle radius 0.4 moving diagonally into south face (z = 1) at x = 2.0, z = 1.2
    const resolved = resolveCircleAABBs(2.0, 1.2, 0.4, [wall], 0, bounds);
    expect(resolved.x).toBeCloseTo(2.0, 4);
    expect(resolved.z).toBeCloseTo(1.4, 4);
  });

  it('pushes out cleanly from an AABB corner without NaN or clipping', () => {
    const box: AABBCollider = {
      id: 'b1',
      minX: 0,
      maxX: 2,
      minZ: 0,
      maxZ: 2,
      floor: 'all',
    };
    const resolved = resolveCircleAABBs(2.2, 2.2, 0.5, [box], 0, bounds);
    expect(Number.isFinite(resolved.x)).toBe(true);
    expect(Number.isFinite(resolved.z)).toBe(true);
    const distFromCorner = Math.hypot(resolved.x - 2, resolved.z - 2);
    expect(distFromCorner).toBeGreaterThanOrEqual(0.499);
  });

  it('filters colliders by floor while always enforcing "all" floor colliders', () => {
    const groundWall: AABBCollider = {
      id: 'g-wall',
      minX: 0,
      maxX: 2,
      minZ: 0,
      maxZ: 2,
      floor: 0,
    };
    const upperWall: AABBCollider = {
      id: 'u-wall',
      minX: 4,
      maxX: 6,
      minZ: 0,
      maxZ: 2,
      floor: 1,
    };
    const fullWall: AABBCollider = {
      id: 'all-wall',
      minX: 8,
      maxX: 10,
      minZ: 0,
      maxZ: 2,
      floor: 'all',
    };
    const colliders = [groundWall, upperWall, fullWall];

    // On floor 0, upperWall should not block
    const onGround = resolveCircleAABBs(5, 1, 0.4, colliders, 0, bounds);
    expect(onGround.x).toBeCloseTo(5, 4);
    expect(onGround.z).toBeCloseTo(1, 4);

    // On floor 1, groundWall should not block
    const onUpper = resolveCircleAABBs(1, 1, 0.4, colliders, 1, bounds);
    expect(onUpper.x).toBeCloseTo(1, 4);
    expect(onUpper.z).toBeCloseTo(1, 4);

    // On floor 1, fullWall still blocks
    const vsFull = resolveCircleAABBs(9, 2.1, 0.4, colliders, 1, bounds);
    expect(vsFull.z).toBeCloseTo(2.4, 4);
  });

  it('clamps player inside compound bounds minus radius', () => {
    const resolved = resolveCircleAABBs(30, -25, 0.4, [], 0, bounds);
    expect(resolved.x).toBeCloseTo(24.6, 4);
    expect(resolved.z).toBeCloseTo(-18.6, 4);
  });
});

describe('sampleElevation', () => {
  const ramp: RampDef = {
    id: 'wh-ramp',
    minX: 1.35,
    maxX: 4.25,
    minZ: -13.5,
    maxZ: -5.5,
    startY: 0,
    endY: 3.5,
    axis: 'z',
    direction: -1,
    buildingId: 'warehouse',
  };

  const upperSlabs: SlabDef[] = [
    {
      id: 'mezzanine',
      x: 10,
      z: -14.75,
      width: 18,
      depth: 2.5,
      thickness: 0.25,
      y: 3.5,
      color: '#26313a',
      buildingId: 'warehouse',
      cutawayLayer: 'upperFloor',
      walkableFloor: 1,
    },
    {
      id: 'east-wing',
      x: 15,
      z: -4.75,
      width: 8,
      depth: 17.5,
      thickness: 0.25,
      y: 3.5,
      color: '#242f38',
      buildingId: 'warehouse',
      cutawayLayer: 'upperFloor',
      walkableFloor: 1,
    },
  ];

  it('interpolates smoothly along the interior ramp from y=0 to y=3.5', () => {
    const bottom = sampleElevation(2.8, -5.5, 0, 0, [ramp], upperSlabs);
    expect(bottom.onRamp).toBe(true);
    expect(bottom.y).toBeCloseTo(0, 4);
    expect(bottom.floor).toBe(0);

    const mid = sampleElevation(2.8, -9.5, 1.0, 0, [ramp], upperSlabs);
    expect(mid.onRamp).toBe(true);
    expect(mid.y).toBeCloseTo(1.75, 4);

    const top = sampleElevation(2.8, -13.5, 3.0, 1, [ramp], upperSlabs);
    expect(top.onRamp).toBe(true);
    expect(top.y).toBeCloseTo(3.5, 4);
    expect(top.floor).toBe(1);
  });

  it('applies hysteresis around ramp midpoint to avoid cutaway flicker', () => {
    // Coming UP from floor 0 at 50% ramp -> stays floor 0 until past 60%
    const goingUpMid = sampleElevation(2.8, -9.5, 1.5, 0, [ramp], upperSlabs);
    expect(goingUpMid.floor).toBe(0);

    // Past 65% ramp -> switches to floor 1
    const goingUpHigh = sampleElevation(2.8, -11.0, 2.2, 0, [ramp], upperSlabs);
    expect(goingUpHigh.floor).toBe(1);

    // Coming DOWN from floor 1 at 50% ramp -> stays floor 1 until below 40%
    const goingDownMid = sampleElevation(2.8, -9.5, 2.0, 1, [ramp], upperSlabs);
    expect(goingDownMid.floor).toBe(1);

    // Below 35% ramp -> switches back to floor 0
    const goingDownLow = sampleElevation(2.8, -8.0, 1.2, 1, [ramp], upperSlabs);
    expect(goingDownLow.floor).toBe(0);
  });

  it('keeps floor 0 player on y=0 when walking underneath an upper floor slab', () => {
    // Security room sits directly beneath east-wing slab at (15, 0)
    const underOverlook = sampleElevation(15, 0, 0, 0, [ramp], upperSlabs);
    expect(underOverlook.y).toBe(0);
    expect(underOverlook.floor).toBe(0);
    expect(underOverlook.onRamp).toBe(false);
  });

  it('keeps floor 1 player on y=3.5 when stepping off top of ramp onto upper slab', () => {
    const onMezzanine = sampleElevation(8, -14.5, 3.5, 1, [ramp], upperSlabs);
    expect(onMezzanine.y).toBeCloseTo(3.5, 4);
    expect(onMezzanine.floor).toBe(1);
    expect(onMezzanine.onRamp).toBe(false);
  });
});

describe('extractCompoundColliders prop blocksSight handling', () => {
  const baseCompound: CompoundData = {
    id: 'test-sight',
    name: 'Sight Test',
    bounds,
    spawn: { x: 0, z: 0, floor: 0, yaw: 0 },
    buildings: [],
    walls: [],
    slabs: [],
    ramps: [],
    props: [
      {
        id: 'rail-pillar',
        kind: 'pillarRail',
        x: 0,
        z: 0,
        width: 2,
        height: 1.1,
        depth: 0.2,
        color: '#455763',
        floor: 0,
      },
      {
        id: 'rail-bridge',
        kind: 'bridgeRail',
        x: 4,
        z: 0,
        width: 2,
        height: 1.1,
        depth: 0.2,
        color: '#455763',
        floor: 1,
      },
      {
        id: 'crate-see-through',
        kind: 'crate',
        x: 8,
        z: 0,
        width: 1,
        height: 1,
        depth: 1,
        color: '#6b533b',
        floor: 0,
        blocksSight: false,
      },
      {
        id: 'rail-explicit-block',
        kind: 'bridgeRail',
        x: 12,
        z: 0,
        width: 2,
        height: 1.5,
        depth: 0.2,
        color: '#455763',
        floor: 0,
        blocksSight: true,
      },
      {
        id: 'shutter-visual',
        kind: 'bayShutter',
        x: 0,
        z: 4,
        width: 4,
        height: 0.9,
        depth: 0.3,
        color: '#455561',
        floor: 0,
        solid: false,
      },
      {
        id: 'window-visual',
        kind: 'boardedWindow',
        x: 5,
        z: 4,
        width: 1.4,
        height: 2.0,
        depth: 0.2,
        color: '#3a2b1d',
        floor: 0,
        solid: false,
      },
    ],
    lights: [],
    guards: [],
    cameras: [],
    hidingSpots: [],
    terminalLinks: [],
    objective: null,
    extraction: null,
  };

  it('defaults pillarRail and bridgeRail to blocksSight: false', () => {
    const colliders = extractCompoundColliders(baseCompound);
    expect(colliders.find((c) => c.id === 'rail-pillar')?.blocksSight).toBe(false);
    expect(colliders.find((c) => c.id === 'rail-bridge')?.blocksSight).toBe(false);
  });

  it('honors explicit blocksSight overrides on solid props', () => {
    const colliders = extractCompoundColliders(baseCompound);
    expect(colliders.find((c) => c.id === 'crate-see-through')?.blocksSight).toBe(false);
    expect(colliders.find((c) => c.id === 'rail-explicit-block')?.blocksSight).toBe(true);
  });

  it('omits colliders for non-solid bayShutter and boardedWindow props', () => {
    const colliders = extractCompoundColliders(baseCompound);
    expect(colliders.find((c) => c.id === 'shutter-visual')).toBeUndefined();
    expect(colliders.find((c) => c.id === 'window-visual')).toBeUndefined();
  });

  it('skips walls with solid: false when extracting colliders (visual-only upper crowns)', () => {
    const compound: CompoundData = {
      ...baseCompound,
      walls: [
        { id: 'solid-wall', x: 0, z: 0, width: 4, depth: 0.5, height: 3.5, floor: 0 },
        {
          id: 'crown-wall',
          x: 0,
          z: 0,
          width: 4,
          depth: 0.5,
          height: 3.0,
          y: 7.0,
          floor: 1,
          solid: false,
          cutawayLayer: 'roof',
        },
      ],
    };
    const cols = extractCompoundColliders(compound);
    expect(cols.some((c) => c.id === 'solid-wall')).toBe(true);
    expect(cols.some((c) => c.id === 'crown-wall')).toBe(false);
  });
});
