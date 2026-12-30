import type { BetrayalStateSnapshot } from '../game/cutscenes';

export interface CutsceneOverlayCallbacks {
  onAdvance: () => void;
  onSkip: () => void;
}

export interface CutsceneOverlayController {
  update(snapshot: BetrayalStateSnapshot): void;
  dispose(): void;
}

export function createCutsceneOverlay(
  container: HTMLElement,
  callbacks: CutsceneOverlayCallbacks,
): CutsceneOverlayController {
  const root = document.createElement('div');
  root.className = 'cutscene-overlay';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="cutscene-van-scene" data-role="van-scene">
      <div class="cutscene-rain"></div>
      <div class="cutscene-windshield">
        <div class="cutscene-streetlamp"></div>
        <div class="cutscene-silhouettes">
          <div class="cutscene-silhouette cutscene-silhouette--driver">
            <div class="sil-head"></div>
            <div class="sil-shoulders"></div>
          </div>
          <div class="cutscene-silhouette cutscene-silhouette--passenger">
            <div class="sil-head"></div>
            <div class="sil-shoulders"></div>
          </div>
        </div>
        <div class="cutscene-dash"></div>
      </div>
      <div class="cutscene-location">EAST HARBOR PIER · EXTRACTION VAN</div>
    </div>

    <div class="cutscene-tally" data-role="tally">
      <div class="cutscene-tally-line" data-role="tally-evidence">EVIDENCE: 0.</div>
      <div class="cutscene-tally-line cutscene-tally-status" data-role="tally-status">STATUS: GHOST.</div>
    </div>

    <div class="cutscene-dialogue" data-role="dialogue">
      <div class="cutscene-speaker" data-role="speaker"></div>
      <div class="cutscene-text" data-role="text"></div>
    </div>

    <div class="cutscene-vignette" data-role="vignette"></div>
    <div class="cutscene-crt" data-role="crt"></div>

    <div class="cutscene-erased" data-role="erased">
      <div class="cutscene-erased-prev">STATUS: GHOST</div>
      <div class="cutscene-erased-stamp" data-role="stamp">ERASED.</div>
    </div>

    <div class="cutscene-controls">
      <span><kbd>SPACE</kbd> / <kbd>CLICK</kbd> CONTINUE</span>
      <button type="button" class="cutscene-skip-btn" data-role="skip-btn">SKIP [ESC]</button>
    </div>
  `;

  const tallyEl = root.querySelector<HTMLElement>('[data-role="tally"]')!;
  const tallyEvidenceEl = root.querySelector<HTMLElement>('[data-role="tally-evidence"]')!;
  const tallyStatusEl = root.querySelector<HTMLElement>('[data-role="tally-status"]')!;
  const dialogueEl = root.querySelector<HTMLElement>('[data-role="dialogue"]')!;
  const speakerEl = root.querySelector<HTMLElement>('[data-role="speaker"]')!;
  const textEl = root.querySelector<HTMLElement>('[data-role="text"]')!;
  const vignetteEl = root.querySelector<HTMLElement>('[data-role="vignette"]')!;
  const crtEl = root.querySelector<HTMLElement>('[data-role="crt"]')!;
  const erasedEl = root.querySelector<HTMLElement>('[data-role="erased"]')!;
  const stampEl = root.querySelector<HTMLElement>('[data-role="stamp"]')!;
  const skipBtn = root.querySelector<HTMLButtonElement>('[data-role="skip-btn"]')!;

  root.addEventListener('click', (e) => {
    if (e.target === skipBtn) return;
    callbacks.onAdvance();
  });

  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    callbacks.onSkip();
  });

  container.appendChild(root);

  let lastActive = false;
  let lastPhase = '';

  return {
    update(snap: BetrayalStateSnapshot) {
      if (snap.active !== lastActive) {
        root.classList.toggle('cutscene-overlay--active', snap.active);
        root.setAttribute('aria-hidden', snap.active ? 'false' : 'true');
        lastActive = snap.active;
      }
      if (!snap.active) {
        lastPhase = snap.phase;
        return;
      }

      if (snap.phase !== lastPhase) {
        root.dataset.phase = snap.phase;
        lastPhase = snap.phase;
      }

      const showTally = snap.phase === 'tally';
      tallyEl.classList.toggle('cutscene-tally--visible', showTally);
      if (showTally) {
        tallyEvidenceEl.textContent = `EVIDENCE: ${snap.evidenceCount}.`;
        tallyStatusEl.classList.toggle(
          'cutscene-tally-status--visible',
          snap.phaseElapsed >= 0.95,
        );
      }

      const showDialogue =
        snap.speaker.length > 0 &&
        (snap.phase === 'ghost_line' ||
          snap.phase === 'voss_reply' ||
          snap.phase === 'ambush') &&
        snap.visibleText.length > 0;
      dialogueEl.classList.toggle('cutscene-dialogue--visible', showDialogue);
      dialogueEl.classList.toggle('cutscene-dialogue--ominous', snap.tone === 'ominous');
      dialogueEl.classList.toggle('cutscene-dialogue--whisper', snap.tone === 'whisper');
      if (showDialogue) {
        speakerEl.textContent = snap.speaker;
        textEl.textContent = snap.visibleText;
      }

      vignetteEl.style.opacity = String(snap.vignetteClose.toFixed(3));
      if (snap.vignetteClose >= 0.999) {
        vignetteEl.style.background = '#000';
      } else {
        const closePct = Math.round((1 - snap.vignetteClose) * 62);
        vignetteEl.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,${(snap.vignetteClose * 0.94).toFixed(2)}) ${Math.max(0, closePct - 18)}%, rgba(0,0,0,0.99) ${Math.max(12, closePct + 24)}%)`;
      }

      crtEl.style.opacity = String(snap.crtIntensity.toFixed(3));
      crtEl.classList.toggle('cutscene-crt--active', snap.crtIntensity > 0.02);

      const showErased = snap.phase === 'erased_stamp';
      erasedEl.classList.toggle('cutscene-erased--visible', showErased);
      stampEl.classList.toggle('cutscene-erased-stamp--slammed', snap.stampSlammed);
    },

    dispose() {
      root.remove();
    },
  };
}
