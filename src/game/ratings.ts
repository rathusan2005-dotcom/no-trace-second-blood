import type { AudioRatingTone } from './audio';

export type RunRating = 'NO_TRACE' | 'UNSEEN' | 'COMPROMISED';

export interface RunTelemetry {
  elapsedSeconds: number;
  guardsNeutralized: number;
  bodiesHidden: number;
  unhiddenBodies: number;
  camerasDestroyed: number;
  camerasDisabledViaTerminal: number;
  alertsTriggered: number;
  globalAlarmsTriggered: number;
  evidenceDiscovered: number;
  shotsFired: number;
}

export interface RunSummary extends RunTelemetry {
  rating: RunRating;
  audioTone: AudioRatingTone;
  title: string;
  subtitle: string;
  note: string;
  formattedTime: string;
}

export function formatRunTime(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped - Math.floor(clamped)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatCompactTimer(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Evaluates a completed infiltration into NO TRACE / UNSEEN / COMPROMISED:
 * - NO_TRACE: Never entered Alert or global alarm, AND zero evidence left behind
 *   (all neutralized bodies hidden, zero shot cameras; terminal shutdown is clean).
 * - UNSEEN: Never entered Alert or global alarm, but left unhidden bodies or shot cameras.
 * - COMPROMISED: Triggered Alert or a global alarm at any point.
 */
export function evaluateRun(telemetry: RunTelemetry): RunSummary {
  const formattedTime = formatRunTime(telemetry.elapsedSeconds);
  const compromised =
    telemetry.alertsTriggered > 0 || telemetry.globalAlarmsTriggered > 0;
  const hasEvidence =
    telemetry.unhiddenBodies > 0 || telemetry.camerasDestroyed > 0;

  if (compromised) {
    const parts: string[] = [];
    if (telemetry.alertsTriggered > 0) {
      parts.push(
        `${telemetry.alertsTriggered} ${telemetry.alertsTriggered === 1 ? 'alert' : 'alerts'}`,
      );
    }
    if (telemetry.globalAlarmsTriggered > 0) {
      parts.push(
        `${telemetry.globalAlarmsTriggered} global ${telemetry.globalAlarmsTriggered === 1 ? 'alarm' : 'alarms'}`,
      );
    }
    if (telemetry.unhiddenBodies > 0) {
      parts.push(
        `${telemetry.unhiddenBodies} unhidden ${telemetry.unhiddenBodies === 1 ? 'body' : 'bodies'}`,
      );
    }
    if (telemetry.camerasDestroyed > 0) {
      parts.push(
        `${telemetry.camerasDestroyed} broken ${telemetry.camerasDestroyed === 1 ? 'camera' : 'cameras'}`,
      );
    }
    return {
      ...telemetry,
      rating: 'COMPROMISED',
      audioTone: 'compromised',
      title: 'COMPROMISED',
      subtitle: 'COVER BLOWN · HOSTILES ALERTED',
      note: parts.join(' · '),
      formattedTime,
    };
  }

  if (hasEvidence) {
    const parts: string[] = [];
    if (telemetry.unhiddenBodies > 0) {
      parts.push(
        `${telemetry.unhiddenBodies} unhidden ${telemetry.unhiddenBodies === 1 ? 'body' : 'bodies'} left behind`,
      );
    }
    if (telemetry.camerasDestroyed > 0) {
      parts.push(
        `${telemetry.camerasDestroyed} broken ${telemetry.camerasDestroyed === 1 ? 'camera' : 'cameras'} left behind`,
      );
    }
    return {
      ...telemetry,
      rating: 'UNSEEN',
      audioTone: 'unseen',
      title: 'UNSEEN',
      subtitle: 'NEVER SPOTTED · EVIDENCE LEFT BEHIND',
      note: parts.join(' · '),
      formattedTime,
    };
  }

  return {
    ...telemetry,
    rating: 'NO_TRACE',
    audioTone: 'no_trace',
    title: 'NO TRACE',
    subtitle: 'ZERO EVIDENCE · GHOST PROTOCOL PERFECTED',
    note: 'No alerts · All bodies hidden · No broken cameras',
    formattedTime,
  };
}

export interface RunStatsTracker {
  readonly elapsedSeconds: number;
  tick(dt: number): void;
  recordGuardNeutralized(): void;
  recordBodyHidden(): void;
  recordCameraDestroyed(): void;
  recordTerminalDisabled(cameraCount: number): void;
  recordAlertTriggered(): void;
  recordGlobalAlarmTriggered(): void;
  recordEvidenceDiscovered(count?: number): void;
  recordShotFired(): void;
  getSnapshot(): Omit<RunTelemetry, 'unhiddenBodies'>;
  restoreSnapshot(snap: Omit<RunTelemetry, 'unhiddenBodies'>): void;
  summarize(unhiddenBodies: number): RunSummary;
  reset(): void;
}

export function createRunStatsTracker(): RunStatsTracker {
  let elapsedSeconds = 0;
  let guardsNeutralized = 0;
  let bodiesHidden = 0;
  let camerasDestroyed = 0;
  let camerasDisabledViaTerminal = 0;
  let alertsTriggered = 0;
  let globalAlarmsTriggered = 0;
  let evidenceDiscovered = 0;
  let shotsFired = 0;

  return {
    get elapsedSeconds() {
      return elapsedSeconds;
    },

    tick(dt: number) {
      if (dt > 0 && Number.isFinite(dt)) {
        elapsedSeconds += dt;
      }
    },

    recordGuardNeutralized() {
      guardsNeutralized += 1;
    },

    recordBodyHidden() {
      bodiesHidden += 1;
    },

    recordCameraDestroyed() {
      camerasDestroyed += 1;
    },

    recordTerminalDisabled(cameraCount: number) {
      camerasDisabledViaTerminal += Math.max(0, cameraCount);
    },

    recordAlertTriggered() {
      alertsTriggered += 1;
    },

    recordGlobalAlarmTriggered() {
      globalAlarmsTriggered += 1;
    },

    recordEvidenceDiscovered(count = 1) {
      evidenceDiscovered += Math.max(0, count);
    },

    recordShotFired() {
      shotsFired += 1;
    },

    getSnapshot() {
      return {
        elapsedSeconds,
        guardsNeutralized,
        bodiesHidden,
        camerasDestroyed,
        camerasDisabledViaTerminal,
        alertsTriggered,
        globalAlarmsTriggered,
        evidenceDiscovered,
        shotsFired,
      };
    },

    restoreSnapshot(snap) {
      elapsedSeconds = snap.elapsedSeconds;
      guardsNeutralized = snap.guardsNeutralized;
      bodiesHidden = snap.bodiesHidden;
      camerasDestroyed = snap.camerasDestroyed;
      camerasDisabledViaTerminal = snap.camerasDisabledViaTerminal;
      alertsTriggered = snap.alertsTriggered;
      globalAlarmsTriggered = snap.globalAlarmsTriggered;
      evidenceDiscovered = snap.evidenceDiscovered;
      shotsFired = snap.shotsFired;
    },

    summarize(unhiddenBodies: number) {
      return evaluateRun({
        elapsedSeconds,
        guardsNeutralized,
        bodiesHidden,
        unhiddenBodies: Math.max(0, unhiddenBodies),
        camerasDestroyed,
        camerasDisabledViaTerminal,
        alertsTriggered,
        globalAlarmsTriggered,
        evidenceDiscovered,
        shotsFired,
      });
    },

    reset() {
      elapsedSeconds = 0;
      guardsNeutralized = 0;
      bodiesHidden = 0;
      camerasDestroyed = 0;
      camerasDisabledViaTerminal = 0;
      alertsTriggered = 0;
      globalAlarmsTriggered = 0;
      evidenceDiscovered = 0;
      shotsFired = 0;
    },
  };
}
