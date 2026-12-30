export interface PauseModalOptions {
  compoundName: string;
  onResume: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onOpenDossier?: () => void;
}

export interface PauseModalController {
  open(): void;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

export function createPauseModal(
  container: HTMLElement,
  options: PauseModalOptions,
): PauseModalController {
  let opened = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'pause-modal-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.innerHTML = `
    <div class="pause-modal-card" role="dialog" aria-modal="true" aria-label="Game paused">
      <div class="pause-modal-kicker">${options.compoundName.toUpperCase()}</div>
      <h2 class="pause-modal-title">PAUSED</h2>
      <div class="pause-modal-actions">
        <button type="button" class="pause-btn pause-btn--primary" data-role="resume">RESUME [ESC]</button>
        <button type="button" class="pause-btn" data-role="settings">SETTINGS</button>
        <button type="button" class="pause-btn" data-role="restart">RESTART MISSION</button>
        ${options.onOpenDossier ? `<button type="button" class="pause-btn pause-btn--ghost" data-role="dossier">CAMPAIGN DOSSIER</button>` : ''}
      </div>
    </div>
  `;

  container.appendChild(backdrop);

  const resumeBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="resume"]')!;
  const settingsBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="settings"]')!;
  const restartBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="restart"]')!;
  const dossierBtn = backdrop.querySelector<HTMLButtonElement>('[data-role="dossier"]');

  const close = () => {
    if (!opened) return;
    opened = false;
    backdrop.classList.remove('pause-modal-backdrop--open');
    backdrop.setAttribute('aria-hidden', 'true');
  };

  resumeBtn.addEventListener('click', () => {
    close();
    options.onResume();
  });

  settingsBtn.addEventListener('click', () => {
    options.onOpenSettings();
  });

  restartBtn.addEventListener('click', () => {
    close();
    options.onRestart();
  });

  dossierBtn?.addEventListener('click', () => {
    close();
    options.onOpenDossier?.();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      close();
      options.onResume();
    }
  });

  return {
    open() {
      opened = true;
      backdrop.classList.add('pause-modal-backdrop--open');
      backdrop.setAttribute('aria-hidden', 'false');
    },
    close,
    isOpen() {
      return opened;
    },
    dispose() {
      backdrop.remove();
    },
  };
}
