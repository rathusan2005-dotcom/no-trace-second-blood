/**
 * Subtle, non-jarring synthesized Web Audio global alarm pulse.
 * Uses a low-pass filtered dual-tone chime at low gain so global alarms feel tense
 * without becoming harsh or fatiguing. Safely no-ops in headless/SSR test environments.
 */
export interface AlarmAudioController {
  unlock(): void;
  setGlobalAlarm(active: boolean): void;
  dispose(): void;
}

export function createAlarmAudio(): AlarmAudioController {
  let ctx: AudioContext | null = null;
  let intervalId: number | null = null;
  let active = false;

  const ensureContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const playSoftPulse = () => {
    if (!active) return;
    const audio = ensureContext();
    if (!audio || audio.state !== 'running') return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();

    // Soft muted security chime: gentle downward two-step pulse
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(330, now + 0.34);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);

    osc.start(now);
    osc.stop(now + 0.46);
  };

  const stopLoop = () => {
    if (intervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };

  return {
    unlock() {
      ensureContext();
    },

    setGlobalAlarm(nextActive: boolean) {
      if (active === nextActive) return;
      active = nextActive;
      stopLoop();
      if (active && typeof window !== 'undefined') {
        playSoftPulse();
        intervalId = window.setInterval(playSoftPulse, 1450);
      }
    },

    dispose() {
      active = false;
      stopLoop();
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
