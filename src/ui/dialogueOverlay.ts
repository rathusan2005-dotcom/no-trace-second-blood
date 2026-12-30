import * as THREE from 'three';
import type { ActiveDialogueView, DialogueAnchor } from '../game/dialogue';

export interface DialogueOverlayController {
  render(
    views: readonly ActiveDialogueView[],
    resolveAnchor: (anchor: DialogueAnchor) => { x: number; y: number; z: number } | null,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    showStoryControls: boolean,
  ): void;
  dispose(): void;
}

interface BoxSlot {
  el: HTMLElement;
  speakerEl: HTMLElement;
  textEl: HTMLElement;
  hintEl: HTMLElement;
  lastKey: string;
}

function createBoxSlot(channelClass: string): BoxSlot {
  const el = document.createElement('div');
  el.className = `dialogue-box ${channelClass}`;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <div class="dialogue-speaker" data-role="speaker"></div>
    <div class="dialogue-text" data-role="text"></div>
    <div class="dialogue-hint" data-role="hint">SPACE / CLICK · ADVANCE &nbsp;·&nbsp; ESC · SKIP</div>
  `;
  return {
    el,
    speakerEl: el.querySelector<HTMLElement>('[data-role="speaker"]')!,
    textEl: el.querySelector<HTMLElement>('[data-role="text"]')!,
    hintEl: el.querySelector<HTMLElement>('[data-role="hint"]')!,
    lastKey: '',
  };
}

export function createDialogueOverlay(
  container: HTMLElement,
): DialogueOverlayController {
  const layer = document.createElement('div');
  layer.className = 'dialogue-layer';

  const storySlot = createBoxSlot('dialogue-box--story');
  const ambientSlot = createBoxSlot('dialogue-box--ambient');
  layer.append(storySlot.el, ambientSlot.el);
  container.appendChild(layer);

  const projected = new THREE.Vector3();

  const updateSlot = (
    slot: BoxSlot,
    view: ActiveDialogueView | null,
    resolveAnchor: (anchor: DialogueAnchor) => { x: number; y: number; z: number } | null,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    showHint: boolean,
  ) => {
    if (!view) {
      if (slot.lastKey !== '') {
        slot.el.classList.remove('dialogue-box--visible');
        slot.el.setAttribute('aria-hidden', 'true');
        slot.lastKey = '';
      }
      return;
    }

    const contentKey = `${view.speaker}:${view.tone}:${view.visibleText}:${view.revealed}:${showHint}`;
    if (contentKey !== slot.lastKey) {
      slot.el.classList.add('dialogue-box--visible');
      slot.el.classList.toggle('dialogue-box--radio', view.tone === 'radio');
      slot.el.classList.toggle('dialogue-box--whisper', view.tone === 'whisper');
      slot.el.classList.toggle('dialogue-box--ominous', view.tone === 'ominous');
      slot.el.setAttribute('aria-hidden', 'false');
      slot.speakerEl.textContent = view.speaker;
      slot.textEl.innerHTML = '';
      slot.textEl.textContent = view.visibleText;
      if (!view.revealed) {
        const cursor = document.createElement('span');
        cursor.className = 'dialogue-cursor';
        cursor.textContent = '▌';
        slot.textEl.appendChild(cursor);
      }
      slot.hintEl.style.display = showHint ? 'block' : 'none';
      slot.lastKey = contentKey;
    }

    slot.el.style.opacity = String(view.opacity.toFixed(3));

    const worldPos = view.anchor.kind === 'screen' ? null : resolveAnchor(view.anchor);
    if (worldPos && viewportWidth > 0 && viewportHeight > 0) {
      projected.set(worldPos.x, worldPos.y, worldPos.z).project(camera);
      const inFront = projected.z >= -1 && projected.z <= 1;
      if (inFront) {
        slot.el.classList.remove('dialogue-box--docked');
        const boxW = slot.el.offsetWidth || 340;
        const boxH = slot.el.offsetHeight || 86;
        const sx = (projected.x * 0.5 + 0.5) * viewportWidth;
        const sy = (-projected.y * 0.5 + 0.5) * viewportHeight;
        const halfW = boxW * 0.5 + 18;
        const clampedX =
          viewportWidth < boxW + 36
            ? viewportWidth * 0.5
            : Math.max(halfW, Math.min(viewportWidth - halfW, sx));
        // transform is translate(-50%, -100%), so `top` is the box's bottom edge
        const minTop = boxH + 18;
        const maxTop = Math.max(minTop, viewportHeight - 108);
        const clampedY = Math.max(minTop, Math.min(maxTop, sy - 42));
        slot.el.style.left = `${clampedX.toFixed(1)}px`;
        slot.el.style.top = `${clampedY.toFixed(1)}px`;
        return;
      }
    }

    slot.el.classList.add('dialogue-box--docked');
    slot.el.style.left = '';
    slot.el.style.top = '';
  };

  return {
    render(views, resolveAnchor, camera, viewportWidth, viewportHeight, showStoryControls) {
      const storyView = views.find((v) => v.channel === 'story') ?? null;
      const ambientView = views.find((v) => v.channel === 'ambient') ?? null;
      updateSlot(
        storySlot,
        storyView,
        resolveAnchor,
        camera,
        viewportWidth,
        viewportHeight,
        showStoryControls,
      );
      updateSlot(
        ambientSlot,
        ambientView,
        resolveAnchor,
        camera,
        viewportWidth,
        viewportHeight,
        false,
      );
    },

    dispose() {
      layer.remove();
    },
  };
}
