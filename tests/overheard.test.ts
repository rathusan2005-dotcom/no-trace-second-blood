import { describe, expect, it } from 'vitest';
import { createOverheardManager } from '../src/game/overheard';
import type { OverheardDialogueDef } from '../src/types/compound';

const defs: OverheardDialogueDef[] = [
  {
    id: 'ov-test',
    x: 10,
    z: 10,
    floor: 0,
    triggerRadius: 6,
    requiresGuardIds: ['g1'],
    lines: [
      {
        speaker: 'GUARD A',
        guardId: 'g1',
        voice: 'guard_nervous',
        text: 'Keep watch.',
      },
    ],
  },
];

describe('overheard dialogue manager', () => {
  it('triggers once on matching floor within radius when required guard is alive and not alerted', () => {
    const mgr = createOverheardManager(defs);
    const guards = [{ id: 'g1', alive: true, state: 'Patrol' as const }];

    // Too far
    expect(mgr.update(0, 0, 0, guards)).toBeNull();
    // Wrong floor
    expect(mgr.update(10, 10, 1, guards)).toBeNull();
    // In range, right floor
    const hit = mgr.update(12, 12, 0, guards);
    expect(hit?.defId).toBe('ov-test');
    expect(hit?.lines[0]?.anchor).toEqual({ kind: 'guard', guardId: 'g1' });
    // Fires only once per run
    expect(mgr.update(10, 10, 0, guards)).toBeNull();
    expect(mgr.hasTriggered('ov-test')).toBe(true);

    mgr.reset();
    expect(mgr.hasTriggered('ov-test')).toBe(false);
  });

  it('skips trigger when required guard is neutralized or Alert, and aborts active overheard', () => {
    const mgr = createOverheardManager(defs);
    expect(
      mgr.update(10, 10, 0, [{ id: 'g1', alive: false, state: 'Patrol' }]),
    ).toBeNull();
    expect(
      mgr.update(10, 10, 0, [{ id: 'g1', alive: true, state: 'Alert' }]),
    ).toBeNull();

    expect(
      mgr.shouldAbortActiveOverheard('ov-test', [
        { id: 'g1', alive: true, state: 'Patrol' },
      ]),
    ).toBe(false);
    expect(
      mgr.shouldAbortActiveOverheard('ov-test', [
        { id: 'g1', alive: true, state: 'Alert' },
      ]),
    ).toBe(true);
    expect(
      mgr.shouldAbortActiveOverheard('ov-test', [
        { id: 'g1', alive: false, state: 'Patrol' },
      ]),
    ).toBe(true);
  });
});
