export type FloorLevel = 0 | 1;

export type ColliderFloor = FloorLevel | 'all';

export type CutawayLayer = 'roof' | 'upperFloor' | 'always';

export type RoofProfile = 'flat' | 'gable' | 'shed';

export type DoorUnlockMode =
  | 'keyholder'
  | 'terminal'
  | 'pickup'
  | 'terminal-or-pickup';

export type CompoundTheme = 'noirRain' | 'alpineSnow' | 'corporateHighrise';

export type MaterialKey =
  | 'asphaltWet'
  | 'corrugatedSteel'
  | 'chainLink'
  | 'weatheredBrick'
  | 'peelingPlaster'
  | 'agedStone'
  | 'wornWoodPlank'
  | 'cobbleAlley'
  | 'pouredConcrete'
  | 'metalGrating'
  | 'rollingShutter'
  | 'hazardTrim'
  | 'tileInterior'
  | 'snowPacked'
  | 'snowDrift'
  | 'frostedConcrete'
  | 'polishedSlate'
  | 'officeCarpet'
  | 'walnutWood'
  | 'brushedMetal';

export interface GroundZoneDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  material: MaterialKey;
  color?: string;
  y?: number;
  buildingId?: string;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface RectBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface AABBCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor: ColliderFloor;
  /** Height in meters above floor base (defaults to 3.0 = full cover). */
  height?: number;
  /** Whether this collider blocks sightlines & shots (false for railings and thin light poles). */
  blocksSight?: boolean;
  /** Optional dynamic active toggle (e.g. locked doors set to false once unlocked). Defaults to true. */
  active?: boolean;
}

export interface WallDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  y?: number;
  floor: ColliderFloor;
  color?: string;
  material?: MaterialKey;
  blackCap?: boolean;
  buildingId?: string;
  cutawayLayer?: CutawayLayer;
  isRailing?: boolean;
  /** When true, renders as see-through reflective glass (solid collider, blocksSight defaults to false). */
  glass?: boolean;
  /** Optional explicit sight-blocking override. */
  blocksSight?: boolean;
  /** When false, renders visually (e.g. upper skyline crowns) with no collision or sight block. */
  solid?: boolean;
}

export interface SlabDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  thickness: number;
  y: number;
  color: string;
  material?: MaterialKey;
  roofProfile?: RoofProfile;
  buildingId?: string;
  cutawayLayer: CutawayLayer;
  walkableFloor?: FloorLevel;
}

export interface RampDef {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startY: number;
  endY: number;
  axis: 'x' | 'z';
  /** Direction along `axis` in which elevation increases (+1 = towards max, -1 = towards min). */
  direction: 1 | -1;
  buildingId?: string;
}

export type PropKind =
  | 'container'
  | 'car'
  | 'van'
  | 'dumpster'
  | 'locker'
  | 'crate'
  | 'desk'
  | 'fencePost'
  | 'lightPole'
  | 'roofUnit'
  | 'pew'
  | 'altar'
  | 'pillar'
  | 'candleCluster'
  | 'confessional'
  | 'woodenWardrobe'
  | 'jerseyBarrier'
  | 'serverRack'
  | 'bayShutter'
  | 'boardedWindow'
  | 'pillarRail'
  | 'bridgeRail'
  | 'oilDrum'
  | 'palletStack'
  | 'bollard'
  | 'hazardDecal'
  | 'rug'
  | 'paperScatter'
  | 'oilStain'
  | 'generator'
  | 'breaker'
  | 'bodyBag'
  | 'cellSlab'
  | 'snowDrift'
  | 'pineTree'
  | 'snowplow'
  | 'snowcat'
  | 'propaneTank'
  | 'corkboard'
  | 'rangeTarget'
  | 'sandbagWall'
  | 'barbedWireFence'
  | 'weaponRack'
  | 'medKit'
  | 'tempDisplay'
  | 'guardBooth'
  | 'barrierArm'
  | 'oisSuv'
  | 'oisLogoWall'
  | 'receptionDesk'
  | 'turnstile'
  | 'cubicleDesk'
  | 'conferenceTable'
  | 'officeSofa'
  | 'vossDesk'
  | 'upsCore'
  | 'elevatorBank';

export interface PropDef {
  id: string;
  kind: PropKind;
  x: number;
  z: number;
  y?: number;
  width: number;
  height: number;
  depth: number;
  color: string;
  material?: MaterialKey;
  floor: ColliderFloor;
  solid?: boolean;
  blocksSight?: boolean;
  rotationY?: number;
  buildingId?: string;
  cutawayLayer?: CutawayLayer;
  accentColor?: string;
  noiseMaskRadius?: number;
  explosive?: boolean;
  stencilText?: string;
}

export interface LightDef {
  id: string;
  kind: 'sodium' | 'crimson' | 'interior' | 'candle' | 'windowShaft' | 'ledWhite' | 'searchlightWhite';
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  decay?: number;
  radius?: number;
  flicker?: boolean;
  targetX?: number;
  targetZ?: number;
  buildingId?: string;
  cutawayLayer?: CutawayLayer;
}

export interface BuildingCutawayDef {
  id: string;
  name: string;
  footprint: RectBounds;
  upperFloorY: number;
  roofY: number;
  /** Threshold coordinates where approaching from outside peeks inside early. */
  doorways?: Vec2[];
  /** When true, interior is masked pitch-dark outside candle light radii. */
  darkInterior?: boolean;
}

export type EscalationState = 'Patrol' | 'Suspicious' | 'Investigating' | 'Alert';

export type GuardRole = 'patrol' | 'security' | 'radio';

export interface GuardSpawnDef {
  id: string;
  name?: string;
  role?: GuardRole;
  radioCheckInSec?: number;
  x: number;
  z: number;
  floor: FloorLevel;
  yaw?: number;
  buildingId?: string;
  patrolWaitSec?: number;
  waypoints: Vec2[];
  patrolVariants?: Vec2[][];
  keyholderCandidate?: boolean;
  unarmed?: boolean;
  dropsWeapon?: boolean;
  firingRangeTarget?: { x: number; z: number };
  dmsOfficer?: boolean;
  dmsTimeoutSec?: number;
  commander?: boolean;
  vossTarget?: boolean;
}

export interface CameraDef {
  id: string;
  x: number;
  y: number;
  z: number;
  floor?: FloorLevel;
  yaw: number;
  sweepDeg: number;
  range?: number;
  fovDeg?: number;
  sweepSpeedDeg?: number;
  terminalId?: string;
  buildingId?: string;
  hardened?: boolean;
}

export interface LockedDoorDef {
  id: string;
  label?: string;
  x: number;
  z: number;
  y?: number;
  width: number;
  depth: number;
  height: number;
  floor: FloorLevel;
  buildingId?: string;
  cutawayLayer?: CutawayLayer;
  unlockBy?: DoorUnlockMode;
}

export interface KeyPickupDef {
  id: string;
  label: string;
  x: number;
  z: number;
  floor: FloorLevel;
  doorIds: string[];
  buildingId?: string;
}

export interface HidingSpotDef {
  id: string;
  propId: string;
  x: number;
  z: number;
  floor: FloorLevel;
}

export interface TerminalLinkDef {
  id: string;
  x: number;
  z: number;
  floor: FloorLevel;
  cameraIds: string[];
  doorIds?: string[];
}

export interface BreakerDef {
  id: string;
  propId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  lightIds: string[];
  cameraIds?: string[];
  label?: string;
}

export interface ObjectiveDef {
  id: string;
  label: string;
  x: number;
  z: number;
  floor: FloorLevel;
  linkedToolId?: string;
}

export interface ExtractionDef {
  x: number;
  z: number;
  radius: number;
}

export type VoiceId =
  | 'ghost'
  | 'ghost_quiet'
  | 'voss_radio'
  | 'voss_cold'
  | 'voss_distorted'
  | 'guard_nervous'
  | 'guard_whisper'
  | 'commander_shaky'
  | 'hassan';

export type LoreKind =
  | 'manifest'
  | 'crate'
  | 'note'
  | 'brief'
  | 'newspaper'
  | 'poster';

export interface LoreItemDef {
  id: string;
  kind: LoreKind;
  label: string;
  title: string;
  kicker: string;
  stamp?: string;
  crossedOutHeader?: string;
  body: string[];
  x: number;
  z: number;
  floor: FloorLevel;
  buildingId?: string;
}

export interface OverheardLineDef {
  speaker: string;
  guardId?: string;
  voice: VoiceId;
  text: string;
  holdSec?: number;
  tone?: 'normal' | 'whisper';
}

export interface OverheardDialogueDef {
  id: string;
  x: number;
  z: number;
  floor: FloorLevel;
  triggerRadius: number;
  requiresGuardIds?: string[];
  lines: OverheardLineDef[];
}

export type AmmoCaliber = '9mm' | '45';

export interface AmmoBoxDef {
  id: string;
  x: number;
  z: number;
  floor: FloorLevel;
  caliber: AmmoCaliber;
  amount: number;
  label?: string;
  buildingId?: string;
}

export interface SuppressorPickupDef {
  id: string;
  x: number;
  z: number;
  floor: FloorLevel;
  label?: string;
  buildingId?: string;
  /** When true, only spawns when the compound starts unarmed (e.g. ?unarmed=1 playtest). */
  onlyWhenUnarmed?: boolean;
}

export type ToolPickupKind =
  | 'wireCutters'
  | 'lighter'
  | 'firstAid'
  | 'signature9mm'
  | 'reconDrone'
  | 'sniper'
  | 'gadgetCrate';

export interface ToolPickupDef {
  id: string;
  kind: ToolPickupKind;
  label: string;
  x: number;
  z: number;
  floor: FloorLevel;
  buildingId?: string;
}

export interface FenceBreachDef {
  id: string;
  kind: 'wireCut' | 'propane' | 'hatch';
  wallId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  requiresTool?: 'wireCutters' | 'lighter' | 'none';
  fuseSec?: number;
  noiseMaskZoneId?: string;
  openWidth?: number;
}

export interface AcousticMaskZoneDef {
  id: string;
  kind: 'firingRange';
  x: number;
  z: number;
  radius: number;
  floor: FloorLevel;
}

export interface SearchlightDef {
  id: string;
  x: number;
  y: number;
  z: number;
  floor: FloorLevel;
  yaw: number;
  sweepDeg: number;
  sweepSpeedDeg: number;
  range: number;
  fovDeg: number;
  terminalId?: string;
  breakerId?: string;
  buildingId?: string;
}

export interface MercyNpcDef {
  id: string;
  label: string;
  x: number;
  z: number;
  floor: FloorLevel;
  lines: OverheardLineDef[];
}

export interface CheckpointDef {
  triggerToolId: string;
  x: number;
  z: number;
  floor: FloorLevel;
  yaw: number;
}

export interface EscortNpcDef {
  id: string;
  name: string;
  x: number;
  z: number;
  floor: FloorLevel;
  doorId?: string;
  buildingId?: string;
}

export interface StaticSurvivorDef {
  id: string;
  x: number;
  z: number;
  floor: FloorLevel;
  yaw?: number;
  buildingId?: string;
}

export interface Mission5BurnDef {
  upsCorePropId: string;
  upsX: number;
  upsZ: number;
  vossOfficeBounds: RectBounds;
  airlockDoorId: string;
}

export interface CompoundData {
  id: string;
  name: string;
  theme?: CompoundTheme;
  startingHp?: number;
  startsHunched?: boolean;
  bounds: RectBounds;
  spawn: Vec2 & { floor: FloorLevel; yaw: number };
  buildings: BuildingCutawayDef[];
  groundZones?: GroundZoneDef[];
  walls: WallDef[];
  slabs: SlabDef[];
  ramps: RampDef[];
  props: PropDef[];
  lights: LightDef[];
  // Forward-compatible BETA 2-3 fields
  guards: GuardSpawnDef[];
  cameras: CameraDef[];
  hidingSpots: HidingSpotDef[];
  terminalLinks: TerminalLinkDef[];
  breakers?: BreakerDef[];
  lockedDoors?: LockedDoorDef[];
  keyPickups?: KeyPickupDef[];
  officeLabel?: string;
  extractionLabel?: string;
  objective: ObjectiveDef | null;
  objectives?: ObjectiveDef[];
  extraction: ExtractionDef | null;
  loadout?: {
    empDarts?: number;
    smokeCanisters?: number;
    startsUnarmed?: boolean;
    silencedAmmo?: number;
    loudAmmo?: number;
    hasReconDrone?: boolean;
  };
  ammoBoxes?: AmmoBoxDef[];
  suppressorPickups?: SuppressorPickupDef[];
  tools?: ToolPickupDef[];
  breaches?: FenceBreachDef[];
  acousticMaskZones?: AcousticMaskZoneDef[];
  searchlights?: SearchlightDef[];
  mercyNpc?: MercyNpcDef;
  checkpoint?: CheckpointDef;
  clearAllGuardsToExtract?: boolean;
  escortNpc?: EscortNpcDef;
  staticSurvivors?: StaticSurvivorDef[];
  mission5Burn?: Mission5BurnDef;
  extractionSummaryOverride?: {
    statusLabel: string;
  };
  loreItems?: LoreItemDef[];
  overheardDialogues?: OverheardDialogueDef[];
}
