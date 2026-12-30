import type { VoiceId } from '../types/compound';

export type DialogueTone = 'normal' | 'radio' | 'whisper' | 'ominous';
export type DialogueSfx = 'radio_click' | 'bag_crinkle' | 'crt_static';

export type DialogueAnchor =
  | { kind: 'player' }
  | { kind: 'guard'; guardId: string }
  | { kind: 'world'; x: number; y: number; z: number }
  | { kind: 'screen' };

export interface DialogueLine {
  id?: string;
  speaker: string;
  voice: VoiceId;
  text: string;
  anchor: DialogueAnchor;
  charsPerSec?: number;
  holdSec?: number;
  pauseBeforeSec?: number;
  tone?: DialogueTone;
  sfxBefore?: DialogueSfx;
}

export interface ActiveDialogueView {
  channel: 'story' | 'ambient';
  speaker: string;
  voice: VoiceId;
  fullText: string;
  visibleText: string;
  revealed: boolean;
  anchor: DialogueAnchor;
  tone: DialogueTone;
  opacity: number;
}

export interface DialogueTickResult {
  garbleVoices: VoiceId[];
  sfxEvents: DialogueSfx[];
  storyCompleted: boolean;
}

export interface DialogueController {
  enqueueStory(lines: readonly DialogueLine[]): void;
  clearStory(): void;
  isStoryActive(): boolean;
  /** First call finishes typing the current line; second call advances to the next line. */
  advanceOrSkipStory(): void;
  skipAllStory(): void;
  playAmbient(lines: readonly DialogueLine[], metaId?: string): void;
  clearAmbient(): void;
  isAmbientActive(): boolean;
  readonly activeAmbientId: string | null;
  update(dt: number): DialogueTickResult;
  getActiveViews(): ActiveDialogueView[];
  reset(): void;
}

const DEFAULT_CHARS_PER_SEC = 22;
const DEFAULT_HOLD_SEC = 3.1;
const FADE_OUT_SEC = 0.35;

interface ChannelState {
  queue: DialogueLine[];
  current: DialogueLine | null;
  pauseElapsed: number;
  charProgress: number;
  lastRenderedChars: number;
  holdElapsed: number;
  sfxFired: boolean;
  charsSinceGarble: number;
  metaId: string | null;
}

function createChannel(): ChannelState {
  return {
    queue: [],
    current: null,
    pauseElapsed: 0,
    charProgress: 0,
    lastRenderedChars: 0,
    holdElapsed: 0,
    sfxFired: false,
    charsSinceGarble: 0,
    metaId: null,
  };
}

function defaultCharsPerSecForVoice(voice: VoiceId): number {
  if (voice === 'ghost_quiet' || voice === 'voss_cold') return 16;
  if (voice === 'voss_distorted') return 15;
  if (voice === 'guard_whisper') return 18;
  if (voice === 'commander_shaky') return 28;
  if (voice === 'hassan') return 23;
  return DEFAULT_CHARS_PER_SEC;
}

function isSpeakableChar(ch: string): boolean {
  return /[A-Za-z0-9]/.test(ch);
}

function startNext(ch: ChannelState): boolean {
  if (ch.queue.length === 0) {
    ch.current = null;
    ch.pauseElapsed = 0;
    ch.charProgress = 0;
    ch.lastRenderedChars = 0;
    ch.holdElapsed = 0;
    ch.sfxFired = false;
    ch.charsSinceGarble = 0;
    ch.metaId = null;
    return false;
  }
  ch.current = ch.queue.shift()!;
  ch.pauseElapsed = 0;
  ch.charProgress = 0;
  ch.lastRenderedChars = 0;
  ch.holdElapsed = 0;
  ch.sfxFired = false;
  ch.charsSinceGarble = 1; // Trigger blip quickly on first speakable character
  return true;
}

function stepChannel(
  ch: ChannelState,
  dt: number,
  outVoices: VoiceId[],
  outSfx: DialogueSfx[],
): boolean {
  if (!ch.current) return false;
  const line = ch.current;
  const pauseBefore = Math.max(0, line.pauseBeforeSec ?? 0);
  if (ch.pauseElapsed < pauseBefore) {
    ch.pauseElapsed += dt;
    if (ch.pauseElapsed < pauseBefore) {
      return false;
    }
  }

  if (!ch.sfxFired) {
    ch.sfxFired = true;
    if (line.sfxBefore) {
      outSfx.push(line.sfxBefore);
    }
  }

  const cps = Math.max(4, line.charsPerSec ?? defaultCharsPerSecForVoice(line.voice));
  const totalLen = line.text.length;

  if (ch.lastRenderedChars < totalLen) {
    ch.charProgress = Math.min(totalLen, ch.charProgress + cps * dt);
    const nextChars = Math.floor(ch.charProgress);
    if (nextChars > ch.lastRenderedChars) {
      const slice = line.text.slice(ch.lastRenderedChars, nextChars);
      let shouldBlip = false;
      for (const c of slice) {
        if (isSpeakableChar(c)) {
          ch.charsSinceGarble += 1;
          if (ch.charsSinceGarble >= 2) {
            ch.charsSinceGarble = 0;
            shouldBlip = true;
          }
        }
      }
      if (shouldBlip) {
        outVoices.push(line.voice);
      }
      ch.lastRenderedChars = nextChars;
    }
    return false;
  }

  const holdSec = Math.max(0.1, line.holdSec ?? DEFAULT_HOLD_SEC);
  ch.holdElapsed += dt;
  if (ch.holdElapsed >= holdSec) {
    const hadMore = startNext(ch);
    return !hadMore;
  }
  return false;
}

function buildView(
  channel: 'story' | 'ambient',
  ch: ChannelState,
): ActiveDialogueView | null {
  if (!ch.current) return null;
  const line = ch.current;
  const pauseBefore = Math.max(0, line.pauseBeforeSec ?? 0);
  if (ch.pauseElapsed < pauseBefore) return null;

  const totalLen = line.text.length;
  const revealed = ch.lastRenderedChars >= totalLen;
  const holdSec = Math.max(0.1, line.holdSec ?? DEFAULT_HOLD_SEC);
  const remaining = holdSec - ch.holdElapsed;
  const opacity = revealed && remaining < FADE_OUT_SEC
    ? Math.max(0, Math.min(1, remaining / FADE_OUT_SEC))
    : 1;

  return {
    channel,
    speaker: line.speaker,
    voice: line.voice,
    fullText: line.text,
    visibleText: line.text.slice(0, ch.lastRenderedChars),
    revealed,
    anchor: line.anchor,
    tone: line.tone ?? 'normal',
    opacity,
  };
}

export function createDialogueController(): DialogueController {
  const story = createChannel();
  const ambient = createChannel();

  const clearChannel = (ch: ChannelState) => {
    ch.queue.length = 0;
    ch.current = null;
    ch.pauseElapsed = 0;
    ch.charProgress = 0;
    ch.lastRenderedChars = 0;
    ch.holdElapsed = 0;
    ch.sfxFired = false;
    ch.charsSinceGarble = 0;
    ch.metaId = null;
  };

  return {
    enqueueStory(lines) {
      if (lines.length === 0) return;
      for (const line of lines) {
        story.queue.push(line);
      }
      if (!story.current) {
        startNext(story);
      }
    },

    clearStory() {
      clearChannel(story);
    },

    isStoryActive() {
      return story.current !== null || story.queue.length > 0;
    },

    advanceOrSkipStory() {
      if (!story.current) return;
      const pauseBefore = Math.max(0, story.current.pauseBeforeSec ?? 0);
      if (story.pauseElapsed < pauseBefore) {
        story.pauseElapsed = pauseBefore;
        return;
      }
      if (story.lastRenderedChars < story.current.text.length) {
        story.charProgress = story.current.text.length;
        story.lastRenderedChars = story.current.text.length;
        return;
      }
      startNext(story);
    },

    skipAllStory() {
      clearChannel(story);
    },

    playAmbient(lines, metaId) {
      if (lines.length === 0) return;
      clearChannel(ambient);
      ambient.metaId = metaId ?? null;
      for (const line of lines) {
        ambient.queue.push(line);
      }
      startNext(ambient);
    },

    clearAmbient() {
      clearChannel(ambient);
    },

    isAmbientActive() {
      return ambient.current !== null || ambient.queue.length > 0;
    },

    get activeAmbientId() {
      return ambient.metaId;
    },

    update(dt: number): DialogueTickResult {
      const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
      const garbleVoices: VoiceId[] = [];
      const sfxEvents: DialogueSfx[] = [];
      const storyCompleted = stepChannel(story, safeDt, garbleVoices, sfxEvents);
      stepChannel(ambient, safeDt, garbleVoices, sfxEvents);
      return { garbleVoices, sfxEvents, storyCompleted };
    },

    getActiveViews(): ActiveDialogueView[] {
      const views: ActiveDialogueView[] = [];
      const storyView = buildView('story', story);
      if (storyView) views.push(storyView);
      const ambientView = buildView('ambient', ambient);
      if (ambientView) views.push(ambientView);
      return views;
    },

    reset() {
      clearChannel(story);
      clearChannel(ambient);
    },
  };
}
