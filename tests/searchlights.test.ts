import { describe, expect, it } from 'vitest';
import { createSearchlightManager } from '../src/game/searchlights';
import type { AABBCollider, CompoundData } from '../src/types/compound';

function makeCompound(): CompoundData {
  return {
    id: 'sl-test',
    name: 'Searchlight Test',
    bounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 },
    spawn: { x: 0, z: 0, floor: 0, yaw: 0 },
    buildings: [],
    walls: [],
    slabs: [],
    ramps: [],
    props: [],
    lights: [],
    guards: [],
    cameras: [],
    hidingSpots: [],
    terminalLinks: [],
    objective: null,
    extraction: null,
    searchlights: [
      {
        id: 'sl-1',
        x: 0,
        y: 6,
        z: 0,
        floor: 0,
        yaw: 0, // +Z
        sweepDeg: 0,
        sweepSpeedDeg: 0,
        range: 14,
        fovDeg: 32,
        terminalId: 'term-1',
        breakerId: 'brk-1',
      },
    ],
  };
}

describe('Active sweeping searchlights', () => {
  it('ramps detection inside unobstructed beam, blocks behind tall cover, and shuts off via terminal/breaker', () => {
    const compound = makeCompound();
    const colliders: AABBCollider[] = [];
    const mgr = createSearchlightManager(compound, colliders);

    // Player stands directly in beam at (0, 6)
    const r1 = mgr.update(0.6, { x: 0, z: 6, floor: 0, alive: true, crouched: false });
    expect(r1.highestDetection).toBeGreaterThan(0);

    // Linger long enough -> triggers alert dispatch
    const r2 = mgr.update(1.5, { x: 0, z: 6, floor: 0, alive: true, crouched: false });
    expect(r2.dispatchEvents.some((e) => e.alert)).toBe(true);

    // Tall wall blocks beam cleanly
    mgr.reset();
    colliders.push({
      id: 'wall',
      minX: -2,
      maxX: 2,
      minZ: 2.8,
      maxZ: 3.2,
      floor: 0,
      height: 3.5,
      blocksSight: true,
    });
    const blocked = mgr.update(1.5, { x: 0, z: 6, floor: 0, alive: true, crouched: false });
    expect(blocked.highestDetection).toBe(0);
    expect(blocked.dispatchEvents).toHaveLength(0);

    // Terminal shutdown turns searchlight off cleanly
    expect(mgr.disableByTerminal('term-1')).toEqual(['sl-1']);
    expect(mgr.lights[0].active).toBe(false);

    mgr.reset();
    expect(mgr.lights[0].active).toBe(true);
    expect(mgr.disableByBreaker('brk-1')).toEqual(['sl-1']);
    expect(mgr.lights[0].active).toBe(false);
  });
});
