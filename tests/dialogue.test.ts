import { describe, expect, it } from 'vitest';
import { createDialogueController } from '../src/game/dialogue';

describe('dialogue controller', () => {
  it('types text progressively, emits garble blips and sfxBefore, and completes after holdSec', () => {
    const ctrl = createDialogueController();
    ctrl.enqueueStory([
      {
        speaker: 'VOSS [RADIO]',
        voice: 'voss_radio',
        text: 'Clean sheet, Ghost.',
        anchor: { kind: 'player' },
        charsPerSec: 20,
        holdSec: 0.5,
        sfxBefore: 'radio_click',
        tone: 'radio',
      },
    ]);

    expect(ctrl.isStoryActive()).toBe(true);
    const t1 = ctrl.update(0.25);
    expect(t1.sfxEvents).toEqual(['radio_click']);
    expect(t1.garbleVoices.length).toBeGreaterThan(0);
    expect(t1.storyCompleted).toBe(false);

    const view1 = ctrl.getActiveViews()[0];
    expect(view1.channel).toBe('story');
    expect(view1.visibleText.length).toBeGreaterThan(0);
    expect(view1.visibleText.length).toBeLessThan(view1.fullText.length);
    expect(view1.revealed).toBe(false);

    // Finish typing
    const t2 = ctrl.update(1.2);
    expect(t2.sfxEvents).toEqual([]);
    const view2 = ctrl.getActiveViews()[0];
    expect(view2.revealed).toBe(true);
    expect(view2.visibleText).toBe('Clean sheet, Ghost.');

    // Complete hold
    const t3 = ctrl.update(0.6);
    expect(t3.storyCompleted).toBe(true);
    expect(ctrl.isStoryActive()).toBe(false);
    expect(ctrl.getActiveViews()).toEqual([]);
  });

  it('respects pauseBeforeSec and supports advanceOrSkipStory (reveal -> next)', () => {
    const ctrl = createDialogueController();
    ctrl.enqueueStory([
      {
        speaker: 'GHOST',
        voice: 'ghost_quiet',
        text: 'First line.',
        anchor: { kind: 'player' },
        charsPerSec: 10,
        holdSec: 2,
        pauseBeforeSec: 1.0,
      },
      {
        speaker: 'VOSS',
        voice: 'voss_cold',
        text: 'Second line.',
        anchor: { kind: 'screen' },
      },
    ]);

    ctrl.update(0.5);
    expect(ctrl.getActiveViews()).toEqual([]);

    // First advance skips pauseBeforeSec
    ctrl.advanceOrSkipStory();
    ctrl.update(0.1);
    expect(ctrl.getActiveViews()[0]?.speaker).toBe('GHOST');
    expect(ctrl.getActiveViews()[0]?.revealed).toBe(false);

    // Second advance reveals full line
    ctrl.advanceOrSkipStory();
    expect(ctrl.getActiveViews()[0]?.revealed).toBe(true);

    // Third advance jumps to next line
    ctrl.advanceOrSkipStory();
    ctrl.update(0.05);
    expect(ctrl.getActiveViews()[0]?.speaker).toBe('VOSS');
  });

  it('runs ambient channel independently alongside story channel', () => {
    const ctrl = createDialogueController();
    ctrl.enqueueStory([
      {
        speaker: 'GHOST',
        voice: 'ghost',
        text: 'Story text.',
        anchor: { kind: 'player' },
      },
    ]);
    ctrl.playAmbient(
      [
        {
          speaker: 'GUARD A',
          voice: 'guard_nervous',
          text: 'Ambient text.',
          anchor: { kind: 'guard', guardId: 'g1' },
        },
      ],
      'ov-1',
    );

    ctrl.update(0.2);
    expect(ctrl.activeAmbientId).toBe('ov-1');
    const views = ctrl.getActiveViews();
    expect(views.map((v) => v.channel).sort()).toEqual(['ambient', 'story']);

    ctrl.clearAmbient();
    expect(ctrl.isAmbientActive()).toBe(false);
    expect(ctrl.isStoryActive()).toBe(true);
  });
});
