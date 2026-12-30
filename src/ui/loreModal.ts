import type { LoreItemDef } from '../types/compound';

export interface LoreModalController {
  open(item: LoreItemDef): void;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

export function createLoreModal(
  container: HTMLElement,
  onClose: () => void,
): LoreModalController {
  let openState = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'lore-modal-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.innerHTML = `
    <div class="lore-modal" role="dialog" aria-modal="true" aria-labelledby="lore-modal-title">
      <div class="lore-modal-head">
        <div class="lore-modal-kicker" data-role="kicker"></div>
        <button type="button" class="lore-modal-close" data-role="close-btn" aria-label="Close">×</button>
      </div>
      <div class="lore-modal-stamp" data-role="stamp"></div>
      <div class="lore-modal-crossed" data-role="crossed"></div>
      <h2 class="lore-modal-title" id="lore-modal-title" data-role="title"></h2>
      <div class="lore-modal-body" data-role="body"></div>
      <div class="lore-modal-foot">
        <span>PRESS <kbd>E</kbd> OR <kbd>ESC</kbd> TO CLOSE</span>
      </div>
    </div>
  `;

  const cardEl = backdrop.querySelector<HTMLElement>('.lore-modal')!;
  const kickerEl = backdrop.querySelector<HTMLElement>('[data-role="kicker"]')!;
  const stampEl = backdrop.querySelector<HTMLElement>('[data-role="stamp"]')!;
  const crossedEl = backdrop.querySelector<HTMLElement>('[data-role="crossed"]')!;
  const titleEl = backdrop.querySelector<HTMLElement>('[data-role="title"]')!;
  const bodyEl = backdrop.querySelector<HTMLElement>('[data-role="body"]')!;
  const closeBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="close-btn"]')!;

  const handleClose = () => {
    if (!openState) return;
    openState = false;
    backdrop.classList.remove('lore-modal-backdrop--open');
    backdrop.setAttribute('aria-hidden', 'true');
    onClose();
  };

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handleClose();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      handleClose();
    }
  });

  cardEl.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  container.appendChild(backdrop);

  return {
    open(item: LoreItemDef) {
      openState = true;
      backdrop.className = `lore-modal-backdrop lore-modal-backdrop--open lore-kind--${item.kind}`;
      backdrop.setAttribute('aria-hidden', 'false');
      kickerEl.textContent = item.kicker;
      titleEl.textContent = item.title;

      if (item.stamp) {
        stampEl.textContent = item.stamp;
        stampEl.style.display = 'inline-block';
      } else {
        stampEl.textContent = '';
        stampEl.style.display = 'none';
      }

      if (item.crossedOutHeader) {
        crossedEl.textContent = item.crossedOutHeader;
        crossedEl.style.display = 'block';
      } else {
        crossedEl.textContent = '';
        crossedEl.style.display = 'none';
      }

      bodyEl.innerHTML = '';
      for (const paragraph of item.body) {
        const p = document.createElement('p');
        p.textContent = paragraph;
        bodyEl.appendChild(p);
      }
    },

    close() {
      if (!openState) return;
      openState = false;
      backdrop.classList.remove('lore-modal-backdrop--open');
      backdrop.setAttribute('aria-hidden', 'true');
    },

    isOpen() {
      return openState;
    },

    dispose() {
      backdrop.remove();
    },
  };
}
