import * as THREE from 'three';
import {
  createGameAudio,
  detectPlayerSurface,
  type FootstepIntensity,
} from './audio';
import {
  BREAKER_DISPATCH_RADIUS,
  createBreakerManager,
  getNearestGeneratorDistance,
  isMaskedByGenerator,
} from './breakers';
import { createBreachManager } from './breaches';
import { createCheckpointManager } from './checkpoint';
import { createDroneController } from './drone';
import { createFootprintManager } from './footprints';
import { createSearchlightManager } from './searchlights';
import {
  createBetrayalCutscene,
  getArmoryRecoveryLines,
  getCommanderInterrogationLines,
  getFiringRangeAccidentLines,
  getFiringRangeNoLighterLines,
  getHassanReunionLines,
  getM5BurnPivotLines,
  getMissionIntroLines,
  getMissionOutroLines,
  getObjectivePickupLines,
  getVaultPickupLines,
  getVossConfrontationLines,
} from './cutscenes';
import { createDialogueController, type DialogueAnchor, type DialogueSfx } from './dialogue';
import { createEscortController } from './escort';
import { createLoreManager } from './lore';
import { createOverheardManager } from './overheard';
import { createBodyManager } from './bodies';
import { createCameraManager } from './cameras';
import { resolveCircleAABBs, sampleElevation } from './collision';
import {
  computeAimLaser,
  createCombatController,
  createEmpDartController,
  EMP_DART_MAX_RANGE,
  findTakedownCandidate,
  GUARD_HIT_RADIUS_45,
  GUARD_HIT_RADIUS_9MM,
  SNIPER_COOLDOWN_SEC,
  SNIPER_GUARD_HIT_RADIUS,
  SNIPER_MAX_RANGE,
  type ShootableDrum,
} from './combat';
import {
  getCutawayTargets,
  isBlackoutEngaged,
  isUnderOverheadSpan,
} from './cutaway';
import {
  computeDarkEntityVisibility,
  computeEffectiveFocusBlend,
  getDarkInteriorAt,
} from './darkness';
import { createFocusController } from './focus';
import { createGuardManager, SPRINT_HEAR_RADIUS } from './guards';
import { HoldResetController } from './holdReset';
import { createImpactFeelController } from './impactFeel';
import { shouldIgnoreGameplayKey } from './input';
import { createLoadoutController, type ActiveTool } from './loadout';
import { computeLurePreview, createLureSystem } from './lure';
import { buildCompoundNavGrids } from './navGrid';
import { createObjectiveController, type InteractPrompt } from './objectives';
import { BURN_INTERACT_RANGE, createMission5Controller } from './mission5';
import { createRunStatsTracker, type RunSummary } from './ratings';
import {
  loadSettings,
  saveSettings,
  updateSettings,
  type GameSettings,
} from './settings';
import { computeSmokePreview, createSmokeSystem } from './smoke';
import { createStaminaController } from './stamina';
import { createAtmosphereSystem } from '../scene/atmosphere';
import { createBodyVisualManager } from '../scene/bodyMesh';
import { buildCompoundScene } from '../scene/buildCompound';
import { loadCompoundEnvironment } from '../scene/environment';
import { isExplosiveDrumProp } from '../scene/propBuilders';
import { createCombatVfxVisual } from '../scene/combatVfx';
import {
  createNoirPostProcessing,
  VISUAL_MODE_LABELS,
  type VisualStyleMode,
} from '../scene/postProcessing';
import {
  createCameraVisual,
  createGlobalAlarmBeacons,
  type CameraVisual,
} from '../scene/cameraMesh';
import {
  createOrthoCameraRig,
  type IntroCutawayFocus,
} from '../scene/cameraRig';
import { createGuardVisual, type GuardVisual } from '../scene/guardMesh';
import { createLootVisuals } from '../scene/lootMesh';
import { createStealthEffectsVisual } from '../scene/lureMesh';
import { createObjectiveVisuals } from '../scene/objectiveMesh';
import { createPlayerMesh, type PlayerWeaponVisual } from '../scene/playerMesh';
import { createDroneVisual } from '../scene/droneMesh';
import { createEscortVisual, createStaticSurvivorsVisual } from '../scene/escortMesh';
import { createFireEscapeVfx } from '../scene/fireEscapeVfx';
import { createSearchlightVisual } from '../scene/searchlightMesh';
import { createSmokeVisualManager } from '../scene/smokeMesh';
import type { CompoundData, EscalationState, FloorLevel } from '../types/compound';
import { createCutsceneOverlay } from '../ui/cutsceneOverlay';
import { createDialogueOverlay } from '../ui/dialogueOverlay';
import { createHud } from '../ui/hud';
import { createLoreModal } from '../ui/loreModal';
import { createPauseModal } from '../ui/pauseModal';
import { createSettingsModal } from '../ui/settingsModal';
import {
  createWorldMarkersOverlay,
  type WorldMarkerItem,
  type WorldMarkerKind,
} from '../ui/worldMarkersOverlay';

export interface GameEngineOptions {
  compounds?: readonly { id: string; name: string }[];
  onSelectCompound?: (compoundId: string) => void;
  onOpenDossier?: () => void;
  onMissionComplete?: (
    compoundId: string,
    summary: RunSummary,
    loreReadIds: string[],
  ) => void;
  onLoreRead?: (compoundId: string, loreReadIds: string[]) => void;
  skipStoryIntro?: boolean;
}

export interface GameEngine {
  start(): void;
  resetInfiltration(): void;
  dispose(): void;
}

const STAND_SPEED = 6.1;
const SPRINT_SPEED = 7.8;
const CROUCH_SPEED = 3.0;
const DRAG_SPEED_MULT = 0.8;
const PLAYER_RADIUS = 0.42;
const MAX_PLAYER_HP = 3;
const RESET_HOLD_SECONDS = 0.6;
const MAX_AIM_LEAD = 0.95;
const FOCUS_TIME_SCALE = 0.5;
const SPRINT_RIPPLE_INTERVAL = 0.34;

export function createGameEngine(
  container: HTMLElement,
  compound: CompoundData,
  options: GameEngineOptions = {},
): GameEngine {
  const getEffectivePixelRatio = (mode: VisualStyleMode): number =>
    mode === 'retro' ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);

  let viewportW = container.clientWidth || window.innerWidth;
  let viewportH = container.clientHeight || window.innerHeight;
  let canvasRect: DOMRect | null = null;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(viewportW, viewportH);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 0.96;
  container.appendChild(renderer.domElement);
  canvasRect = renderer.domElement.getBoundingClientRect();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070c);
  const envHandle = loadCompoundEnvironment(scene, compound.theme);

  const built = buildCompoundScene(compound);
  scene.add(built.root);

  const atmosphere = createAtmosphereSystem(compound);
  scene.add(atmosphere.root);

  const forceUnarmed =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('unarmed') === '1';
  let navGrids = buildCompoundNavGrids(compound, built.colliders);
  const guardManager = createGuardManager(compound, built.colliders, navGrids);
  const combatCtrl = createCombatController();
  const loadoutCtrl = createLoadoutController(compound, { forceUnarmed });
  const empCtrl = createEmpDartController(compound.loadout?.empDarts ?? 1);
  const smokeSystem = createSmokeSystem(compound.loadout?.smokeCanisters ?? 2);
  const bodyManager = createBodyManager(compound.hidingSpots);
  const cameraManager = createCameraManager(compound, built.colliders);
  const objectiveCtrl = createObjectiveController(compound);
  const breakerManager = createBreakerManager(compound);
  const breachManager = createBreachManager(compound, built.colliders);
  const searchlightManager = createSearchlightManager(compound, built.colliders);
  const footprintManager = createFootprintManager();
  const droneCtrl = createDroneController(compound.bounds);
  const escortCtrl = createEscortController(compound, built.colliders);
  const mission5Ctrl = createMission5Controller(compound);
  const checkpointMgr = createCheckpointManager();
  const focusCtrl = createFocusController();

  const explosiveDrums: ShootableDrum[] = compound.props
    .filter((p) => isExplosiveDrumProp(p))
    .map((p) => ({
      id: p.id,
      x: p.x,
      y: p.floor === 1 ? 3.5 : 0,
      z: p.z,
      floor: (p.floor === 1 ? 1 : 0) as FloorLevel,
      blasted: false,
      radius: Math.max(0.48, Math.min(p.width, p.depth) * 0.55),
    }));

  const rebuildNav = () => {
    navGrids = buildCompoundNavGrids(compound, built.colliders);
    guardManager.rebuildNavGrids(navGrids);
  };
  const impactFeel = createImpactFeelController();
  const lureSystem = createLureSystem();
  const staminaCtrl = createStaminaController();
  const audio = createGameAudio();
  const runStats = createRunStatsTracker();
  const dialogueCtrl = createDialogueController();
  const overheardMgr = createOverheardManager(compound.overheardDialogues ?? []);
  const loreMgr = createLoreManager(compound.loreItems ?? []);
  const betrayalCutscene = createBetrayalCutscene();

  const cameraRig = createOrthoCameraRig(viewportW, viewportH);

  const postProcessing = createNoirPostProcessing(
    renderer,
    scene,
    cameraRig.camera,
    viewportW,
    viewportH,
  );

  const playerMesh = createPlayerMesh();
  scene.add(playerMesh.root);

  const guardVisuals: GuardVisual[] = [];
  for (const g of guardManager.guards) {
    const visual = createGuardVisual(g.id);
    scene.add(visual.root);
    guardVisuals.push(visual);
  }

  const cameraVisuals: CameraVisual[] = [];
  for (const cam of cameraManager.cameras) {
    const visual = createCameraVisual(cam);
    scene.add(visual.root);
    cameraVisuals.push(visual);
  }

  const globalBeacons = createGlobalAlarmBeacons(compound);
  scene.add(globalBeacons.root);

  const bodyVisuals = createBodyVisualManager();
  scene.add(bodyVisuals.root);

  const objectiveVisuals = createObjectiveVisuals(compound);
  scene.add(objectiveVisuals.root);

  const lootVisuals = createLootVisuals(
    compound,
    loadoutCtrl.getActiveSuppressorPickups(),
  );
  scene.add(lootVisuals.root);

  const effectsVisual = createStealthEffectsVisual();
  scene.add(effectsVisual.root);

  const combatVfx = createCombatVfxVisual();
  scene.add(combatVfx.root);

  const smokeVisuals = createSmokeVisualManager();
  scene.add(smokeVisuals.root);

  const searchlightVisual = createSearchlightVisual(searchlightManager.lights);
  scene.add(searchlightVisual.root);

  const droneVisual = createDroneVisual();
  scene.add(droneVisual.root);

  const escortVisual = compound.escortNpc ? createEscortVisual(compound.escortNpc) : null;
  if (escortVisual) scene.add(escortVisual.root);

  const fireEscapeVfx = createFireEscapeVfx(compound);
  scene.add(fireEscapeVfx.root);

  const finaleStampEl = document.createElement('div');
  finaleStampEl.className = 'finale-stamp-overlay';
  finaleStampEl.setAttribute('aria-hidden', 'true');
  finaleStampEl.innerHTML = `
    <div class="finale-stamp-line">EVIDENCE: TOTAL LOSS.</div>
    <div class="finale-stamp-line finale-stamp-line--closed">CONTRACT: CLOSED.</div>
  `;
  container.appendChild(finaleStampEl);

  const staticSurvivorsGroup =
    compound.staticSurvivors && compound.staticSurvivors.length > 0
      ? createStaticSurvivorsVisual(
          compound.staticSurvivors,
          (obj, mat, buildingId, layer, baseOpacity) => {
            if (!buildingId || !layer || layer === 'always') return;
            const rt = built.cutaways.get(buildingId);
            if (!rt) return;
            const target = layer === 'roof' ? rt.roof : rt.upperFloor;
            target.push({
              object: obj,
              material: mat,
              baseOpacity: baseOpacity ?? 1,
              baseCastShadow: obj.castShadow,
            });
          },
          () => {},
        )
      : null;
  if (staticSurvivorsGroup) scene.add(staticSurvivorsGroup);

  const VISUAL_MODES: readonly VisualStyleMode[] = ['retro', 'cleanInk'];
  let currentSettings: GameSettings = loadSettings();
  let visualMode: VisualStyleMode = currentSettings.visualMode;
  renderer.setPixelRatio(getEffectivePixelRatio(visualMode));
  postProcessing.setVisualMode(visualMode);
  postProcessing.setSize(viewportW, viewportH);
  postProcessing.setPostFxEnabled(currentSettings.postFx);
  audio.setMusicVolume(currentSettings.musicVolume);
  audio.setSfxVolume(currentSettings.sfxVolume);

  const applySettings = (next: GameSettings) => {
    currentSettings = next;
    saveSettings(next);
    if (next.visualMode !== visualMode) {
      visualMode = next.visualMode;
      renderer.setPixelRatio(getEffectivePixelRatio(visualMode));
      postProcessing.setVisualMode(visualMode);
      postProcessing.setSize(viewportW, viewportH);
    }
    postProcessing.setPostFxEnabled(next.postFx);
    audio.setMusicVolume(next.musicVolume);
    audio.setSfxVolume(next.sfxVolume);
  };

  const cycleVisualMode = () => {
    const idx = VISUAL_MODES.indexOf(visualMode);
    visualMode = VISUAL_MODES[(idx + 1) % VISUAL_MODES.length];
    renderer.setPixelRatio(getEffectivePixelRatio(visualMode));
    postProcessing.setVisualMode(visualMode);
    postProcessing.setSize(viewportW, viewportH);
    currentSettings = updateSettings({ visualMode });
    showToast(`STYLE · ${VISUAL_MODE_LABELS[visualMode]}`, 'info', 1.6);
  };

  const settingsModal = createSettingsModal(container, {
    initialSettings: currentSettings,
    onChange: applySettings,
  });

  const pauseModal = createPauseModal(container, {
    compoundName: compound.name,
    onResume: () => {
      keys.clear();
      setBgmDuck('none');
    },
    onOpenSettings: () => {
      settingsModal.open(currentSettings);
    },
    onRestart: () => {
      resetInfiltration();
    },
    onOpenDossier: options.onOpenDossier,
  });

  const hud = createHud(container, compound.name, {
    compoundId: compound.id,
    compounds: options.compounds,
    onSelectCompound: options.onSelectCompound,
    onCycleVisualMode: cycleVisualMode,
    onOpenDossier: options.onOpenDossier,
    onOpenPause: () => {
      if (player.alive && !objectiveCtrl.extracted) {
        keys.clear();
        aimingLure = false;
        pauseModal.open();
      }
    },
    onSelectTool: (tool) => {
      if (tool === 'emp') {
        if (empCtrl.charges > 0) {
          activeTool = 'emp';
          aimingLure = false;
          weaponHudTimer = 3.5;
          showToast(`EMP DART READY · ${empCtrl.charges} LEFT`, 'info', 1.5);
        } else {
          showToast('NO EMP DARTS REMAINING', 'warn', 1.6);
        }
      } else if (tool === 'smoke') {
        if (smokeSystem.charges > 0) {
          activeTool = 'smoke';
          aimingLure = false;
          weaponHudTimer = 3.5;
          showToast(
            `SMOKE READY · ${smokeSystem.charges} LEFT (LMB TO THROW)`,
            'info',
            1.6,
          );
        } else {
          showToast('NO SMOKE CANISTERS REMAINING', 'warn', 1.6);
        }
      } else if (tool === 'loud45') {
        if (loadoutCtrl.getSnapshot().hasLoud45) {
          activeTool = 'loud45';
          aimingLure = false;
          weaponHudTimer = 3.5;
        }
      } else if (tool === 'sniper') {
        if (loadoutCtrl.getSnapshot().hasSniper) {
          activeTool = 'sniper';
          aimingLure = false;
          droneCtrl.exit();
          weaponHudTimer = 3.5;
        }
      } else if (tool === 'drone') {
        if (loadoutCtrl.getSnapshot().hasReconDrone) {
          if (droneCtrl.state.active) {
            droneCtrl.exit();
            activeTool = loadoutCtrl.getDefaultTool();
            audio.playDroneToggle(false);
          } else {
            player.crouched = true;
            droneCtrl.enter(player.x, player.z, player.yaw);
            activeTool = 'drone';
            audio.playDroneToggle(true);
          }
          weaponHudTimer = 3.5;
        }
      } else {
        activeTool = loadoutCtrl.getSnapshot().hasSilenced9mm
          ? 'silenced9mm'
          : loadoutCtrl.getDefaultTool();
        weaponHudTimer = 3.5;
      }
    },
    onToggleMute: () => {
      const nextMuted = audio.toggleMute();
      showToast(nextMuted ? 'AUDIO MUTED' : 'AUDIO ENABLED', 'info', 1.4);
    },
  });
  const holdReset = new HoldResetController(RESET_HOLD_SECONDS);

  const player = {
    x: compound.spawn.x,
    y: 0,
    z: compound.spawn.z,
    floor: compound.spawn.floor as FloorLevel,
    yaw: compound.spawn.yaw,
    crouched: false,
    hp: compound.startingHp ?? MAX_PLAYER_HP,
    alive: true,
  };
  let playerHunched = Boolean(compound.startsHunched);
  let mercyDone = false;
  let mercyDialoguePlayed = false;
  let mercySpeechFinished = false;
  let downedTitleText: string | undefined;
  let compoundClearedToastShown = false;
  const ESCORT_HOLD_SEC = 0.42;
  let eHoldActive = false;
  let eHoldElapsed = 0;
  let eHoldTriggered = false;

  const keys = new Set<string>();
  let mouseNdcX = 0;
  let mouseNdcY = 0;
  let hasMouseInput = false;
  let focusBlend = 0;
  let lastFocusDepleted = false;
  let hitFlash = 0;
  let activeTool: ActiveTool = loadoutCtrl.getDefaultTool();
  let weaponHudTimer = 3.5;
  let objectiveHudTimer = 5.0;
  let lastObjectiveBanner = '';
  let aimingLure = false;
  let sprintRippleTimer = 0;
  let footstepTimer = 0.08;
  let dragScrapeTimer = 0.14;
  let compoundAlert: EscalationState = 'Patrol';
  let runSummary: RunSummary | null = null;
  let currentPrompt: InteractPrompt | null = null;
  let toastText: string | null = null;
  let toastTone: 'info' | 'warn' | 'alert' = 'info';
  let toastTimer = 0;
  let searchlightAlarmTimer = 0;
  let footprintCheckTimer = 0;
  let extractBlockedToastTimer = 0;
  let rafId: number | null = null;
  let lastTime = 0;
  let elapsedTime = 0;
  let flashlightOn = false;
  let lastLocationName = '';
  let locationBannerTimer = 0;
  let godMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('god') === '1';
  const blackoutOpacities = new Map<string, number>();

  // Story / Lore / Cutscene runtime state
  let hasPlayedStoryIntro = Boolean(options.skipStoryIntro);
  let storyIntroActive = false;
  let pendingKeyholderFocus: IntroCutawayFocus | null = null;
  let m1OutroActive = false;
  let m1OutroDone = false;
  let lastCutsceneDuck: 'none' | 'duck' | 'silence' = 'none';

  const setBgmDuck = (mode: 'none' | 'duck' | 'silence') => {
    if (mode !== lastCutsceneDuck) {
      lastCutsceneDuck = mode;
      audio.setCutsceneBgmDuck(mode);
    }
  };

  const buildMissionAudioFields = () => {
    const loadSnap = loadoutCtrl.getSnapshot();
    const hasFirearm =
      loadSnap.hasSilenced9mm || loadSnap.hasLoud45 || loadSnap.hasSniper;
    const inOuterCamp = hasFirearm;
    const searchlightAlarmActive =
      searchlightAlarmTimer > 0 ||
      searchlightManager.lights.some(
        (l) => l.active && (l.alertDispatched || l.detectionProgress >= 0.98),
      );
    return {
      missionId: compound.id,
      m5Phase: mission5Ctrl.active ? mission5Ctrl.getAudioPhase() : undefined,
      quietRain:
        mission5Ctrl.active &&
        (mission5Ctrl.phase === 'voss_confrontation' ||
          mission5Ctrl.phase === 'voss_silence' ||
          mission5Ctrl.phase === 'burn_objective'),
      noFoghorn: mission5Ctrl.active,
      alpineSnow: compound.theme === 'alpineSnow',
      inOuterCamp,
      searchlightAlarmActive,
    };
  };

  const dispatchDialogueSfx = (sfx: DialogueSfx | 'takedown' | 'radio_static') => {
    if (sfx === 'radio_click') audio.playRadioClick();
    else if (sfx === 'bag_crinkle') audio.playBagCrinkle();
    else if (sfx === 'crt_static') audio.playCrtStatic();
    else if (sfx === 'takedown') audio.playTakedown();
    else if (sfx === 'radio_static') audio.playRadioStatic();
  };

  const dialogueOverlay = createDialogueOverlay(container);
  const worldMarkersOverlay = createWorldMarkersOverlay(container);
  const loreModal = createLoreModal(container, () => {
    keys.clear();
  });
  const cutsceneOverlay = createCutsceneOverlay(container, {
    onAdvance: () => {
      if (betrayalCutscene.state.active) {
        betrayalCutscene.advance();
      }
    },
    onSkip: () => {
      if (betrayalCutscene.state.active) {
        betrayalCutscene.skipToEnd();
      }
    },
  });

  const resolveDialogueAnchor = (
    anchor: DialogueAnchor,
  ): { x: number; y: number; z: number } | null => {
    if (anchor.kind === 'player') {
      return { x: player.x, y: player.y + (player.crouched ? 1.55 : 1.95), z: player.z };
    }
    if (anchor.kind === 'guard') {
      const g = guardManager.guards.find((cand) => cand.id === anchor.guardId);
      if (!g || !g.alive) return null;
      return { x: g.x, y: g.y + 2.05, z: g.z };
    }
    if (anchor.kind === 'world') {
      return { x: anchor.x, y: anchor.y, z: anchor.z };
    }
    return null;
  };

  const showToast = (
    text: string,
    tone: 'info' | 'warn' | 'alert' = 'info',
    duration = 3.2,
  ) => {
    toastText = text;
    toastTone = tone;
    toastTimer = duration;
  };

  const getLureAimCoords = () => {
    let aimX = player.x + Math.sin(player.yaw) * 5.0;
    let aimZ = player.z + Math.cos(player.yaw) * 5.0;
    if (hasMouseInput) {
      const aim = cameraRig.getAimPoint(mouseNdcX, mouseNdcY, player.y);
      if (aim) {
        aimX = aim.x;
        aimZ = aim.z;
      }
    }
    return { aimX, aimZ };
  };

  const getCutawayOpacityAt = (x: number, z: number, floor: FloorLevel): number => {
    for (const b of compound.buildings) {
      const fp = b.footprint;
      const inFootprint =
        x >= fp.minX && x <= fp.maxX && z >= fp.minZ && z <= fp.maxZ;
      if (!inFootprint) continue;
      const runtime = built.cutaways.get(b.id);
      if (!runtime) continue;
      if (runtime.roof.length === 0) return 1;
      if (floor === 1) {
        return runtime.currentUpperOpacity * (1 - runtime.currentRoofOpacity);
      }
      return Math.max(0, 1 - runtime.currentRoofOpacity);
    }
    return 1;
  };

  const applyCutawaysForFocus = (
    fx: number,
    fy: number,
    fz: number,
    floor: FloorLevel,
    immediate: boolean,
    dt: number,
  ): number => {
    const fadeAlpha = immediate ? 1 : 1 - Math.exp(-14 * dt);
    let activeUpperOpacity = floor === 1 ? 1 : 0;
    let foundInside = false;
    for (const building of compound.buildings) {
      const runtime = built.cutaways.get(building.id);
      if (!runtime) continue;
      const targets = getCutawayTargets(fx, fz, floor, building, {
        playerY: fy,
        ramps: compound.ramps,
        slabs: compound.slabs,
      });
      const nextRoof =
        runtime.currentRoofOpacity +
        (targets.roofOpacity - runtime.currentRoofOpacity) * fadeAlpha;
      const nextUpper =
        runtime.currentUpperOpacity +
        (targets.upperFloorOpacity - runtime.currentUpperOpacity) * fadeAlpha;
      built.setCutawayOpacity(building.id, nextRoof, nextUpper);

      const fp = building.footprint;
      if (fx >= fp.minX && fx <= fp.maxX && fz >= fp.minZ && fz <= fp.maxZ) {
        activeUpperOpacity = nextUpper * (1 - nextRoof);
        foundInside = true;
      } else if (!foundInside && targets.roofOpacity === 0) {
        activeUpperOpacity = nextUpper * (1 - nextRoof);
      }

      if (building.darkInterior) {
        const targetBlackout = isBlackoutEngaged(fx, fz, floor, building) ? 1 : 0;
        const prevBlackout = blackoutOpacities.get(building.id) ?? 0;
        const nextBlackout = prevBlackout + (targetBlackout - prevBlackout) * fadeAlpha;
        blackoutOpacities.set(building.id, nextBlackout);
        built.setBlackoutOpacity(building.id, nextBlackout);
      }
    }

    for (const span of built.overheadSpans) {
      const targetSpan = isUnderOverheadSpan(fx, fz, floor, span.slab) ? 0.26 : 1.0;
      const nextSpan = span.currentOpacity + (targetSpan - span.currentOpacity) * fadeAlpha;
      built.setOverheadSpanOpacity(span.slab.id, nextSpan);
    }

    return activeUpperOpacity;
  };

  const buildLoadoutHudProps = () => {
    const snap = loadoutCtrl.getSnapshot();
    const activeLowAmmo =
      (activeTool === 'silenced9mm' && snap.hasSilenced9mm && snap.silenced9mmAmmo <= 2) ||
      (activeTool === 'loud45' && snap.hasLoud45 && snap.loud45Ammo <= 2) ||
      (activeTool === 'sniper' && snap.hasSniper && snap.sniperAmmo <= 1);
    return {
      activeTool,
      hasSilenced9mm: snap.hasSilenced9mm,
      silenced9mmAmmo: snap.silenced9mmAmmo,
      hasLoud45: snap.hasLoud45,
      loud45Ammo: snap.loud45Ammo,
      loud45Suppressed: snap.loud45Suppressed,
      hasSniper: snap.hasSniper,
      sniperAmmo: snap.sniperAmmo,
      hasReconDrone: snap.hasReconDrone,
      droneActive: droneCtrl.state.active,
      droneSignal: droneCtrl.state.signalStrength,
      hasWireCutters: snap.hasWireCutters,
      hasLighter: snap.hasLighter,
      checkpointActive: checkpointMgr.hasCheckpoint(),
      statusOverride: compound.extractionSummaryOverride?.statusLabel,
      hudSettings: currentSettings.hud,
      weaponHudActive:
        weaponHudTimer > 0 ||
        aimingLure ||
        activeTool === 'smoke' ||
        activeTool === 'sniper' ||
        droneCtrl.state.active ||
        activeLowAmmo,
      objectiveHudActive: objectiveHudTimer > 0 || focusBlend > 0.08,
    };
  };

  const triggerMission5Burn = () => {
    if (!mission5Ctrl.triggerBurn()) return;
    const cfg = compound.mission5Burn;
    if (cfg) {
      combatVfx.spawnExplosion(cfg.upsX, 0.2, cfg.upsZ, 5.2);
      combatVfx.spawnExplosion(cfg.upsX - 2.6, 0.2, cfg.upsZ - 3.2, 4.2);
      combatVfx.spawnExplosion(cfg.upsX - 1.5, 0.2, cfg.upsZ - 6.0, 3.8);
    }
    audio.playSmallExplosion();
    cameraRig.addTrauma(0.65);
    fireEscapeVfx.setActive(true);
    guardManager.notifyNoise(cfg?.upsX ?? player.x, cfg?.upsZ ?? player.z, 0, 28);
    showToast('LEVEL 42 BURNING · ESCAPE TO SERVICE ELEVATOR!', 'alert', 4.5);
  };

  const handleGuardNeutralized = (guard: {
    id: string;
    x: number;
    z: number;
    floor: FloorLevel;
    dropsWeapon?: boolean;
    vossTarget?: boolean;
  }) => {
    if (guard.vossTarget && mission5Ctrl.onVossEliminated()) {
      setBgmDuck('none');
      showToast('VOSS ELIMINATED', 'info', 2.2);
    }
    runStats.recordGuardNeutralized();
    if (guard.dropsWeapon !== false) {
      loadoutCtrl.spawnGuardDrop(guard);
    }
    const unlock = objectiveCtrl.onGuardNeutralized(guard.id);
    if (unlock.unlockedOffice) {
      for (const doorId of unlock.doorIds) {
        built.setDoorUnlocked(doorId, true);
      }
      rebuildNav();
      audio.playKeyUnlock();
      hud.pushPickupFeed({ text: 'OFFICE KEY ACQUIRED', tone: 'key' });
      showToast(
        compound.clearAllGuardsToExtract
          ? `KEYCARD ACQUIRED · ${compound.officeLabel ?? '2F DETENTION OFFICE'} UNLOCKED`
          : 'OFFICE KEY ACQUIRED · 2F OFFICE UNLOCKED',
        'info',
        4.0,
      );
    }
    if (
      compound.clearAllGuardsToExtract &&
      !compoundClearedToastShown &&
      guardManager.getAliveGuardCount() === 0
    ) {
      compoundClearedToastShown = true;
      showToast(
        'COMPOUND CLEAR · SURVIVORS SAFE · ESCORT DR. HASSAN TO VAN',
        'info',
        4.2,
      );
    }
  };

  const captureArmoryCheckpoint = () => {
    if (!compound.checkpoint) return;
    const camSnap = cameraManager.getSnapshot();
    const hasFirstAid = loadoutCtrl.isToolCollected('tool-first-aid');
    checkpointMgr.capture({
      spawn: {
        x: compound.checkpoint.x,
        z: compound.checkpoint.z,
        floor: compound.checkpoint.floor,
        yaw: compound.checkpoint.yaw,
      },
      playerHp: hasFirstAid ? MAX_PLAYER_HP : player.hp,
      hunched: hasFirstAid ? false : playerHunched,
      loadout: loadoutCtrl.getSnapshot(),
      empCharges: empCtrl.charges,
      empMaxCharges: empCtrl.maxCharges,
      smokeCharges: smokeSystem.charges,
      smokeMaxCharges: smokeSystem.maxCharges,
      objectives: objectiveCtrl.getSnapshot(),
      breaches: breachManager.getSnapshot(),
      guards: guardManager.getSnapshot(),
      bodies: bodyManager.getSnapshot(),
      cameras: camSnap.cameras,
      searchlights: searchlightManager.getSnapshot(),
      disabledTerminalIds: camSnap.disabledTerminalIds,
      sabotagedBreakerIds: breakerManager.getSabotagedIds(),
      blastedDrumIds: explosiveDrums.filter((d) => d.blasted).map((d) => d.id),
      mercyDone,
      mercySpeechFinished,
      runStats: runStats.getSnapshot(),
    });
    showToast('CHECKPOINT 1 SAVED · ARMORY', 'info', 2.8);
  };

  const restoreCheckpoint = (): boolean => {
    const snap = checkpointMgr.get();
    if (!snap) return false;
    player.x = snap.spawn.x;
    player.y = snap.spawn.floor === 1 ? 3.5 : 0;
    player.z = snap.spawn.z;
    player.floor = snap.spawn.floor;
    player.yaw = snap.spawn.yaw;
    player.crouched = false;
    player.hp = snap.playerHp;
    player.alive = true;
    playerHunched = snap.hunched;
    mercyDone = snap.mercyDone;
    mercySpeechFinished = Boolean(snap.mercySpeechFinished);
    mercyDialoguePlayed = mercySpeechFinished || mercyDone;
    built.setMercyQuiet(mercyDone);

    droneCtrl.reset();
    loadoutCtrl.restoreSnapshot(snap.loadout);
    activeTool = loadoutCtrl.getDefaultTool();
    empCtrl.restoreState(snap.empCharges, snap.empMaxCharges);
    smokeSystem.restoreCharges(snap.smokeCharges, snap.smokeMaxCharges);
    objectiveCtrl.restoreSnapshot(snap.objectives);
    breachManager.restoreSnapshot(snap.breaches);
    for (const b of breachManager.breaches) {
      built.setBreachWallOpen(b.def.wallId, b.state === 'open');
    }
    for (const d of compound.lockedDoors ?? []) {
      built.setDoorUnlocked(d.id, godMode || objectiveCtrl.isDoorUnlocked(d.id));
    }
    rebuildNav();
    guardManager.restoreSnapshot(snap.guards);
    bodyVisuals.reset();
    bodyManager.restoreSnapshot(snap.bodies);
    cameraManager.restoreSnapshot({
      cameras: snap.cameras,
      disabledTerminalIds: snap.disabledTerminalIds,
    });
    searchlightManager.restoreSnapshot(snap.searchlights);
    breakerManager.restoreSabotagedIds(snap.sabotagedBreakerIds);
    built.resetDynamicProps();
    for (const bid of snap.sabotagedBreakerIds) {
      const def = compound.breakers?.find((b) => b.id === bid);
      if (def) {
        built.setBreakerSabotaged(def.propId, true);
        for (const lid of def.lightIds) built.setLightPowered(lid, false);
      }
    }
    const blastedSet = new Set(snap.blastedDrumIds ?? []);
    for (const d of explosiveDrums) {
      d.blasted = blastedSet.has(d.id);
      built.setPropBlasted(d.id, d.blasted);
    }
    keys.clear();
    holdReset.reset();
    dialogueCtrl.clearAmbient();
    dialogueCtrl.clearStory();
    hud.clearPickupFeed();
    audio.resetRunState();
    footprintManager.reset();
    combatVfx.reset();
    lureSystem.reset();
    smokeVisuals.reset();
    focusCtrl.reset();
    impactFeel.reset();
    postProcessing.setImpactEffects(0, 0);
    runStats.restoreSnapshot(snap.runStats);
    hitFlash = 0;
    focusBlend = 0;
    searchlightAlarmTimer = 0;
    footprintCheckTimer = 0;
    extractBlockedToastTimer = 0;
    aimingLure = false;
    compoundAlert = 'Patrol';
    cameraRig.clearTrauma();
    cameraRig.snapTo(player.x, player.y, player.z);
    applyCutawaysForFocus(player.x, player.y, player.z, player.floor, true, 0);
    showToast('RESPAWNED AT CHECKPOINT 1', 'info', 2.4);
    return true;
  };

  const resetInfiltration = () => {
    player.x = compound.spawn.x;
    player.y = 0;
    player.z = compound.spawn.z;
    player.floor = compound.spawn.floor;
    player.yaw = compound.spawn.yaw;
    player.crouched = false;
    player.hp = compound.startingHp ?? MAX_PLAYER_HP;
    player.alive = true;
    playerHunched = Boolean(compound.startsHunched);
    mercyDone = false;
    mercyDialoguePlayed = false;
    mercySpeechFinished = false;
    downedTitleText = undefined;
    compoundClearedToastShown = false;
    eHoldActive = false;
    eHoldElapsed = 0;
    eHoldTriggered = false;
    escortCtrl.reset();
    mission5Ctrl.reset();
    fireEscapeVfx.reset();
    finaleStampEl.classList.remove('finale-stamp-overlay--active');
    finaleStampEl.setAttribute('aria-hidden', 'true');
    for (const d of explosiveDrums) {
      d.blasted = false;
    }
    built.setMercyQuiet(false);
    checkpointMgr.clear();
    droneCtrl.reset();
    footprintManager.reset();
    breachManager.reset();
    for (const b of breachManager.breaches) {
      built.setBreachWallOpen(b.def.wallId, false);
    }
    searchlightManager.reset();
    searchlightAlarmTimer = 0;
    footprintCheckTimer = 0;
    extractBlockedToastTimer = 0;
    focusBlend = 0;
    lastFocusDepleted = false;
    hitFlash = 0;
    loadoutCtrl.reset();
    activeTool = loadoutCtrl.getDefaultTool();
    weaponHudTimer = 3.5;
    objectiveHudTimer = 5.0;
    lastObjectiveBanner = '';
    hud.clearPickupFeed();
    settingsModal.close();
    pauseModal.close();
    aimingLure = false;
    sprintRippleTimer = 0;
    footstepTimer = 0.08;
    dragScrapeTimer = 0.14;
    compoundAlert = 'Patrol';
    runSummary = null;
    currentPrompt = null;
    toastText = null;
    toastTimer = 0;
    lastLocationName = '';
    locationBannerTimer = 0;
    flashlightOn = false;
    playerMesh.setFlashlight(false);

    guardManager.reset();
    combatCtrl.reset();
    empCtrl.reset(compound.loadout?.empDarts ?? 1);
    smokeSystem.reset(compound.loadout?.smokeCanisters ?? 2);
    bodyManager.reset();
    cameraManager.reset();
    breakerManager.reset();
    focusCtrl.reset();
    impactFeel.reset();
    postProcessing.setImpactEffects(0, 0);
    built.resetDynamicProps();
    cameraRig.clearTrauma();
    combatVfx.reset();
    lureSystem.reset();
    staminaCtrl.reset();
    runStats.reset();
    effectsVisual.reset();
    smokeVisuals.reset();
    bodyVisuals.reset();
    holdReset.reset();
    dialogueCtrl.reset();
    overheardMgr.reset();
    loreMgr.reset();
    loreModal.close();
    betrayalCutscene.reset();
    storyIntroActive = false;
    pendingKeyholderFocus = null;
    m1OutroActive = false;
    m1OutroDone = false;
    lastCutsceneDuck = 'none';
    audio.resetRunState();

    // Re-lock dynamic security doors (unless God Mode is active for full compound inspection)
    for (const door of compound.lockedDoors ?? []) {
      built.setDoorUnlocked(door.id, godMode);
    }
    rebuildNav();

    // Roll a fresh random Keyholder (excluding Security Room guard)
    const keyholderId = objectiveCtrl.reset(guardManager.guards);
    guardManager.setKeyholder(keyholderId);

    const keyholderGuard = guardManager.guards.find((g) => g.id === keyholderId) ?? null;
    const introLines = !hasPlayedStoryIntro ? getMissionIntroLines(compound.id) : [];

    if (introLines.length > 0) {
      hasPlayedStoryIntro = true;
      storyIntroActive = true;
      pendingKeyholderFocus = keyholderGuard
        ? {
            x: keyholderGuard.x,
            y: keyholderGuard.y,
            z: keyholderGuard.z,
            floor: keyholderGuard.floor,
          }
        : null;
      cameraRig.snapTo(player.x, player.y, player.z);
      cameraRig.setZoom(8.5);
      applyCutawaysForFocus(player.x, player.y, player.z, player.floor, true, 0);
      dialogueCtrl.enqueueStory(introLines);
      setBgmDuck('duck');
    } else if (keyholderGuard) {
      cameraRig.startIntro(
        {
          x: keyholderGuard.x,
          y: keyholderGuard.y,
          z: keyholderGuard.z,
          floor: keyholderGuard.floor,
        },
        compound.bounds,
        { x: player.x, y: player.y, z: player.z },
      );
      applyCutawaysForFocus(
        keyholderGuard.x,
        keyholderGuard.y,
        keyholderGuard.z,
        keyholderGuard.floor,
        true,
        0,
      );
    } else {
      cameraRig.snapTo(player.x, player.y, player.z);
      applyCutawaysForFocus(player.x, player.y, player.z, player.floor, true, 0);
    }

    playerMesh.setState(player.x, player.y, player.z, player.yaw, player.crouched, 1);

    for (let i = 0; i < guardManager.guards.length; i++) {
      const g = guardManager.guards[i];
      const cut = getCutawayOpacityAt(g.x, g.z, g.floor);
      guardVisuals[i]?.update(
        g,
        built.colliders,
        0,
        cut,
        1,
        player.x,
        player.z,
        cameraRig.isIntroActive(),
      );
    }

    for (let i = 0; i < cameraManager.cameras.length; i++) {
      const cam = cameraManager.cameras[i];
      const cut = getCutawayOpacityAt(cam.x, cam.z, cam.floor);
      cameraVisuals[i]?.update(cam, built.colliders, 0, cut, 0.016);
    }
  };

  const detonateExplosiveDrum = (drumId: string) => {
    const queue = [drumId];
    const visited = new Set<string>();
    const blastRadius = 4.2;

    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);

      const drum = explosiveDrums.find((d) => d.id === id);
      if (!drum || drum.blasted) continue;
      drum.blasted = true;
      built.setPropBlasted(drum.id, true);
      combatVfx.spawnExplosion(drum.x, drum.y, drum.z, blastRadius);
      cameraRig.addTrauma(0.55);
      audio.playSmallExplosion();

      // If this is the Firing Range propane tank, also open the inner fence breach
      let maskedByRange = false;
      if (drum.id === 'fr-propane-tank') {
        const breach = breachManager.breaches.find((b) => b.def.id === 'breach-inner-propane');
        if (breach && breach.state !== 'open') {
          breach.state = 'open';
          built.setBreachWallOpen(breach.def.wallId, true);
          rebuildNav();
          if (breach.def.noiseMaskZoneId) {
            const z = compound.acousticMaskZones?.find(
              (m) => m.id === breach.def.noiseMaskZoneId,
            );
            if (z && Math.hypot(drum.x - z.x, drum.z - z.z) <= z.radius) {
              maskedByRange = true;
            }
          }
          if (maskedByRange) {
            for (const g of guardManager.guards) {
              if (!g.alive || g.floor !== drum.floor) continue;
              if (
                (g.id === 'fr-shooter-1' || g.id === 'fr-shooter-2') &&
                Math.hypot(g.x - drum.x, g.z - drum.z) <= 18
              ) {
                guardManager.dispatchGuard(g.id, drum.x, drum.z - 1.2, false, drum.floor);
              }
            }
            if (!dialogueCtrl.isStoryActive()) {
              dialogueCtrl.playAmbient(
                getFiringRangeAccidentLines(drum.x, drum.z - 1.4),
                'range-accident',
              );
            }
          }
          showToast(
            maskedByRange
              ? 'BREACH OPEN · RANGE GUARDS THINK IT WAS A STRAY ROUND'
              : 'BREACH EXPLOSION · GUARDS ALERTED',
            maskedByRange ? 'info' : 'alert',
            3.4,
          );
        }
      }

      lureSystem.spawnSoundRing(
        drum.x,
        drum.y + 0.08,
        drum.z,
        drum.floor,
        maskedByRange ? 6.5 : 16,
        'gunshot',
      );
      if (!maskedByRange) {
        guardManager.notifyNoise(drum.x, drum.z, drum.floor, 18);
      }

      // Neutralize guards in blast radius
      for (const g of guardManager.guards) {
        if (!g.alive || g.floor !== drum.floor) continue;
        if (Math.hypot(g.x - drum.x, g.z - drum.z) <= blastRadius) {
          const neutralized = guardManager.neutralizeGuard(g.id);
          if (neutralized) {
            bodyManager.spawnBody(neutralized, '45');
            combatVfx.spawnBloodSplatter(
              neutralized.x,
              neutralized.y + 0.9,
              neutralized.z,
              neutralized.x - drum.x,
              neutralized.z - drum.z,
              neutralized.floor,
              neutralized.y,
              true,
            );
            handleGuardNeutralized(neutralized);
          }
        }
      }

      // Break cameras in blast radius
      for (const cam of cameraManager.cameras) {
        if (cam.floor !== drum.floor) continue;
        if (cam.state === 'Broken' || cam.state === 'Disabled') continue;
        if (Math.hypot(cam.x - drum.x, cam.z - drum.z) <= blastRadius) {
          cameraManager.shootCamera(cam.id);
          runStats.recordCameraDestroyed();
        }
      }

      // Damage player if standing too close
      const playableNow = player.alive && !objectiveCtrl.extracted;
      if (
        playableNow &&
        !godMode &&
        player.floor === drum.floor &&
        Math.hypot(player.x - drum.x, player.z - drum.z) <= 3.5
      ) {
        player.hp = Math.max(0, player.hp - 2);
        hitFlash = 1.0;
        audio.playPlayerHit();
        if (player.hp <= 0) {
          player.alive = false;
          aimingLure = false;
          bodyManager.dropDrag();
          audio.playPlayerDown();
        }
      }

      // Chain-detonate nearby explosive drums
      for (const other of explosiveDrums) {
        if (other.blasted || other.floor !== drum.floor) continue;
        if (Math.hypot(other.x - drum.x, other.z - drum.z) <= blastRadius) {
          queue.push(other.id);
        }
      }
    }
  };

  resetInfiltration();

  // Pre-compile all WebGL shaders once at startup so first spark/explosion/ring never stalls
  try {
    renderer.compile(scene, cameraRig.camera);
  } catch {
    // Safe no-op in headless/test contexts
  }

  const releaseLureThrow = () => {
    if (!player.alive || objectiveCtrl.extracted || !lureSystem.canThrow()) return;
    const { aimX, aimZ } = getLureAimCoords();
    lureSystem.throwLure(
      player.x,
      player.z,
      player.y,
      player.floor,
      aimX,
      aimZ,
      built.colliders,
      compound.bounds,
    );
    audio.playLureThrow();
  };

  const releaseSmokeThrow = () => {
    if (!player.alive || objectiveCtrl.extracted || !smokeSystem.canThrow()) return;
    const { aimX, aimZ } = getLureAimCoords();
    if (
      smokeSystem.throwSmoke(
        player.x,
        player.z,
        player.y,
        player.floor,
        aimX,
        aimZ,
        built.colliders,
        compound.bounds,
      )
    ) {
      audio.playSmokeThrow();
      weaponHudTimer = 3.5;
      if (smokeSystem.charges <= 0 && activeTool === 'smoke') {
        activeTool = loadoutCtrl.getDefaultTool();
      }
    }
  };

  const fireEmpDart = () => {
    if (
      !player.alive ||
      objectiveCtrl.extracted ||
      cameraRig.isIntroActive() ||
      aimingLure
    ) {
      return;
    }
    if (empCtrl.charges <= 0) {
      showToast('NO EMP DARTS REMAINING', 'warn', 1.6);
      activeTool = loadoutCtrl.getDefaultTool();
      return;
    }
    if (bodyManager.draggedBodyId !== null) {
      bodyManager.dropDrag();
    }

    const shot = empCtrl.fire(
      player.x,
      player.y,
      player.z,
      player.yaw,
      player.floor,
      player.crouched,
      built.colliders,
      guardManager.guards,
      cameraManager.cameras,
    );
    if (!shot.fired) return;

    weaponHudTimer = 3.5;
    audio.playEmpDartFire();
    effectsVisual.spawnEmpTracer(
      shot.fromX,
      shot.fromY,
      shot.fromZ,
      shot.toX,
      shot.toY,
      shot.toZ,
    );
    guardManager.notifyNoise(player.x, player.z, player.floor, shot.shotNoiseRadius);

    if (shot.hitKind === 'camera' && shot.targetId) {
      const looped = cameraManager.loopCamera(shot.targetId);
      if (looped) {
        audio.playEmpCameraLoop();
        lureSystem.spawnSoundRing(
          shot.toX,
          player.y,
          shot.toZ,
          player.floor,
          2.6,
          'emp',
        );
        showToast('CAMERA LOOPED · PERMANENT (ZERO EVIDENCE)', 'info', 2.8);
      }
    } else {
      audio.playBulletImpact('wall');
      showToast('EMP DART · NO CAMERA HIT', 'warn', 1.8);
    }

    if (empCtrl.charges <= 0) {
      activeTool = loadoutCtrl.getDefaultTool();
    }
  };

  const launchPendingKeyholderIntro = () => {
    storyIntroActive = false;
    setBgmDuck('none');
    dialogueCtrl.clearStory();
    dialogueOverlay.render(
      [],
      resolveDialogueAnchor,
      cameraRig.camera,
      viewportW,
      viewportH,
      false,
    );
    if (pendingKeyholderFocus) {
      const kh = pendingKeyholderFocus;
      pendingKeyholderFocus = null;
      cameraRig.startIntro(kh, compound.bounds, {
        x: player.x,
        y: player.y,
        z: player.z,
      });
      applyCutawaysForFocus(kh.x, kh.y, kh.z, kh.floor, true, 0);
    } else {
      cameraRig.setZoom(11.2);
      cameraRig.snapTo(player.x, player.y, player.z);
      applyCutawaysForFocus(player.x, player.y, player.z, player.floor, true, 0);
    }
  };

  const finishM1Outro = () => {
    m1OutroActive = false;
    m1OutroDone = true;
    setBgmDuck('none');
    dialogueCtrl.clearStory();
  };

  const executeInteract = () => {
    if (!player.alive || objectiveCtrl.extracted || cameraRig.isIntroActive()) return;
    if (!currentPrompt || !currentPrompt.actionable) return;

    switch (currentPrompt.kind) {
      case 'hideBody': {
        const spot = compound.hidingSpots.find((s) => s.id === currentPrompt!.targetId);
        const prop = spot ? compound.props.find((p) => p.id === spot.propId) : undefined;
        if (bodyManager.hideDraggedBody(currentPrompt.targetId)) {
          runStats.recordBodyHidden();
          if (spot) {
            built.triggerHidingSpotOpen(spot.propId);
          }
          audio.playHideBody(prop?.kind === 'locker' ? 'locker' : 'dumpster');
          showToast('BODY HIDDEN · ZERO EVIDENCE', 'info', 2.4);
        }
        break;
      }
      case 'dropBody': {
        bodyManager.dropDrag();
        break;
      }
      case 'interrogate': {
        if (guardManager.startInterrogation(currentPrompt.targetId)) {
          dialogueCtrl.playAmbient(
            getCommanderInterrogationLines(currentPrompt.targetId),
            'interrogation',
          );
          showToast('INTERROGATING COMMANDER · STAY UNSEEN!', 'warn', 3.0);
        }
        break;
      }
      case 'triggerBurn': {
        triggerMission5Burn();
        break;
      }
      case 'spoofDms': {
        if (guardManager.spoofDmsRadio(currentPrompt.targetId)) {
          audio.playRadioClick();
          showToast('DMS RADIO SPOOFED · CHECK-IN CLEARED', 'info', 2.8);
        }
        break;
      }
      case 'toggleEscort': {
        // Triggered strictly via Hold-E (never Tap-E) so world interactions stay unobstructed
        break;
      }
      case 'takedown': {
        const neutralized = guardManager.neutralizeGuard(currentPrompt.targetId);
        if (neutralized) {
          audio.playTakedown();
          impactFeel.triggerTakedown();
          cameraRig.addTrauma(0.24);
          cameraRig.punchZoom(0.26);
          bodyManager.spawnBody(neutralized, 'takedown');
          handleGuardNeutralized(neutralized);
        }
        break;
      }
      case 'mercy': {
        if (!mercyDone) {
          mercyDone = true;
          built.setMercyQuiet(true);
          audio.playMercyHush();
          showToast('REST EASY', 'info', 2.8);
        }
        break;
      }
      case 'pickupTool': {
        const tool = compound.tools?.find((t) => t.id === currentPrompt!.targetId);
        const ev = loadoutCtrl.collectTool(currentPrompt.targetId);
        if (ev && tool) {
          hud.pushPickupFeed(ev);
          weaponHudTimer = 4.0;
          // Mark any mandatory objective linked to this tool pickup BEFORE checkpoint capture
          for (const obj of objectiveCtrl.getObjectives()) {
            if (obj.linkedToolId === tool.id) {
              objectiveCtrl.markObjectiveSecured(obj.id);
            }
          }
          if (tool.kind === 'firstAid') {
            player.hp = MAX_PLAYER_HP;
            playerHunched = false;
            audio.playFirstAidHeal();
            if (checkpointMgr.hasCheckpoint()) {
              checkpointMgr.patch((s) => {
                s.playerHp = MAX_PLAYER_HP;
                s.hunched = false;
                if (!s.loadout.collectedToolIds.includes(tool.id)) {
                  s.loadout.collectedToolIds.push(tool.id);
                }
              });
            }
            showToast('FIRST-AID KIT · FULL HEALTH RESTORED', 'info', 2.8);
          } else if (tool.kind === 'signature9mm') {
            audio.playAmmoPickup();
            activeTool = 'silenced9mm';
            dialogueCtrl.enqueueStory(getArmoryRecoveryLines(player.hp >= MAX_PLAYER_HP));
            if (compound.checkpoint?.triggerToolId === tool.id) {
              captureArmoryCheckpoint();
            }
            if (objectiveCtrl.allObjectivesSecured) {
              showToast(`ALL OBJECTIVES COMPLETE · EXTRACT AT ${compound.extractionLabel ?? 'SNOWCAT'}`, 'info', 3.8);
            }
          } else if (tool.kind === 'gadgetCrate') {
            audio.playAmmoPickup();
            empCtrl.addCharges(1);
            smokeSystem.addCharges(2);
            showToast('OIS CRATE · +1 EMP DART & +2 SMOKE', 'info', 3.0);
          } else if (tool.kind === 'reconDrone') {
            audio.playAmmoPickup();
            showToast('RECON DRONE · PRESS [5] TO DEPLOY', 'info', 3.2);
          } else if (tool.kind === 'sniper') {
            audio.playAmmoPickup();
            activeTool = 'sniper';
            showToast('SUPPRESSED SNIPER (3 RDS) · [6]', 'info', 3.2);
          } else {
            audio.playAmmoPickup();
          }
        }
        break;
      }
      case 'breachFence': {
        const b = breachManager.breaches.find((r) => r.def.id === currentPrompt!.targetId);
        if (!b) break;
        if (b.def.kind === 'hatch') {
          if (breachManager.triggerHatchOpen(b.def.id)) {
            built.setBreachWallOpen(b.def.wallId, true);
            rebuildNav();
            audio.playKeyUnlock();
            showToast('SERVICE HATCH OPEN · ENTERING LEVEL 42', 'info', 2.8);
          }
        } else if (b.def.kind === 'wireCut') {
          if (breachManager.triggerWireCut(b.def.id)) {
            built.setBreachWallOpen(b.def.wallId, true);
            rebuildNav();
            audio.playWireSnip();
            showToast('FENCE CUT · SILENT BREACH OPEN', 'info', 2.6);
          }
        } else if (b.def.kind === 'propane') {
          if (breachManager.startPropaneFuse(b.def.id)) {
            audio.playLighterFlick();
            audio.playFuseSizzle();
            showToast('PROPANE FUSE LIT · STAND BACK (2.5s)', 'warn', 2.4);
          }
        }
        break;
      }
      case 'sabotageBreaker': {
        const res = breakerManager.sabotageBreaker(currentPrompt.targetId);
        if (res) {
          built.setBreakerSabotaged(res.breaker.propId, true);
          for (const lightId of res.lightIds) {
            built.setLightPowered(lightId, false);
          }
          searchlightManager.disableByBreaker(res.breaker.id);
          const camsKilled =
            res.cameraIds.length > 0
              ? cameraManager.disableCameras(res.cameraIds)
              : 0;
          combatVfx.spawnImpactSparks(
            res.breaker.x,
            1.05,
            res.breaker.z,
            player.yaw,
            'camera',
          );
          cameraRig.addTrauma(0.16);
          audio.playBreakerCut();
          lureSystem.spawnSoundRing(
            res.breaker.x,
            0.05,
            res.breaker.z,
            res.breaker.floor,
            3.8,
            'footstep',
          );
          const dispatched = guardManager.dispatchNearestGuardTo(
            res.breaker.x,
            res.breaker.z,
            res.breaker.floor,
            BREAKER_DISPATCH_RADIUS,
          );
          const msg =
            camsKilled > 0
              ? dispatched
                ? 'POWER CUT · LIGHTS & CAMERA OFF (GUARD INVESTIGATING)'
                : 'POWER CUT · LIGHTS & CAMERA OFF'
              : dispatched
                ? 'POWER CUT · LIGHTS OUT (GUARD INVESTIGATING)'
                : 'POWER CUT · LIGHTS OUT';
          showToast(msg, 'info', 3.2);
        }
        break;
      }
      case 'pickupBriefcase': {
        const isMulti = Boolean(compound.objectives && compound.objectives.length > 0);
        const picked = isMulti
          ? objectiveCtrl.pickupObjective(currentPrompt.targetId)
          : objectiveCtrl.pickupBriefcase();
        if (picked) {
          audio.playBriefcasePickup();
          const objLines = isMulti
            ? getObjectivePickupLines(compound.id, currentPrompt.targetId)
            : getVaultPickupLines(compound.id);
          if (objLines.length > 0) {
            dialogueCtrl.enqueueStory(objLines);
          }
          showToast(
            objectiveCtrl.allObjectivesSecured
              ? `INTEL SECURED · EXTRACT AT ${compound.extractionLabel ?? 'VAN'}`
              : `INTEL SECURED · ${objectiveCtrl.getObjectiveBanner()}`,
            'info',
            3.8,
          );
        }
        break;
      }
      case 'disableTerminal': {
        const term = compound.terminalLinks.find((t) => t.id === currentPrompt!.targetId);
        const count = cameraManager.disableTerminal(currentPrompt.targetId);
        const slOff = searchlightManager.disableByTerminal(currentPrompt.targetId);
        const newlyUnlocked = term?.doorIds?.length
          ? objectiveCtrl.unlockDoors(term.doorIds)
          : [];
        for (const doorId of newlyUnlocked) {
          built.setDoorUnlocked(doorId, true);
        }
        if (newlyUnlocked.length > 0) rebuildNav();
        audio.playTerminalDisable();
        runStats.recordTerminalDisabled(count);
        if (newlyUnlocked.length > 0) {
          audio.playKeyUnlock();
          showToast(
            `SECURITY HUB · ${count} CAMERAS, ${slOff.length} LIGHTS OFF & GATE UNLOCKED`,
            'info',
            3.8,
          );
        } else if (count > 0 || slOff.length > 0) {
          showToast(
            `TERMINAL · ${count} CAMERAS & ${slOff.length} SEARCHLIGHT OFF`,
            'info',
            3.4,
          );
        } else {
          showToast('SECURITY TERMINAL · OFFLINE', 'info', 2.4);
        }
        break;
      }
      case 'pickupKey': {
        const res = objectiveCtrl.pickupKey(currentPrompt.targetId);
        if (res.pickedUp) {
          for (const doorId of res.doorIds) {
            built.setDoorUnlocked(doorId, true);
          }
          audio.playKeyUnlock();
          hud.pushPickupFeed({ text: `${res.label.toUpperCase()}`, tone: 'key' });
          showToast(
            `${res.label.toUpperCase()} ACQUIRED · SHORTCUT UNLOCKED`,
            'info',
            3.4,
          );
        }
        break;
      }
      case 'pickupAmmo': {
        const ev = loadoutCtrl.collectAmmoBox(currentPrompt.targetId);
        if (ev) {
          audio.playAmmoPickup();
          hud.pushPickupFeed(ev);
          weaponHudTimer = 3.5;
          if (activeTool === 'unarmed') {
            activeTool = loadoutCtrl.getDefaultTool();
          }
        }
        break;
      }
      case 'pickupSuppressor': {
        const ev = loadoutCtrl.collectSuppressor(currentPrompt.targetId);
        if (ev) {
          audio.playAmmoPickup();
          hud.pushPickupFeed(ev);
          weaponHudTimer = 3.5;
        }
        break;
      }
      case 'dragBody': {
        aimingLure = false;
        if (activeTool === 'smoke') activeTool = loadoutCtrl.getDefaultTool();
        bodyManager.startDrag(currentPrompt.targetId);
        break;
      }
      case 'readLore': {
        const loreItem = loreMgr.getItemById(currentPrompt.targetId);
        if (loreItem) {
          loreMgr.markRead(loreItem.id);
          options.onLoreRead?.(compound.id, loreMgr.getReadIds());
          audio.playPaperRustle();
          keys.clear();
          aimingLure = false;
          loreModal.open(loreItem);
        }
        break;
      }
      default:
        break;
    }
  };

  const fireSilencedPistol = () => {
    if (
      !player.alive ||
      objectiveCtrl.extracted ||
      pauseModal.isOpen() ||
      settingsModal.isOpen() ||
      storyIntroActive ||
      m1OutroActive ||
      betrayalCutscene.state.active ||
      loreModal.isOpen() ||
      cameraRig.isIntroActive() ||
      aimingLure ||
      activeTool === 'smoke'
    ) {
      return;
    }

    if (activeTool === 'unarmed' || activeTool === 'drone') {
      if (activeTool === 'unarmed') {
        weaponHudTimer = 3.5;
        showToast('UNARMED · USE [E] TAKEDOWN', 'warn', 1.6);
      }
      return;
    }

    if (!combatCtrl.canFire()) return;

    const ammoAttempt = loadoutCtrl.consumeFirearmShot(activeTool);
    if (!ammoAttempt.ok) {
      weaponHudTimer = 3.5;
      if (ammoAttempt.reason === 'empty') {
        audio.playDryFire();
        showToast(
          ammoAttempt.weapon === 'sniper'
            ? 'OUT OF SNIPER AMMO'
            : ammoAttempt.weapon === 'silenced9mm'
              ? 'OUT OF 9MM AMMO'
              : 'OUT OF .45 AMMO',
          'warn',
          1.6,
        );
      } else {
        showToast('UNARMED · USE [E] TAKEDOWN', 'warn', 1.6);
      }
      return;
    }

    // Auto-drop dragged body on Left-Click so players are never jammed in combat
    if (bodyManager.draggedBodyId !== null) {
      bodyManager.dropDrag();
    }

    const is45 = ammoAttempt.weapon === 'loud45';
    const isSniper = ammoAttempt.weapon === 'sniper';
    const shot = combatCtrl.fire(
      player.x,
      player.y,
      player.z,
      player.yaw,
      player.floor,
      player.crouched,
      built.colliders,
      guardManager.guards,
      cameraManager.cameras,
      isSniper ? SNIPER_MAX_RANGE : undefined,
      ammoAttempt.noiseRadius,
      isSniper ? SNIPER_GUARD_HIT_RADIUS : is45 ? GUARD_HIT_RADIUS_45 : GUARD_HIT_RADIUS_9MM,
      isSniper ? SNIPER_COOLDOWN_SEC : undefined,
      explosiveDrums,
    );
    if (!shot.fired) return;

    weaponHudTimer = 3.5;
    runStats.recordShotFired();
    if (isSniper) {
      audio.playSniperShot();
      cameraRig.addTrauma(0.32);
      cameraRig.punchZoom(0.24);
      combatVfx.spawnMuzzleFlash(shot.fromX, shot.fromY, shot.fromZ, player.yaw, false);
    } else if (ammoAttempt.suppressed) {
      audio.playSilencedShot();
      cameraRig.addTrauma(is45 ? 0.26 : 0.14);
      if (is45) cameraRig.punchZoom(0.18);
      combatVfx.spawnMuzzleFlash(shot.fromX, shot.fromY, shot.fromZ, player.yaw, is45);
    } else {
      audio.playLoudPistolShot();
      cameraRig.addTrauma(0.42);
      cameraRig.punchZoom(0.28);
      combatVfx.spawnMuzzleFlash(shot.fromX, shot.fromY, shot.fromZ, player.yaw, true);
    }
    playerMesh.triggerRecoil();
    const shotSurf = detectPlayerSurface(
      player.x,
      player.z,
      player.y,
      player.floor,
      compound,
    );
    audio.playBrassClink(shotSurf);
    combatVfx.spawnBrassCasing(
      player.x,
      player.y + (player.crouched ? 0.72 : 1.07),
      player.z,
      player.yaw,
      player.y,
    );
    if (shot.hitKind === 'drum' && shot.targetId) {
      detonateExplosiveDrum(shot.targetId);
    } else if (shot.hitKind === 'cover') {
      audio.playBulletImpact('wall');
      combatVfx.spawnImpactSparks(shot.toX, shot.toY, shot.toZ, player.yaw, 'wall');
      const hitPropane = breachManager.hitByBullet(shot.toX, shot.toZ, player.floor);
      if (hitPropane) {
        audio.playFuseSizzle();
        showToast('PROPANE TANK IGNITED · STAND BACK (2.5s)', 'warn', 2.4);
      }
    } else if (shot.hitKind === 'guard' || shot.hitKind === 'camera') {
      audio.playBulletImpact(shot.hitKind);
      if (shot.hitKind === 'camera') {
        combatVfx.spawnImpactSparks(shot.toX, shot.toY, shot.toZ, player.yaw, 'camera');
        cameraRig.addTrauma(0.18);
      }
    }

    effectsVisual.spawnPlayerTracer(
      shot.fromX,
      shot.fromY,
      shot.fromZ,
      shot.toX,
      shot.toY,
      shot.toZ,
      is45,
    );

    // Muffled suppressed ring (~4.2m) vs loud .45 gunshot ring (~16m)
    lureSystem.spawnSoundRing(
      player.x,
      player.y,
      player.z,
      player.floor,
      shot.shotNoiseRadius,
      ammoAttempt.suppressed ? 'footstep' : 'lure',
    );
    guardManager.notifyNoise(
      player.x,
      player.z,
      player.floor,
      shot.shotNoiseRadius,
    );

    if (shot.impactNoiseRadius > 0) {
      guardManager.notifyNoise(
        shot.toX,
        shot.toZ,
        player.floor,
        shot.impactNoiseRadius,
      );
    }

    // Mission 5: allowing a shot at the Backup UPS Core once Burn Level 42 is active
    if (
      mission5Ctrl.active &&
      mission5Ctrl.phase === 'burn_objective' &&
      compound.mission5Burn &&
      Math.hypot(
        shot.toX - compound.mission5Burn.upsX,
        shot.toZ - compound.mission5Burn.upsZ,
      ) <= 1.9
    ) {
      triggerMission5Burn();
    }

    if (shot.hitKind === 'guard' && shot.targetId) {
      const dmg = guardManager.damageGuard(shot.targetId, player.x, player.z, {
        lethalOneShot: is45 || isSniper,
      });
      // Visual-only directional blood splatter (rain washes away; not Evidence)
      combatVfx.spawnBloodSplatter(
        shot.toX,
        shot.toY,
        shot.toZ,
        Math.sin(player.yaw),
        Math.cos(player.yaw),
        player.floor,
        player.y,
        dmg.neutralized,
      );
      if (dmg.neutralized && dmg.guard) {
        const heavyImpact = is45 || isSniper;
        impactFeel.triggerGunKill(heavyImpact);
        cameraRig.addTrauma(heavyImpact ? 0.34 : 0.16);
        cameraRig.punchZoom(heavyImpact ? 0.38 : 0.22);
        audio.playKillConfirm(heavyImpact);
        bodyManager.spawnBody(dmg.guard, isSniper ? 'sniper' : is45 ? '45' : '9mm');
        handleGuardNeutralized(dmg.guard);
      }
    } else if (shot.hitKind === 'camera' && shot.targetId) {
      const camEvt = cameraManager.shootCamera(shot.targetId);
      if (camEvt) {
        runStats.recordCameraDestroyed();
        if (camEvt.tamperAlarm) {
          runStats.recordAlertTriggered();
          audio.playRadioMissedDispatch();
          lureSystem.spawnSoundRing(camEvt.x, 0.06, camEvt.z, camEvt.floor, 13.0, 'gunshot');
          guardManager.dispatchNearestGuardTo(camEvt.x, camEvt.z, camEvt.floor, 22);
          const secGuard = guardManager.getSecurityGuard();
          if (secGuard) {
            guardManager.dispatchGuard(secGuard.id, camEvt.x, camEvt.z, false, camEvt.floor);
          }
          showToast('HARDENED CAMERA · TAMPER ALARM TRIPPED!', 'alert', 4.0);
        } else {
          const secGuard = guardManager.getSecurityGuard();
          if (secGuard) {
            guardManager.dispatchGuard(secGuard.id, camEvt.x, camEvt.z, false);
            showToast('CAMERA SHOT · SECURITY WATCH DISPATCHED', 'warn', 3.4);
          } else {
            showToast('CAMERA DESTROYED · NO OPERATOR ON DUTY', 'info', 2.8);
          }
        }
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (shouldIgnoreGameplayKey(e)) {
      return;
    }
    audio.unlock();

    const code = e.code;
    if (code === 'KeyF' && !e.repeat) {
      flashlightOn = !flashlightOn;
      playerMesh.setFlashlight(flashlightOn);
      showToast(flashlightOn ? 'FLASHLIGHT ON' : 'FLASHLIGHT OFF', 'info', 1.4);
      return;
    }
    if (code === 'KeyG' && !e.repeat) {
      godMode = !godMode;
      if (godMode) {
        player.hp = MAX_PLAYER_HP;
        player.alive = true;
        hitFlash = 0;
        for (const door of compound.lockedDoors ?? []) {
          built.setDoorUnlocked(door.id, true);
        }
        showToast('GOD MODE ON · INVINCIBLE & UNDETECTABLE', 'info', 2.4);
      } else {
        for (const door of compound.lockedDoors ?? []) {
          built.setDoorUnlocked(door.id, objectiveCtrl.isDoorUnlocked(door.id));
        }
        showToast('GOD MODE OFF', 'info', 1.6);
      }
      return;
    }
    if (code === 'KeyM' && !e.repeat) {
      const nextMuted = audio.toggleMute();
      showToast(nextMuted ? 'AUDIO MUTED' : 'AUDIO ENABLED', 'info', 1.4);
      return;
    }
    if (code === 'KeyV' && !e.repeat) {
      cycleVisualMode();
      return;
    }
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    // Settings / Pause modal priority on Escape
    if (settingsModal.isOpen()) {
      if (!e.repeat && code === 'Escape') {
        e.preventDefault();
        settingsModal.close();
      }
      return;
    }

    if (pauseModal.isOpen()) {
      if (!e.repeat && code === 'Escape') {
        e.preventDefault();
        pauseModal.close();
        setBgmDuck('none');
      }
      return;
    }

    // Skip or advance active story/outro/lore overlays cleanly
    if (loreModal.isOpen()) {
      if (!e.repeat && (code === 'Escape' || code === 'KeyE' || code === 'Space')) {
        e.preventDefault();
        loreModal.close();
        keys.clear();
      }
      return;
    }

    if (betrayalCutscene.state.active) {
      if (!e.repeat) {
        if (code === 'Escape') {
          e.preventDefault();
          betrayalCutscene.skipToEnd();
        } else if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          betrayalCutscene.advance();
        }
      }
      return;
    }

    if (storyIntroActive) {
      if (!e.repeat) {
        if (code === 'Escape') {
          e.preventDefault();
          launchPendingKeyholderIntro();
        } else if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          dialogueCtrl.advanceOrSkipStory();
          if (!dialogueCtrl.isStoryActive()) {
            launchPendingKeyholderIntro();
          }
        }
      }
      return;
    }

    if (m1OutroActive) {
      if (!e.repeat) {
        if (code === 'Escape') {
          e.preventDefault();
          finishM1Outro();
        } else if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          dialogueCtrl.advanceOrSkipStory();
          if (!dialogueCtrl.isStoryActive()) {
            finishM1Outro();
          }
        }
      }
      return;
    }

    // Skip intro flyover cleanly on Space or Escape
    if (cameraRig.isIntroActive() && (code === 'Space' || code === 'Escape')) {
      if (!e.repeat) {
        cameraRig.skipIntro();
        applyCutawaysForFocus(player.x, player.y, player.z, player.floor, true, 0);
      }
      return;
    }

    // Single-tap R restores Checkpoint 1 when Downed (if active), or full reset
    if (code === 'KeyR' && !e.repeat && (!player.alive || objectiveCtrl.extracted)) {
      if (!player.alive && checkpointMgr.hasCheckpoint()) {
        restoreCheckpoint();
      } else {
        resetInfiltration();
      }
      return;
    }

    if (code === 'Escape') {
      if (droneCtrl.state.active) {
        droneCtrl.exit();
        activeTool = loadoutCtrl.getDefaultTool();
        audio.playDroneToggle(false);
        return;
      }
      if (aimingLure || activeTool === 'smoke') {
        aimingLure = false;
        if (activeTool === 'smoke') activeTool = loadoutCtrl.getDefaultTool();
        return;
      }
      if (!e.repeat && player.alive && !objectiveCtrl.extracted) {
        keys.clear();
        pauseModal.open();
        return;
      }
    }

    if (player.alive && !objectiveCtrl.extracted && !cameraRig.isIntroActive()) {
      if (code === 'Digit5' && !e.repeat) {
        if (loadoutCtrl.getSnapshot().hasReconDrone) {
          if (droneCtrl.state.active) {
            droneCtrl.exit();
            activeTool = loadoutCtrl.getDefaultTool();
            audio.playDroneToggle(false);
          } else {
            player.crouched = true;
            aimingLure = false;
            droneCtrl.enter(player.x, player.z, player.yaw);
            activeTool = 'drone';
            audio.playDroneToggle(true);
            weaponHudTimer = 3.5;
          }
        }
        return;
      }
      if (code === 'Digit6' && !e.repeat) {
        if (loadoutCtrl.getSnapshot().hasSniper) {
          if (droneCtrl.state.active) {
            droneCtrl.exit();
            audio.playDroneToggle(false);
          }
          activeTool = 'sniper';
          aimingLure = false;
          weaponHudTimer = 3.5;
        }
        return;
      }
      if (code === 'Digit1' && !e.repeat) {
        activeTool = loadoutCtrl.toggleOrSelectPrimaryFirearm(activeTool);
        weaponHudTimer = 3.5;
        return;
      }
      if (code === 'Digit4' && !e.repeat) {
        if (loadoutCtrl.getSnapshot().hasLoud45) {
          activeTool = 'loud45';
          aimingLure = false;
          weaponHudTimer = 3.5;
        }
        return;
      }
      if (code === 'Digit2' && !e.repeat) {
        if (activeTool === 'emp') {
          activeTool = loadoutCtrl.getDefaultTool();
        } else if (empCtrl.charges > 0) {
          activeTool = 'emp';
          aimingLure = false;
          weaponHudTimer = 3.5;
          showToast(`EMP DART READY · ${empCtrl.charges} LEFT`, 'info', 1.6);
        } else {
          showToast('NO EMP DARTS REMAINING', 'warn', 1.6);
        }
        return;
      }
      if (code === 'KeyX' && !e.repeat) {
        fireEmpDart();
        return;
      }

      if (code === 'KeyC' && !e.repeat) {
        player.crouched = !player.crouched;
      }

      if (code === 'KeyE' && !e.repeat) {
        if (escortCtrl.canInteract(player.x, player.z, player.floor)) {
          eHoldActive = true;
          eHoldElapsed = 0;
          eHoldTriggered = false;
        } else {
          executeInteract();
        }
      }

      // Hold Q to aim Lure trajectory & sound ring; release Q to throw
      if (
        code === 'KeyQ' &&
        !e.repeat &&
        lureSystem.canThrow() &&
        bodyManager.draggedBodyId === null
      ) {
        if (activeTool === 'smoke') activeTool = loadoutCtrl.getDefaultTool();
        aimingLure = true;
      }

      // Press 3 or Z to select Smoke Canister (continuously shows arc; LMB throws)
      if ((code === 'Digit3' || code === 'KeyZ') && !e.repeat) {
        if (activeTool === 'smoke') {
          activeTool = loadoutCtrl.getDefaultTool();
        } else if (smokeSystem.charges > 0) {
          aimingLure = false;
          activeTool = 'smoke';
          weaponHudTimer = 3.5;
          showToast(
            `SMOKE READY · ${smokeSystem.charges} LEFT (LMB TO THROW)`,
            'info',
            1.6,
          );
        } else {
          showToast('NO SMOKE CANISTERS REMAINING', 'warn', 1.6);
        }
        return;
      }
    }

    keys.add(code);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    keys.delete(code);

    if (code === 'KeyE' && eHoldActive) {
      const wasTriggered = eHoldTriggered;
      eHoldActive = false;
      eHoldElapsed = 0;
      eHoldTriggered = false;
      if (!wasTriggered && player.alive && !objectiveCtrl.extracted) {
        executeInteract();
      }
    }

    if (code === 'KeyQ' && aimingLure) {
      aimingLure = false;
      if (player.alive && !objectiveCtrl.extracted) {
        releaseLureThrow();
      }
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    audio.unlock();

    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest(
        '.hud-map-select, .hud-style-btn, .hud-pause-btn, .hud-dossier-btn, .hud-dossier-switch, .hud-loadout-pill, .lore-modal-backdrop, .cutscene-overlay, .pause-modal-backdrop, .settings-modal-backdrop',
      )
    ) {
      return;
    }

    if (
      loreModal.isOpen() ||
      pauseModal.isOpen() ||
      settingsModal.isOpen() ||
      betrayalCutscene.state.active
    ) {
      return;
    }

    if (storyIntroActive && e.button === 0) {
      dialogueCtrl.advanceOrSkipStory();
      if (!dialogueCtrl.isStoryActive()) {
        launchPendingKeyholderIntro();
      }
      return;
    }

    if (m1OutroActive && e.button === 0) {
      dialogueCtrl.advanceOrSkipStory();
      if (!dialogueCtrl.isStoryActive()) {
        finishM1Outro();
      }
      return;
    }

    if (cameraRig.isIntroActive() && e.button === 0) {
      cameraRig.skipIntro();
      applyCutawaysForFocus(player.x, player.y, player.z, player.floor, true, 0);
      return;
    }

    // Right-click cancels active Hold-Q lure or selected Smoke mode
    if (e.button === 2 && (aimingLure || activeTool === 'smoke')) {
      aimingLure = false;
      if (activeTool === 'smoke') activeTool = loadoutCtrl.getDefaultTool();
      return;
    }

    if (e.button === 0) {
      if (activeTool === 'smoke') {
        if (smokeSystem.canThrow() && bodyManager.draggedBodyId === null) {
          releaseSmokeThrow();
        }
      } else if (activeTool === 'emp') {
        fireEmpDart();
      } else {
        fireSilencedPistol();
      }
    }
  };

  const onContextMenu = (e: MouseEvent) => {
    if (aimingLure || activeTool === 'smoke' || keys.has('KeyQ')) {
      e.preventDefault();
    }
  };

  const onBlur = () => {
    keys.clear();
    aimingLure = false;
    eHoldActive = false;
    eHoldElapsed = 0;
    eHoldTriggered = false;
    holdReset.reset();
  };

  const onPointerMove = (e: PointerEvent) => {
    const rect = canvasRect ?? (canvasRect = renderer.domElement.getBoundingClientRect());
    if (rect.width <= 0 || rect.height <= 0) return;
    mouseNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    hasMouseInput = true;
  };

  const onScroll = () => {
    canvasRect = null;
  };

  const onResize = () => {
    viewportW = container.clientWidth || window.innerWidth;
    viewportH = container.clientHeight || window.innerHeight;
    canvasRect = renderer.domElement.getBoundingClientRect();
    renderer.setPixelRatio(getEffectivePixelRatio(visualMode));
    renderer.setSize(viewportW, viewportH);
    cameraRig.resize(viewportW, viewportH);
    postProcessing.setSize(viewportW, viewportH);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', onBlur);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);

  const step = (dt: number) => {
    elapsedTime += dt;
    built.updateLights(elapsedTime);
    if (
      compound.theme !== 'alpineSnow' ||
      storyIntroActive ||
      m1OutroActive ||
      betrayalCutscene.state.active ||
      loreModal.isOpen() ||
      pauseModal.isOpen() ||
      settingsModal.isOpen() ||
      cameraRig.isIntroActive()
    ) {
      atmosphere.update(
        player.x,
        player.z,
        dt,
        compound.theme === 'alpineSnow'
          ? [{ x: player.x, y: player.y + 1.4, z: player.z, yaw: player.yaw, cold: true }]
          : undefined,
      );
    }

    // 0. Toast fade timer (unscaled dt)
    if (toastTimer > 0) {
      toastTimer = Math.max(0, toastTimer - dt);
      if (toastTimer <= 0) {
        toastText = null;
      }
    }

    // 0b. Story Intro (Escapists-style floating dialogue over spawn/van) before Keyholder flyover
    if (storyIntroActive) {
      const dlgTick = dialogueCtrl.update(dt);
      for (const sfx of dlgTick.sfxEvents) dispatchDialogueSfx(sfx);
      for (const v of dlgTick.garbleVoices) audio.playGarbleBlip(v);
      if (dlgTick.storyCompleted || !dialogueCtrl.isStoryActive()) {
        launchPendingKeyholderIntro();
      }
      const upperOp = applyCutawaysForFocus(
        player.x,
        player.y,
        player.z,
        player.floor,
        false,
        dt,
      );
      const introMarkers: WorldMarkerItem[] = [];
      for (let i = 0; i < guardManager.guards.length; i++) {
        const g = guardManager.guards[i];
        const cut = getCutawayOpacityAt(g.x, g.z, g.floor);
        guardVisuals[i]?.update(g, built.colliders, 0, cut, dt, player.x, player.z, true);
        if (g.alive && g.isKeyholder) {
          introMarkers.push({
            id: `role-${g.id}`,
            kind: 'key',
            x: g.x,
            y: g.y + 2.45,
            z: g.z,
            opacity: 1,
            scale: 1.2 + 0.14 * Math.sin(elapsedTime * 7),
          });
        }
      }
      worldMarkersOverlay.render(
        introMarkers,
        cameraRig.camera,
        viewportW,
        viewportH,
      );
      for (let i = 0; i < cameraManager.cameras.length; i++) {
        const cam = cameraManager.cameras[i];
        const cut = getCutawayOpacityAt(cam.x, cam.z, cam.floor);
        cameraVisuals[i]?.update(cam, built.colliders, 0, cut, dt);
      }
      effectsVisual.setAimLaser(null);
      effectsVisual.setLurePreview(null, null);
      effectsVisual.update(lureSystem.projectiles, lureSystem.rings, upperOp, 0);
      audio.update({
        ...buildMissionAudioFields(),
        insideBuilding: false,
        terminalDistance: Infinity,
        terminalDisabled: false,
        generatorDistance: getNearestGeneratorDistance(
          player.x,
          player.z,
          player.floor,
          compound.props,
        ),
        focusBlend: 0,
        escalation: 'Patrol',
        globalAlarmActive: false,
        hp: player.hp,
        alive: player.alive,
        extracted: false,
        dt,
      });
      dialogueOverlay.render(
        dialogueCtrl.getActiveViews(),
        resolveDialogueAnchor,
        cameraRig.camera,
        viewportW,
        viewportH,
        true,
      );
      hud.update({
        compoundName: compound.name,
        floor: player.floor,
        crouched: player.crouched,
        sprinting: false,
        draggingBody: false,
        stamina: staminaCtrl.stamina,
        staminaExhausted: staminaCtrl.exhausted,
        insideBuildingName: null,
        resetActive: false,
        resetProgress: 0,
        hp: player.hp,
        maxHp: MAX_PLAYER_HP,
        alive: player.alive,
        extracted: false,
        runSummary,
        elapsedSeconds: runStats.elapsedSeconds,
        muted: audio.muted,
        escalation: compoundAlert,
        globalAlarmActive: false,
        focusBlend: 0,
        godMode,
        visualMode,
        ...buildLoadoutHudProps(),
        empCharges: empCtrl.charges,
        empMaxCharges: empCtrl.maxCharges,
        smokeCharges: smokeSystem.charges,
        smokeMaxCharges: smokeSystem.maxCharges,
        smokeReady: smokeSystem.canThrow(),
        lureReady: true,
        aimingLure: false,
        hitFlash: 0,
        objectiveText: objectiveCtrl.getObjectiveBanner(),
        interactPrompt: null,
        toastText,
        toastTone,
        introActive: true,
        storyBlocking: true,
      });
      return;
    }

    // 0c. Mission 2 Betrayal Cutscene overlay (keeps rain running, silences music on cue)
    if (betrayalCutscene.state.active) {
      const bTick = betrayalCutscene.update(dt);
      setBgmDuck(bTick.bgmDuckMode);
      for (const sfx of bTick.sfxEvents) dispatchDialogueSfx(sfx);
      for (const v of bTick.garbleVoices) audio.playGarbleBlip(v);
      cutsceneOverlay.update(betrayalCutscene.state);
      dialogueOverlay.render(
        [],
        resolveDialogueAnchor,
        cameraRig.camera,
        viewportW,
        viewportH,
        false,
      );
      audio.update({
        ...buildMissionAudioFields(),
        insideBuilding: false,
        terminalDistance: Infinity,
        terminalDisabled: true,
        generatorDistance: Infinity,
        focusBlend: 0,
        escalation: compoundAlert,
        globalAlarmActive: false,
        hp: player.hp,
        alive: player.alive,
        extracted: true,
        dt,
      });
      return;
    }
    cutsceneOverlay.update(betrayalCutscene.state);

    // 0d. Mission 1 Outro mini-cutscene beside extraction van
    if (m1OutroActive) {
      const dlgTick = dialogueCtrl.update(dt);
      for (const sfx of dlgTick.sfxEvents) dispatchDialogueSfx(sfx);
      for (const v of dlgTick.garbleVoices) audio.playGarbleBlip(v);
      if (dlgTick.storyCompleted || !dialogueCtrl.isStoryActive()) {
        finishM1Outro();
      }
      const exX = compound.extraction?.x ?? player.x;
      const exZ = compound.extraction?.z ?? player.z;
      cameraRig.setZoom(8.4);
      cameraRig.update(exX, 0, exZ, dt, 0, 0, 0);
      dialogueOverlay.render(
        dialogueCtrl.getActiveViews(),
        resolveDialogueAnchor,
        cameraRig.camera,
        viewportW,
        viewportH,
        true,
      );
      audio.update({
        ...buildMissionAudioFields(),
        insideBuilding: false,
        terminalDistance: Infinity,
        terminalDisabled: true,
        generatorDistance: Infinity,
        focusBlend: 0,
        escalation: compoundAlert,
        globalAlarmActive: false,
        hp: player.hp,
        alive: player.alive,
        extracted: true,
        dt,
      });
      hud.update({
        compoundName: compound.name,
        floor: player.floor,
        crouched: player.crouched,
        sprinting: false,
        draggingBody: false,
        stamina: staminaCtrl.stamina,
        staminaExhausted: staminaCtrl.exhausted,
        insideBuildingName: null,
        resetActive: false,
        resetProgress: 0,
        hp: player.hp,
        maxHp: MAX_PLAYER_HP,
        alive: player.alive,
        extracted: false,
        runSummary,
        elapsedSeconds: runStats.elapsedSeconds,
        muted: audio.muted,
        escalation: compoundAlert,
        globalAlarmActive: false,
        focusBlend: 0,
        godMode,
        visualMode,
        ...buildLoadoutHudProps(),
        empCharges: empCtrl.charges,
        empMaxCharges: empCtrl.maxCharges,
        smokeCharges: smokeSystem.charges,
        smokeMaxCharges: smokeSystem.maxCharges,
        smokeReady: smokeSystem.canThrow(),
        lureReady: true,
        aimingLure: false,
        hitFlash: 0,
        objectiveText: objectiveCtrl.getObjectiveBanner(),
        interactPrompt: null,
        toastText,
        toastTone,
        introActive: false,
        storyBlocking: true,
      });
      return;
    }

    // 0e. Pause world simulation while reading a Lore Modal or Pause/Settings open
    if (loreModal.isOpen() || pauseModal.isOpen() || settingsModal.isOpen()) {
      postProcessing.setImpactEffects(0, 0);
      setBgmDuck(pauseModal.isOpen() || settingsModal.isOpen() ? 'duck' : 'none');
      audio.update({
        ...buildMissionAudioFields(),
        insideBuilding: lastLocationName !== 'EXTERIOR',
        terminalDistance: Infinity,
        terminalDisabled: false,
        generatorDistance: getNearestGeneratorDistance(
          player.x,
          player.z,
          player.floor,
          compound.props,
        ),
        focusBlend: 0,
        escalation: compoundAlert,
        globalAlarmActive: cameraManager.globalAlarmActive,
        hp: player.hp,
        alive: player.alive,
        extracted: objectiveCtrl.extracted,
        dt,
      });
      hud.update({
        compoundName: compound.name,
        floor: player.floor,
        crouched: player.crouched,
        sprinting: false,
        draggingBody: bodyManager.draggedBodyId !== null,
        stamina: staminaCtrl.stamina,
        staminaExhausted: staminaCtrl.exhausted,
        insideBuildingName: null,
        resetActive: false,
        resetProgress: 0,
        hp: player.hp,
        maxHp: MAX_PLAYER_HP,
        alive: player.alive,
        extracted: objectiveCtrl.extracted,
        runSummary,
        elapsedSeconds: runStats.elapsedSeconds,
        muted: audio.muted,
        escalation: compoundAlert,
        globalAlarmActive: cameraManager.globalAlarmActive,
        focusBlend,
        concentration: focusCtrl.concentration,
        concentrationDepleted: focusCtrl.depleted,
        focusActive: false,
        godMode,
        visualMode,
        ...buildLoadoutHudProps(),
        empCharges: empCtrl.charges,
        empMaxCharges: empCtrl.maxCharges,
        smokeCharges: smokeSystem.charges,
        smokeMaxCharges: smokeSystem.maxCharges,
        smokeReady: smokeSystem.canThrow(),
        lureReady: lureSystem.canThrow(),
        aimingLure,
        hitFlash,
        objectiveText: objectiveCtrl.getObjectiveBanner(),
        interactPrompt: null,
        toastText,
        toastTone,
        introActive: cameraRig.isIntroActive(),
      });
      return;
    }

    // 1. Intro Camera Flyover — pauses live AI/movement so Compound stays fair
    if (cameraRig.isIntroActive()) {
      dialogueOverlay.render(
        [],
        resolveDialogueAnchor,
        cameraRig.camera,
        viewportW,
        viewportH,
        false,
      );
      const introFrame = cameraRig.updateIntro(dt);
      const focusTarget = introFrame.cutawayFocus ?? {
        x: player.x,
        y: player.y,
        z: player.z,
        floor: player.floor,
      };
      const upperOp = applyCutawaysForFocus(
        focusTarget.x,
        focusTarget.y,
        focusTarget.z,
        focusTarget.floor,
        false,
        dt,
      );

      const introMarkers: WorldMarkerItem[] = [];
      for (let i = 0; i < guardManager.guards.length; i++) {
        const g = guardManager.guards[i];
        const cut = getCutawayOpacityAt(g.x, g.z, g.floor);
        guardVisuals[i]?.update(g, built.colliders, 0, cut, dt, player.x, player.z, true);
        if (g.alive && g.isKeyholder) {
          introMarkers.push({
            id: `role-${g.id}`,
            kind: 'key',
            x: g.x,
            y: g.y + 2.45,
            z: g.z,
            opacity: 1,
            scale: 1.2 + 0.14 * Math.sin(elapsedTime * 7),
          });
        }
      }
      worldMarkersOverlay.render(
        introMarkers,
        cameraRig.camera,
        viewportW,
        viewportH,
      );
      for (let i = 0; i < cameraManager.cameras.length; i++) {
        const cam = cameraManager.cameras[i];
        const cut = getCutawayOpacityAt(cam.x, cam.z, cam.floor);
        cameraVisuals[i]?.update(cam, built.colliders, 0, cut, dt);
      }
      effectsVisual.setAimLaser(null);
      effectsVisual.setLurePreview(null, null);
      effectsVisual.update(lureSystem.projectiles, lureSystem.rings, upperOp, 0);
      objectiveVisuals.update({
        briefcaseSecured: objectiveCtrl.briefcaseSecured,
        officeUnlocked: objectiveCtrl.officeUnlocked,
        draggingBody: false,
        terminalDisabled: false,
        playerFloor: player.floor,
        getCutawayOpacity: getCutawayOpacityAt,
        getSpotCount: bodyManager.getSpotCount,
        dt,
      });

      hud.update({
        compoundName: compound.name,
        floor: player.floor,
        crouched: player.crouched,
        sprinting: false,
        draggingBody: false,
        stamina: staminaCtrl.stamina,
        staminaExhausted: staminaCtrl.exhausted,
        insideBuildingName: null,
        resetActive: false,
        resetProgress: 0,
        hp: player.hp,
        maxHp: MAX_PLAYER_HP,
        alive: player.alive,
        extracted: objectiveCtrl.extracted,
        runSummary,
        elapsedSeconds: runStats.elapsedSeconds,
        muted: audio.muted,
        escalation: compoundAlert,
        globalAlarmActive: false,
        focusBlend: 0,
        godMode,
        visualMode,
        ...buildLoadoutHudProps(),
        empCharges: empCtrl.charges,
        empMaxCharges: empCtrl.maxCharges,
        smokeCharges: smokeSystem.charges,
        smokeMaxCharges: smokeSystem.maxCharges,
        smokeReady: smokeSystem.canThrow(),
        lureReady: true,
        aimingLure: false,
        hitFlash: 0,
        objectiveText: objectiveCtrl.getObjectiveBanner(),
        interactPrompt: null,
        toastText,
        toastTone,
        introActive: true,
      });
      return;
    }

    // 2. Hold-R reset check (unscaled dt)
    const playable = player.alive && !objectiveCtrl.extracted;
    if (!playable) {
      eHoldActive = false;
      eHoldElapsed = 0;
      eHoldTriggered = false;
    } else if (eHoldActive && !eHoldTriggered) {
      if (!escortCtrl.canInteract(player.x, player.z, player.floor)) {
        eHoldActive = false;
        eHoldElapsed = 0;
      } else {
        eHoldElapsed += dt;
        if (eHoldElapsed >= ESCORT_HOLD_SEC) {
          eHoldTriggered = true;
          eHoldActive = false;
          eHoldElapsed = 0;
          const nextState = escortCtrl.toggleHold(player.x, player.z, player.floor);
          if (nextState === 'holding') {
            audio.playRadioClick();
            showToast('DR. HASSAN · HOLDING POSITION', 'info', 2.2);
          } else if (nextState === 'following') {
            audio.playRadioClick();
            showToast('DR. HASSAN · FOLLOWING', 'info', 2.2);
          }
        }
      }
    }
    const resetState = holdReset.update(playable && keys.has('KeyR'), dt);
    if (resetState.triggered) {
      resetInfiltration();
      return;
    }

    // 3. Hold-Space Tactical Focus with limited Concentration meter + smooth 0.5x timescale
    const inCombat = compoundAlert === 'Alert' || cameraManager.globalAlarmActive;
    const focusHeld = playable && keys.has('Space');
    const focusState = focusCtrl.update(focusHeld, inCombat, dt);
    focusBlend = focusState.blend;
    if (focusState.depleted && !lastFocusDepleted) {
      audio.playFocusDepleted();
    }
    lastFocusDepleted = focusState.depleted;

    const impactState = impactFeel.update(dt);
    postProcessing.setImpactEffects(impactState.sinCity, impactState.punch);
    const timeScale = 1 - focusBlend * (1 - FOCUS_TIME_SCALE);
    const simDt = objectiveCtrl.extracted ? 0 : dt * timeScale * impactState.simScale;

    if (playable) {
      runStats.tick(simDt);
    }

    combatCtrl.update(simDt);
    empCtrl.update(simDt);

    // Advance smooth guard fall animations & trigger floor-impact thud
    const fallenBodies = bodyManager.updateFalls(simDt);
    for (const fallen of fallenBodies) {
      const surf = detectPlayerSurface(
        fallen.x,
        fallen.z,
        fallen.y,
        fallen.floor,
        compound,
      );
      audio.playBodyFall(surf);
    }

    if (hitFlash > 0) {
      hitFlash = Math.max(0, hitFlash - dt * 2.8);
    }

    // 4. Camera-relative WASD movement + Shift stamina sprint + 80% drag speed
    const isDragging = bodyManager.draggedBodyId !== null;
    let playerMoving = false;
    let inputForward = 0;
    let inputRight = 0;
    if (playable) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) inputForward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) inputForward -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) inputRight += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) inputRight -= 1;
    }

    const hasMoveInput = inputForward !== 0 || inputRight !== 0;
    const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const wantSprint = playable && !isDragging && shiftHeld && hasMoveInput;
    if (wantSprint && player.crouched && !staminaCtrl.exhausted && staminaCtrl.stamina > 0) {
      player.crouched = false;
    }

    const staminaState = staminaCtrl.update(wantSprint, hasMoveInput, simDt);
    const isSprinting = staminaState.sprinting && hasMoveInput && playable && !isDragging;

    if (hasMoveInput && droneCtrl.state.active && playable) {
      const { forward, right } = cameraRig.getBasisXZ();
      let dx = forward.x * inputForward + right.x * inputRight;
      let dz = forward.z * inputForward + right.z * inputRight;
      droneCtrl.update(dt, dx, dz, player.x, player.z);
    } else if (droneCtrl.state.active) {
      droneCtrl.update(dt, 0, 0, player.x, player.z);
    }

    if (playable && hasMoveInput && !droneCtrl.state.active) {
      const { forward, right } = cameraRig.getBasisXZ();
      let mx = forward.x * inputForward + right.x * inputRight;
      let mz = forward.z * inputForward + right.z * inputRight;
      const len = Math.hypot(mx, mz);
      if (len > 0) {
        mx /= len;
        mz /= len;
      }

      const baseSpeed = isSprinting
        ? SPRINT_SPEED
        : player.crouched
          ? CROUCH_SPEED
          : STAND_SPEED;
      const speed = isDragging ? baseSpeed * DRAG_SPEED_MULT : baseSpeed;

      const prevX = player.x;
      const prevZ = player.z;
      const nextX = player.x + mx * speed * simDt;
      const nextZ = player.z + mz * speed * simDt;

      const resolved = resolveCircleAABBs(
        nextX,
        nextZ,
        PLAYER_RADIUS,
        built.colliders,
        player.floor,
        compound.bounds,
      );
      player.x = resolved.x;
      player.z = resolved.z;
      playerMoving = Math.hypot(player.x - prevX, player.z - prevZ) > 0.001;

      const elev = sampleElevation(
        player.x,
        player.z,
        player.y,
        player.floor,
        compound.ramps,
        compound.slabs,
      );
      player.y = elev.y;
      player.floor = elev.floor;
    }

    // Update dragged body physics behind player + global .45 blood drag trails
    if (isDragging) {
      const trailSegs = bodyManager.updateDrag(
        player.x,
        player.y,
        player.z,
        player.floor,
        player.yaw,
        built.colliders,
        compound.bounds,
        simDt,
      );
      const persistInSnow = compound.theme === 'alpineSnow';
      for (const seg of trailSegs) {
        combatVfx.spawnBloodDragStreak(
          seg.x,
          seg.y,
          seg.z,
          seg.dirX,
          seg.dirZ,
          seg.floor,
          persistInSnow,
        );
      }
    }

    // Update propane breach fuses & detonations
    const detonations = breachManager.update(simDt);
    for (const det of detonations) {
      built.setBreachWallOpen(det.wallId, true);
      rebuildNav();
      audio.playSmallExplosion();
      cameraRig.addTrauma(0.55);
      combatVfx.spawnExplosion(det.x, 0, det.z, 4.2);
      const propDrum = explosiveDrums.find((d) => d.id === 'fr-propane-tank');
      if (propDrum && !propDrum.blasted) {
        propDrum.blasted = true;
        built.setPropBlasted('fr-propane-tank', true);
      }
      lureSystem.spawnSoundRing(
        det.x,
        0.08,
        det.z,
        det.floor,
        det.maskedByRange ? 6.5 : det.noiseRadius,
        'gunshot',
      );
      if (!det.maskedByRange) {
        guardManager.notifyNoise(det.x, det.z, det.floor, det.noiseRadius);
        showToast('BREACH EXPLOSION · GUARDS ALERTED', 'alert', 3.0);
      } else {
        for (const g of guardManager.guards) {
          if (!g.alive || g.floor !== det.floor) continue;
          if (
            (g.id === 'fr-shooter-1' || g.id === 'fr-shooter-2') &&
            Math.hypot(g.x - det.x, g.z - det.z) <= 18
          ) {
            guardManager.dispatchGuard(g.id, det.x, det.z - 1.2, false, det.floor);
          }
        }
        if (!dialogueCtrl.isStoryActive()) {
          dialogueCtrl.playAmbient(
            getFiringRangeAccidentLines(det.x, det.z - 1.4),
            'range-accident',
          );
        }
        showToast('BREACH OPEN · RANGE GUARDS THINK IT WAS A STRAY ROUND', 'info', 3.4);
      }
    }

    // Warn player if walking up to extraction before all objectives / hostiles / escort are ready
    const aliveGuardsCount = guardManager.getAliveGuardCount();
    const escortReadyForExtract =
      !escortCtrl.enabled ||
      (compound.extraction
        ? escortCtrl.isNearExtraction(compound.extraction.x, compound.extraction.z)
        : true);
    extractBlockedToastTimer = Math.max(0, extractBlockedToastTimer - simDt);
    if (
      playable &&
      compound.extraction &&
      player.floor === 0 &&
      extractBlockedToastTimer <= 0 &&
      Math.hypot(player.x - compound.extraction.x, player.z - compound.extraction.z) <=
        compound.extraction.radius
    ) {
      if (!objectiveCtrl.allObjectivesSecured) {
        extractBlockedToastTimer = 5.0;
        showToast(
          `COMPLETE ALL OBJECTIVES BEFORE EXTRACTING · ${objectiveCtrl.getObjectiveBanner({
            aliveGuards: aliveGuardsCount,
            totalGuards: compound.guards.length,
            escortState: escortCtrl.runtime?.state,
          })}`,
          'warn',
          3.2,
        );
      } else if (compound.clearAllGuardsToExtract && aliveGuardsCount > 0) {
        extractBlockedToastTimer = 4.5;
        showToast(
          `CLEAR ${aliveGuardsCount} REMAINING ${aliveGuardsCount === 1 ? 'HOSTILE' : 'HOSTILES'} BEFORE EXTRACTING`,
          'warn',
          3.2,
        );
      } else if (compound.clearAllGuardsToExtract && !escortReadyForExtract) {
        extractBlockedToastTimer = 4.5;
        showToast('BRING DR. HASSAN TO THE EXTRACTION VAN', 'warn', 3.2);
      }
    }

    // Check extraction once objectives (and M4 clear/escort or M5 burn rules) are satisfied
    if (
      mission5Ctrl.active &&
      mission5Ctrl.phase === 'burn_escape' &&
      compound.extraction &&
      player.floor === 0 &&
      Math.hypot(player.x - compound.extraction.x, player.z - compound.extraction.z) <=
        compound.extraction.radius
    ) {
      if (mission5Ctrl.startEnding()) {
        aimingLure = false;
        dialogueCtrl.clearAmbient();
        dialogueCtrl.clearStory();
        const unhiddenBodies = bodyManager.bodies.filter((b) => !b.hidden).length;
        runSummary = runStats.summarize(unhiddenBodies);
        objectiveCtrl.markObjectiveSecured(compound.objective?.id ?? 'obj-zero-trace');
        options.onMissionComplete?.(compound.id, runSummary, loreMgr.getReadIds());
        finaleStampEl.classList.add('finale-stamp-overlay--active');
        finaleStampEl.setAttribute('aria-hidden', 'false');
        setBgmDuck('silence');
        audio.playExtraction('no_trace', true);
      }
    } else if (
      playable &&
      !mission5Ctrl.active &&
      objectiveCtrl.checkExtraction(player.x, player.z, player.floor, {
        aliveGuards: aliveGuardsCount,
        escortReady: escortReadyForExtract,
      })
    ) {
      escortCtrl.markExtracted();
      aimingLure = false;
      if (activeTool === 'smoke') activeTool = loadoutCtrl.getDefaultTool();
      dialogueCtrl.clearAmbient();
      dialogueCtrl.clearStory();
      const unhiddenBodies = bodyManager.bodies.filter((b) => !b.hidden).length;
      runSummary = runStats.summarize(unhiddenBodies);
      options.onMissionComplete?.(compound.id, runSummary, loreMgr.getReadIds());

      audio.playExtraction(runSummary.audioTone, false);
      const outroLines = getMissionOutroLines(compound.id, runSummary.rating);
      if (outroLines.length > 0 && !m1OutroDone) {
        m1OutroActive = true;
        dialogueCtrl.enqueueStory(outroLines);
        setBgmDuck('duck');
      }
    }

    // Surface-matched footsteps & body-drag scrape foley
    if (playable && playerMoving) {
      const surface = detectPlayerSurface(
        player.x,
        player.z,
        player.y,
        player.floor,
        compound,
      );
      const stepIntensity: FootstepIntensity = isDragging
        ? 'drag'
        : isSprinting
          ? 'sprint'
          : player.crouched
            ? 'crouch'
            : 'walk';
      const stepInterval =
        stepIntensity === 'sprint'
          ? 0.26
          : stepIntensity === 'walk'
            ? 0.37
            : stepIntensity === 'drag'
              ? 0.48
              : 0.5;
      footstepTimer -= simDt;
      if (footstepTimer <= 0) {
        audio.playFootstep(surface, stepIntensity);
        footstepTimer = stepInterval;
      }

      if (isDragging) {
        dragScrapeTimer -= simDt;
        if (dragScrapeTimer <= 0) {
          audio.playBodyDragScrape(surface);
          dragScrapeTimer = 0.54;
        }
      } else {
        dragScrapeTimer = 0.14;
      }
    } else {
      footstepTimer = 0.08;
      dragScrapeTimer = 0.14;
    }

    // 3-tier snow footprint recording (crouch=none, walk=14s fade, sprint=permanent)
    if (playable && playerMoving && !droneCtrl.state.active) {
      const surf = detectPlayerSurface(player.x, player.z, player.y, player.floor, compound);
      const stance = isSprinting ? 'sprint' : player.crouched ? 'crouch' : 'walk';
      footprintManager.recordPlayerStep(
        player.x,
        player.z,
        player.yaw,
        player.floor,
        stance,
        surf === 'snow',
      );
    }
    if (compound.theme === 'alpineSnow') {
      for (const g of guardManager.guards) {
        if (!g.alive) continue;
        const surf = detectPlayerSurface(g.x, g.z, g.y, g.floor, compound);
        footprintManager.recordGuardStep(g.id, g.x, g.z, g.yaw, g.floor, surf === 'snow');
      }
      footprintManager.update(simDt);
      atmosphere.syncFootprints(footprintManager.getAllPrints(), getCutawayOpacityAt);
      if (simDt > 0) {
        footprintCheckTimer -= simDt;
        if (footprintCheckTimer <= 0) {
          footprintCheckTimer = 0.15;
          guardManager.checkFootprints(
            footprintManager.getDetectablePlayerPrints(),
            smokeSystem.getOccluders(),
          );
        }
      }
    }

    // Active sweeping white searchlights
    const slStep = searchlightManager.update(
      simDt,
      {
        x: player.x,
        z: player.z,
        floor: player.floor,
        alive: playable && !godMode,
        crouched: player.crouched,
      },
      smokeSystem.getOccluders(),
    );
    searchlightAlarmTimer = Math.max(0, searchlightAlarmTimer - simDt);
    for (const ev of slStep.dispatchEvents) {
      if (ev.alert) {
        searchlightAlarmTimer = 6.0;
        const nearest = guardManager.dispatchNearestGuardTo(ev.x, ev.z, ev.floor, 26);
        if (nearest) {
          guardManager.dispatchGuard(nearest.id, ev.x, ev.z, true, ev.floor);
        }
        showToast('SEARCHLIGHT LOCK · HOSTILES ALERTED', 'alert', 3.0);
      } else {
        guardManager.dispatchNearestGuardTo(ev.x, ev.z, ev.floor, 22);
        showToast('SEARCHLIGHT SWEEP · MOVE TO COVER', 'warn', 2.2);
      }
    }
    searchlightVisual.update(searchlightManager.lights);
    droneVisual.update(droneCtrl.state, dt);

    // Subtle acoustic ripple rings radiating off feet while sprinting
    if (isSprinting && playerMoving) {
      sprintRippleTimer -= simDt;
      if (sprintRippleTimer <= 0) {
        lureSystem.spawnSoundRing(
          player.x,
          player.y,
          player.z,
          player.floor,
          SPRINT_HEAR_RADIUS,
          'footstep',
        );
        sprintRippleTimer = SPRINT_RIPPLE_INTERVAL;
      }
    } else {
      sprintRippleTimer = 0.06;
    }

    // 5. Mouse aim, live suppressed-pistol aim laser & subtle camera look-lead
    let leadX = 0;
    let leadZ = 0;
    if (hasMouseInput && playable && !droneCtrl.state.active) {
      const aim = cameraRig.getAimPoint(mouseNdcX, mouseNdcY, player.y);
      if (aim) {
        const dx = aim.x - player.x;
        const dz = aim.z - player.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.08) {
          player.yaw = Math.atan2(dx, dz);
          const isSniperTool = activeTool === 'sniper';
          const leadScale = isSniperTool
            ? Math.min(5.5, dist * 0.34)
            : Math.min(MAX_AIM_LEAD, dist * 0.14);
          leadX = (dx / dist) * leadScale;
          leadZ = (dz / dist) * leadScale;
        }
      }
    }

    const showSmokeArc =
      activeTool === 'smoke' &&
      playable &&
      !aimingLure &&
      !isDragging &&
      !droneCtrl.state.active &&
      smokeSystem.canThrow();

    if (
      playable &&
      !aimingLure &&
      !droneCtrl.state.active &&
      (activeTool === 'silenced9mm' ||
        activeTool === 'loud45' ||
        activeTool === 'emp' ||
        activeTool === 'sniper')
    ) {
      const laser = computeAimLaser(
        player.x,
        player.y,
        player.z,
        player.yaw,
        player.floor,
        player.crouched,
        built.colliders,
        guardManager.guards,
        cameraManager.cameras,
        activeTool === 'sniper'
          ? SNIPER_MAX_RANGE
          : activeTool === 'emp'
            ? EMP_DART_MAX_RANGE
            : undefined,
        activeTool === 'sniper'
          ? SNIPER_GUARD_HIT_RADIUS
          : activeTool === 'loud45'
            ? GUARD_HIT_RADIUS_45
            : GUARD_HIT_RADIUS_9MM,
        activeTool === 'emp' ? undefined : explosiveDrums,
      );
      const laserMode =
        activeTool === 'emp'
          ? 'emp'
          : activeTool === 'loud45'
            ? 'loud'
            : 'pistol';
      effectsVisual.setAimLaser(laser, laserMode);
    } else {
      effectsVisual.setAimLaser(null);
    }

    // 6. Hold-Q Lure / Selected Smoke Aim Preview + update active throws & clouds
    if (aimingLure && playable && lureSystem.canThrow()) {
      const { aimX, aimZ } = getLureAimCoords();
      const preview = computeLurePreview(
        player.x,
        player.z,
        player.y,
        player.floor,
        aimX,
        aimZ,
        built.colliders,
        compound.bounds,
      );
      const targetGuard = guardManager.findLureTargetGuard(
        preview.targetX,
        preview.targetZ,
        player.floor,
        preview.soundRadius,
      );
      effectsVisual.setLurePreview(
        preview,
        targetGuard
          ? { x: targetGuard.x, y: targetGuard.y, z: targetGuard.z }
          : null,
        'lure',
      );
    } else if (showSmokeArc) {
      const { aimX, aimZ } = getLureAimCoords();
      const preview = computeSmokePreview(
        player.x,
        player.z,
        player.y,
        player.floor,
        aimX,
        aimZ,
        built.colliders,
        compound.bounds,
      );
      effectsVisual.setLurePreview(
        {
          arcPoints: preview.arcPoints,
          targetX: preview.targetX,
          targetY: preview.targetY,
          targetZ: preview.targetZ,
          radius: preview.smokeRadius,
        },
        null,
        'smoke',
      );
    } else {
      effectsVisual.setLurePreview(null, null);
    }

    const lureImpacts = lureSystem.update(simDt);
    for (const impact of lureImpacts) {
      guardManager.notifyLure(impact.x, impact.z, impact.floor, impact.radius);
      const surf = detectPlayerSurface(
        impact.x,
        impact.z,
        impact.y,
        impact.floor,
        compound,
      );
      audio.playLureImpact(surf);
    }

    const smokeDeploys = smokeSystem.update(simDt);
    for (const deploy of smokeDeploys) {
      audio.playSmokeDeploy();
      lureSystem.spawnSoundRing(
        deploy.x,
        deploy.y,
        deploy.z,
        deploy.floor,
        deploy.noiseRadius,
        'footstep',
      );
      guardManager.notifyNoise(deploy.x, deploy.z, deploy.floor, deploy.noiseRadius);
    }
    const smokeOccluders = smokeSystem.getOccluders();

    // 7. Update Security Cameras & Dual Sirens
    const camStep = cameraManager.update(
      simDt,
      {
        x: player.x,
        z: player.z,
        floor: player.floor,
        crouched: player.crouched,
        alive: playable && !godMode,
      },
      bodyManager.bodies,
      smokeOccluders,
    );

    if (camStep.globalAlarmTriggered && camStep.globalAlarmTarget) {
      runStats.recordGlobalAlarmTriggered();
      guardManager.triggerGlobalAlarm(
        camStep.globalAlarmTarget.x,
        camStep.globalAlarmTarget.z,
        camStep.globalAlarmTarget.floor,
      );
      showToast('GLOBAL ALARM · CAMERA DETECTED INTRUDER', 'alert', 3.6);
    }

    for (const bodyAlarm of camStep.localBodyAlarms) {
      guardManager.notifyNoise(
        bodyAlarm.x,
        bodyAlarm.z,
        bodyAlarm.floor,
        bodyAlarm.sirenRadius,
      );
      lureSystem.spawnSoundRing(
        bodyAlarm.x,
        0.05,
        bodyAlarm.z,
        bodyAlarm.floor,
        bodyAlarm.sirenRadius,
        'gunshot',
      );
      showToast('CAMERA SPOTTED BODY · LOCAL SIREN', 'warn', 3.6);
    }

    for (const disp of camStep.securityDispatches) {
      const sec = guardManager.getSecurityGuard();
      if (sec) {
        guardManager.dispatchGuard(
          sec.id,
          disp.x,
          disp.z,
          disp.reason === 'player',
          disp.floor,
        );
      }
    }

    // Update Mission 5 confrontation, pivot, fire escape VFX, and ending blackout
    if (mission5Ctrl.active) {
      if (playable) {
        const posEvt = mission5Ctrl.onPlayerPosition(player.x, player.z);
        if (posEvt.enteredVossOffice) {
          const voss = guardManager.guards.find((g) => g.vossTarget);
          if (voss) {
            dialogueCtrl.enqueueStory(getVossConfrontationLines(voss.id));
          }
        }
      }
      const m5Tick = mission5Ctrl.update(dt);
      if (m5Tick.pivotDialogueReady) {
        dialogueCtrl.enqueueStory(getM5BurnPivotLines());
        showToast('BURN LEVEL 42 · OVERLOAD THE UPS CORE', 'warn', 4.2);
      }
      if (m5Tick.endingFinished) {
        finaleStampEl.classList.remove('finale-stamp-overlay--active');
        finaleStampEl.setAttribute('aria-hidden', 'true');
        objectiveCtrl.checkExtraction(
          compound.extraction?.x ?? player.x,
          compound.extraction?.z ?? player.z,
          0,
        );
      }
      fireEscapeVfx.update(elapsedTime, dt);
    }

    const globalAlarmOn = (camStep.globalAlarmActive || mission5Ctrl.burnTriggered) && playable;
    globalBeacons.update(globalAlarmOn, dt);

    // 8. Check Guard Evidence sightings (unhidden bodies & broken cameras) + Update Guards
    if (simDt > 0) {
      const evidenceItems = [
        ...bodyManager.getVisibleEvidence(),
        ...cameraManager.getBrokenCameraEvidence(),
      ];
      const discoveries = guardManager.checkEvidenceSightings(
        evidenceItems,
        smokeOccluders,
      );
      if (discoveries.length > 0) {
        runStats.recordEvidenceDiscovered(discoveries.length);
        const first = discoveries[0];
        showToast(
          first.kind === 'body'
            ? 'GUARD DISCOVERED A BODY'
            : 'GUARD SPOTTED BROKEN CAMERA',
          'warn',
          3.2,
        );
      }
    }

    const prevAlert = compoundAlert;
    const noiseMasked = isMaskedByGenerator(
      player.x,
      player.z,
      player.floor,
      compound.props,
    );
    const sightRangeMult = breakerManager.computeDarknessSightMult(
      player.x,
      player.z,
    );
    const guardResult = guardManager.update(
      simDt,
      {
        x: player.x,
        y: player.y,
        z: player.z,
        floor: player.floor,
        crouched: player.crouched,
        moving: playerMoving,
        sprinting: isSprinting && playerMoving,
        noiseMasked,
        sightRangeMult,
        alive: playable && !godMode,
      },
      smokeOccluders,
    );
    compoundAlert = guardResult.highestState;
    if (prevAlert !== 'Alert' && compoundAlert === 'Alert') {
      runStats.recordAlertTriggered();
    }

    for (const evt of guardResult.radioEvents) {
      if (evt.kind === 'checkIn') {
        const d = Math.hypot(evt.x - player.x, evt.z - player.z);
        audio.playRadioCheckIn(d);
      } else if (evt.kind === 'missedCheckIn') {
        audio.playRadioMissedDispatch();
        showToast('RADIO CHECK-IN MISSED · GUARD DISPATCHED', 'warn', 3.6);
      } else if (evt.kind === 'alertCallout') {
        audio.playRadioCheckIn(0);
        showToast('RADIO OFFICER CALLED BACKUP', 'warn', 3.0);
      } else if (evt.kind === 'dmsStarted') {
        audio.playRadioCheckIn(0);
        showToast(
          `DMS BEACON ACTIVE (${Math.round(evt.timeoutSec)}s) · SPOOF [E] AT BODY`,
          'warn',
          3.8,
        );
      } else if (evt.kind === 'dmsExpired') {
        audio.playRadioMissedDispatch();
        runStats.recordAlertTriggered();
        showToast('DMS MISSED · LOCAL BACKUP DISPATCHED', 'alert', 4.0);
      }
    }

    if (guardResult.interrogationCompletedGuardId) {
      const targetDoorId = compound.mission5Burn?.airlockDoorId ?? 'door-2f-office';
      const unlocked = objectiveCtrl.unlockDoors([targetDoorId]);
      for (const doorId of unlocked) {
        built.setDoorUnlocked(doorId, true);
      }
      if (unlocked.length > 0) rebuildNav();
      audio.playKeyUnlock();
      hud.pushPickupFeed({
        text: mission5Ctrl.active ? 'AIRLOCK OVERRIDE ACQUIRED' : '2F KEYCARD SECURED',
        tone: 'key',
      });
      showToast(
        mission5Ctrl.active
          ? 'EXECUTIVE AIRLOCK UNLOCKED · FINISH CHIEF'
          : 'VOSS LOCATED · 2F KEYCARD SECURED · FINISH COMMANDER',
        'info',
        4.2,
      );
    }
    if (guardResult.interrogationInterruptedGuardId) {
      if (dialogueCtrl.activeAmbientId === 'm4-interrogation') {
        dialogueCtrl.clearAmbient();
      }
      showToast('INTERROGATION INTERRUPTED · SPOTTED!', 'alert', 3.2);
    }

    // Update Dr. Hassan follow/hold escort AI & visual (Mission 4)
    if (escortCtrl.enabled) {
      if (playable) {
        escortCtrl.recordPlayerBreadcrumb(player.x, player.z, player.floor);
      }
      const escortDoorId = compound.escortNpc?.doorId;
      const escortDoorOpen = escortDoorId
        ? objectiveCtrl.isDoorUnlocked(escortDoorId) || godMode
        : true;
      const escortStep = escortCtrl.update(
        simDt,
        {
          x: player.x,
          y: player.y,
          z: player.z,
          floor: player.floor,
          crouched: player.crouched,
          alive: playable,
        },
        guardManager.guards,
        escortDoorOpen,
        smokeOccluders,
      );
      if (escortStep.reunionJustTriggered && compound.objective) {
        objectiveCtrl.markObjectiveSecured(compound.objective.id);
        if (escortCtrl.runtime) {
          dialogueCtrl.playAmbient(
            getHassanReunionLines(escortCtrl.runtime.x, escortCtrl.runtime.z),
            'm4-hassan-reunion',
          );
        }
        showToast('DR. HASSAN FREED · [E] HOLD / FOLLOW', 'info', 3.6);
      }
      if (escortStep.captured && playable && !godMode) {
        player.alive = false;
        downedTitleText = 'DR. HASSAN CAPTURED';
        audio.playPlayerDown();
        showToast('DR. HASSAN CAPTURED · MISSION FAILED', 'alert', 4.0);
      }
      if (escortVisual && escortCtrl.runtime) {
        const escortCut = getCutawayOpacityAt(
          escortCtrl.runtime.x,
          escortCtrl.runtime.z,
          escortCtrl.runtime.floor,
        );
        escortVisual.update(escortCtrl.runtime, escortCut, dt);
      }
    }

    for (const shot of guardResult.shots) {
      if (shot.practice) {
        effectsVisual.spawnTracer(shot);
        const shooterIdx = guardManager.guards.findIndex((g) => g.id === shot.guardId);
        const shooter = shooterIdx >= 0 ? guardManager.guards[shooterIdx] : undefined;
        if (shooterIdx >= 0) guardVisuals[shooterIdx]?.triggerRecoil();
        const shotYaw =
          shooter?.yaw ?? Math.atan2(shot.toX - shot.fromX, shot.toZ - shot.fromZ);
        combatVfx.spawnMuzzleFlash(shot.fromX, shot.fromY, shot.fromZ, shotYaw, true);
        combatVfx.spawnBrassCasing(
          shot.fromX,
          shot.fromY,
          shot.fromZ,
          shotYaw,
          shooter?.y ?? 0,
        );
        combatVfx.spawnImpactSparks(shot.toX, shot.toY, shot.toZ, shotYaw, 'wall');
        continue;
      }
      if (!shot.melee) {
        audio.playGuardShot();
        effectsVisual.spawnTracer(shot);
        const shooterIdx = guardManager.guards.findIndex((g) => g.id === shot.guardId);
        const shooter = shooterIdx >= 0 ? guardManager.guards[shooterIdx] : undefined;
        if (shooterIdx >= 0) {
          guardVisuals[shooterIdx]?.triggerRecoil();
        }
        const shotYaw =
          shooter?.yaw ?? Math.atan2(shot.toX - shot.fromX, shot.toZ - shot.fromZ);
        combatVfx.spawnMuzzleFlash(shot.fromX, shot.fromY, shot.fromZ, shotYaw, true);
        combatVfx.spawnBrassCasing(
          shot.fromX,
          shot.fromY,
          shot.fromZ,
          shotYaw,
          shooter?.y ?? 0,
        );
        if (!shot.hitPlayer) {
          combatVfx.spawnImpactSparks(shot.toX, shot.toY, shot.toZ, shotYaw, 'wall');
        }
        lureSystem.spawnSoundRing(
          shot.fromX,
          shot.fromY - 1.15,
          shot.fromZ,
          shot.floor,
          shot.noiseRadius,
          'gunshot',
        );
      } else {
        audio.playTakedown();
      }
      if (shot.hitPlayer && playable && !godMode) {
        player.hp = Math.max(0, player.hp - 1);
        hitFlash = 1.0;
        cameraRig.addTrauma(0.48);
        audio.playPlayerHit();
        if (player.hp <= 0) {
          player.alive = false;
          aimingLure = false;
          if (activeTool === 'smoke') activeTool = loadoutCtrl.getDefaultTool();
          bodyManager.dropDrag();
          audio.playPlayerDown();
        }
      }
    }

    // 8c. Walk-over guard .45 drops (never collected immediately on takedown)
    if (playable) {
      const lootRes = loadoutCtrl.updateAndCollectWalkedOverDrops(
        player.x,
        player.z,
        player.floor,
        simDt,
      );
      if (lootRes.events.length > 0) {
        audio.playAmmoPickup();
        weaponHudTimer = 3.5;
        for (const ev of lootRes.events) {
          hud.pushPickupFeed(ev);
        }
      }
      if (lootRes.autoEquipLoud45 && activeTool === 'unarmed') {
        activeTool = 'loud45';
      }
    }

    // 9. Resolve context-sensitive [E] interaction prompt
    const takedownTarget =
      playable && !isDragging
        ? findTakedownCandidate(
            player.x,
            player.z,
            player.floor,
            guardManager.guards,
            built.colliders,
          )
        : null;
    const draggableBody =
      playable && !isDragging
        ? bodyManager.findDraggableBody(player.x, player.z, player.floor)
        : null;
    const availableHidingSpot =
      playable && isDragging
        ? bodyManager.findAvailableHidingSpot(player.x, player.z, player.floor)
        : null;
    const interactableBreaker =
      playable && !isDragging
        ? breakerManager.findInteractableBreaker(player.x, player.z, player.floor)
        : null;
    const nearbyAmmoBox =
      playable && !isDragging
        ? loadoutCtrl.findInteractableAmmoBox(player.x, player.z, player.floor)
        : null;
    const nearbySuppressor =
      playable && !isDragging
        ? loadoutCtrl.findInteractableSuppressor(player.x, player.z, player.floor)
        : null;
    const nearbyLore =
      playable && !isDragging
        ? loreMgr.findNearbyLore(player.x, player.z, player.floor)
        : null;

    const loadoutSnap = loadoutCtrl.getSnapshot();
    const nearMercyDist =
      playable &&
      !isDragging &&
      !mercyDone &&
      compound.mercyNpc &&
      compound.mercyNpc.floor === player.floor &&
      Math.hypot(player.x - compound.mercyNpc.x, player.z - compound.mercyNpc.z) <= 3.0;
    const nearbyTool =
      playable && !isDragging
        ? loadoutCtrl.findInteractableTool(player.x, player.z, player.floor)
        : null;
    const nearbyBreach =
      playable && !isDragging
        ? breachManager.findInteractableBreach(player.x, player.z, player.floor, {
            hasWireCutters: loadoutSnap.hasWireCutters,
            hasLighter: loadoutSnap.hasLighter,
          })
        : null;

    // Trigger Cell 4 dying Ghost whisper on proximity; gate mercy-kill prompt until speech finishes
    if (nearMercyDist && !mercyDialoguePlayed && !dialogueCtrl.isStoryActive() && compound.mercyNpc) {
      mercyDialoguePlayed = true;
      dialogueCtrl.playAmbient(
        compound.mercyNpc.lines.map((l, i) => ({
          id: `mercy-line-${i}`,
          speaker: l.speaker,
          voice: l.voice,
          text: l.text,
          anchor: {
            kind: 'world' as const,
            x: compound.mercyNpc!.x,
            y: (compound.mercyNpc!.floor === 1 ? 3.5 : 0) + 1.4,
            z: compound.mercyNpc!.z,
          },
          tone: l.tone ?? 'whisper',
          holdSec: l.holdSec ?? 3.0,
        })),
        'mercy-cell-4',
      );
    }
    if (mercyDialoguePlayed && !mercySpeechFinished && !dialogueCtrl.isAmbientActive()) {
      mercySpeechFinished = true;
    }
    const nearbyMercy =
      nearMercyDist && mercySpeechFinished && compound.mercyNpc
        ? { id: compound.mercyNpc.id, label: compound.mercyNpc.label }
        : null;
    if (
      playable &&
      nearbyBreach &&
      nearbyBreach.kind === 'propane' &&
      !nearbyBreach.actionable &&
      !dialogueCtrl.isStoryActive() &&
      !dialogueCtrl.isAmbientActive()
    ) {
      dialogueCtrl.playAmbient(getFiringRangeNoLighterLines(), 'range-no-lighter');
    }

    const interrogateTarget =
      playable && !isDragging
        ? guardManager.findInterrogatableCommander(player.x, player.z, player.floor)
        : null;
    const spoofDmsGuard =
      playable && !isDragging
        ? guardManager.findSpoofableDmsGuard(player.x, player.z, player.floor)
        : null;
    const escortTarget =
      playable &&
      !isDragging &&
      escortCtrl.runtime &&
      escortCtrl.canInteract(player.x, player.z, player.floor) &&
      (escortCtrl.runtime.state === 'following' ||
        escortCtrl.runtime.state === 'holding' ||
        escortCtrl.runtime.state === 'spotted')
        ? { id: escortCtrl.runtime.id, state: escortCtrl.runtime.state }
        : null;

    const nearbyBurnTarget =
      playable &&
      !isDragging &&
      mission5Ctrl.active &&
      mission5Ctrl.phase === 'burn_objective' &&
      compound.mission5Burn &&
      Math.hypot(
        player.x - compound.mission5Burn.upsX,
        player.z - compound.mission5Burn.upsZ,
      ) <= BURN_INTERACT_RANGE
        ? { id: compound.mission5Burn.upsCorePropId, label: 'BURN LEVEL 42 (OVERLOAD UPS)' }
        : null;

    currentPrompt = playable
      ? objectiveCtrl.resolveInteractPrompt({
          playerX: player.x,
          playerZ: player.z,
          playerFloor: player.floor,
          draggedBodyId: bodyManager.draggedBodyId,
          availableHidingSpot,
          takedownTarget,
          interrogateTarget,
          nearbyBurnTarget,
          spoofDmsTarget: spoofDmsGuard
            ? { id: spoofDmsGuard.id, remainingSec: spoofDmsGuard.dmsTimer }
            : null,
          escortTarget,
          draggableBody,
          nearbyMercy,
          nearbyTool,
          nearbyBreach,
          nearbyAmmoBox,
          nearbySuppressor,
          interactableBreaker,
          nearbyLore,
          isTerminalDisabled: cameraManager.isTerminalDisabled,
        })
      : null;

    // 9b. Proximity overheard guard dialogues + non-blocking Vault pickup dialogue
    if (playable) {
      if (
        dialogueCtrl.isAmbientActive() &&
        overheardMgr.shouldAbortActiveOverheard(
          dialogueCtrl.activeAmbientId,
          guardManager.guards,
        )
      ) {
        dialogueCtrl.clearAmbient();
      }
      if (!dialogueCtrl.isAmbientActive() && !dialogueCtrl.isStoryActive()) {
        const triggered = overheardMgr.update(
          player.x,
          player.z,
          player.floor,
          guardManager.guards,
        );
        if (triggered) {
          dialogueCtrl.playAmbient(triggered.lines, triggered.defId);
        }
      }
    }
    const liveDlgTick = dialogueCtrl.update(dt);
    for (const sfx of liveDlgTick.sfxEvents) dispatchDialogueSfx(sfx);
    for (const v of liveDlgTick.garbleVoices) {
      audio.playGarbleBlip(v, dialogueCtrl.isStoryActive() ? 1 : 0.72);
    }
    dialogueOverlay.render(
      dialogueCtrl.getActiveViews(),
      resolveDialogueAnchor,
      cameraRig.camera,
      viewportW,
      viewportH,
      false,
    );

    // 10. Smooth building cutaway fade with doorway & ramp peek (unscaled dt)
    let insideBuildingName: string | null = null;
    for (const building of compound.buildings) {
      const fp = building.footprint;
      if (
        player.x >= fp.minX &&
        player.x <= fp.maxX &&
        player.z >= fp.minZ &&
        player.z <= fp.maxZ
      ) {
        insideBuildingName = building.name;
      }
    }
    const camFocusX = droneCtrl.state.active ? droneCtrl.state.x : player.x;
    const camFocusZ = droneCtrl.state.active ? droneCtrl.state.z : player.z;
    const camFocusY = droneCtrl.state.active ? 0 : player.y;
    const warehouseUpperOpacity = applyCutawaysForFocus(
      camFocusX,
      camFocusY,
      camFocusZ,
      droneCtrl.state.active ? 0 : player.floor,
      false,
      dt,
    );

    // 11. Sync visuals, camera, and HUD
    const weaponVis: PlayerWeaponVisual =
      activeTool === 'sniper'
        ? 'sniper'
        : activeTool === 'unarmed' || activeTool === 'drone' || (!loadoutSnap.hasSilenced9mm && !loadoutSnap.hasLoud45)
          ? 'none'
          : 'pistol';
    playerMesh.setState(
      player.x,
      player.y,
      player.z,
      player.yaw,
      player.crouched || !player.alive,
      simDt,
      isDragging,
      playerMoving && !droneCtrl.state.active,
      playerHunched,
      weaponVis,
    );

    if (compound.theme === 'alpineSnow') {
      const breathSources = [
        {
          x: player.x,
          y: player.y + (player.crouched ? 1.15 : 1.48),
          z: player.z,
          yaw: player.yaw,
          cold: insideBuildingName === null || insideBuildingName === 'Cold Block',
        },
      ];
      for (const g of guardManager.guards) {
        if (!g.alive) continue;
        if (Math.hypot(g.x - player.x, g.z - player.z) > 22) continue;
        breathSources.push({
          x: g.x,
          y: g.y + 1.48,
          z: g.z,
          yaw: g.yaw,
          cold: true,
        });
      }
      atmosphere.update(camFocusX, camFocusZ, dt, breathSources);
    }

    const effectiveFocus = computeEffectiveFocusBlend(
      focusBlend,
      player.x,
      player.z,
      compound,
    );

    for (let i = 0; i < guardManager.guards.length; i++) {
      const g = guardManager.guards[i];
      const cut = getCutawayOpacityAt(g.x, g.z, g.floor);
      const darkVis = computeDarkEntityVisibility(
        g.x,
        g.z,
        g.floor,
        player.x,
        player.z,
        player.floor,
        compound,
        g.state === 'Alert' && g.aimProgress > 0.08,
      );
      const inDark = getDarkInteriorAt(g.x, g.z, compound) !== null;
      guardVisuals[i]?.update(
        g,
        built.colliders,
        effectiveFocus,
        cut * darkVis,
        dt,
        player.x,
        player.z,
        false,
        !inDark || darkVis > 0.25,
        smokeOccluders,
      );
    }

    // Build crisp screen-space world markers (unaffected by Retro 2.6x pixelation)
    const frameMarkers: WorldMarkerItem[] = [];
    if (player.alive && !objectiveCtrl.extracted && !pauseModal.isOpen() && !betrayalCutscene.state.active) {
      for (const g of guardManager.guards) {
        if (!g.alive) continue;
        const cut = getCutawayOpacityAt(g.x, g.z, g.floor);
        const darkVis = computeDarkEntityVisibility(
          g.x,
          g.z,
          g.floor,
          player.x,
          player.z,
          player.floor,
          compound,
          g.state === 'Alert' && g.aimProgress > 0.08,
        );
        const visCut = cut * darkVis;
        const distToP = Math.hypot(g.x - player.x, g.z - player.z);
        const distFade = Math.max(0, Math.min(1, 1 - (distToP - 14) / 14));
        const inDark = getDarkInteriorAt(g.x, g.z, compound) !== null;
        const allowInst = !inDark || darkVis > 0.25;
        const instinct = allowInst ? effectiveFocus * (1 - visCut) * distFade : 0;
        const markerOp = Math.max(visCut, instinct * 0.92);
        if (markerOp <= 0.06) continue;

        let hasStatus = false;
        if (g.state === 'Alert') {
          hasStatus = true;
          frameMarkers.push({
            id: `status-${g.id}`,
            kind: 'exclaim',
            x: g.x,
            y: g.y + 2.38,
            z: g.z,
            opacity: visCut > 0.05 ? visCut : markerOp,
            scale: 1 + Math.sin(elapsedTime * 8) * 0.08,
          });
        } else if (
          g.state === 'Suspicious' ||
          g.state === 'Investigating' ||
          g.awareness >= 16
        ) {
          hasStatus = true;
          const qVis =
            g.state === 'Patrol'
              ? Math.max(0, Math.min(1, (g.awareness - 14) / 26))
              : 1;
          frameMarkers.push({
            id: `status-${g.id}`,
            kind: 'question',
            x: g.x,
            y: g.y + 2.35,
            z: g.z,
            opacity: qVis * (visCut > 0.05 ? visCut : markerOp),
          });
        }

        const roleKind: WorldMarkerKind | null = g.commander
          ? 'commander'
          : g.isKeyholder
            ? 'key'
            : g.role === 'security'
              ? 'camera'
              : g.dmsOfficer
                ? 'dms'
                : g.role === 'radio'
                  ? 'radio'
                  : null;
        if (roleKind) {
          frameMarkers.push({
            id: `role-${g.id}`,
            kind: roleKind,
            x: g.x,
            y: g.y + (hasStatus ? 3.15 : 2.38),
            z: g.z,
            opacity: markerOp,
            scale: g.isKeyholder ? 1.02 + 0.06 * Math.sin(elapsedTime * 5) : 1,
          });
        }
      }

      if (escortCtrl.runtime && escortCtrl.runtime.reunionTriggered && escortCtrl.runtime.state !== 'extracted') {
        const er = escortCtrl.runtime;
        const eCut = getCutawayOpacityAt(er.x, er.z, er.floor);
        if (eCut > 0.06) {
          let eKind: WorldMarkerKind = 'escort_follow';
          let eLabel = 'FOLLOW';
          if (er.state === 'spotted') {
            eKind = 'escort_spotted';
            eLabel = `SPOTTED ! ${Math.max(0, Math.ceil(5.5 - er.compromiseTimer))}s`;
          } else if (er.state === 'holding') {
            eKind = er.concealed ? 'escort_hold' : 'escort_exposed';
            eLabel = er.concealed ? 'HOLD · CONCEALED' : 'HOLD · EXPOSED';
          }
          frameMarkers.push({
            id: `escort-${er.id}`,
            kind: eKind,
            label: eLabel,
            x: er.x,
            y: er.y + (er.crouched ? 1.88 : 2.24),
            z: er.z,
            opacity: eCut,
          });
        }
      }
    }
    worldMarkersOverlay.render(
      frameMarkers,
      cameraRig.camera,
      viewportW,
      viewportH,
    );

    for (let i = 0; i < cameraManager.cameras.length; i++) {
      const cam = cameraManager.cameras[i];
      const cut = getCutawayOpacityAt(cam.x, cam.z, cam.floor);
      cameraVisuals[i]?.update(
        cam,
        built.colliders,
        effectiveFocus,
        cut,
        dt,
        smokeOccluders,
      );
    }

    bodyVisuals.update(
      bodyManager.bodies,
      (bx, bz, bFloor) =>
        getCutawayOpacityAt(bx, bz, bFloor) *
        computeDarkEntityVisibility(
          bx,
          bz,
          bFloor,
          player.x,
          player.z,
          player.floor,
          compound,
        ),
      draggableBody?.guardId ?? null,
    );

    const anyTermDisabled = compound.terminalLinks.every((t) =>
      cameraManager.isTerminalDisabled(t.id),
    );

    // Compute nearest Security Terminal distance for subtle electrical hum
    let nearestTermDist = Infinity;
    for (const t of compound.terminalLinks) {
      if (t.floor !== player.floor || cameraManager.isTerminalDisabled(t.id)) continue;
      const d = Math.hypot(player.x - t.x, player.z - t.z);
      if (d < nearestTermDist) nearestTermDist = d;
    }

    const nearestGenDist = getNearestGeneratorDistance(
      player.x,
      player.z,
      player.floor,
      compound.props,
    );

    let nearestRangeDist = Infinity;
    for (const z of compound.acousticMaskZones ?? []) {
      if (z.kind !== 'firingRange') continue;
      const d = Math.hypot(player.x - z.x, player.z - z.z);
      if (d < nearestRangeDist) nearestRangeDist = d;
    }

    audio.update({
      ...buildMissionAudioFields(),
      insideBuilding: insideBuildingName !== null,
      terminalDistance: nearestTermDist,
      terminalDisabled: anyTermDisabled,
      generatorDistance: nearestGenDist,
      firingRangeDistance: nearestRangeDist,
      focusBlend,
      escalation: compoundAlert,
      globalAlarmActive: globalAlarmOn,
      hp: player.hp,
      alive: player.alive,
      extracted: objectiveCtrl.extracted,
      dt,
    });

    objectiveVisuals.update({
      briefcaseSecured: objectiveCtrl.briefcaseSecured,
      officeUnlocked: objectiveCtrl.officeUnlocked,
      draggingBody: isDragging,
      terminalDisabled: anyTermDisabled,
      playerFloor: player.floor,
      getCutawayOpacity: getCutawayOpacityAt,
      getSpotCount: bodyManager.getSpotCount,
      isKeyPickedUp: objectiveCtrl.isKeyPickedUp,
      isLoreRead: loreMgr.isRead,
      isObjectiveSecured: objectiveCtrl.isObjectiveSecured,
      dt,
    });

    const fusingBreaches = breachManager.breaches
      .filter((b) => b.state === 'fusing')
      .map((b) => ({
        id: b.def.id,
        x: b.def.x,
        z: b.def.z,
        floor: b.def.floor,
        fuseRemaining: b.fuseRemaining,
      }));

    lootVisuals.update({
      loadout: loadoutCtrl,
      focusBlend,
      playerFloor: player.floor,
      getCutawayOpacity: getCutawayOpacityAt,
      fusingBreaches,
      dt,
    });

    effectsVisual.update(
      lureSystem.projectiles,
      lureSystem.rings,
      warehouseUpperOpacity,
      simDt,
    );

    built.updateProps(elapsedTime, simDt);
    combatVfx.update(simDt, getCutawayOpacityAt);

    smokeVisuals.update(
      smokeSystem.projectiles,
      smokeSystem.clouds,
      getCutawayOpacityAt,
      simDt,
    );

    cameraRig.update(
      camFocusX,
      camFocusY,
      camFocusZ,
      dt,
      droneCtrl.state.active ? 0 : leadX,
      droneCtrl.state.active ? 0 : leadZ,
      droneCtrl.state.active ? 0 : focusBlend,
    );

    let currentLocationName = 'EXTERIOR';
    if (insideBuildingName) {
      currentLocationName =
        player.floor === 1
          ? `${insideBuildingName.toUpperCase()} · 2F`
          : insideBuildingName.toUpperCase();
    } else if (player.floor === 1) {
      currentLocationName = 'FLOOR 2';
    }
    if (currentLocationName !== lastLocationName) {
      lastLocationName = currentLocationName;
      locationBannerTimer = 2.4;
    } else if (locationBannerTimer > 0) {
      locationBannerTimer = Math.max(0, locationBannerTimer - dt);
    }

    const currentObjectiveBanner = mission5Ctrl.active
      ? mission5Ctrl.getBanner({
          hatchOpen: breachManager.breaches.some(
            (b) => b.def.kind === 'hatch' && b.state === 'open',
          ),
          airlockOpen: compound.mission5Burn
            ? objectiveCtrl.isDoorUnlocked(compound.mission5Burn.airlockDoorId)
            : true,
        })
      : objectiveCtrl.getObjectiveBanner({
          aliveGuards: guardManager.getAliveGuardCount(),
          totalGuards: compound.guards.length,
          escortState: escortCtrl.runtime?.state,
        });
    const activeDmsAlerts = guardManager.getActiveDmsAlerts();
    const dmsCountdownSec = activeDmsAlerts.length > 0 ? activeDmsAlerts[0].remainingSec : null;
    let escortHudLabel: string | null = null;
    let escortHudAlert = false;
    if (escortCtrl.runtime && escortCtrl.runtime.reunionTriggered) {
      if (escortCtrl.runtime.state === 'spotted') {
        escortHudLabel = `HASSAN: SPOTTED! (${Math.max(
          0,
          Math.ceil(5.5 - escortCtrl.runtime.compromiseTimer),
        )}s)`;
        escortHudAlert = true;
      } else if (escortCtrl.runtime.state === 'holding') {
        escortHudLabel = escortCtrl.runtime.concealed
          ? 'HASSAN: CONCEALED · HOLD [E]'
          : 'HASSAN: EXPOSED · HOLD [E]';
      } else if (escortCtrl.runtime.state === 'following') {
        escortHudLabel = 'HASSAN: FOLLOWING · HOLD [E]';
      }
    }
    if (currentObjectiveBanner !== lastObjectiveBanner) {
      lastObjectiveBanner = currentObjectiveBanner;
      objectiveHudTimer = 5.0;
    } else if (objectiveHudTimer > 0) {
      objectiveHudTimer = Math.max(0, objectiveHudTimer - dt);
    }
    if (weaponHudTimer > 0) {
      weaponHudTimer = Math.max(0, weaponHudTimer - dt);
    }

    hud.update({
      compoundName: compound.name,
      floor: player.floor,
      crouched: player.crouched,
      sprinting: isSprinting && playerMoving,
      draggingBody: isDragging,
      stamina: staminaState.stamina,
      staminaExhausted: staminaState.exhausted,
      insideBuildingName,
      locationBannerText: locationBannerTimer > 0 ? currentLocationName : null,
      resetActive: resetState.active,
      resetProgress: resetState.progress,
      hp: player.hp,
      maxHp: MAX_PLAYER_HP,
      alive: player.alive,
      extracted:
        objectiveCtrl.extracted &&
        !m1OutroActive &&
        !betrayalCutscene.state.active &&
        mission5Ctrl.phase !== 'ending_blackout',
      runSummary,
      elapsedSeconds: runStats.elapsedSeconds,
      muted: audio.muted,
      escalation: compoundAlert,
      globalAlarmActive: globalAlarmOn,
      focusBlend,
      concentration: focusState.concentration,
      concentrationDepleted: focusState.depleted,
      focusActive: focusState.active,
      godMode,
      visualMode,
      ...buildLoadoutHudProps(),
      empCharges: empCtrl.charges,
      empMaxCharges: empCtrl.maxCharges,
      smokeCharges: smokeSystem.charges,
      smokeMaxCharges: smokeSystem.maxCharges,
      smokeReady: smokeSystem.canThrow(),
      lureReady: lureSystem.canThrow(),
      aimingLure,
      hitFlash,
      objectiveText: currentObjectiveBanner,
      interactPrompt: currentPrompt,
      toastText,
      toastTone,
      introActive: false,
      erasedOverride: false,
      finaleEndingOverride: mission5Ctrl.active && mission5Ctrl.phase === 'done',
      dmsCountdownSec,
      escortHudLabel,
      escortHudAlert,
      escortHoldProgress: eHoldActive ? Math.min(1, eHoldElapsed / ESCORT_HOLD_SEC) : 0,
      downedTitle: downedTitleText,
    });
  };

  const loop = (now: number) => {
    if (disposed) return;
    rafId = window.requestAnimationFrame(loop);
    const dt = lastTime === 0 ? 1 / 60 : Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    postProcessing.render(elapsedTime);
  };

  let disposed = false;
  let started = false;
  let veilRemoveTimer: number | null = null;

  const deployVeil = document.createElement('div');
  deployVeil.className = 'deploy-veil';
  deployVeil.setAttribute('aria-live', 'polite');
  const veilKicker = document.createElement('div');
  veilKicker.className = 'deploy-veil-kicker';
  veilKicker.textContent = 'DEPLOYING SECTOR';
  const veilTitle = document.createElement('div');
  veilTitle.className = 'deploy-veil-title';
  veilTitle.textContent = compound.name;
  const veilBar = document.createElement('div');
  veilBar.className = 'deploy-veil-bar';
  deployVeil.append(veilKicker, veilTitle, veilBar);
  container.appendChild(deployVeil);

  const hideDeployVeil = () => {
    if (!deployVeil.parentElement) return;
    deployVeil.classList.add('deploy-veil--hidden');
    if (veilRemoveTimer !== null) window.clearTimeout(veilRemoveTimer);
    veilRemoveTimer = window.setTimeout(() => {
      veilRemoveTimer = null;
      deployVeil.remove();
    }, 260);
  };

  return {
    start() {
      if (started || disposed) return;
      started = true;
      lastTime = 0;

      // Paint the dark deploy veil first, await cached/parallel textures (capped at 1.2s),
      // compile all scene shaders in one shot, render frame 1, then reveal smoothly.
      rafId = window.requestAnimationFrame(() => {
        if (disposed) return;
        const assetsReady = Promise.all([
          built.whenTexturesReady(),
          envHandle.ready,
        ]);
        const timeout = new Promise<void>((resolve) => {
          window.setTimeout(resolve, 1200);
        });

        void Promise.race([assetsReady, timeout]).then(() => {
          if (disposed) return;
          try {
            renderer.compile(scene, cameraRig.camera);
          } catch {
            // Safe fallback if driver doesn't support eager compile
          }
          step(1 / 60);
          postProcessing.render(elapsedTime);
          hideDeployVeil();
          lastTime = 0;
          rafId = window.requestAnimationFrame(loop);
        });
      });
    },

    resetInfiltration,

    dispose() {
      disposed = true;
      if (veilRemoveTimer !== null) {
        window.clearTimeout(veilRemoveTimer);
        veilRemoveTimer = null;
      }
      deployVeil.remove();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      audio.dispose();
      postProcessing.dispose();
      envHandle.dispose();
      atmosphere.dispose();
      built.dispose();
      for (const gv of guardVisuals) gv.dispose();
      for (const cv of cameraVisuals) cv.dispose();
      globalBeacons.dispose();
      bodyVisuals.dispose();
      objectiveVisuals.dispose();
      lootVisuals.dispose();
      effectsVisual.dispose();
      combatVfx.dispose();
      smokeVisuals.dispose();
      searchlightVisual.dispose();
      droneVisual.dispose();
      escortVisual?.dispose();
      fireEscapeVfx.dispose();
      finaleStampEl.remove();
      worldMarkersOverlay.dispose();
      dialogueOverlay.dispose();
      loreModal.dispose();
      cutsceneOverlay.dispose();
      pauseModal.dispose();
      settingsModal.dispose();
      hud.destroy();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
