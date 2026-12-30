import { describe, expect, it } from 'vitest';
import { createBreachManager } from '../src/game/breaches';
import type { AABBCollider, CompoundData } from '../src/types/compound';

function makeBreachCompound(): CompoundData {
  return {
    id: 'breach-test',
    name: 'Breach Test',
    bounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 },
    spawn: { x: 0, z: 10, floor: 0, yaw: 0 },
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
    acousticMaskZones: [
      { id: 'zone-range', kind: 'firingRange', x: 10, z: 0, radius: 8, floor: 0 },
    ],
    breaches: [
      {
        id: 'b-wire',
        kind: 'wireCut',
        wallId: 'w-wire',
        x: -10,
        z: 0,
        floor: 0,
        requiresTool: 'wireCutters',
      },
      {
        id: 'b-propane-masked',
        kind: 'propane',
        wallId: 'w-propane',
        x: 10,
        z: 0,
        floor: 0,
        requiresTool: 'lighter',
        fuseSec: 2.5,
        noiseMaskZoneId: 'zone-range',
      },
    ],
  };
}

describe('Fence breach manager (Wire Cutters & Firing Range propane tank)', () => {
  it('opens wireCut breach immediately when player has wireCutters and disables wall collider', () => {
    const compound = makeBreachCompound();
    const colliders: AABBCollider[] = [
      { id: 'w-wire', minX: -12, maxX: -8, minZ: -0.2, maxZ: 0.2, floor: 0, height: 2.6, active: true },
      { id: 'w-propane', minX: 8, maxX: 12, minZ: -0.2, maxZ: 0.2, floor: 0, height: 2.6, active: true },
    ];
    const bm = createBreachManager(compound, colliders);

    const noTool = bm.findInteractableBreach(-10, 1.0, 0, { hasWireCutters: false, hasLighter: false });
    expect(noTool?.actionable).toBe(false);
    expect(noTool?.label).toContain('WIRE CUTTERS');

    const withTool = bm.findInteractableBreach(-10, 1.0, 0, { hasWireCutters: true, hasLighter: false });
    expect(withTool?.actionable).toBe(true);
    expect(withTool?.label).toBe('CUT FENCE');

    expect(bm.triggerWireCut('b-wire')).toBe(true);
    expect(bm.isOpen('b-wire')).toBe(true);
    expect(colliders[0].active).toBe(false);
    expect(bm.triggerWireCut('b-wire')).toBe(false);

    bm.reset();
    expect(bm.isOpen('b-wire')).toBe(false);
    expect(colliders[0].active).toBe(true);
  });

  it('requires lighter for [E] ignite, runs 2.5s fuse, masks blast inside Firing Range, and allows bullet trigger without lighter', () => {
    const compound = makeBreachCompound();
    const colliders: AABBCollider[] = [
      { id: 'w-wire', minX: -12, maxX: -8, minZ: -0.2, maxZ: 0.2, floor: 0, height: 2.6, active: true },
      { id: 'w-propane', minX: 8, maxX: 12, minZ: -0.2, maxZ: 0.2, floor: 0, height: 2.6, active: true },
    ];
    const bm = createBreachManager(compound, colliders);

    const noLighter = bm.findInteractableBreach(10, 1.0, 0, { hasWireCutters: false, hasLighter: false });
    expect(noLighter?.actionable).toBe(false);
    expect(noLighter?.label).toContain('LIGHTER');

    // Shooting propane tank triggers 2.5s fuse EVEN WITHOUT lighter
    const hit = bm.hitByBullet(10.2, 0.1, 0);
    expect(hit).toBe('b-propane-masked');
    expect(bm.getState('b-propane-masked')).toBe('fusing');

    // Not yet detonated at 2.0s
    expect(bm.update(2.0)).toHaveLength(0);
    expect(colliders[1].active).toBe(true);

    // Detonates at 2.5s, opens collider, and reports maskedByRange: true
    const events = bm.update(0.6);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      breachId: 'b-propane-masked',
      wallId: 'w-propane',
      maskedByRange: true,
    });
    expect(colliders[1].active).toBe(false);

    // Reset + test [E] ignite path with lighter
    bm.reset();
    expect(colliders[1].active).toBe(true);
    expect(bm.startPropaneFuse('b-propane-masked')).toBe(true);
    const snap = bm.getSnapshot();
    const ev2 = bm.update(2.6);
    expect(ev2).toHaveLength(1);
    bm.restoreSnapshot(snap);
    expect(bm.getState('b-propane-masked')).toBe('fusing');
    expect(colliders[1].active).toBe(true);
  });
});
