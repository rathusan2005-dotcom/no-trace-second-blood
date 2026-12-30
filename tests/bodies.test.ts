import { describe, expect, it } from 'vitest';
import {
  BODY_FALL_DURATION,
  createBodyManager,
  HIDING_SPOT_CAPACITY,
} from '../src/game/bodies';
import type { AABBCollider, HidingSpotDef } from '../src/types/compound';

const spots: HidingSpotDef[] = [
  { id: 'spot-1', propId: 'dumpster-1', x: 5, z: 0, floor: 0 },
  { id: 'spot-2f', propId: 'locker-2f', x: 5, z: 0, floor: 1 },
];

describe('Body dragging, Hiding Spots & Evidence visibility', () => {
  it('smoothly animates guard collapse and triggers floor impact exactly once', () => {
    const bm = createBodyManager(spots);
    const body = bm.spawnBody({
      id: 'g-fall',
      name: 'Fall Guard',
      x: 0,
      y: 0,
      z: 0,
      floor: 0,
      yaw: 0,
    });
    expect(body.fallProgress).toBe(0);
    expect(body.fallImpactTriggered).toBe(false);

    // Halfway through collapse -> not yet impacted
    const midImpact = bm.updateFalls(BODY_FALL_DURATION * 0.5);
    expect(midImpact).toHaveLength(0);
    expect(body.fallProgress).toBeGreaterThan(0.4);
    expect(body.fallProgress).toBeLessThan(0.8);

    // Crosses impact threshold -> triggers once
    const hitImpact = bm.updateFalls(BODY_FALL_DURATION * 0.4);
    expect(hitImpact).toHaveLength(1);
    expect(hitImpact[0].guardId).toBe('g-fall');
    expect(body.fallImpactTriggered).toBe(true);

    // Finishes settling to 1.0 without firing impact a second time
    const settled = bm.updateFalls(BODY_FALL_DURATION * 0.5);
    expect(settled).toHaveLength(0);
    expect(body.fallProgress).toBe(1);
  });

  it('spawns draggable body, resolves wall collision during drag, and hides up to capacity 2', () => {
    const bm = createBodyManager(spots);

    bm.spawnBody({ id: 'g1', name: 'Guard 1', x: 1, y: 0, z: 0, floor: 0, yaw: 0 });
    bm.spawnBody({ id: 'g2', name: 'Guard 2', x: 1.5, y: 0, z: 0, floor: 0, yaw: 0 });
    bm.spawnBody({ id: 'g3', name: 'Guard 3', x: 2.0, y: 0, z: 0, floor: 0, yaw: 0 });

    expect(bm.getVisibleEvidence().length).toBe(3);

    const candidate = bm.findDraggableBody(1.2, 0, 0);
    expect(candidate?.guardId).toBe('g1');

    expect(bm.startDrag('g1')).toBe(true);
    expect(bm.draggedBodyId).toBe('g1');

    // Drag next to a wall collider: body stays pushed out of the wall
    const wall: AABBCollider[] = [
      { id: 'w', minX: -2, maxX: 0, minZ: -5, maxZ: 5, floor: 0, height: 3 },
    ];
    for (let i = 0; i < 20; i++) {
      bm.updateDrag(0.5, 0, 0, 0, Math.PI / 2, wall, undefined, 0.05);
    }
    const dragged = bm.bodies.find((b) => b.guardId === 'g1')!;
    expect(dragged.x).toBeGreaterThanOrEqual(0.35);

    // Move near Hiding Spot and stash body
    const nearSpot = bm.findAvailableHidingSpot(4.5, 0, 0);
    expect(nearSpot?.id).toBe('spot-1');
    expect(bm.hideDraggedBody('spot-1')).toBe(true);
    expect(bm.draggedBodyId).toBeNull();
    expect(dragged.hidden).toBe(true);
    expect(bm.getSpotCount('spot-1')).toBe(1);
    expect(bm.getVisibleEvidence().length).toBe(2);

    // Hide a second body -> spot reaches capacity (2)
    expect(bm.startDrag('g2')).toBe(true);
    expect(bm.hideDraggedBody('spot-1')).toBe(true);
    expect(bm.getSpotCount('spot-1')).toBe(HIDING_SPOT_CAPACITY);
    expect(bm.findAvailableHidingSpot(4.5, 0, 0)).toBeNull();

    // Third body cannot be stashed in full spot
    expect(bm.startDrag('g3')).toBe(true);
    expect(bm.hideDraggedBody('spot-1')).toBe(false);
    expect(bm.dropDrag()).toBe(true);
    expect(bm.draggedBodyId).toBeNull();
  });

  it('emits blood drag trail segments only for .45 kills every >= 0.28m dragged', () => {
    const bm = createBodyManager(spots);
    bm.spawnBody(
      { id: 'g45', name: 'Heavy Shot', x: 0, y: 0, z: 0, floor: 0, yaw: 0 },
      '45',
    );
    expect(bm.startDrag('g45')).toBe(true);

    let totalSegments = 0;
    for (let i = 1; i <= 10; i++) {
      const segs = bm.updateDrag(i * 0.4, 0, 0, 0, Math.PI / 2, [], undefined, 0.2);
      totalSegments += segs.length;
    }
    expect(totalSegments).toBeGreaterThanOrEqual(4);
    // Trails never appear in getVisibleEvidence() (only the unhidden body itself does)
    const ev = bm.getVisibleEvidence();
    expect(ev.length).toBe(1);
    expect(ev[0].kind).toBe('body');
  });

  it('emits zero trail segments for takedown, 9mm, and sniper kills', () => {
    for (const method of ['takedown', '9mm', 'sniper'] as const) {
      const bm = createBodyManager(spots);
      bm.spawnBody(
        { id: `g-${method}`, name: method, x: 0, y: 0, z: 0, floor: 0, yaw: 0 },
        method,
      );
      expect(bm.startDrag(`g-${method}`)).toBe(true);
      let totalSegments = 0;
      for (let i = 1; i <= 10; i++) {
        const segs = bm.updateDrag(i * 0.5, 0, 0, 0, Math.PI / 2, [], undefined, 0.2);
        totalSegments += segs.length;
      }
      expect(totalSegments).toBe(0);
    }
  });
});
