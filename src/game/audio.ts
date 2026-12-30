import { loadSettings } from './settings';
import type {
  CompoundData,
  EscalationState,
  FloorLevel,
  VoiceId,
} from '../types/compound';

export type SurfaceType = 'asphalt' | 'concrete' | 'metal' | 'snow' | 'carpet';
export type FootstepIntensity = 'crouch' | 'walk' | 'sprint' | 'drag';
export type AudioRatingTone = 'no_trace' | 'unseen' | 'compromised';

export type MissionMusicBank = 'm1' | 'm1_2' | 'm3' | 'm4' | 'm5';

export interface AudioAmbienceState {
  missionId?: string;
  m5Phase?: 'stealth' | 'voss' | 'escape';
  quietRain?: boolean;
  noFoghorn?: boolean;
  inOuterCamp?: boolean;
  searchlightAlarmActive?: boolean;
  insideBuilding: boolean;
  terminalDistance: number;
  terminalDisabled: boolean;
  generatorDistance?: number;
  firingRangeDistance?: number;
  alpineSnow?: boolean;
  focusBlend: number;
  escalation: EscalationState;
  globalAlarmActive: boolean;
  hp: number;
  alive: boolean;
  extracted: boolean;
  dt: number;
}

export function resolveMissionMusicBank(
  _missionId?: string,
  alpineSnow?: boolean,
): MissionMusicBank {
  if (alpineSnow === true) {
    return 'm3';
  }
  return 'm1_2';
}

export function computeM3StemTargetWeights(opts: {
  escalation: EscalationState;
  globalAlarmActive: boolean;
  searchlightAlarmActive?: boolean;
  inOuterCamp?: boolean;
}): { calm: number; mid: number; alert: number } {
  if (opts.globalAlarmActive || opts.searchlightAlarmActive || opts.escalation === 'Alert') {
    return { calm: 0, mid: 0, alert: 1 };
  }
  if (
    opts.inOuterCamp ||
    opts.escalation === 'Suspicious' ||
    opts.escalation === 'Investigating'
  ) {
    return { calm: 0, mid: 1, alert: 0 };
  }
  return { calm: 1, mid: 0, alert: 0 };
}

export interface GameAudioController {
  readonly muted: boolean;
  readonly musicVolume: number;
  readonly sfxVolume: number;
  unlock(): void;
  setMuted(muted: boolean): void;
  toggleMute(): boolean;
  setMusicVolume(vol: number): void;
  setSfxVolume(vol: number): void;
  update(state: AudioAmbienceState): void;
  resetRunState(): void;
  playFootstep(surface: SurfaceType, intensity: FootstepIntensity): void;
  playBodyDragScrape(surface: SurfaceType): void;
  playSilencedShot(): void;
  playLoudPistolShot(): void;
  playDryFire(): void;
  playAmmoPickup(): void;
  playKillConfirm(heavy?: boolean): void;
  playGuardShot(): void;
  playBulletImpact(kind: 'wall' | 'guard' | 'camera'): void;
  playTakedown(): void;
  playBodyFall(surface: SurfaceType): void;
  playHideBody(kind: 'dumpster' | 'locker'): void;
  playLureThrow(): void;
  playLureImpact(surface: SurfaceType): void;
  playTerminalDisable(): void;
  playKeyUnlock(): void;
  playBriefcasePickup(): void;
  playRadioCheckIn(distance: number): void;
  playRadioMissedDispatch(): void;
  playEmpDartFire(): void;
  playEmpCameraLoop(): void;
  playCameraReboot(): void;
  playSmokeThrow(): void;
  playSmokeDeploy(): void;
  playPlayerHit(): void;
  playPlayerDown(): void;
  playBreakerCut(): void;
  playFocusDepleted(): void;
  playBrassClink(surface: SurfaceType): void;
  playGarbleBlip(voice: VoiceId, volumeScale?: number): void;
  playPaperRustle(): void;
  playBagCrinkle(): void;
  playCrtStatic(): void;
  playRadioClick(): void;
  playRadioStatic(): void;
  playWireSnip(): void;
  playLighterFlick(): void;
  playFuseSizzle(): void;
  playSmallExplosion(): void;
  playFirstAidHeal(): void;
  playMercyHush(): void;
  playSniperShot(): void;
  playDroneToggle(active: boolean): void;
  setCutsceneBgmDuck(mode: 'none' | 'duck' | 'silence'): void;
  playExtraction(rating: AudioRatingTone, suppressCompleteBgm?: boolean): void;
  dispose(): void;
}

const MUTE_STORAGE_KEY = 'no-trace:muted';

/**
 * Pure surface detection helper based on player position, elevation, and compound layout.
 * - Upper floor or stairs/ramps -> 'metal'
 * - Ground floor inside a building -> 'concrete'
 * - Exterior yard -> 'asphalt'
 */
export function detectPlayerSurface(
  x: number,
  z: number,
  y: number,
  floor: FloorLevel,
  compound: Pick<CompoundData, 'buildings' | 'ramps' | 'groundZones' | 'theme'>,
): SurfaceType {
  if (floor === 1 || y > 0.12) {
    return 'metal';
  }
  for (const r of compound.ramps) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return 'metal';
    }
  }
  // Check explicit groundZones first so corporate carpet/slate/grating map accurately
  for (const gz of compound.groundZones ?? []) {
    const hw = gz.width * 0.5;
    const hd = gz.depth * 0.5;
    if (x < gz.x - hw || x > gz.x + hw || z < gz.z - hd || z > gz.z + hd) continue;
    if (gz.material === 'officeCarpet') return 'carpet';
    if (gz.material === 'metalGrating' || gz.material === 'brushedMetal') return 'metal';
    if (gz.material === 'polishedSlate') return 'concrete';
    if (gz.material === 'snowPacked' || gz.material === 'snowDrift') return 'snow';
  }
  for (const b of compound.buildings) {
    const fp = b.footprint;
    if (x >= fp.minX && x <= fp.maxX && z >= fp.minZ && z <= fp.maxZ) {
      return 'concrete';
    }
  }
  if (compound.theme === 'alpineSnow') {
    return 'snow';
  }
  return 'asphalt';
}

function readStoredMute(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredMute(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

function jitter(base: number, pct = 0.08): number {
  return base * (1 + (Math.random() * 2 - 1) * pct);
}

const SAMPLE_MANIFEST = {
  guard_shot: ['/audio/guard_shot_1.mp3', '/audio/guard_shot_2.mp3', '/audio/guard_shot_3.mp3'],
  silenced_pistol: ['/audio/silenced_pistol_1.mp3', '/audio/silenced_pistol_2.mp3'],
  dry_fire: ['/audio/dry_fire.mp3'],
  bullet_impact: ['/audio/bullet_impact.mp3', '/audio/bullet_impact_2.mp3'],
  bullet_impact_metal: ['/audio/bullet_impact_metal.mp3'],
  bullet_flyby: ['/audio/bullet_flyby.mp3'],
  brass_clink: ['/audio/brass_clink_1.mp3', '/audio/brass_clink_2.mp3', '/audio/brass_clink_3.mp3'],
  footstep_asphalt: [
    '/audio/footstep_asphalt_1.mp3',
    '/audio/footstep_asphalt_2.mp3',
    '/audio/footstep_asphalt_3.mp3',
    '/audio/footstep_asphalt_4.mp3',
  ],
  footstep_concrete: [
    '/audio/footstep_concrete_1.mp3',
    '/audio/footstep_concrete_2.mp3',
    '/audio/footstep_concrete_3.mp3',
    '/audio/footstep_concrete_4.mp3',
  ],
  footstep_metal: [
    '/audio/footstep_metal_1.mp3',
    '/audio/footstep_metal_2.mp3',
    '/audio/footstep_metal_3.mp3',
    '/audio/footstep_metal_4.mp3',
  ],
  footstep_snow: [
    '/audio/footstep_snow_1.mp3',
    '/audio/footstep_snow_2.mp3',
    '/audio/footstep_snow_3.mp3',
  ],
  body_fall: ['/audio/body_fall.mp3', '/audio/body_fall_2.mp3'],
  takedown: ['/audio/takedown.mp3'],
  body_drag: ['/audio/body_drag_1.mp3', '/audio/body_drag_2.mp3'],
  hide_locker: ['/audio/hide_locker.mp3'],
  cloth_rustle: ['/audio/cloth_rustle.mp3'],
  emp_zap: ['/audio/emp_zap.mp3'],
  bag_crinkle: ['/audio/bag_crinkle.mp3'],
  crt_static: ['/audio/crt_static.mp3'],
  paper_rustle: ['/audio/paper_rustle_1.mp3', '/audio/paper_rustle_2.mp3'],
  radio_click: ['/audio/radio_click.mp3'],
  radio_static: ['/audio/radio_static.mp3'],
  foghorn: ['/audio/foghorn.mp3'],
  generator_hum: ['/audio/generator_hum.mp3'],
  heartbeat: ['/audio/heartbeat.mp3'],
  alarm_siren: ['/audio/alarm_siren.mp3'],
  rain_loop: ['/audio/rain_loop.mp3'],
  explosion_small: ['/audio/explosion_small.mp3'],
  firing_range_loop: ['/audio/firing_range_loop.mp3'],
} as const;

type SampleGroup = keyof typeof SAMPLE_MANIFEST;

interface VoiceProfile {
  baseFreq: number;
  variance: number;
  duration: number;
  wave: OscillatorType;
  lowpass: number;
  highpass?: number;
  gain: number;
}

const VOICE_PROFILES: Record<VoiceId, VoiceProfile> = {
  ghost: {
    baseFreq: 168,
    variance: 28,
    duration: 0.048,
    wave: 'triangle',
    lowpass: 1050,
    gain: 0.21,
  },
  ghost_quiet: {
    baseFreq: 136,
    variance: 20,
    duration: 0.058,
    wave: 'sine',
    lowpass: 780,
    gain: 0.16,
  },
  voss_radio: {
    baseFreq: 215,
    variance: 38,
    duration: 0.042,
    wave: 'sawtooth',
    lowpass: 1700,
    highpass: 380,
    gain: 0.17,
  },
  voss_cold: {
    baseFreq: 108,
    variance: 14,
    duration: 0.07,
    wave: 'sawtooth',
    lowpass: 680,
    gain: 0.2,
  },
  voss_distorted: {
    baseFreq: 86,
    variance: 22,
    duration: 0.078,
    wave: 'sawtooth',
    lowpass: 540,
    gain: 0.22,
  },
  guard_nervous: {
    baseFreq: 248,
    variance: 48,
    duration: 0.04,
    wave: 'triangle',
    lowpass: 1550,
    gain: 0.17,
  },
  guard_whisper: {
    baseFreq: 185,
    variance: 26,
    duration: 0.044,
    wave: 'sine',
    lowpass: 920,
    gain: 0.13,
  },
  commander_shaky: {
    baseFreq: 268,
    variance: 68,
    duration: 0.036,
    wave: 'sawtooth',
    lowpass: 1650,
    highpass: 240,
    gain: 0.18,
  },
  hassan: {
    baseFreq: 292,
    variance: 36,
    duration: 0.045,
    wave: 'triangle',
    lowpass: 1750,
    gain: 0.18,
  },
};

/**
 * Hybrid Web Audio engine for No Trace.
 * Plays real trimmed/normalized CC0 samples from public/audio/ with pitch/gain
 * variation, indoor muffling, and Focus slow-mo filtering. Keeps procedural
 * synth fallbacks for UI/ambience gaps and headless/SSR/test safety.
 */
export function createGameAudio(): GameAudioController {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let focusFilter: BiquadFilterNode | null = null;
  let ambienceGain: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let tensionGain: GainNode | null = null;

  // Continuous ambience nodes
  let noiseBuffer: AudioBuffer | null = null;
  let rainSource: AudioBufferSourceNode | null = null;
  let rainFilter: BiquadFilterNode | null = null;
  let rainGain: GainNode | null = null;

  let humOsc1: OscillatorNode | null = null;
  let humOsc2: OscillatorNode | null = null;
  let humGain: GainNode | null = null;

  let genOsc1: OscillatorNode | null = null;
  let genOsc2: OscillatorNode | null = null;
  let genGain: GainNode | null = null;

  let muted = readStoredMute();
  const initialSettings = loadSettings();
  let musicVolume = initialSettings.musicVolume;
  let sfxVolume = initialSettings.sfxVolume;
  let disposed = false;

  // Real sample bank (loaded async from /audio/*.mp3 once AudioContext exists)
  const sampleBuffers = new Map<SampleGroup, AudioBuffer[]>();
  const lastSampleIdx = new Map<SampleGroup, number>();
  let samplesLoading = false;
  let realRainSource: AudioBufferSourceNode | null = null;
  let realGenSource: AudioBufferSourceNode | null = null;
  let alarmLoopSource: AudioBufferSourceNode | null = null;
  let alarmLoopGain: GainNode | null = null;

  // Lazy-streamed BGM elements (never block initial load; safe in SSR/Vitest)
  let m1CalmBgm: HTMLAudioElement | null = null;
  let m1TenseBgm: HTMLAudioElement | null = null;
  let stealthBgm: HTMLAudioElement | null = null;
  let tenseBgm: HTMLAudioElement | null = null;
  let m3CalmBgm: HTMLAudioElement | null = null;
  let m3MidBgm: HTMLAudioElement | null = null;
  let m3AlertBgm: HTMLAudioElement | null = null;
  let m4CalmBgm: HTMLAudioElement | null = null;
  let m4TenseBgm: HTMLAudioElement | null = null;
  let m5StealthBgm: HTMLAudioElement | null = null;
  let m5VossBgm: HTMLAudioElement | null = null;
  let m5EscapeBgm: HTMLAudioElement | null = null;
  let horrorBgm: HTMLAudioElement | null = null;
  let completeBgm: HTMLAudioElement | null = null;
  let bgmUnlocked = false;
  let completeBgmPlaying = false;
  let cutsceneBgmDuck: 'none' | 'duck' | 'silence' = 'none';
  let tensionBlend = 0;
  let m3CalmW = 1;
  let m3MidW = 0;
  let m3AlertW = 0;

  const ensureM1Elements = () => {
    if (disposed || typeof Audio === 'undefined') return;
    if (!m1CalmBgm) {
      m1CalmBgm = new Audio('/audio/bgm/m1_calm.mp3');
      m1CalmBgm.loop = true;
      m1CalmBgm.preload = 'none';
      m1CalmBgm.volume = 0;
    }
    if (!m1TenseBgm) {
      m1TenseBgm = new Audio('/audio/bgm/m1_tense.mp3');
      m1TenseBgm.loop = true;
      m1TenseBgm.preload = 'none';
      m1TenseBgm.volume = 0;
    }
  };

  const ensureM12Elements = () => {
    if (disposed || typeof Audio === 'undefined') return;
    if (!stealthBgm) {
      stealthBgm = new Audio('/audio/bgm/m1_2_calm.mp3');
      stealthBgm.loop = true;
      stealthBgm.preload = 'none';
      stealthBgm.volume = 0;
    }
    if (!tenseBgm) {
      tenseBgm = new Audio('/audio/bgm/m1_2_tense.mp3');
      tenseBgm.loop = true;
      tenseBgm.preload = 'none';
      tenseBgm.volume = 0;
    }
  };

  const ensureM3Elements = () => {
    if (disposed || typeof Audio === 'undefined') return;
    if (!m3CalmBgm) {
      m3CalmBgm = new Audio('/audio/bgm/m3_calm.mp3');
      m3CalmBgm.loop = true;
      m3CalmBgm.preload = 'none';
      m3CalmBgm.volume = 0;
    }
    if (!m3MidBgm) {
      m3MidBgm = new Audio('/audio/bgm/m3_mid.mp3');
      m3MidBgm.loop = true;
      m3MidBgm.preload = 'none';
      m3MidBgm.volume = 0;
    }
    if (!m3AlertBgm) {
      m3AlertBgm = new Audio('/audio/bgm/m3_alert.mp3');
      m3AlertBgm.loop = true;
      m3AlertBgm.preload = 'none';
      m3AlertBgm.volume = 0;
    }
  };

  const ensureM4Elements = () => {
    if (disposed || typeof Audio === 'undefined') return;
    if (!m4CalmBgm) {
      m4CalmBgm = new Audio('/audio/bgm/m4_calm.mp3');
      m4CalmBgm.loop = true;
      m4CalmBgm.preload = 'none';
      m4CalmBgm.volume = 0;
    }
    if (!m4TenseBgm) {
      m4TenseBgm = new Audio('/audio/bgm/m4_tense.mp3');
      m4TenseBgm.loop = true;
      m4TenseBgm.preload = 'none';
      m4TenseBgm.volume = 0;
    }
  };

  const ensureM5Elements = () => {
    if (disposed || typeof Audio === 'undefined') return;
    if (!m5StealthBgm) {
      m5StealthBgm = new Audio('/audio/bgm/m5_stealth.mp3');
      m5StealthBgm.loop = true;
      m5StealthBgm.preload = 'none';
      m5StealthBgm.volume = 0;
    }
    if (!m5VossBgm) {
      m5VossBgm = new Audio('/audio/bgm/m5_voss.mp3');
      m5VossBgm.loop = true;
      m5VossBgm.preload = 'none';
      m5VossBgm.volume = 0;
    }
    if (!m5EscapeBgm) {
      m5EscapeBgm = new Audio('/audio/bgm/m5_escape.mp3');
      m5EscapeBgm.loop = true;
      m5EscapeBgm.preload = 'none';
      m5EscapeBgm.volume = 0;
    }
  };

  const ensureBgmElements = () => {
    if (disposed || typeof Audio === 'undefined') return;
    if (!horrorBgm) {
      horrorBgm = new Audio('/audio/bgm/horror_ambience.mp3');
      horrorBgm.loop = true;
      horrorBgm.preload = 'none';
      horrorBgm.volume = 0;
    }
    if (!completeBgm) {
      completeBgm = new Audio('/audio/bgm/mission_complete.mp3');
      completeBgm.loop = true;
      completeBgm.preload = 'none';
      completeBgm.volume = 0;
    }
  };

  const pauseAllMissionStems = () => {
    stealthBgm?.pause();
    tenseBgm?.pause();
    m3CalmBgm?.pause();
    m3MidBgm?.pause();
    m3AlertBgm?.pause();
    m1CalmBgm?.pause();
    m1TenseBgm?.pause();
    m4CalmBgm?.pause();
    m4TenseBgm?.pause();
    m5StealthBgm?.pause();
    m5VossBgm?.pause();
    m5EscapeBgm?.pause();
  };

  const syncStemToLeader = (leader: HTMLAudioElement | null, follower: HTMLAudioElement | null) => {
    if (!leader || !follower || leader.paused) return;
    if (follower.paused) {
      if (Number.isFinite(leader.currentTime)) {
        try {
          follower.currentTime = leader.currentTime;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      return;
    }
    const drift = Math.abs(follower.currentTime - leader.currentTime);
    if (drift > 0.08 && Number.isFinite(leader.currentTime)) {
      try {
        follower.currentTime = leader.currentTime;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }
  };

  const lerpBgmVolume = (
    el: HTMLAudioElement | null,
    target: number,
    dt: number,
    keepPlaying = false,
  ) => {
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, target));
    const speed = clamped > el.volume ? 1.1 : 2.2;
    const next = el.volume + (clamped - el.volume) * Math.min(1, dt * speed);
    el.volume = Math.abs(next - clamped) < 0.002 ? clamped : next;
    if (
      bgmUnlocked &&
      !muted &&
      musicVolume > 0.001 &&
      (clamped > 0 || keepPlaying) &&
      el.paused
    ) {
      void el.play().catch(() => {});
    } else if (!keepPlaying && clamped === 0 && el.volume === 0 && !el.paused) {
      el.pause();
    }
  };

  // Timers & state trackers (driven by update(dt))
  let foghornTimer = 7 + Math.random() * 10;
  let firingRangeTimer = 0.8;
  let alarmTimer = 0;
  let heartbeatTimer = 0;
  let lastEscalation: EscalationState = 'Patrol';
  let activeVoices = 0;
  const MAX_VOICES = 24;

  const createNoiseBuffer = (audio: AudioContext): AudioBuffer => {
    const length = Math.floor(audio.sampleRate * 3.0);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-ish noise for warm rain/wind & organic impacts
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 1.4));
    }
    return buffer;
  };

  const setupGraph = (audio: AudioContext) => {
    const comp = audio.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;

    masterGain = audio.createGain();
    masterGain.gain.value = muted ? 0 : 0.88 * sfxVolume;

    focusFilter = audio.createBiquadFilter();
    focusFilter.type = 'lowpass';
    focusFilter.frequency.value = 18000;
    focusFilter.Q.value = 0.7;

    ambienceGain = audio.createGain();
    ambienceGain.gain.value = 0.72;

    sfxGain = audio.createGain();
    sfxGain.gain.value = 0.95;

    tensionGain = audio.createGain();
    tensionGain.gain.value = 0.85;

    ambienceGain.connect(focusFilter);
    sfxGain.connect(focusFilter);
    focusFilter.connect(masterGain);
    // Tension cues bypass focus muffle so alerts stay crystal-clear
    tensionGain.connect(masterGain);

    masterGain.connect(comp);
    comp.connect(audio.destination);

    noiseBuffer = createNoiseBuffer(audio);

    // 1. Continuous subtle rain/wind bed
    rainSource = audio.createBufferSource();
    rainSource.buffer = noiseBuffer;
    rainSource.loop = true;

    rainFilter = audio.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1550;
    rainFilter.Q.value = 0.6;

    const rainHighpass = audio.createBiquadFilter();
    rainHighpass.type = 'highpass';
    rainHighpass.frequency.value = 190;

    rainGain = audio.createGain();
    rainGain.gain.value = 0.068;

    rainSource.connect(rainHighpass);
    rainHighpass.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(ambienceGain);
    rainSource.start();

    // 2. Security Room / Terminal electrical hum (proximity-modulated)
    humOsc1 = audio.createOscillator();
    humOsc1.type = 'sine';
    humOsc1.frequency.value = 60;

    humOsc2 = audio.createOscillator();
    humOsc2.type = 'triangle';
    humOsc2.frequency.value = 120.4;

    const humFilter = audio.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 260;

    humGain = audio.createGain();
    humGain.gain.value = 0.0001;

    humOsc1.connect(humFilter);
    humOsc2.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(ambienceGain);
    humOsc1.start();
    humOsc2.start();

    // 3. Ambient diesel generator low rumble hum (proximity-modulated)
    genOsc1 = audio.createOscillator();
    genOsc1.type = 'sawtooth';
    genOsc1.frequency.value = 48;

    genOsc2 = audio.createOscillator();
    genOsc2.type = 'triangle';
    genOsc2.frequency.value = 96.3;

    const genFilter = audio.createBiquadFilter();
    genFilter.type = 'lowpass';
    genFilter.frequency.value = 175;

    genGain = audio.createGain();
    genGain.gain.value = 0.0001;

    genOsc1.connect(genFilter);
    genOsc2.connect(genFilter);
    genFilter.connect(genGain);
    genGain.connect(ambienceGain);
    genOsc1.start();
    genOsc2.start();
  };

  const swapInRealRainLoop = (audio: AudioContext) => {
    const buffers = sampleBuffers.get('rain_loop');
    if (!buffers || buffers.length === 0 || !rainFilter || realRainSource || disposed) return;
    const src = audio.createBufferSource();
    src.buffer = buffers[0];
    src.loop = true;
    src.connect(rainFilter);
    src.start();
    realRainSource = src;
    try {
      rainSource?.stop();
    } catch {
      // Ignore already-stopped fallback rain
    }
    rainSource = null;
  };

  const swapInRealGeneratorLoop = (audio: AudioContext) => {
    const buffers = sampleBuffers.get('generator_hum');
    if (!buffers || buffers.length === 0 || !genGain || realGenSource || disposed) return;
    const src = audio.createBufferSource();
    src.buffer = buffers[0];
    src.loop = true;
    src.connect(genGain);
    src.start();
    realGenSource = src;
    try {
      genOsc1?.stop();
      genOsc2?.stop();
    } catch {
      // Ignore already-stopped fallback generator oscillators
    }
    genOsc1 = null;
    genOsc2 = null;
  };

  const preloadSamples = (audio: AudioContext) => {
    if (samplesLoading || disposed || typeof fetch !== 'function') return;
    samplesLoading = true;
    const groups = Object.keys(SAMPLE_MANIFEST) as SampleGroup[];
    for (const group of groups) {
      const urls = SAMPLE_MANIFEST[group];
      void Promise.all(
        urls.map(async (url) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return null;
            const ab = await res.arrayBuffer();
            if (disposed) return null;
            return await audio.decodeAudioData(ab);
          } catch {
            return null;
          }
        }),
      ).then((decoded) => {
        if (disposed) return;
        const valid = decoded.filter((b): b is AudioBuffer => b !== null);
        if (valid.length > 0) {
          sampleBuffers.set(group, valid);
          if (group === 'rain_loop') {
            swapInRealRainLoop(audio);
          } else if (group === 'generator_hum') {
            swapInRealGeneratorLoop(audio);
          }
        }
      });
    }
  };

  const pickSample = (group: SampleGroup): AudioBuffer | null => {
    const list = sampleBuffers.get(group);
    if (!list || list.length === 0) return null;
    if (list.length === 1) return list[0];
    const prev = lastSampleIdx.get(group) ?? -1;
    let idx = Math.floor(Math.random() * list.length);
    if (idx === prev) {
      idx = (idx + 1) % list.length;
    }
    lastSampleIdx.set(group, idx);
    return list[idx];
  };

  const playSample = (
    audio: AudioContext,
    dest: AudioNode,
    group: SampleGroup,
    opts: {
      gain?: number;
      rate?: number;
      rateJitter?: number;
      gainJitter?: number;
      lowpass?: number;
      highpass?: number;
      offset?: number;
      duration?: number;
    } = {},
  ): boolean => {
    const buf = pickSample(group);
    if (!buf) return false;
    const src = audio.createBufferSource();
    src.buffer = buf;
    const rate = opts.rate ?? 1.0;
    const rj = opts.rateJitter ?? 0.05;
    src.playbackRate.value = jitter(rate, rj);

    const g = audio.createGain();
    const baseGain = opts.gain ?? 0.65;
    g.gain.value = jitter(baseGain, opts.gainJitter ?? 0.08);

    let tail: AudioNode = src;
    if (opts.highpass) {
      const hp = audio.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = opts.highpass;
      tail.connect(hp);
      tail = hp;
    }
    if (opts.lowpass) {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.lowpass;
      tail.connect(lp);
      tail = lp;
    }
    tail.connect(g);
    g.connect(dest);

    trackNode(src);
    if (opts.duration !== undefined) {
      src.start(audio.currentTime, opts.offset ?? 0, opts.duration);
    } else {
      src.start(audio.currentTime, opts.offset ?? 0);
    }
    return true;
  };

  const stopAlarmLoop = () => {
    if (alarmLoopSource) {
      try {
        alarmLoopSource.stop();
      } catch {
        // Ignore already-stopped source
      }
      alarmLoopSource.disconnect();
      alarmLoopSource = null;
    }
    if (alarmLoopGain) {
      alarmLoopGain.disconnect();
      alarmLoopGain = null;
    }
  };

  const updateAlarmLoop = (audio: AudioContext, active: boolean) => {
    if (!active) {
      stopAlarmLoop();
      return;
    }
    if (alarmLoopSource || !tensionGain) return;
    const buf = pickSample('alarm_siren');
    if (!buf) return;
    const src = audio.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = audio.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2100;

    const g = audio.createGain();
    g.gain.value = 0.095;

    src.connect(lp);
    lp.connect(g);
    g.connect(tensionGain);
    src.start();
    alarmLoopSource = src;
    alarmLoopGain = g;
  };

  const ensureContext = (): AudioContext | null => {
    if (disposed || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      setupGraph(ctx);
      preloadSamples(ctx);
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const canSpawnVoice = (): AudioContext | null => {
    if (muted || disposed) return null;
    const audio = ensureContext();
    if (!audio || audio.state !== 'running') return null;
    if (activeVoices >= MAX_VOICES) return null;
    return audio;
  };

  const trackNode = (node: AudioScheduledSourceNode) => {
    activeVoices++;
    node.onended = () => {
      activeVoices = Math.max(0, activeVoices - 1);
      node.disconnect();
    };
  };

  const playNoiseBurst = (
    audio: AudioContext,
    dest: AudioNode,
    opts: {
      startOffset?: number;
      duration: number;
      gain: number;
      filterType: BiquadFilterType;
      freq: number;
      freqEnd?: number;
      q?: number;
      attack?: number;
    },
  ) => {
    if (!noiseBuffer) return;
    const now = audio.currentTime + (opts.startOffset ?? 0);
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const randomOffset = Math.random() * Math.max(0.1, noiseBuffer.duration - opts.duration);

    const filter = audio.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(opts.freq, now);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        now + opts.duration,
      );
    }
    filter.Q.value = opts.q ?? 1.0;

    const g = audio.createGain();
    const attack = opts.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(opts.gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);

    trackNode(src);
    src.start(now, randomOffset, opts.duration + 0.02);
    src.stop(now + opts.duration + 0.01);
  };

  const playTone = (
    audio: AudioContext,
    dest: AudioNode,
    opts: {
      startOffset?: number;
      duration: number;
      type: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      gain: number;
      attack?: number;
      lowpass?: number;
    },
  ) => {
    const now = audio.currentTime + (opts.startOffset ?? 0);
    const osc = audio.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, now);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(18, opts.freqEnd),
        now + opts.duration,
      );
    }

    const g = audio.createGain();
    const attack = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(opts.gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    if (opts.lowpass) {
      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.lowpass;
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);

    trackNode(osc);
    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  };

  const playHarborFoghorn = (insideBuilding: boolean) => {
    const audio = canSpawnVoice();
    if (!audio || !ambienceGain) return;
    const gainScale = insideBuilding ? 0.45 : 1.0;
    if (
      playSample(audio, ambienceGain, 'foghorn', {
        gain: 0.24 * gainScale,
        rateJitter: 0.04,
        lowpass: insideBuilding ? 300 : 620,
      })
    ) {
      return;
    }
    const baseFreq = jitter(66, 0.04);
    playTone(audio, ambienceGain, {
      duration: 3.6,
      type: 'sawtooth',
      freqStart: baseFreq,
      freqEnd: baseFreq * 0.97,
      gain: 0.028 * gainScale,
      attack: 1.1,
      lowpass: insideBuilding ? 150 : 230,
    });
    playTone(audio, ambienceGain, {
      duration: 3.5,
      type: 'triangle',
      freqStart: baseFreq * 1.498,
      freqEnd: baseFreq * 1.47,
      gain: 0.015 * gainScale,
      attack: 1.15,
      lowpass: insideBuilding ? 180 : 280,
    });
  };

  const playGlobalAlarmPulse = () => {
    const audio = canSpawnVoice();
    if (!audio || !tensionGain) return;
    playTone(audio, tensionGain, {
      duration: 0.44,
      type: 'triangle',
      freqStart: 440,
      freqEnd: 330,
      gain: 0.048,
      attack: 0.05,
      lowpass: 920,
    });
  };

  const playSuspiciousPulse = () => {
    const audio = canSpawnVoice();
    if (!audio || !tensionGain) return;
    playTone(audio, tensionGain, {
      duration: 0.55,
      type: 'sine',
      freqStart: 82,
      freqEnd: 98,
      gain: 0.09,
      attack: 0.08,
      lowpass: 240,
    });
    playTone(audio, tensionGain, {
      startOffset: 0.06,
      duration: 0.35,
      type: 'triangle',
      freqStart: 196,
      freqEnd: 207,
      gain: 0.032,
      attack: 0.04,
      lowpass: 520,
    });
  };

  const playAlertSting = () => {
    const audio = canSpawnVoice();
    if (!audio || !tensionGain) return;
    // Sharp noir brass-like dissonant sting
    playTone(audio, tensionGain, {
      duration: 0.58,
      type: 'sawtooth',
      freqStart: 146.8,
      freqEnd: 138.6,
      gain: 0.11,
      attack: 0.012,
      lowpass: 1100,
    });
    playTone(audio, tensionGain, {
      duration: 0.52,
      type: 'sawtooth',
      freqStart: 155.6,
      freqEnd: 146.8,
      gain: 0.09,
      attack: 0.012,
      lowpass: 1200,
    });
    playTone(audio, tensionGain, {
      duration: 0.42,
      type: 'sine',
      freqStart: 73.4,
      freqEnd: 55,
      gain: 0.14,
      attack: 0.01,
    });
  };

  const playHeartbeat = () => {
    const audio = canSpawnVoice();
    if (!audio || !tensionGain) return;
    if (playSample(audio, tensionGain, 'heartbeat', { gain: 0.55, rateJitter: 0.04 })) {
      return;
    }
    // Lub
    playTone(audio, tensionGain, {
      duration: 0.16,
      type: 'sine',
      freqStart: 62,
      freqEnd: 42,
      gain: 0.11,
      attack: 0.015,
    });
    // Dub
    playTone(audio, tensionGain, {
      startOffset: 0.21,
      duration: 0.18,
      type: 'sine',
      freqStart: 52,
      freqEnd: 36,
      gain: 0.085,
      attack: 0.015,
    });
  };

  const applyMuteGain = () => {
    if (!ctx || !masterGain) return;
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.88 * sfxVolume, ctx.currentTime, 0.03);
  };

  return {
    get muted() {
      return muted;
    },

    get musicVolume() {
      return musicVolume;
    },

    get sfxVolume() {
      return sfxVolume;
    },

    setMusicVolume(vol: number) {
      const clamped = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : musicVolume;
      musicVolume = clamped;
      if (musicVolume <= 0.001) {
        pauseAllMissionStems();
        horrorBgm?.pause();
        completeBgm?.pause();
      } else if (bgmUnlocked && !muted) {
        if (completeBgmPlaying) {
          void completeBgm?.play().catch(() => {});
        } else {
          void horrorBgm?.play().catch(() => {});
        }
      }
    },

    setSfxVolume(vol: number) {
      const clamped = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : sfxVolume;
      sfxVolume = clamped;
      applyMuteGain();
    },

    unlock() {
      ensureContext();
      bgmUnlocked = true;
      ensureBgmElements();
      if (!muted && !completeBgmPlaying) {
        if (horrorBgm && horrorBgm.paused) {
          void horrorBgm.play().catch(() => {});
        }
      }
    },

    setMuted(nextMuted: boolean) {
      if (muted === nextMuted) return;
      muted = nextMuted;
      writeStoredMute(muted);
      applyMuteGain();
      if (muted) {
        pauseAllMissionStems();
        horrorBgm?.pause();
        completeBgm?.pause();
      } else if (bgmUnlocked) {
        if (completeBgmPlaying) {
          void completeBgm?.play().catch(() => {});
        } else {
          void horrorBgm?.play().catch(() => {});
        }
      }
    },

    toggleMute() {
      muted = !muted;
      writeStoredMute(muted);
      applyMuteGain();
      if (muted) {
        pauseAllMissionStems();
        horrorBgm?.pause();
        completeBgm?.pause();
      } else if (bgmUnlocked) {
        if (completeBgmPlaying) {
          void completeBgm?.play().catch(() => {});
        } else {
          void horrorBgm?.play().catch(() => {});
        }
      }
      return muted;
    },

    resetRunState() {
      lastEscalation = 'Patrol';
      alarmTimer = 0;
      heartbeatTimer = 0;
      tensionBlend = 0;
      m3CalmW = 1;
      m3MidW = 0;
      m3AlertW = 0;
      completeBgmPlaying = false;
      cutsceneBgmDuck = 'none';
      stopAlarmLoop();
      if (completeBgm) {
        completeBgm.pause();
        completeBgm.currentTime = 0;
        completeBgm.volume = 0;
      }
      if (bgmUnlocked && !muted) {
        if (horrorBgm && horrorBgm.paused) void horrorBgm.play().catch(() => {});
      }
    },

    update(state: AudioAmbienceState) {
      const dt = Math.max(0, Math.min(0.1, state.dt));

      // Modulate continuous ambience if AudioContext is running
      if (ctx && ctx.state === 'running' && rainFilter && rainGain && humGain && focusFilter) {
        const now = ctx.currentTime;
        const targetRainCutoff = state.quietRain
          ? 420
          : state.alpineSnow
            ? state.insideBuilding
              ? 320
              : 680
            : state.insideBuilding
              ? 520
              : 1620;
        const targetRainGain = state.quietRain
          ? realRainSource
            ? 0.032
            : 0.011
          : state.alpineSnow
            ? state.insideBuilding
              ? 0.045
              : 0.085
            : state.insideBuilding
              ? realRainSource ? 0.14 : 0.036
              : realRainSource ? 0.28 : 0.068;
        rainFilter.frequency.setTargetAtTime(targetRainCutoff, now, 0.22);
        rainGain.gain.setTargetAtTime(targetRainGain, now, 0.22);

        // Tactical focus subtly muffles world audio
        const focusCutoff = 18000 * Math.pow(0.065, state.focusBlend);
        focusFilter.frequency.setTargetAtTime(focusCutoff, now, 0.08);

        // Security Room / Terminal hum proximity
        const proximity =
          state.terminalDisabled || state.terminalDistance > 8.5
            ? 0
            : Math.pow(1 - state.terminalDistance / 8.5, 1.8);
        humGain.gain.setTargetAtTime(0.0001 + proximity * 0.055, now, 0.14);

        // Ambient diesel generator rumble proximity (12m falloff)
        if (genGain) {
          const gd = state.generatorDistance ?? Infinity;
          const genProx = gd > 12 ? 0 : Math.pow(1 - gd / 12, 1.6);
          const genPeak = realGenSource ? 0.34 : 0.068;
          genGain.gain.setTargetAtTime(0.0001 + genProx * genPeak, now, 0.16);
        }
      }

      // Lazy-streamed BGM: mission-bank sample-locked stems + subtle horror drone underneath, noir jazz on completion
      if (bgmUnlocked && !disposed) {
        const bank = resolveMissionMusicBank(state.missionId, state.alpineSnow);
        const duckScale =
          cutsceneBgmDuck === 'silence'
            ? 0
            : cutsceneBgmDuck === 'duck'
              ? 0.32
              : 1.0;
        const effectiveMusic = musicVolume * duckScale;
        const musicActive =
          !muted &&
          musicVolume > 0.001 &&
          state.alive &&
          !state.extracted &&
          !completeBgmPlaying;
        const tensionGoal = state.globalAlarmActive || state.escalation === 'Alert'
          ? 1.0
          : state.escalation === 'Investigating'
            ? 0.55
            : state.escalation === 'Suspicious'
              ? 0.35
              : 0.0;
        const blendSpeed = tensionGoal > tensionBlend ? 1.8 : 0.65;
        tensionBlend += (tensionGoal - tensionBlend) * Math.min(1, dt * blendSpeed);
        if (Math.abs(tensionBlend - tensionGoal) < 0.005) tensionBlend = tensionGoal;

        const baseLevel = (state.insideBuilding ? 0.19 : 0.24) * effectiveMusic;

        if (bank === 'm5') {
          ensureM5Elements();
          lerpBgmVolume(m1CalmBgm, 0, dt, false);
          lerpBgmVolume(m1TenseBgm, 0, dt, false);
          lerpBgmVolume(stealthBgm, 0, dt, false);
          lerpBgmVolume(tenseBgm, 0, dt, false);
          lerpBgmVolume(m3CalmBgm, 0, dt, false);
          lerpBgmVolume(m3MidBgm, 0, dt, false);
          lerpBgmVolume(m3AlertBgm, 0, dt, false);
          lerpBgmVolume(m4CalmBgm, 0, dt, false);
          lerpBgmVolume(m4TenseBgm, 0, dt, false);
          const m5Phase = state.m5Phase ?? 'stealth';
          lerpBgmVolume(
            m5StealthBgm,
            musicActive && m5Phase === 'stealth' ? baseLevel : 0,
            dt,
            musicActive && m5Phase === 'stealth',
          );
          lerpBgmVolume(
            m5VossBgm,
            musicActive && m5Phase === 'voss' ? 0.26 * effectiveMusic : 0,
            dt,
            musicActive && m5Phase === 'voss',
          );
          lerpBgmVolume(
            m5EscapeBgm,
            musicActive && m5Phase === 'escape' ? 0.3 * effectiveMusic : 0,
            dt,
            musicActive && m5Phase === 'escape',
          );
        } else if (bank === 'm1') {
          // Mission 1 (The Dockyard): "No Trace" ↔ "Hunted Layer" 2-stem crossfade
          ensureM1Elements();
          lerpBgmVolume(m5StealthBgm, 0, dt, false);
          lerpBgmVolume(m5VossBgm, 0, dt, false);
          lerpBgmVolume(m5EscapeBgm, 0, dt, false);
          lerpBgmVolume(stealthBgm, 0, dt, false);
          lerpBgmVolume(tenseBgm, 0, dt, false);
          lerpBgmVolume(m3CalmBgm, 0, dt, false);
          lerpBgmVolume(m3MidBgm, 0, dt, false);
          lerpBgmVolume(m3AlertBgm, 0, dt, false);
          lerpBgmVolume(m4CalmBgm, 0, dt, false);
          lerpBgmVolume(m4TenseBgm, 0, dt, false);
          if (musicActive) {
            syncStemToLeader(m1CalmBgm, m1TenseBgm);
          }
          lerpBgmVolume(m1CalmBgm, musicActive ? baseLevel * (1 - tensionBlend * 0.92) : 0, dt, musicActive);
          lerpBgmVolume(m1TenseBgm, musicActive ? baseLevel * 1.08 * tensionBlend : 0, dt, musicActive);
        } else if (bank === 'm3') {
          // 3-stem sample-locked vertical crossfade
          ensureM3Elements();
          lerpBgmVolume(m1CalmBgm, 0, dt, false);
          lerpBgmVolume(m1TenseBgm, 0, dt, false);
          lerpBgmVolume(stealthBgm, 0, dt, false);
          lerpBgmVolume(tenseBgm, 0, dt, false);
          lerpBgmVolume(m4CalmBgm, 0, dt, false);
          lerpBgmVolume(m4TenseBgm, 0, dt, false);
          lerpBgmVolume(m5StealthBgm, 0, dt, false);
          lerpBgmVolume(m5VossBgm, 0, dt, false);
          lerpBgmVolume(m5EscapeBgm, 0, dt, false);

          const targets = computeM3StemTargetWeights({
            escalation: state.escalation,
            globalAlarmActive: state.globalAlarmActive,
            searchlightAlarmActive: state.searchlightAlarmActive,
            inOuterCamp: state.inOuterCamp,
          });
          const calmSpeed = targets.calm > m3CalmW ? 0.65 : 0.9;
          const midSpeed = targets.mid > m3MidW ? 1.2 : 0.65;
          const alertSpeed = targets.alert > m3AlertW ? 2.4 : 0.65;
          m3CalmW += (targets.calm - m3CalmW) * Math.min(1, dt * calmSpeed);
          m3MidW += (targets.mid - m3MidW) * Math.min(1, dt * midSpeed);
          m3AlertW += (targets.alert - m3AlertW) * Math.min(1, dt * alertSpeed);
          if (Math.abs(m3CalmW - targets.calm) < 0.005) m3CalmW = targets.calm;
          if (Math.abs(m3MidW - targets.mid) < 0.005) m3MidW = targets.mid;
          if (Math.abs(m3AlertW - targets.alert) < 0.005) m3AlertW = targets.alert;

          if (musicActive) {
            syncStemToLeader(m3CalmBgm, m3MidBgm);
            syncStemToLeader(m3CalmBgm, m3AlertBgm);
          }
          lerpBgmVolume(m3CalmBgm, musicActive ? baseLevel * m3CalmW : 0, dt, musicActive);
          lerpBgmVolume(m3MidBgm, musicActive ? baseLevel * 1.04 * m3MidW : 0, dt, musicActive);
          lerpBgmVolume(m3AlertBgm, musicActive ? baseLevel * 1.12 * m3AlertW : 0, dt, musicActive);
        } else if (bank === 'm4') {
          // Mission 4: 2-stem Calm ↔ Tense crossfade
          ensureM4Elements();
          lerpBgmVolume(m1CalmBgm, 0, dt, false);
          lerpBgmVolume(m1TenseBgm, 0, dt, false);
          lerpBgmVolume(stealthBgm, 0, dt, false);
          lerpBgmVolume(tenseBgm, 0, dt, false);
          lerpBgmVolume(m3CalmBgm, 0, dt, false);
          lerpBgmVolume(m3MidBgm, 0, dt, false);
          lerpBgmVolume(m3AlertBgm, 0, dt, false);
          lerpBgmVolume(m5StealthBgm, 0, dt, false);
          lerpBgmVolume(m5VossBgm, 0, dt, false);
          lerpBgmVolume(m5EscapeBgm, 0, dt, false);
          if (musicActive) {
            syncStemToLeader(m4CalmBgm, m4TenseBgm);
          }
          lerpBgmVolume(m4CalmBgm, musicActive ? baseLevel * (1 - tensionBlend * 0.92) : 0, dt, musicActive);
          lerpBgmVolume(m4TenseBgm, musicActive ? baseLevel * 1.08 * tensionBlend : 0, dt, musicActive);
        } else {
          // 2-stem Calm ↔ Tense crossfade
          ensureM12Elements();
          lerpBgmVolume(m1CalmBgm, 0, dt, false);
          lerpBgmVolume(m1TenseBgm, 0, dt, false);
          lerpBgmVolume(m3CalmBgm, 0, dt, false);
          lerpBgmVolume(m3MidBgm, 0, dt, false);
          lerpBgmVolume(m3AlertBgm, 0, dt, false);
          lerpBgmVolume(m4CalmBgm, 0, dt, false);
          lerpBgmVolume(m4TenseBgm, 0, dt, false);
          lerpBgmVolume(m5StealthBgm, 0, dt, false);
          lerpBgmVolume(m5VossBgm, 0, dt, false);
          lerpBgmVolume(m5EscapeBgm, 0, dt, false);
          if (musicActive) {
            syncStemToLeader(stealthBgm, tenseBgm);
          }
          lerpBgmVolume(stealthBgm, musicActive ? baseLevel * (1 - tensionBlend * 0.92) : 0, dt, musicActive);
          lerpBgmVolume(tenseBgm, musicActive ? baseLevel * 1.08 * tensionBlend : 0, dt, musicActive);
        }

        const horrorTarget =
          (muted || !state.alive || state.extracted || bank === 'm5'
            ? 0
            : state.alpineSnow || bank === 'm3'
              ? state.globalAlarmActive
                ? 0.14
                : state.insideBuilding
                  ? 0.22
                  : 0.17
              : state.insideBuilding
                ? 0.11
                : 0.065) * effectiveMusic;
        const completeTarget =
          (muted || !state.extracted || !completeBgmPlaying ? 0 : 0.34) * effectiveMusic;
        lerpBgmVolume(horrorBgm, horrorTarget, dt);
        lerpBgmVolume(completeBgm, completeTarget, dt);
      }

      // Distant harbor foghorn timer (skip in Alpine mountain compounds & M5 high-rise)
      if (!state.alpineSnow && !state.noFoghorn && resolveMissionMusicBank(state.missionId, state.alpineSnow) !== 'm5') {
        foghornTimer -= dt;
        if (foghornTimer <= 0) {
          if (!state.extracted) {
            playHarborFoghorn(state.insideBuilding);
          }
          foghornTimer = 18 + Math.random() * 14;
        }
      }

      // Spatialized distant Firing Range cadence (acoustic mask zone cue)
      const rangeDist = state.firingRangeDistance ?? Infinity;
      if (state.alive && !state.extracted && rangeDist < 34) {
        firingRangeTimer -= dt;
        if (firingRangeTimer <= 0) {
          const audio = canSpawnVoice();
          if (audio && sfxGain) {
            const prox = Math.pow(Math.max(0, 1 - rangeDist / 34), 1.35);
            const g = (state.insideBuilding ? 0.16 : 0.34) * prox;
            playSample(audio, sfxGain, 'firing_range_loop', {
              gain: Math.max(0.02, g),
              rateJitter: 0.03,
              lowpass: state.insideBuilding ? 900 : 1850,
            });
          }
          firingRangeTimer = 5.0;
        }
      } else {
        firingRangeTimer = 0.4;
      }

      // Reactive escalation stings
      if (state.alive && !state.extracted && state.escalation !== lastEscalation) {
        if (state.escalation === 'Alert') {
          playAlertSting();
        } else if (
          lastEscalation === 'Patrol' &&
          (state.escalation === 'Suspicious' || state.escalation === 'Investigating')
        ) {
          playSuspiciousPulse();
        }
        lastEscalation = state.escalation;
      }

      // Global alarm loop (real siren sample when loaded, subtle pulse fallback)
      const alarmOn = state.globalAlarmActive && state.alive && !state.extracted;
      if (ctx && ctx.state === 'running' && sampleBuffers.has('alarm_siren')) {
        updateAlarmLoop(ctx, alarmOn && !muted);
        alarmTimer = 0;
      } else {
        stopAlarmLoop();
        if (alarmOn) {
          alarmTimer -= dt;
          if (alarmTimer <= 0) {
            playGlobalAlarmPulse();
            alarmTimer = 1.45;
          }
        } else {
          alarmTimer = 0;
        }
      }

      // 1-HP Heartbeat
      if (state.alive && !state.extracted && state.hp === 1) {
        heartbeatTimer -= dt;
        if (heartbeatTimer <= 0) {
          playHeartbeat();
          heartbeatTimer = 0.82;
        }
      } else {
        heartbeatTimer = 0;
      }
    },

    playFootstep(surface, intensity) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;

      const volMap: Record<FootstepIntensity, number> = {
        crouch: 0.032,
        drag: 0.048,
        walk: 0.065,
        sprint: 0.115,
      };
      const sampleVolMap: Record<FootstepIntensity, number> = {
        crouch: 0.16,
        drag: 0.24,
        walk: 0.34,
        sprint: 0.56,
      };
      const sampleGroup: SampleGroup =
        surface === 'metal'
          ? 'footstep_metal'
          : surface === 'concrete'
            ? 'footstep_concrete'
            : surface === 'snow' || surface === 'carpet'
              ? 'footstep_snow'
              : 'footstep_asphalt';
      const carpetScale = surface === 'carpet' ? 0.42 : 1.0;
      if (
        playSample(audio, sfxGain, sampleGroup, {
          gain: sampleVolMap[intensity] * carpetScale,
          rate:
            surface === 'carpet'
              ? 0.78
              : intensity === 'crouch'
                ? 0.86
                : intensity === 'sprint'
                  ? 1.08
                  : 1.0,
          rateJitter: 0.09,
          gainJitter: 0.14,
          lowpass:
            surface === 'carpet'
              ? 680
              : intensity === 'crouch'
                ? 1400
                : undefined,
        })
      ) {
        return;
      }

      const baseVol = jitter(volMap[intensity], 0.12);

      if (surface === 'asphalt') {
        // Wet asphalt: soft thud + damp grit splash
        playTone(audio, sfxGain, {
          duration: 0.065,
          type: 'sine',
          freqStart: jitter(105, 0.1),
          freqEnd: 52,
          gain: baseVol * 0.85,
          attack: 0.003,
        });
        playNoiseBurst(audio, sfxGain, {
          duration: 0.075,
          gain: baseVol * 0.72,
          filterType: 'bandpass',
          freq: jitter(1350, 0.14),
          freqEnd: 780,
          q: 1.2,
        });
      } else if (surface === 'concrete') {
        // Warehouse concrete: crisp dry heel tap
        playTone(audio, sfxGain, {
          duration: 0.05,
          type: 'triangle',
          freqStart: jitter(145, 0.1),
          freqEnd: 68,
          gain: baseVol * 0.75,
          attack: 0.002,
        });
        playNoiseBurst(audio, sfxGain, {
          duration: 0.055,
          gain: baseVol * 0.65,
          filterType: 'bandpass',
          freq: jitter(920, 0.12),
          q: 1.8,
        });
      } else {
        // Metal stairs / 2F grating: hollow clank + subtle metallic ring
        playNoiseBurst(audio, sfxGain, {
          duration: 0.07,
          gain: baseVol * 0.85,
          filterType: 'bandpass',
          freq: jitter(2100, 0.12),
          q: 2.8,
        });
        playTone(audio, sfxGain, {
          duration: 0.095,
          type: 'triangle',
          freqStart: jitter(390, 0.08),
          freqEnd: 280,
          gain: baseVol * 0.42,
          attack: 0.002,
        });
      }
    },

    playBodyDragScrape(surface) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'body_drag', {
          gain: 0.13,
          rate: surface === 'metal' ? 1.08 : 0.94,
          rateJitter: 0.08,
          lowpass: 1450,
        })
      ) {
        return;
      }
      const freq = surface === 'metal' ? 1150 : surface === 'concrete' ? 680 : 540;
      playNoiseBurst(audio, sfxGain, {
        duration: 0.24,
        gain: jitter(0.05, 0.1),
        filterType: 'bandpass',
        freq: jitter(freq, 0.1),
        freqEnd: freq * 0.72,
        q: 1.4,
        attack: 0.04,
      });
    },

    playSilencedShot() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'silenced_pistol', {
          gain: 0.62,
          rateJitter: 0.05,
        })
      ) {
        return;
      }
      // Tight pneumatic thwip
      playTone(audio, sfxGain, {
        duration: 0.075,
        type: 'sine',
        freqStart: jitter(420, 0.06),
        freqEnd: 78,
        gain: 0.22,
        attack: 0.002,
      });
      playNoiseBurst(audio, sfxGain, {
        duration: 0.065,
        gain: 0.16,
        filterType: 'bandpass',
        freq: jitter(2600, 0.08),
        freqEnd: 900,
        q: 1.4,
        attack: 0.002,
      });
      // Delayed brass casing clink
      playTone(audio, sfxGain, {
        startOffset: 0.19,
        duration: 0.055,
        type: 'sine',
        freqStart: jitter(4100, 0.06),
        freqEnd: 3750,
        gain: 0.024,
        attack: 0.002,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.27,
        duration: 0.04,
        type: 'sine',
        freqStart: jitter(4600, 0.06),
        freqEnd: 4200,
        gain: 0.014,
        attack: 0.002,
      });
    },

    playLoudPistolShot() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'guard_shot', {
          gain: 0.68,
          rate: 0.96,
          rateJitter: 0.06,
        })
      ) {
        return;
      }
      playNoiseBurst(audio, sfxGain, {
        duration: 0.18,
        gain: 0.28,
        filterType: 'lowpass',
        freq: 3900,
        freqEnd: 380,
        attack: 0.002,
      });
      playTone(audio, sfxGain, {
        duration: 0.14,
        type: 'sawtooth',
        freqStart: jitter(165, 0.07),
        freqEnd: 44,
        gain: 0.22,
        attack: 0.002,
        lowpass: 480,
      });
    },

    playDryFire() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'dry_fire', {
          gain: 0.42,
          rateJitter: 0.06,
        })
      ) {
        return;
      }
      playTone(audio, sfxGain, {
        duration: 0.032,
        type: 'triangle',
        freqStart: jitter(1850, 0.06),
        freqEnd: 640,
        gain: 0.08,
        attack: 0.001,
      });
    },

    playAmmoPickup() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      const playedBrass = playSample(audio, sfxGain, 'brass_clink', {
        gain: 0.34,
        rate: 1.18,
        rateJitter: 0.06,
      });
      const playedCloth = playSample(audio, sfxGain, 'cloth_rustle', {
        gain: 0.22,
        rate: 1.08,
        rateJitter: 0.05,
      });
      if (playedBrass || playedCloth) return;
      playTone(audio, sfxGain, {
        duration: 0.065,
        type: 'sine',
        freqStart: 1320,
        freqEnd: 1760,
        gain: 0.06,
        attack: 0.002,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.05,
        duration: 0.09,
        type: 'triangle',
        freqStart: 2240,
        freqEnd: 1980,
        gain: 0.045,
        attack: 0.002,
      });
    },

    playKillConfirm(heavy = false) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playTone(audio, sfxGain, {
        duration: heavy ? 0.19 : 0.13,
        type: 'sine',
        freqStart: heavy ? 112 : 132,
        freqEnd: heavy ? 32 : 42,
        gain: heavy ? 0.28 : 0.18,
        attack: 0.002,
      });
      playNoiseBurst(audio, sfxGain, {
        duration: heavy ? 0.09 : 0.055,
        gain: heavy ? 0.14 : 0.08,
        filterType: 'lowpass',
        freq: heavy ? 980 : 1200,
        freqEnd: 220,
        attack: 0.001,
      });
    },

    playGuardShot() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'guard_shot', {
          gain: 0.72,
          rateJitter: 0.05,
        })
      ) {
        return;
      }
      playNoiseBurst(audio, sfxGain, {
        duration: 0.16,
        gain: 0.24,
        filterType: 'lowpass',
        freq: 3600,
        freqEnd: 420,
        attack: 0.002,
      });
      playTone(audio, sfxGain, {
        duration: 0.13,
        type: 'sawtooth',
        freqStart: jitter(180, 0.08),
        freqEnd: 48,
        gain: 0.19,
        attack: 0.002,
        lowpass: 450,
      });
    },

    playBulletImpact(kind) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (kind === 'camera') {
        playSample(audio, sfxGain, 'emp_zap', { gain: 0.42, rate: 1.25, duration: 0.3 });
        const hitMetal = playSample(audio, sfxGain, 'bullet_impact_metal', { gain: 0.48, rateJitter: 0.08 });
        if (hitMetal || sampleBuffers.has('bullet_impact')) return;
        // Glass pop + electrical fizz
        playNoiseBurst(audio, sfxGain, {
          duration: 0.18,
          gain: 0.16,
          filterType: 'highpass',
          freq: 2400,
          attack: 0.002,
        });
        playTone(audio, sfxGain, {
          duration: 0.22,
          type: 'sawtooth',
          freqStart: 620,
          freqEnd: 110,
          gain: 0.08,
          attack: 0.003,
          lowpass: 1400,
        });
      } else if (kind === 'guard') {
        if (playSample(audio, sfxGain, 'body_fall', { gain: 0.28, rate: 1.25, duration: 0.22 })) {
          return;
        }
        playTone(audio, sfxGain, {
          duration: 0.09,
          type: 'sine',
          freqStart: 130,
          freqEnd: 48,
          gain: 0.14,
          attack: 0.002,
        });
      } else {
        if (playSample(audio, sfxGain, 'bullet_impact', { gain: 0.42, rateJitter: 0.1 })) {
          return;
        }
        playNoiseBurst(audio, sfxGain, {
          duration: 0.055,
          gain: 0.075,
          filterType: 'bandpass',
          freq: jitter(1900, 0.15),
          q: 2.2,
        });
      }
    },

    playTakedown() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'takedown', { gain: 0.56, rateJitter: 0.06 })) {
        return;
      }
      // Cloth grapple whoosh + muted impact
      playNoiseBurst(audio, sfxGain, {
        duration: 0.14,
        gain: 0.12,
        filterType: 'bandpass',
        freq: 620,
        freqEnd: 280,
        q: 1.0,
        attack: 0.01,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.05,
        duration: 0.14,
        type: 'sine',
        freqStart: 115,
        freqEnd: 40,
        gain: 0.18,
        attack: 0.004,
      });
    },

    playBodyFall(surface) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'body_fall', {
          gain: 0.52,
          rate: surface === 'metal' ? 1.12 : 0.96,
          rateJitter: 0.06,
        })
      ) {
        return;
      }
      playTone(audio, sfxGain, {
        duration: 0.18,
        type: 'sine',
        freqStart: surface === 'metal' ? 115 : 85,
        freqEnd: 34,
        gain: 0.14,
        attack: 0.005,
      });
      playNoiseBurst(audio, sfxGain, {
        duration: 0.14,
        gain: 0.09,
        filterType: 'lowpass',
        freq: surface === 'metal' ? 1400 : 620,
        attack: 0.004,
      });
    },

    playHideBody(kind) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'hide_locker', {
          gain: kind === 'locker' ? 0.55 : 0.48,
          rate: kind === 'locker' ? 1.0 : 0.78,
          lowpass: kind === 'dumpster' ? 1200 : undefined,
        })
      ) {
        return;
      }
      if (kind === 'locker') {
        // Metallic locker door clunk + latch
        playTone(audio, sfxGain, {
          duration: 0.14,
          type: 'triangle',
          freqStart: 220,
          freqEnd: 78,
          gain: 0.15,
          attack: 0.003,
        });
        playNoiseBurst(audio, sfxGain, {
          duration: 0.11,
          gain: 0.11,
          filterType: 'bandpass',
          freq: 1450,
          q: 2.4,
        });
        playTone(audio, sfxGain, {
          startOffset: 0.08,
          duration: 0.045,
          type: 'square',
          freqStart: 1200,
          freqEnd: 820,
          gain: 0.035,
          attack: 0.002,
          lowpass: 1800,
        });
      } else {
        // Heavy dumpster lid thud
        playTone(audio, sfxGain, {
          duration: 0.22,
          type: 'sine',
          freqStart: 135,
          freqEnd: 46,
          gain: 0.19,
          attack: 0.004,
        });
        playNoiseBurst(audio, sfxGain, {
          duration: 0.16,
          gain: 0.12,
          filterType: 'bandpass',
          freq: 780,
          freqEnd: 320,
          q: 1.6,
        });
      }
    },

    playLureThrow() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'cloth_rustle', { gain: 0.28, duration: 0.25, rate: 1.25 })) {
        return;
      }
      playNoiseBurst(audio, sfxGain, {
        duration: 0.1,
        gain: 0.065,
        filterType: 'bandpass',
        freq: 900,
        freqEnd: 420,
        q: 1.0,
        attack: 0.015,
      });
    },

    playLureImpact(surface) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      const base = surface === 'metal' ? 2800 : 2300;
      // Crisp metallic clink + bounce
      playTone(audio, sfxGain, {
        duration: 0.11,
        type: 'sine',
        freqStart: jitter(base, 0.05),
        freqEnd: base * 0.94,
        gain: 0.1,
        attack: 0.002,
      });
      playTone(audio, sfxGain, {
        duration: 0.09,
        type: 'triangle',
        freqStart: jitter(base * 1.48, 0.05),
        freqEnd: base * 1.42,
        gain: 0.05,
        attack: 0.002,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.095,
        duration: 0.075,
        type: 'sine',
        freqStart: jitter(base * 1.06, 0.05),
        freqEnd: base,
        gain: 0.055,
        attack: 0.002,
      });
    },

    playTerminalDisable() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playTone(audio, sfxGain, {
        duration: 0.16,
        type: 'sine',
        freqStart: 780,
        freqEnd: 520,
        gain: 0.09,
        attack: 0.005,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.13,
        duration: 0.24,
        type: 'sine',
        freqStart: 520,
        freqEnd: 260,
        gain: 0.08,
        attack: 0.005,
      });
    },

    playKeyUnlock() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      // Deadbolt click + subtle noir confirmation chime
      playNoiseBurst(audio, sfxGain, {
        duration: 0.045,
        gain: 0.09,
        filterType: 'bandpass',
        freq: 2200,
        q: 2.5,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.05,
        duration: 0.35,
        type: 'triangle',
        freqStart: 523.25,
        freqEnd: 523.25,
        gain: 0.065,
        attack: 0.01,
        lowpass: 1400,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.14,
        duration: 0.42,
        type: 'triangle',
        freqStart: 659.25,
        freqEnd: 659.25,
        gain: 0.06,
        attack: 0.01,
        lowpass: 1600,
      });
    },

    playBriefcasePickup() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playTone(audio, sfxGain, {
        duration: 0.09,
        type: 'sine',
        freqStart: 160,
        freqEnd: 74,
        gain: 0.13,
        attack: 0.004,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.06,
        duration: 0.05,
        type: 'square',
        freqStart: 1600,
        freqEnd: 1100,
        gain: 0.045,
        attack: 0.002,
        lowpass: 2400,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.13,
        duration: 0.45,
        type: 'triangle',
        freqStart: 440,
        freqEnd: 440,
        gain: 0.055,
        attack: 0.015,
        lowpass: 1200,
      });
    },

    playRadioCheckIn(distance) {
      if (distance > 18) return;
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      const atten = Math.max(0.12, 1 - distance / 18);
      if (playSample(audio, sfxGain, 'radio_click', { gain: 0.28 * atten, rateJitter: 0.06 })) {
        return;
      }
      // Quiet walkie static squelch + crisp two-pip chirp
      playNoiseBurst(audio, sfxGain, {
        duration: 0.16,
        gain: 0.032 * atten,
        filterType: 'bandpass',
        freq: jitter(1850, 0.08),
        q: 2.2,
        attack: 0.008,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.02,
        duration: 0.055,
        type: 'sine',
        freqStart: 1040,
        freqEnd: 1040,
        gain: 0.04 * atten,
        attack: 0.004,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.095,
        duration: 0.06,
        type: 'sine',
        freqStart: 1320,
        freqEnd: 1280,
        gain: 0.038 * atten,
        attack: 0.004,
      });
    },

    playRadioMissedDispatch() {
      const audio = canSpawnVoice();
      if (!audio || !tensionGain) return;
      if (playSample(audio, tensionGain, 'radio_static', { gain: 0.38, rateJitter: 0.05 })) {
        return;
      }
      // Urgent static burst + double-tone dispatch chime
      playNoiseBurst(audio, tensionGain, {
        duration: 0.24,
        gain: 0.065,
        filterType: 'bandpass',
        freq: 1650,
        freqEnd: 1250,
        q: 1.8,
        attack: 0.008,
      });
      playTone(audio, tensionGain, {
        startOffset: 0.06,
        duration: 0.14,
        type: 'triangle',
        freqStart: 587.33,
        freqEnd: 587.33,
        gain: 0.085,
        attack: 0.008,
        lowpass: 1500,
      });
      playTone(audio, tensionGain, {
        startOffset: 0.22,
        duration: 0.22,
        type: 'triangle',
        freqStart: 440,
        freqEnd: 415.3,
        gain: 0.08,
        attack: 0.008,
        lowpass: 1400,
      });
    },

    playEmpDartFire() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'emp_zap', { gain: 0.42, rate: 1.35, duration: 0.28 })) {
        return;
      }
      // Suppressed electric zzip + micro click
      playTone(audio, sfxGain, {
        duration: 0.12,
        type: 'triangle',
        freqStart: jitter(1800, 0.05),
        freqEnd: 260,
        gain: 0.14,
        attack: 0.002,
      });
      playNoiseBurst(audio, sfxGain, {
        duration: 0.065,
        gain: 0.09,
        filterType: 'highpass',
        freq: 2800,
        attack: 0.002,
      });
    },

    playEmpCameraLoop() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'emp_zap', { gain: 0.52, rate: 0.92 })) {
        return;
      }
      // Digital scramble downward warble + clean cyan lock tone
      playTone(audio, sfxGain, {
        duration: 0.18,
        type: 'sawtooth',
        freqStart: 920,
        freqEnd: 210,
        gain: 0.08,
        attack: 0.004,
        lowpass: 1800,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.14,
        duration: 0.22,
        type: 'sine',
        freqStart: 880,
        freqEnd: 1174.66,
        gain: 0.065,
        attack: 0.008,
      });
    },

    playCameraReboot() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playTone(audio, sfxGain, {
        duration: 0.1,
        type: 'sine',
        freqStart: 520,
        freqEnd: 640,
        gain: 0.048,
        attack: 0.006,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.12,
        duration: 0.14,
        type: 'sine',
        freqStart: 780,
        freqEnd: 880,
        gain: 0.052,
        attack: 0.006,
      });
    },

    playSmokeThrow() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playNoiseBurst(audio, sfxGain, {
        duration: 0.13,
        gain: 0.085,
        filterType: 'bandpass',
        freq: 680,
        freqEnd: 310,
        q: 1.0,
        attack: 0.018,
      });
    },

    playSmokeDeploy() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      // Metallic canister clink + pressurized gas hiss sweep
      playTone(audio, sfxGain, {
        duration: 0.085,
        type: 'sine',
        freqStart: jitter(1950, 0.05),
        freqEnd: 1620,
        gain: 0.085,
        attack: 0.002,
      });
      playNoiseBurst(audio, sfxGain, {
        startOffset: 0.04,
        duration: 0.65,
        gain: 0.13,
        filterType: 'bandpass',
        freq: 2200,
        freqEnd: 740,
        q: 0.85,
        attack: 0.05,
      });
    },

    playPlayerHit() {
      const audio = canSpawnVoice();
      if (!audio || !tensionGain) return;
      playTone(audio, tensionGain, {
        duration: 0.22,
        type: 'sine',
        freqStart: 140,
        freqEnd: 42,
        gain: 0.24,
        attack: 0.003,
      });
      playNoiseBurst(audio, tensionGain, {
        duration: 0.12,
        gain: 0.16,
        filterType: 'lowpass',
        freq: 950,
      });
    },

    playPlayerDown() {
      const audio = canSpawnVoice();
      if (!audio || !tensionGain) return;
      playTone(audio, tensionGain, {
        duration: 0.9,
        type: 'sawtooth',
        freqStart: 98,
        freqEnd: 36,
        gain: 0.18,
        attack: 0.01,
        lowpass: 340,
      });
      playTone(audio, tensionGain, {
        duration: 0.85,
        type: 'sine',
        freqStart: 65,
        freqEnd: 30,
        gain: 0.22,
        attack: 0.01,
      });
    },

    playBreakerCut() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      // Heavy lever clunk
      playTone(audio, sfxGain, {
        duration: 0.09,
        type: 'square',
        freqStart: 190,
        freqEnd: 58,
        gain: 0.12,
        attack: 0.002,
        lowpass: 620,
      });
      // Spark snap
      playNoiseBurst(audio, sfxGain, {
        startOffset: 0.04,
        duration: 0.12,
        gain: 0.11,
        filterType: 'highpass',
        freq: 2600,
        q: 1.2,
      });
      // Electrical grid spin-down whine
      playTone(audio, sfxGain, {
        startOffset: 0.06,
        duration: 0.55,
        type: 'sawtooth',
        freqStart: 420,
        freqEnd: 52,
        gain: 0.075,
        attack: 0.015,
        lowpass: 900,
      });
    },

    playFocusDepleted() {
      const audio = canSpawnVoice();
      if (!audio || !tensionGain) return;
      playTone(audio, tensionGain, {
        duration: 0.24,
        type: 'sine',
        freqStart: 165,
        freqEnd: 68,
        gain: 0.095,
        attack: 0.01,
        lowpass: 420,
      });
    },

    playBrassClink(surface) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (
        playSample(audio, sfxGain, 'brass_clink', {
          gain: 0.24,
          rate: surface === 'metal' ? 1.15 : surface === 'concrete' ? 1.0 : 0.88,
          rateJitter: 0.08,
        })
      ) {
        return;
      }
      const baseFreq = surface === 'metal' ? 4200 : surface === 'concrete' ? 3550 : 2850;
      playTone(audio, sfxGain, {
        startOffset: 0.22,
        duration: 0.045,
        type: 'sine',
        freqStart: jitter(baseFreq, 0.08),
        gain: 0.022,
        attack: 0.001,
      });
      playTone(audio, sfxGain, {
        startOffset: 0.31,
        duration: 0.032,
        type: 'triangle',
        freqStart: jitter(baseFreq * 1.12, 0.08),
        gain: 0.014,
        attack: 0.001,
      });
    },

    playGarbleBlip(voice, volumeScale = 1) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      const profile = VOICE_PROFILES[voice];
      const now = audio.currentTime;
      const freqStart =
        profile.baseFreq + (Math.random() * 2 - 1) * profile.variance;
      const freqEnd = freqStart * (0.9 + Math.random() * 0.2);

      const osc = audio.createOscillator();
      osc.type = profile.wave;
      osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(36, freqEnd),
        now + profile.duration,
      );

      const lp = audio.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = profile.lowpass;

      const g = audio.createGain();
      const peak = Math.max(0.005, profile.gain * Math.max(0, Math.min(1.5, volumeScale)));
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + profile.duration);

      osc.connect(lp);
      if (profile.highpass) {
        const hp = audio.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = profile.highpass;
        lp.connect(hp);
        hp.connect(g);
      } else {
        lp.connect(g);
      }
      g.connect(sfxGain);

      trackNode(osc);
      osc.start(now);
      osc.stop(now + profile.duration + 0.015);
    },

    playPaperRustle() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'paper_rustle', { gain: 0.48, rateJitter: 0.08 })) {
        return;
      }
      playNoiseBurst(audio, sfxGain, {
        duration: 0.16,
        gain: 0.07,
        filterType: 'bandpass',
        freq: 2200,
        q: 1.4,
      });
    },

    playBagCrinkle() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'bag_crinkle', { gain: 0.62, rateJitter: 0.04 })) {
        return;
      }
      playNoiseBurst(audio, sfxGain, {
        duration: 0.45,
        gain: 0.14,
        filterType: 'highpass',
        freq: 1900,
        q: 1.1,
      });
    },

    playCrtStatic() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'crt_static', { gain: 0.55, rateJitter: 0.02 })) {
        return;
      }
      playNoiseBurst(audio, sfxGain, {
        duration: 0.65,
        gain: 0.16,
        filterType: 'bandpass',
        freq: 2600,
        q: 0.6,
      });
    },

    playRadioClick() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'radio_click', { gain: 0.38, rateJitter: 0.04 })) {
        return;
      }
      playTone(audio, sfxGain, {
        duration: 0.035,
        type: 'square',
        freqStart: 1320,
        freqEnd: 740,
        gain: 0.055,
        attack: 0.002,
        lowpass: 2400,
      });
    },

    playRadioStatic() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'radio_static', { gain: 0.34, rateJitter: 0.03 })) {
        return;
      }
      playNoiseBurst(audio, sfxGain, {
        duration: 0.28,
        gain: 0.055,
        filterType: 'bandpass',
        freq: 2100,
        q: 1.5,
      });
    },

    playWireSnip() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playTone(audio, sfxGain, {
        duration: 0.08,
        type: 'sawtooth',
        freqStart: 2200,
        freqEnd: 780,
        gain: 0.075,
        attack: 0.002,
        lowpass: 4200,
      });
      playNoiseBurst(audio, sfxGain, {
        duration: 0.06,
        gain: 0.08,
        filterType: 'highpass',
        freq: 2600,
      });
    },

    playLighterFlick() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playNoiseBurst(audio, sfxGain, {
        duration: 0.075,
        gain: 0.07,
        filterType: 'bandpass',
        freq: 3200,
        q: 2.2,
      });
    },

    playFuseSizzle() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playNoiseBurst(audio, sfxGain, {
        duration: 0.85,
        gain: 0.045,
        filterType: 'bandpass',
        freq: 4200,
        freqEnd: 2800,
        q: 1.4,
      });
    },

    playSmallExplosion() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      if (playSample(audio, sfxGain, 'explosion_small', { gain: 0.82, rateJitter: 0.04 })) {
        return;
      }
      playTone(audio, sfxGain, {
        duration: 0.55,
        type: 'sine',
        freqStart: 120,
        freqEnd: 28,
        gain: 0.34,
        attack: 0.004,
      });
      playNoiseBurst(audio, sfxGain, {
        duration: 0.65,
        gain: 0.25,
        filterType: 'lowpass',
        freq: 1400,
        freqEnd: 220,
      });
    },

    playFirstAidHeal() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playSample(audio, sfxGain, 'cloth_rustle', { gain: 0.32, rateJitter: 0.05 });
      playTone(audio, sfxGain, {
        duration: 0.32,
        type: 'triangle',
        freqStart: 392,
        freqEnd: 587.3,
        gain: 0.055,
        attack: 0.04,
        lowpass: 1400,
      });
    },

    playMercyHush() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playSample(audio, sfxGain, 'cloth_rustle', { gain: 0.22, rate: 0.78, lowpass: 950 });
      playNoiseBurst(audio, sfxGain, {
        duration: 0.55,
        gain: 0.032,
        filterType: 'lowpass',
        freq: 620,
        freqEnd: 240,
      });
    },

    playSniperShot() {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playSample(audio, sfxGain, 'silenced_pistol', { gain: 0.78, rate: 0.74, lowpass: 2400 });
      playTone(audio, sfxGain, {
        duration: 0.16,
        type: 'sine',
        freqStart: 165,
        freqEnd: 46,
        gain: 0.18,
        attack: 0.003,
      });
    },

    playDroneToggle(active) {
      const audio = canSpawnVoice();
      if (!audio || !sfxGain) return;
      playTone(audio, sfxGain, {
        duration: 0.14,
        type: 'triangle',
        freqStart: active ? 420 : 680,
        freqEnd: active ? 760 : 340,
        gain: 0.05,
        attack: 0.01,
        lowpass: 1800,
      });
    },

    setCutsceneBgmDuck(mode) {
      cutsceneBgmDuck = mode;
      if (mode === 'silence') {
        if (stealthBgm) stealthBgm.volume = 0;
        if (tenseBgm) tenseBgm.volume = 0;
        if (m3CalmBgm) m3CalmBgm.volume = 0;
        if (m3MidBgm) m3MidBgm.volume = 0;
        if (m3AlertBgm) m3AlertBgm.volume = 0;
        if (m1CalmBgm) m1CalmBgm.volume = 0;
        if (m1TenseBgm) m1TenseBgm.volume = 0;
        if (m4CalmBgm) m4CalmBgm.volume = 0;
        if (m4TenseBgm) m4TenseBgm.volume = 0;
        if (m5StealthBgm) m5StealthBgm.volume = 0;
        if (m5VossBgm) m5VossBgm.volume = 0;
        if (m5EscapeBgm) m5EscapeBgm.volume = 0;
        if (horrorBgm) horrorBgm.volume = 0;
        if (completeBgm) completeBgm.volume = 0;
      }
    },

    playExtraction(rating, suppressCompleteBgm = false) {
      completeBgmPlaying = !suppressCompleteBgm;
      ensureBgmElements();
      if (!suppressCompleteBgm) {
        pauseAllMissionStems();
      }
      if (completeBgm && !suppressCompleteBgm && bgmUnlocked && !muted) {
        completeBgm.currentTime = 0;
        void completeBgm.play().catch(() => {});
      } else if (suppressCompleteBgm && completeBgm) {
        completeBgm.pause();
        completeBgm.volume = 0;
      }
      const audio = canSpawnVoice();
      if (!audio || !tensionGain) return;
      if (rating === 'no_trace') {
        // Cool noir major-9th stealth resolution
        const notes = [293.66, 369.99, 440, 554.37];
        notes.forEach((freq, idx) => {
          playTone(audio, tensionGain!, {
            startOffset: idx * 0.09,
            duration: 1.15 - idx * 0.1,
            type: 'triangle',
            freqStart: freq,
            gain: 0.065,
            attack: 0.025,
            lowpass: 1800,
          });
        });
      } else if (rating === 'unseen') {
        // Muted minor stealth resolution
        const notes = [261.63, 311.13, 392.0];
        notes.forEach((freq, idx) => {
          playTone(audio, tensionGain!, {
            startOffset: idx * 0.1,
            duration: 1.0,
            type: 'triangle',
            freqStart: freq,
            gain: 0.06,
            attack: 0.025,
            lowpass: 1400,
          });
        });
      } else {
        // Tense low compromised sting
        playTone(audio, tensionGain, {
          duration: 0.9,
          type: 'sawtooth',
          freqStart: 130.8,
          freqEnd: 110,
          gain: 0.09,
          attack: 0.02,
          lowpass: 620,
        });
        playTone(audio, tensionGain, {
          startOffset: 0.12,
          duration: 0.8,
          type: 'triangle',
          freqStart: 155.56,
          freqEnd: 146.8,
          gain: 0.06,
          attack: 0.02,
          lowpass: 700,
        });
      }
    },

    dispose() {
      disposed = true;
      stopAlarmLoop();
      try {
        rainSource?.stop();
        realRainSource?.stop();
        humOsc1?.stop();
        humOsc2?.stop();
        genOsc1?.stop();
        genOsc2?.stop();
        realGenSource?.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      rainSource = null;
      realRainSource = null;
      humOsc1 = null;
      humOsc2 = null;
      genOsc1 = null;
      genOsc2 = null;
      realGenSource = null;
      sampleBuffers.clear();
      if (stealthBgm) {
        stealthBgm.pause();
        stealthBgm.src = '';
        stealthBgm = null;
      }
      if (tenseBgm) {
        tenseBgm.pause();
        tenseBgm.src = '';
        tenseBgm = null;
      }
      if (m3CalmBgm) {
        m3CalmBgm.pause();
        m3CalmBgm.src = '';
        m3CalmBgm = null;
      }
      if (m3MidBgm) {
        m3MidBgm.pause();
        m3MidBgm.src = '';
        m3MidBgm = null;
      }
      if (m3AlertBgm) {
        m3AlertBgm.pause();
        m3AlertBgm.src = '';
        m3AlertBgm = null;
      }
      if (m1CalmBgm) {
        m1CalmBgm.pause();
        m1CalmBgm.src = '';
        m1CalmBgm = null;
      }
      if (m1TenseBgm) {
        m1TenseBgm.pause();
        m1TenseBgm.src = '';
        m1TenseBgm = null;
      }
      if (m4CalmBgm) {
        m4CalmBgm.pause();
        m4CalmBgm.src = '';
        m4CalmBgm = null;
      }
      if (m4TenseBgm) {
        m4TenseBgm.pause();
        m4TenseBgm.src = '';
        m4TenseBgm = null;
      }
      if (m5StealthBgm) {
        m5StealthBgm.pause();
        m5StealthBgm.src = '';
        m5StealthBgm = null;
      }
      if (m5VossBgm) {
        m5VossBgm.pause();
        m5VossBgm.src = '';
        m5VossBgm = null;
      }
      if (m5EscapeBgm) {
        m5EscapeBgm.pause();
        m5EscapeBgm.src = '';
        m5EscapeBgm = null;
      }
      if (horrorBgm) {
        horrorBgm.pause();
        horrorBgm.src = '';
        horrorBgm = null;
      }
      if (completeBgm) {
        completeBgm.pause();
        completeBgm.src = '';
        completeBgm = null;
      }
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
