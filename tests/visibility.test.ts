import { describe, expect, it } from 'vitest';
import {
  castSightRay,
  computeVisionConeSamples,
  hasLineOfSight,
  isPointInVisionCone,
  raycastAABB2D,
} from '../src/game/visibility';
import type { AABBCollider } from '../src/types/compound';

describe('visibility & height-aware raycasting', () => {
  const fullWall: AABBCollider = {
    id: 'wall',
    minX: -2,
    maxX: 2,
    minZ: 4,
    maxZ: 5,
    floor: 0,
    height: 3.5,
    blocksSight: true,
  };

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

  const railing: AABBCollider = {
    id: 'rail',
    minX: -2,
    maxX: 2,
    minZ: 3,
    maxZ: 3.25,
    floor: 1,
    height: 1.1,
    blocksSight: false,
  };

  it('intersects an AABB cleanly along a 2D ray', () => {
    const t = raycastAABB2D(0, 0, 0, 1, 10, fullWall);
    expect(t).toBeCloseTo(4, 4);

    const miss = raycastAABB2D(5, 0, 0, 1, 10, fullWall);
    expect(miss).toBeNull();
  });

  it('blocks sight behind full cover regardless of posture', () => {
    expect(hasLineOfSight(0, 0, 0, 8, [fullWall], 0, false)).toBe(false);
    expect(hasLineOfSight(0, 0, 0, 8, [fullWall], 0, true)).toBe(false);
  });

  it('hides crouched player behind low cover while exposing standing player', () => {
    // Standing: can see over 1.35m crate
    expect(hasLineOfSight(0, 0, 0, 6, [lowCrate], 0, false)).toBe(true);
    // Crouched: hidden behind 1.35m crate
    expect(hasLineOfSight(0, 0, 0, 6, [lowCrate], 0, true)).toBe(false);
  });

  it('never blocks sight with railings or colliders on another floor', () => {
    expect(hasLineOfSight(0, 0, 0, 6, [railing], 1, true)).toBe(true);
    expect(hasLineOfSight(0, 0, 0, 8, [fullWall], 1, false)).toBe(true);
  });

  it('checks vision cone geometry using forward=(sin(yaw), cos(yaw))', () => {
    const fov = (72 * Math.PI) / 180;
    // Facing +Z (yaw = 0)
    expect(isPointInVisionCone(0, 0, 0, fov, 10, 0, 6)).toBe(true);
    expect(isPointInVisionCone(0, 0, 0, fov, 10, 0, -6)).toBe(false);
    expect(isPointInVisionCone(0, 0, 0, fov, 10, 0, 11)).toBe(false);
    // Facing +X (yaw = Math.PI / 2)
    expect(isPointInVisionCone(0, 0, Math.PI / 2, fov, 10, 6, 0)).toBe(true);
    expect(isPointInVisionCone(0, 0, Math.PI / 2, fov, 10, 0, 6)).toBe(false);
  });

  it('clips vision cone polygon rays cleanly against full walls', () => {
    const fov = (72 * Math.PI) / 180;
    const samples = computeVisionConeSamples(0, 0, 0, fov, 10, 20, [fullWall], 0, 'full');
    expect(samples.length).toBe(21);
    // Center ray hits fullWall at z = 4
    const center = samples[10];
    expect(center.dist).toBeCloseTo(4, 3);
    expect(center.frac).toBeCloseTo(0.4, 3);
    // Outer rays miss the narrow wall and reach full range 10
    expect(samples[0].dist).toBeCloseTo(10, 3);
    expect(samples[20].dist).toBeCloseTo(10, 3);
  });

  it('returns the closest hit when multiple colliders lie along a ray', () => {
    const nearWall: AABBCollider = { ...fullWall, id: 'near', minZ: 2, maxZ: 2.5 };
    const hit = castSightRay(0, 0, 0, 1, 10, [fullWall, nearWall], 0, 'full');
    expect(hit.hit).toBe(true);
    expect(hit.colliderId).toBe('near');
    expect(hit.dist).toBeCloseTo(2, 4);
  });
});
