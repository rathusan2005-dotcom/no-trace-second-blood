import { describe, expect, it } from 'vitest';
import { shouldIgnoreGameplayKey } from '../src/game/input';

describe('shouldIgnoreGameplayKey', () => {
  it('ignores key events when meta, ctrl, or alt modifiers are held', () => {
    expect(shouldIgnoreGameplayKey({ metaKey: true, ctrlKey: false, altKey: false })).toBe(true);
    expect(shouldIgnoreGameplayKey({ metaKey: false, ctrlKey: true, altKey: false })).toBe(true);
    expect(shouldIgnoreGameplayKey({ metaKey: false, ctrlKey: false, altKey: true })).toBe(true);
  });

  it('allows unmodified gameplay keys', () => {
    expect(shouldIgnoreGameplayKey({ metaKey: false, ctrlKey: false, altKey: false })).toBe(false);
  });
});
