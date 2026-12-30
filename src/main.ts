import './style.css';
import {
  COMPOUNDS,
  getCompoundById,
  resolveCompoundIdFromSearch,
} from './compounds';
import {
  loadCampaignProgress,
  recordMissionCompletion,
  recordMissionLore,
  resetCampaignProgress,
} from './game/campaign';
import { createGameEngine, type GameEngine } from './game/engine';
import { loadSettings, saveSettings } from './game/settings';
import {
  createDossierShell,
  type DossierShellController,
} from './ui/dossierShell';
import {
  createSettingsModal,
  type SettingsModalController,
} from './ui/settingsModal';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element');
}

let activeEngine: GameEngine | null = null;
let activeDossier: DossierShellController | null = null;
let activeDossierSettings: SettingsModalController | null = null;

function clearActive(): void {
  if (activeEngine) {
    activeEngine.dispose();
    activeEngine = null;
  }
  if (activeDossierSettings) {
    activeDossierSettings.dispose();
    activeDossierSettings = null;
  }
  if (activeDossier) {
    activeDossier.dispose();
    activeDossier = null;
  }
  app!.innerHTML = '';
}

function openDossier(): void {
  clearActive();
  document.title = 'No Trace: Second Blood';

  const settingsModal = createSettingsModal(app!, {
    initialSettings: loadSettings(),
    onChange: (next) => {
      saveSettings(next);
    },
  });
  activeDossierSettings = settingsModal;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape' && settingsModal.isOpen()) {
      e.preventDefault();
      settingsModal.close();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const dossier = createDossierShell(app!, {
    progress: loadCampaignProgress(),
    onDeployMission: mountCompound,
    onResetProgress: () => resetCampaignProgress(),
    onOpenSettings: () => settingsModal.open(loadSettings()),
    isBlocked: () => settingsModal.isOpen(),
  });
  activeDossier = {
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      dossier.dispose();
    },
  };
}

function mountCompound(id: string): void {
  const compound = getCompoundById(id);
  document.title = `No Trace: Second Blood — ${compound.name}`;
  clearActive();

  const params = new URLSearchParams(window.location.search);
  params.set('map', compound.id);
  const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);

  activeEngine = createGameEngine(app!, compound, {
    compounds: COMPOUNDS.map((c) => ({ id: c.id, name: c.name })),
    onSelectCompound: mountCompound,
    onOpenDossier: openDossier,
    onMissionComplete: (compoundId, summary, loreReadIds) => {
      recordMissionCompletion(compoundId, summary, loreReadIds);
    },
    onLoreRead: (compoundId, loreReadIds) => {
      recordMissionLore(compoundId, loreReadIds);
    },
  });
  activeEngine.start();
}

const initialParams = new URLSearchParams(window.location.search);
if (initialParams.get('view') === 'dossier') {
  openDossier();
} else {
  mountCompound(resolveCompoundIdFromSearch(window.location.search));
}
