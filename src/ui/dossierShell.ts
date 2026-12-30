import {
  CAMPAIGN_MISSIONS,
  getDefaultSelectedMissionId,
  type CampaignMissionDef,
  type CampaignProgress,
} from '../game/campaign';
import { formatRunTime, type RunRating } from '../game/ratings';

export interface DossierShellOptions {
  progress: CampaignProgress;
  onDeployMission: (compoundId: string) => void;
  onResetProgress: () => CampaignProgress;
  onOpenSettings?: () => void;
  isBlocked?: () => boolean;
}

export interface DossierShellController {
  dispose(): void;
}

function ratingLabel(rating: RunRating | null): string {
  if (rating === 'NO_TRACE') return 'NO TRACE';
  if (rating === 'UNSEEN') return 'UNSEEN';
  if (rating === 'COMPROMISED') return 'COMPROMISED';
  return 'UNPLAYED';
}

function ratingClass(rating: RunRating | null): string {
  if (rating === 'NO_TRACE') return 'dossier-chip--no-trace';
  if (rating === 'UNSEEN') return 'dossier-chip--unseen';
  if (rating === 'COMPROMISED') return 'dossier-chip--compromised';
  return 'dossier-chip--none';
}

export function createDossierShell(
  container: HTMLElement,
  options: DossierShellOptions,
): DossierShellController {
  let progress = options.progress;
  let selectedId = getDefaultSelectedMissionId(progress);
  let confirmReset = false;

  const root = document.createElement('div');
  root.className = 'dossier-shell';

  const render = () => {
    const selected: CampaignMissionDef =
      CAMPAIGN_MISSIONS.find((m) => m.id === selectedId) ?? CAMPAIGN_MISSIONS[0];
    const mp = progress.missions[selected.id];
    const loreFound = mp?.loreReadIds.length ?? 0;

    const tabsHtml = CAMPAIGN_MISSIONS.map((m) => {
      const mProg = progress.missions[m.id];
      const active = m.id === selected.id;
      const chipText = m.playable ? ratingLabel(mProg?.bestRating ?? null) : 'LOCKED';
      const chipCls = m.playable ? ratingClass(mProg?.bestRating ?? null) : 'dossier-chip--locked';
      return `
        <button
          type="button"
          class="dossier-tab${active ? ' dossier-tab--active' : ''}${m.playable ? '' : ' dossier-tab--locked'}"
          data-mission-id="${m.id}"
        >
          <span class="dossier-tab-num">${m.number}</span>
          <span class="dossier-tab-main">
            <span class="dossier-tab-name">${m.name.toUpperCase()}</span>
            <span class="dossier-tab-sub">${m.codename}</span>
          </span>
          <span class="dossier-chip ${chipCls}">${chipText}</span>
        </button>
      `;
    }).join('');

    const statusTag = progress.betrayalSeen
      ? `<div class="dossier-operator dossier-operator--erased">OPERATOR: GHOST · <span class="dossier-erased-badge">ERASED</span></div>`
      : `<div class="dossier-operator">OPERATOR: GHOST · <span class="dossier-active-badge">ACTIVE</span></div>`;

    root.innerHTML = `
      <div class="dossier-frame">
        <header class="dossier-header">
          <div class="dossier-brand">
            <div class="dossier-kicker">OIS · OFFICE OF INTERNAL STABILITY // OPERATIONS DOSSIER</div>
            <h1 class="dossier-title">NO TRACE</h1>
          </div>
          ${statusTag}
        </header>

        <div class="dossier-body">
          <aside class="dossier-list" aria-label="Campaign missions">
            <div class="dossier-section-label">ASSIGNED CONTRACTS</div>
            ${tabsHtml}
          </aside>

          <section class="dossier-detail">
            <div class="dossier-detail-top">
              <div>
                <div class="dossier-detail-num">FILE ${selected.number} · ${selected.codename}</div>
                <h2 class="dossier-detail-title">${selected.name.toUpperCase()}</h2>
                <div class="dossier-detail-loc">${selected.location}</div>
              </div>
              <div class="dossier-detail-stamp ${ratingClass(mp?.bestRating ?? null)}">
                ${selected.playable ? ratingLabel(mp?.bestRating ?? null) : 'CLASSIFIED'}
              </div>
            </div>

            <p class="dossier-briefing">${selected.briefing}</p>

            <div class="dossier-stats">
              <div class="dossier-stat">
                <span class="dossier-stat-label">BEST TIME</span>
                <span class="dossier-stat-value">${mp?.bestTimeSec != null ? formatRunTime(mp.bestTimeSec) : '--:--.-'}</span>
              </div>
              <div class="dossier-stat">
                <span class="dossier-stat-label">INTEL FOUND</span>
                <span class="dossier-stat-value">${selected.playable ? `${loreFound} / ${selected.loreTotal}` : '—'}</span>
              </div>
              <div class="dossier-stat">
                <span class="dossier-stat-label">STATUS</span>
                <span class="dossier-stat-value">${selected.playable ? (mp?.completed ? 'CLOSED' : 'OPEN') : 'LOCKED'}</span>
              </div>
            </div>

            <div class="dossier-actions">
              ${
                selected.playable
                  ? `<button type="button" class="dossier-deploy-btn" data-role="deploy">DEPLOY MISSION ${selected.number} [ENTER]</button>`
                  : `<div class="dossier-locked-note">MISSION 03 unlocks in the v3.0.0 Campaign Expansion.</div>`
              }
            </div>
          </section>
        </div>

        <footer class="dossier-footer">
          <div class="dossier-controls">
            <span><kbd>WASD</kbd> MOVE</span>
            <span><kbd>C</kbd> CROUCH</span>
            <span><kbd>E</kbd> INTERACT / READ</span>
            <span><kbd>LMB</kbd> SILENCED PISTOL</span>
            <span><kbd>Q</kbd> LURE</span>
            <span><kbd>SPACE</kbd> FOCUS</span>
            <span><kbd>V</kbd> RETRO / INK</span>
          </div>
          <div class="dossier-footer-actions">
            ${options.onOpenSettings ? `<button type="button" class="dossier-settings-btn" data-role="open-settings">SETTINGS</button>` : ''}
            <button type="button" class="dossier-reset-btn${confirmReset ? ' dossier-reset-btn--confirm' : ''}" data-role="reset-progress">
              ${confirmReset ? 'CONFIRM CLEAR?' : 'CLEAR DOSSIER'}
            </button>
          </div>
        </footer>
      </div>
    `;

    root.querySelectorAll<HTMLButtonElement>('[data-mission-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.dataset.missionId;
        if (!nextId) return;
        selectedId = nextId;
        confirmReset = false;
        render();
      });
    });

    const deployBtn = root.querySelector<HTMLButtonElement>('[data-role="deploy"]');
    deployBtn?.addEventListener('click', () => {
      if (selected.playable) {
        options.onDeployMission(selected.id);
      }
    });

    const settingsBtn = root.querySelector<HTMLButtonElement>('[data-role="open-settings"]');
    settingsBtn?.addEventListener('click', () => {
      options.onOpenSettings?.();
    });

    const resetBtn = root.querySelector<HTMLButtonElement>('[data-role="reset-progress"]');
    resetBtn?.addEventListener('click', () => {
      if (!confirmReset) {
        confirmReset = true;
        render();
        return;
      }
      confirmReset = false;
      progress = options.onResetProgress();
      selectedId = getDefaultSelectedMissionId(progress);
      render();
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (options.isBlocked?.()) return;
    const selected =
      CAMPAIGN_MISSIONS.find((m) => m.id === selectedId) ?? CAMPAIGN_MISSIONS[0];
    if ((e.code === 'Enter' || e.code === 'Space') && selected.playable) {
      e.preventDefault();
      options.onDeployMission(selected.id);
    } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault();
      const idx = CAMPAIGN_MISSIONS.findIndex((m) => m.id === selectedId);
      const delta = e.code === 'ArrowDown' ? 1 : -1;
      const next = (idx + delta + CAMPAIGN_MISSIONS.length) % CAMPAIGN_MISSIONS.length;
      selectedId = CAMPAIGN_MISSIONS[next].id;
      confirmReset = false;
      render();
    }
  };

  container.appendChild(root);
  window.addEventListener('keydown', onKeyDown);
  render();

  return {
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      root.remove();
    },
  };
}
