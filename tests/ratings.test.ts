import { describe, expect, it } from 'vitest';
import {
  createRunStatsTracker,
  evaluateRun,
  formatCompactTimer,
  formatRunTime,
} from '../src/game/ratings';

describe('ratings', () => {
  it('awards NO_TRACE when zero alerts and zero evidence left behind (even with hidden bodies and terminal shutdown)', () => {
    const tracker = createRunStatsTracker();
    tracker.tick(74.36);
    tracker.recordShotFired();
    tracker.recordGuardNeutralized();
    tracker.recordBodyHidden();
    tracker.recordTerminalDisabled(3);

    const summary = tracker.summarize(0);
    expect(summary.rating).toBe('NO_TRACE');
    expect(summary.audioTone).toBe('no_trace');
    expect(summary.title).toBe('NO TRACE');
    expect(summary.formattedTime).toBe('01:14.3');
    expect(summary.guardsNeutralized).toBe(1);
    expect(summary.bodiesHidden).toBe(1);
    expect(summary.unhiddenBodies).toBe(0);
    expect(summary.camerasDisabledViaTerminal).toBe(3);
  });

  it('downgrades to UNSEEN when never alerted but an unhidden body or broken camera is left behind', () => {
    const unhiddenBody = evaluateRun({
      elapsedSeconds: 50,
      guardsNeutralized: 2,
      bodiesHidden: 1,
      unhiddenBodies: 1,
      camerasDestroyed: 0,
      camerasDisabledViaTerminal: 0,
      alertsTriggered: 0,
      globalAlarmsTriggered: 0,
      evidenceDiscovered: 0,
      shotsFired: 1,
    });
    expect(unhiddenBody.rating).toBe('UNSEEN');
    expect(unhiddenBody.audioTone).toBe('unseen');
    expect(unhiddenBody.note).toContain('1 unhidden body');

    const brokenCam = evaluateRun({
      elapsedSeconds: 62.5,
      guardsNeutralized: 1,
      bodiesHidden: 1,
      unhiddenBodies: 0,
      camerasDestroyed: 2,
      camerasDisabledViaTerminal: 0,
      alertsTriggered: 0,
      globalAlarmsTriggered: 0,
      evidenceDiscovered: 0,
      shotsFired: 2,
    });
    expect(brokenCam.rating).toBe('UNSEEN');
    expect(brokenCam.note).toContain('2 broken cameras');
  });

  it('downgrades to COMPROMISED if an Alert or Global Alarm triggered', () => {
    const tracker = createRunStatsTracker();
    tracker.tick(45.2);
    tracker.recordAlertTriggered();
    const alertSummary = tracker.summarize(0);
    expect(alertSummary.rating).toBe('COMPROMISED');
    expect(alertSummary.audioTone).toBe('compromised');
    expect(alertSummary.note).toContain('1 alert');

    tracker.reset();
    tracker.recordGlobalAlarmTriggered();
    const globalSummary = tracker.summarize(0);
    expect(globalSummary.rating).toBe('COMPROMISED');
    expect(globalSummary.note).toContain('1 global alarm');
  });

  it('formats run time and compact timer cleanly', () => {
    expect(formatRunTime(0)).toBe('00:00.0');
    expect(formatRunTime(125.89)).toBe('02:05.8');
    expect(formatCompactTimer(5)).toBe('00:05');
    expect(formatCompactTimer(65)).toBe('01:05');
  });
});
