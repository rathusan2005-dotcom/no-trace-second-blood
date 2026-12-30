import { describe, expect, it } from 'vitest';
import {
  GUN_KILL_HITSTOP_45,
  GUN_KILL_HITSTOP_9MM,
  SIN_CITY_COOLDOWN_SEC,
  SIN_CITY_FADE_45,
  SIN_CITY_FADE_9MM,
  SIN_CITY_FADE_TAKEDOWN,
  SIN_CITY_HOLD_45,
  SIN_CITY_HOLD_9MM,
  SIN_CITY_HOLD_TAKEDOWN,
  TAKEDOWN_HITSTOP,
  createImpactFeelController,
} from '../src/game/impactFeel';

describe('impactFeel controller', () => {
  it('triggers 80ms hit-stop and Sin City frame on 9MM gun kill, then cleanly restores rest state', () => {
    const feel = createImpactFeelController();
    expect(GUN_KILL_HITSTOP_9MM).toBe(0.08);
    feel.triggerGunKill(false);

    const frame1 = feel.update(0.016);
    expect(frame1.hitStopActive).toBe(true);
    expect(frame1.simScale).toBeLessThan(0.1);
    expect(frame1.sinCity).toBe(1);
    expect(frame1.punch).toBe(0);

    // Still holding at 0.066s total elapsed (< 0.08s)
    expect(feel.update(0.05).sinCity).toBe(1);

    // Advance past hit-stop and Sin City hold+fade
    const totalWait =
      Math.max(GUN_KILL_HITSTOP_9MM, SIN_CITY_HOLD_9MM + SIN_CITY_FADE_9MM) + 0.05;
    const settled = feel.update(totalWait);
    expect(settled.hitStopActive).toBe(false);
    expect(settled.simScale).toBe(1);
    expect(settled.sinCity).toBe(0);
    expect(settled.punch).toBe(0);
  });

  it('triggers 100ms hit-stop on .45 kill and respects WCAG Sin City cooldown', () => {
    const feel = createImpactFeelController();
    expect(GUN_KILL_HITSTOP_45).toBe(0.1);
    feel.triggerGunKill(true);
    feel.update(0.03);
    // Second rapid gun kill while first is still inside cooldown
    feel.triggerGunKill(false);

    const afterShort = feel.update(0.05);
    // Total elapsed since heavy kill is 0.08s < GUN_KILL_HITSTOP_45 (0.10s), still frozen!
    expect(afterShort.hitStopActive).toBe(true);
    expect(afterShort.sinCity).toBe(1);

    // Wait past the fade so sinCity drops to 0, while still inside cooldown
    feel.update(SIN_CITY_HOLD_45 + SIN_CITY_FADE_45 + 0.02);
    feel.triggerGunKill(true);
    const blockedFlash = feel.update(0.001);
    expect(blockedFlash.sinCity).toBe(0);

    // Once cooldown clears, Sin City triggers again cleanly
    feel.update(SIN_CITY_COOLDOWN_SEC);
    feel.triggerGunKill(true);
    expect(feel.update(0.001).sinCity).toBe(1);
  });

  it('triggers 50ms Sin City impact frame without flicker punch on silent takedown', () => {
    const feel = createImpactFeelController();
    expect(TAKEDOWN_HITSTOP).toBe(0.05);
    expect(SIN_CITY_HOLD_TAKEDOWN).toBe(0.05);
    feel.triggerTakedown();

    const frame = feel.update(0.016);
    expect(frame.hitStopActive).toBe(true);
    expect(frame.sinCity).toBe(1);
    expect(frame.punch).toBe(0);

    const done = feel.update(TAKEDOWN_HITSTOP + SIN_CITY_FADE_TAKEDOWN + 0.05);
    expect(done.hitStopActive).toBe(false);
    expect(done.simScale).toBe(1);
    expect(done.sinCity).toBe(0);
    expect(done.punch).toBe(0);
  });

  it('resets all active timers back to neutral immediately', () => {
    const feel = createImpactFeelController();
    feel.triggerGunKill(true);
    feel.reset();

    const after = feel.update(0);
    expect(after).toEqual({
      simScale: 1,
      hitStopActive: false,
      sinCity: 0,
      punch: 0,
    });
  });
});
