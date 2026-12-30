import { describe, expect, it } from 'vitest';
import {
  DOOR_PEEK_RADIUS,
  getCutawayTargets,
  isBlackoutEngaged,
  isUnderOverheadSpan,
} from '../src/game/cutaway';
import type { BuildingCutawayDef, SlabDef } from '../src/types/compound';

const warehouse: BuildingCutawayDef = {
  id: 'warehouse',
  name: 'Warehouse 04',
  footprint: { minX: 1, maxX: 19, minZ: -16, maxZ: 4 },
  upperFloorY: 3.5,
  roofY: 7.0,
};

describe('getCutawayTargets', () => {
  it('keeps roof and upper floor fully opaque when player is outside the building', () => {
    const targets = getCutawayTargets(-5, 6, 0, warehouse);
    expect(targets).toEqual({ roofOpacity: 1, upperFloorOpacity: 1 });
  });

  it('fades both roof and upper floor when player is inside on ground floor (0)', () => {
    const targets = getCutawayTargets(8.5, 3.2, 0, warehouse);
    expect(targets).toEqual({ roofOpacity: 0, upperFloorOpacity: 0 });
  });

  it('fades only the roof and keeps upper floor solid when player is on upper floor (1)', () => {
    const targets = getCutawayTargets(15, -10, 1, warehouse);
    expect(targets).toEqual({ roofOpacity: 0, upperFloorOpacity: 1 });
  });

  it('restores roof immediately when stepping outside the south doorway', () => {
    const outsideDoor = getCutawayTargets(8.5, 4.6, 0, warehouse);
    expect(outsideDoor).toEqual({ roofOpacity: 1, upperFloorOpacity: 1 });
  });

  it('peeks inside ground floor early when approaching a doorway with live context', () => {
    const warehouseWithDoors: BuildingCutawayDef = {
      ...warehouse,
      doorways: [{ x: 8.5, z: 4.0 }],
    };
    // Within DOOR_PEEK_RADIUS (6.0m) of south bay doorway -> roof fades open early
    const nearDoor = getCutawayTargets(8.5, 4.0 + DOOR_PEEK_RADIUS - 0.5, 0, warehouseWithDoors, {
      playerY: 0,
    });
    expect(nearDoor).toEqual({ roofOpacity: 0, upperFloorOpacity: 0 });

    // Further away (> DOOR_PEEK_RADIUS) -> roof stays opaque
    const farAway = getCutawayTargets(8.5, 4.0 + DOOR_PEEK_RADIUS + 0.8, 0, warehouseWithDoors, {
      playerY: 0,
    });
    expect(farAway).toEqual({ roofOpacity: 1, upperFloorOpacity: 1 });
  });

  it('fades building early when player is occluded behind north/west camera sightline', () => {
    // Player standing just north-west of warehouse (minX=1, minZ=-16) is hidden behind its walls/roof
    const behindNorth = getCutawayTargets(8, -17.5, 0, warehouse, { playerY: 0 });
    expect(behindNorth).toEqual({ roofOpacity: 0, upperFloorOpacity: 0 });

    const behindWest = getCutawayTargets(-0.8, -6, 0, warehouse, { playerY: 0 });
    expect(behindWest).toEqual({ roofOpacity: 0, upperFloorOpacity: 0 });

    // Player standing south-east of warehouse is in front of it -> roof stays opaque
    const inFrontSE = getCutawayTargets(12, 6.5, 0, warehouse, { playerY: 0 });
    expect(inFrontSE).toEqual({ roofOpacity: 1, upperFloorOpacity: 1 });
  });

  it('reveals 2F early when approaching the foot of or climbing the interior ramp', () => {
    const ramp = {
      id: 'wh-interior-ramp',
      minX: 1.35,
      maxX: 4.25,
      minZ: -13.5,
      maxZ: -5.5,
      startY: 0,
      endY: 3.5,
      axis: 'z' as const,
      direction: -1 as const,
      buildingId: 'warehouse',
    };
    // Approaching foot of ramp from ground floor -> reveals 2F early
    const atFoot = getCutawayTargets(2.8, -4.5, 0, warehouse, {
      playerY: 0,
      ramps: [ramp],
    });
    expect(atFoot).toEqual({ roofOpacity: 0, upperFloorOpacity: 1 });

    // Climbing ramp -> keeps 2F visible
    const climbing = getCutawayTargets(2.8, -8.0, 0, warehouse, {
      playerY: 1.1,
      ramps: [ramp],
    });
    expect(climbing).toEqual({ roofOpacity: 0, upperFloorOpacity: 1 });
  });

  it('keeps 2F hidden when standing beside a ramp or underneath a 2F slab on Floor 0', () => {
    const hub: BuildingCutawayDef = {
      id: 'security-hub',
      name: 'Security Hub',
      footprint: { minX: -13, maxX: 4, minZ: -30, maxZ: -13 },
      upperFloorY: 3.5,
      roofY: 7.0,
    };
    const hubRamp = {
      id: 'hub-ramp',
      minX: -2,
      maxX: 1,
      minZ: -25,
      maxZ: -18.5,
      startY: 0,
      endY: 3.5,
      axis: 'z' as const,
      direction: -1 as const,
      buildingId: 'security-hub',
    };
    const hubSouthSlab: SlabDef = {
      id: 'hub-u-south',
      x: 0,
      z: -15.75,
      width: 8,
      depth: 5.5,
      thickness: 0.25,
      y: 3.5,
      color: '#46525c',
      buildingId: 'security-hub',
      cutawayLayer: 'upperFloor',
      walkableFloor: 1,
    };

    // Standing beside the stairwell under hub-u-west / hub-u-south -> 2F must stay hidden
    expect(
      getCutawayTargets(-2.8, -19.5, 0, hub, {
        playerY: 0,
        ramps: [hubRamp],
        slabs: [hubSouthSlab],
      }),
    ).toEqual({ roofOpacity: 0, upperFloorOpacity: 0 });

    // Standing right under hub-u-south at the ramp entry mouth -> 2F stays hidden until climbing
    expect(
      getCutawayTargets(-0.5, -17.8, 0, hub, {
        playerY: 0,
        ramps: [hubRamp],
        slabs: [hubSouthSlab],
      }),
    ).toEqual({ roofOpacity: 0, upperFloorOpacity: 0 });

    // Stepping up onto the ramp inside the open shaft -> 2F reveals cleanly
    expect(
      getCutawayTargets(-0.5, -20.0, 0, hub, {
        playerY: 0.8,
        ramps: [hubRamp],
        slabs: [hubSouthSlab],
      }),
    ).toEqual({ roofOpacity: 0, upperFloorOpacity: 1 });
  });
});

describe('isUnderOverheadSpan', () => {
  const bridgeSlab: SlabDef = {
    id: 'plank-bridge-1',
    x: 0,
    z: 0,
    width: 6,
    depth: 2,
    thickness: 0.2,
    y: 3.5,
    color: '#5a4633',
    cutawayLayer: 'always',
    walkableFloor: 1,
  };

  it('detects floor 0 player underneath an always-layer span with 0.55m padding', () => {
    expect(isUnderOverheadSpan(0, 0, 0, bridgeSlab)).toBe(true);
    expect(isUnderOverheadSpan(3.5, 1.5, 0, bridgeSlab)).toBe(true);
    expect(isUnderOverheadSpan(3.6, 0, 0, bridgeSlab)).toBe(false);
    expect(isUnderOverheadSpan(0, 1.6, 0, bridgeSlab)).toBe(false);
  });

  it('returns false on floor 1, for non-always slabs, or low slabs below 2.5m', () => {
    expect(isUnderOverheadSpan(0, 0, 1, bridgeSlab)).toBe(false);
    expect(
      isUnderOverheadSpan(0, 0, 0, { ...bridgeSlab, cutawayLayer: 'upperFloor' }),
    ).toBe(false);
    expect(isUnderOverheadSpan(0, 0, 0, { ...bridgeSlab, y: 2.0 })).toBe(false);
  });
});

describe('isBlackoutEngaged', () => {
  const chapel: BuildingCutawayDef = {
    id: 'chapel',
    name: 'Abandoned Chapel',
    footprint: { minX: -6, maxX: 6, minZ: -8, maxZ: 2 },
    upperFloorY: 3.5,
    roofY: 6.5,
    darkInterior: true,
    doorways: [{ x: 0, z: 2 }],
  };

  it('engages inside a darkInterior building or within DOOR_PEEK_RADIUS of a doorway', () => {
    expect(isBlackoutEngaged(0, -3, 0, chapel)).toBe(true);
    expect(isBlackoutEngaged(0, 2 + DOOR_PEEK_RADIUS - 0.1, 0, chapel)).toBe(true);
    expect(isBlackoutEngaged(0, 2 + DOOR_PEEK_RADIUS + 0.2, 0, chapel)).toBe(false);
  });

  it('does not engage when darkInterior is false or unset', () => {
    expect(isBlackoutEngaged(0, -3, 0, { ...chapel, darkInterior: false })).toBe(false);
    expect(isBlackoutEngaged(0, -3, 0, warehouse)).toBe(false);
  });
});
