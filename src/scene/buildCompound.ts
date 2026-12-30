import * as THREE from 'three';
import { extractCompoundColliders } from '../game/collision';
import type {
  AABBCollider,
  BuildingCutawayDef,
  CompoundData,
  CutawayLayer,
  LightDef,
  LockedDoorDef,
  PropDef,
  RampDef,
  SlabDef,
  WallDef,
} from '../types/compound';
import { buildCompoundDecals } from './decals';
import { createMaterialRegistry } from './materials';
import { buildPropVisual } from './propBuilders';

export interface CutawayFadeEntry {
  object: THREE.Object3D;
  material: THREE.Material;
  baseOpacity: number;
  baseCastShadow: boolean;
}

export interface OverheadSpanRuntime {
  slab: SlabDef;
  entries: CutawayFadeEntry[];
  currentOpacity: number;
}

export interface BuildingCutawayRuntime {
  buildingId: string;
  roof: CutawayFadeEntry[];
  upperFloor: CutawayFadeEntry[];
  lightsUpper: { light: THREE.PointLight; baseIntensity: number }[];
  currentRoofOpacity: number;
  currentUpperOpacity: number;
}

export interface BuiltCompoundScene {
  root: THREE.Group;
  colliders: AABBCollider[];
  cutaways: Map<string, BuildingCutawayRuntime>;
  overheadSpans: OverheadSpanRuntime[];
  setCutawayOpacity(buildingId: string, roofOpacity: number, upperOpacity: number): void;
  setOverheadSpanOpacity(slabId: string, opacity: number): void;
  setBlackoutOpacity(buildingId: string, opacity: number): void;
  setDoorUnlocked(doorId: string, unlocked: boolean): void;
  setBreachWallOpen(wallId: string, open: boolean): void;
  setPropBlasted(propId: string, blasted: boolean): void;
  setMercyQuiet(quiet: boolean): void;
  setBreakerSabotaged(propId: string, sabotaged: boolean): void;
  setLightPowered(lightId: string, powered: boolean): void;
  triggerHidingSpotOpen(propId: string): void;
  updateProps(elapsedSeconds: number, dt: number): void;
  resetDynamicProps(): void;
  updateLights(elapsedSeconds: number): void;
  whenTexturesReady(): Promise<void>;
  dispose(): void;
}

interface ManagedLightRuntime {
  light: THREE.Light;
  baseIntensity: number;
  powered: boolean;
  flicker: boolean;
  phase: number;
  kind: 'candle' | 'lamp' | 'sodium';
  haloMesh?: THREE.Mesh;
  orbMesh?: THREE.Mesh;
  buildingId?: string;
  candleIndex: number;
}

interface HidingDoorAnim {
  kind: 'lid' | 'door';
  pivots: THREE.Object3D[];
  timer: number; // > 0 while playing open->hold->close
}

interface GeneratorAnim {
  bodyPivot: THREE.Object3D;
  phase: number;
  puffs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; origin: THREE.Vector3; age: number; life: number }[];
}

interface BreakerAnim {
  leverPivot: THREE.Object3D;
  ledMat: THREE.MeshBasicMaterial;
  sabotaged: boolean;
  poweredColor: THREE.Color;
}

interface SpinnerAnim {
  obj: THREE.Object3D;
  speed: number;
}

interface CandleFlameAnim {
  obj: THREE.Object3D;
  baseY: number;
  phase: number;
}

interface BlackoutMaskRuntime {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  currentOpacity: number;
}

const MAX_BLACKOUT_CANDLES = 8;
export const MAX_SHADOW_SODIUM_LIGHTS = 2;

const BLACKOUT_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BLACKOUT_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform int uCandleCount;
  uniform vec4 uCandles[${MAX_BLACKOUT_CANDLES}];
  varying vec3 vWorldPos;

  void main() {
    float alpha = 0.86 * uOpacity;
    for (int i = 0; i < ${MAX_BLACKOUT_CANDLES}; i++) {
      if (i >= uCandleCount) break;
      vec4 c = uCandles[i];
      float d = distance(vWorldPos.xz, c.xy);
      float radius = max(0.25, c.z * c.w);
      float lit = 1.0 - smoothstep(radius * 0.25, radius, d);
      alpha *= (1.0 - lit * 0.98);
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(0.012, 0.018, 0.032, alpha);
  }
`;

function createRoofGeometry(s: SlabDef): THREE.BufferGeometry {
  const profile = s.roofProfile ?? 'flat';
  if (profile === 'gable') {
    const halfSpan = s.depth / 2;
    const ridgeH = Math.max(1.1, Math.min(2.6, s.depth * 0.24));
    const shape = new THREE.Shape();
    shape.moveTo(-halfSpan, 0);
    shape.lineTo(0, ridgeH);
    shape.lineTo(halfSpan, 0);
    shape.lineTo(halfSpan, s.thickness * 0.6);
    shape.lineTo(0, ridgeH + s.thickness * 0.6);
    shape.lineTo(-halfSpan, s.thickness * 0.6);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: s.width,
      bevelEnabled: false,
    });
    // Orient gable ridge along X axis centered at origin
    geo.translate(0, 0, -s.width / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
  }

  if (profile === 'shed') {
    const halfSpan = s.depth / 2;
    const rise = Math.max(0.65, Math.min(1.6, s.depth * 0.16));
    const shape = new THREE.Shape();
    shape.moveTo(-halfSpan, 0);
    shape.lineTo(halfSpan, rise);
    shape.lineTo(halfSpan, rise + s.thickness);
    shape.lineTo(-halfSpan, s.thickness);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: s.width,
      bevelEnabled: false,
    });
    geo.translate(0, 0, -s.width / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
  }

  return new THREE.BoxGeometry(s.width, s.thickness, s.depth);
}

function createZoneEdgeAlphaMap(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const feather = 0.075;
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const ey = Math.min(v, 1 - v);
    const ay = Math.max(0, Math.min(1, ey / feather));
    const sy = ay * ay * (3 - 2 * ay);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const ex = Math.min(u, 1 - u);
      const ax = Math.max(0, Math.min(1, ex / feather));
      const sx = ax * ax * (3 - 2 * ax);
      const val = Math.round(sx * sy * 255);
      const i = (y * size + x) * 4;
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

function createWindowShaftTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function buildCompoundScene(compound: CompoundData): BuiltCompoundScene {
  const root = new THREE.Group();
  root.name = `compound-${compound.id}`;

  const materials = createMaterialRegistry();
  const shaftTexture = createWindowShaftTexture();
  const zoneAlphaMap = createZoneEdgeAlphaMap();
  const colliders: AABBCollider[] = extractCompoundColliders(compound);
  const cutaways = new Map<string, BuildingCutawayRuntime>();
  const overheadSpans: OverheadSpanRuntime[] = [];
  const overheadSpanMap = new Map<string, OverheadSpanRuntime>();
  const blackoutMasks = new Map<string, BlackoutMaskRuntime>();
  const managedLights = new Map<string, ManagedLightRuntime>();
  const flickerLights: ManagedLightRuntime[] = [];
  const hidingDoors = new Map<string, HidingDoorAnim>();
  const generators: GeneratorAnim[] = [];
  const breakers = new Map<string, BreakerAnim>();
  const spinners: SpinnerAnim[] = [];
  const candleFlames: CandleFlameAnim[] = [];
  const exhaustPuffGeo = new THREE.BoxGeometry(0.18, 0.16, 0.18);
  const wallMeshesById = new Map<string, THREE.Object3D[]>();
  const trackWallObj = (wallId: string, obj: THREE.Object3D) => {
    const list = wallMeshesById.get(wallId) ?? [];
    list.push(obj);
    wallMeshesById.set(wallId, list);
  };

  for (const b of compound.buildings) {
    cutaways.set(b.id, {
      buildingId: b.id,
      roof: [],
      upperFloor: [],
      lightsUpper: [],
      currentRoofOpacity: 1,
      currentUpperOpacity: 1,
    });
  }

  const registerCutaway = (
    object: THREE.Object3D,
    material: THREE.Material,
    buildingId?: string,
    layer?: CutawayLayer,
    baseOpacity = 1,
  ) => {
    if (!buildingId || !layer || layer === 'always') return;
    const runtime = cutaways.get(buildingId);
    if (!runtime) return;
    material.transparent = true;
    const entry: CutawayFadeEntry = {
      object,
      material,
      baseOpacity,
      baseCastShadow: object.castShadow,
    };
    if (layer === 'roof') {
      runtime.roof.push(entry);
    } else {
      runtime.upperFloor.push(entry);
    }
  };

  const staticInkEdgeMats = new Map<number, THREE.LineBasicMaterial>();
  const getStaticInkEdgeMat = (opacity: number): THREE.LineBasicMaterial => {
    const bucket = Math.round(Math.max(0, Math.min(1, opacity)) * 100);
    let mat = staticInkEdgeMats.get(bucket);
    if (!mat) {
      mat = new THREE.LineBasicMaterial({
        color: 0x06090d,
        transparent: true,
        opacity: bucket / 100,
      });
      staticInkEdgeMats.set(bucket, mat);
    }
    return mat;
  };

  const addInkEdges = (
    mesh: THREE.Mesh,
    buildingId?: string,
    layer?: CutawayLayer,
    opacity = 0.85,
  ) => {
    const edges = new THREE.EdgesGeometry(mesh.geometry, 24);
    const isCutaway = Boolean(buildingId && layer && layer !== 'always');
    const mat = isCutaway
      ? new THREE.LineBasicMaterial({
          color: 0x06090d,
          transparent: true,
          opacity,
        })
      : getStaticInkEdgeMat(opacity);
    const lines = new THREE.LineSegments(edges, mat);
    mesh.add(lines);
    registerCutaway(lines, mat, buildingId, layer, opacity);
    return { lines, mat };
  };

  // --- GROUND & DATA-DRIVEN GROUND ZONES ---
  const boundsW = compound.bounds.maxX - compound.bounds.minX;
  const boundsD = compound.bounds.maxZ - compound.bounds.minZ;
  const outerGroundW = boundsW + 32;
  const outerGroundD = boundsD + 32;
  const centerX = (compound.bounds.minX + compound.bounds.maxX) / 2;
  const centerZ = (compound.bounds.minZ + compound.bounds.maxZ) / 2;

  const isSnowTheme = compound.theme === 'alpineSnow';
  const isCorporateTheme = compound.theme === 'corporateHighrise';
  let skylineUnitGeo: THREE.BoxGeometry | null = null;
  let skylineTowerMat: THREE.MeshBasicMaterial | null = null;
  let skylineWindowMat: THREE.MeshBasicMaterial | null = null;
  let glassBarGeo: THREE.BoxGeometry | null = null;
  let glassFrameMat: THREE.MeshStandardMaterial | null = null;
  let sharedGlassPaneMat: THREE.MeshBasicMaterial | null = null;

  if (isCorporateTheme) {
    // Deep midnight city void + distant noir skyscraper silhouettes surrounding Level 42
    const voidFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(outerGroundW + 120, outerGroundD + 120),
      new THREE.MeshBasicMaterial({ color: 0x03060c }),
    );
    voidFloor.name = 'skyline-void-floor';
    voidFloor.rotation.x = -Math.PI / 2;
    voidFloor.position.set(centerX, -18, centerZ);
    root.add(voidFloor);

    const skylineGroup = new THREE.Group();
    skylineGroup.name = 'skyline-towers';
    skylineUnitGeo = new THREE.BoxGeometry(1, 1, 1);
    skylineTowerMat = new THREE.MeshBasicMaterial({ color: 0x0d1929 });
    skylineWindowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const winPalette = [
      new THREE.Color(0xffb55e).multiplyScalar(1.35),
      new THREE.Color(0x52cbe0).multiplyScalar(1.25),
      new THREE.Color(0xd44b7a).multiplyScalar(1.2),
    ];

    const towerRings: [number, number, number, number, number][] = [
      [-52, -32, 12, 15, 11], [-28, -36, 15, 18, 12], [-4, -38, 13, 14, 10], [20, -35, 16, 17, 13], [46, -30, 14, 16, 12],
      [-56, -4, 13, 17, 14], [52, -2, 14, 18, 12],
      [-54, 24, 15, 16, 12], [-30, 34, 13, 14, 11], [-4, 36, 16, 15, 12], [22, 34, 14, 17, 11], [48, 28, 16, 15, 13],
      [-70, -18, 16, 19, 14], [68, -18, 16, 19, 14], [-72, 14, 15, 17, 13], [66, 14, 15, 16, 14],
      [-18, -50, 18, 19, 13], [14, -50, 18, 18, 13], [-16, 50, 17, 18, 13], [18, 48, 16, 17, 13],
    ];
    const towerBodies = new THREE.InstancedMesh(skylineUnitGeo, skylineTowerMat, towerRings.length);
    towerBodies.name = 'skyline-tower-bodies';
    towerBodies.castShadow = false;
    towerBodies.receiveShadow = false;
    const towerWindows = new THREE.InstancedMesh(
      skylineUnitGeo,
      skylineWindowMat,
      towerRings.length * 2,
    );
    towerWindows.name = 'skyline-tower-windows';
    towerWindows.castShadow = false;
    towerWindows.receiveShadow = false;

    const skylineDummy = new THREE.Object3D();
    for (let i = 0; i < towerRings.length; i++) {
      const [ox, oz, tw, th, td] = towerRings[i];
      skylineDummy.position.set(centerX + ox, -18 + th / 2, centerZ + oz);
      skylineDummy.rotation.set(0, 0, 0);
      skylineDummy.scale.set(tw, th, td);
      skylineDummy.updateMatrix();
      towerBodies.setMatrixAt(i, skylineDummy.matrix);

      const stripColor = winPalette[i % winPalette.length];
      for (let row = 0; row < 2; row++) {
        const winIdx = i * 2 + row;
        skylineDummy.position.set(centerX + ox, -18 + th * (0.45 + row * 0.28), centerZ + oz);
        skylineDummy.scale.set(tw * 0.62, 0.28, td + 0.08);
        skylineDummy.updateMatrix();
        towerWindows.setMatrixAt(winIdx, skylineDummy.matrix);
        towerWindows.setColorAt(winIdx, stripColor);
      }
    }
    towerBodies.instanceMatrix.needsUpdate = true;
    towerWindows.instanceMatrix.needsUpdate = true;
    if (towerWindows.instanceColor) towerWindows.instanceColor.needsUpdate = true;
    skylineGroup.add(towerBodies, towerWindows);
    root.add(skylineGroup);

    // Underside structural slab edge framing Level 42 in the sky
    const plinthMat = materials.createSurfaceMaterial('brushedMetal', {
      color: 0x202c38,
      repeatX: 6,
      repeatY: 1,
      roughness: 0.45,
      metalness: 0.65,
    });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(boundsW + 0.4, 1.4, boundsD + 0.4), plinthMat);
    plinth.position.set(centerX, -0.71, centerZ);
    plinth.castShadow = false;
    plinth.receiveShadow = false;
    addInkEdges(plinth, undefined, undefined, 0.65);
    root.add(plinth);
  } else {
    // Darker perimeter surround outside the playable compound bounds (cracked asphalt PBR + puddles on rain maps)
    const outerMat = materials.createSurfaceMaterial('asphaltWet', {
      color: 0x465868,
      repeatX: 11,
      repeatY: 10,
      roughness: 1.0,
      metalness: 0.14,
      pbrVariant: 'asphaltCracked',
      wetPuddles: !isSnowTheme,
    });
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(outerGroundW, outerGroundD),
      outerMat,
    );
    outerGround.name = 'ground-exterior-surround';
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.set(centerX, -0.008, centerZ);
    outerGround.receiveShadow = true;
    root.add(outerGround);
  }

  // Playable compound ground slightly darker (~5%) than before with wet rain puddle mask
  const groundMat = isCorporateTheme
    ? materials.createSurfaceMaterial('polishedSlate', {
        color: 0x7890a4,
        repeatX: 10,
        repeatY: 6,
        roughness: 0.24,
        metalness: 0.14,
      })
    : materials.createSurfaceMaterial('asphaltWet', {
        color: 0xa8bac8,
        repeatX: 9,
        repeatY: 8,
        roughness: 1.0,
        metalness: 0.18,
        wetPuddles: !isSnowTheme,
      });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(boundsW, boundsD), groundMat);
  ground.name = 'ground-asphalt';
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centerX, 0, centerZ);
  ground.receiveShadow = true;
  root.add(ground);

  const coveredBuildings = new Set<string>();
  for (const gz of compound.groundZones ?? []) {
    if (gz.buildingId) {
      coveredBuildings.add(gz.buildingId);
    }
    const zoneMat = materials.createSurfaceMaterial(gz.material, {
      color: gz.color,
      repeatX: Math.max(1, Math.round(gz.width / 6)),
      repeatY: Math.max(1, Math.round(gz.depth / 6)),
    });
    if (zoneAlphaMap && !isCorporateTheme) {
      zoneMat.alphaMap = zoneAlphaMap;
      zoneMat.transparent = true;
      zoneMat.depthWrite = false;
    }
    const zoneMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(gz.width, gz.depth),
      zoneMat,
    );
    zoneMesh.name = `ground-zone-${gz.id}`;
    zoneMesh.rotation.x = -Math.PI / 2;
    zoneMesh.position.set(gz.x, gz.y ?? 0.016, gz.z);
    zoneMesh.receiveShadow = true;
    root.add(zoneMesh);
  }

  // Fallback interior floor pad only for buildings without an explicit groundZone
  for (const building of compound.buildings) {
    if (coveredBuildings.has(building.id)) continue;
    const fp = building.footprint;
    const bw = fp.maxX - fp.minX;
    const bd = fp.maxZ - fp.minZ;
    const interiorFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(bw, bd),
      new THREE.MeshStandardMaterial({
        color: 0x202a32,
        roughness: 0.72,
        metalness: 0.12,
      }),
    );
    interiorFloor.name = `interior-floor-${building.id}`;
    interiorFloor.rotation.x = -Math.PI / 2;
    interiorFloor.position.set((fp.minX + fp.maxX) / 2, 0.015, (fp.minZ + fp.maxZ) / 2);
    interiorFloor.receiveShadow = true;
    root.add(interiorFloor);
  }

  // --- WALLS, PERIMETER FENCES & M4 COILED RAZOR-WIRE ---
  const isDockyardOccupied = compound.id === 'dockyard-occupied';
  const razorCoilGeo = isDockyardOccupied
    ? new THREE.TorusGeometry(0.16, 0.017, 4, 10)
    : null;
  const razorCoilMat = isDockyardOccupied
    ? new THREE.MeshStandardMaterial({
        color: 0xa2b8c8,
        roughness: 0.28,
        metalness: 0.88,
      })
    : null;
  const razorBracketGeo = isDockyardOccupied
    ? new THREE.BoxGeometry(0.04, 0.34, 0.04)
    : null;
  const razorBracketMat = isDockyardOccupied
    ? new THREE.MeshStandardMaterial({
        color: 0x26323c,
        roughness: 0.55,
        metalness: 0.65,
      })
    : null;

  const glassBarMatrices: THREE.Matrix4[] = [];
  const glassBarDummy = new THREE.Object3D();
  const ensureGlassMaterials = () => {
    if (!glassBarGeo) glassBarGeo = new THREE.BoxGeometry(1, 1, 1);
    if (!glassFrameMat) {
      glassFrameMat = new THREE.MeshStandardMaterial({
        color: 0x384a58,
        roughness: 0.34,
        metalness: 0.62,
      });
    }
    if (!sharedGlassPaneMat) {
      sharedGlassPaneMat = new THREE.MeshBasicMaterial({
        color: 0x6ec8e6,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
    }
  };

  const buildWall = (w: WallDef) => {
    const baseY = w.y ?? 0;
    const isFence = w.material === 'chainLink' || w.id.startsWith('fence-');
    const isCutaway = Boolean(w.buildingId && w.cutawayLayer && w.cutawayLayer !== 'always');

    if (w.glass) {
      ensureGlassMaterials();
      const longAlongX = w.width >= w.depth;
      const span = longAlongX ? w.width : w.depth;

      const paneW = longAlongX ? w.width : Math.min(0.08, w.width);
      const paneD = longAlongX ? Math.min(0.08, w.depth) : w.depth;
      const paneMat = isCutaway ? sharedGlassPaneMat!.clone() : sharedGlassPaneMat!;
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(paneW, Math.max(0.2, w.height - 0.28), paneD),
        paneMat,
      );
      pane.name = `wall-glass-${w.id}`;
      pane.position.set(w.x, baseY + w.height * 0.5, w.z);
      pane.castShadow = false;
      pane.receiveShadow = false;
      registerCutaway(pane, paneMat, w.buildingId, w.cutawayLayer, 0.16);
      root.add(pane);
      trackWallObj(w.id, pane);

      const mullionCount = Math.max(2, Math.floor(span / 3.6) + 1);
      const mW = longAlongX ? 0.09 : Math.max(0.16, w.width);
      const mD = longAlongX ? Math.max(0.16, w.depth) : 0.09;

      if (isCutaway) {
        const frameMat = glassFrameMat!.clone();
        const sill = new THREE.Mesh(glassBarGeo!, frameMat);
        sill.position.set(w.x, baseY + 0.07, w.z);
        sill.scale.set(w.width, 0.14, w.depth);
        sill.receiveShadow = true;
        registerCutaway(sill, frameMat, w.buildingId, w.cutawayLayer, 1);
        root.add(sill);
        trackWallObj(w.id, sill);

        const header = new THREE.Mesh(glassBarGeo!, frameMat);
        header.position.set(w.x, baseY + w.height - 0.07, w.z);
        header.scale.set(w.width, 0.14, w.depth);
        registerCutaway(header, frameMat, w.buildingId, w.cutawayLayer, 1);
        root.add(header);
        trackWallObj(w.id, header);

        for (let i = 0; i < mullionCount; i++) {
          const t = mullionCount === 1 ? 0 : i / (mullionCount - 1) - 0.5;
          const m = new THREE.Mesh(glassBarGeo!, frameMat);
          m.position.set(
            w.x + (longAlongX ? t * (span - 0.09) : 0),
            baseY + w.height * 0.5,
            w.z + (longAlongX ? 0 : t * (span - 0.09)),
          );
          m.scale.set(mW, w.height, mD);
          registerCutaway(m, frameMat, w.buildingId, w.cutawayLayer, 1);
          root.add(m);
          trackWallObj(w.id, m);
        }
      } else {
        glassBarDummy.rotation.set(0, 0, 0);
        // Sill
        glassBarDummy.position.set(w.x, baseY + 0.07, w.z);
        glassBarDummy.scale.set(w.width, 0.14, w.depth);
        glassBarDummy.updateMatrix();
        glassBarMatrices.push(glassBarDummy.matrix.clone());
        // Header
        glassBarDummy.position.set(w.x, baseY + w.height - 0.07, w.z);
        glassBarDummy.scale.set(w.width, 0.14, w.depth);
        glassBarDummy.updateMatrix();
        glassBarMatrices.push(glassBarDummy.matrix.clone());
        // Mullions
        for (let i = 0; i < mullionCount; i++) {
          const t = mullionCount === 1 ? 0 : i / (mullionCount - 1) - 0.5;
          glassBarDummy.position.set(
            w.x + (longAlongX ? t * (span - 0.09) : 0),
            baseY + w.height * 0.5,
            w.z + (longAlongX ? 0 : t * (span - 0.09)),
          );
          glassBarDummy.scale.set(mW, w.height, mD);
          glassBarDummy.updateMatrix();
          glassBarMatrices.push(glassBarDummy.matrix.clone());
        }
      }
      return;
    }

    if (isFence) {
      const baseHeight = 0.65;
      const baseMat = materials.createSurfaceMaterial('pouredConcrete', {
        color: 0x3a4852,
        repeatX: Math.max(1, Math.round(Math.max(w.width, w.depth) / 4)),
        repeatY: 1,
        roughness: 0.9,
        metalness: 0.05,
        shared: !isCutaway,
      });
      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(w.width, baseHeight, w.depth),
        baseMat,
      );
      baseMesh.position.set(w.x, baseY + baseHeight / 2, w.z);
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      addInkEdges(baseMesh);
      root.add(baseMesh);

      const wireHeight = Math.max(0.5, w.height - baseHeight);
      const longAlongX = w.width >= w.depth;
      const span = longAlongX ? w.width : w.depth;
      const wireMat = materials.createSurfaceMaterial('chainLink', {
        color: 0x627c8e,
        repeatX: Math.max(2, Math.round(span / 4)),
        repeatY: 2,
        opacity: 0.84,
      });
      const wireW = longAlongX ? w.width : Math.min(0.14, w.width);
      const wireD = longAlongX ? Math.min(0.14, w.depth) : w.depth;
      const wireMesh = new THREE.Mesh(
        new THREE.BoxGeometry(wireW, wireHeight, wireD),
        wireMat,
      );
      wireMesh.name = `fence-wire-${w.id}`;
      wireMesh.position.set(w.x, baseY + baseHeight + wireHeight / 2, w.z);
      wireMesh.castShadow = false;
      addInkEdges(wireMesh, undefined, undefined, 0.6);
      root.add(wireMesh);
      trackWallObj(w.id, wireMesh);

      // Coiled low-poly concertina razor-wire + V-brackets atop M4 perimeter fences
      if (isDockyardOccupied && razorCoilGeo && razorCoilMat && razorBracketGeo && razorBracketMat) {
        const topY = baseY + w.height;
        const dummy = new THREE.Object3D();

        const coilSpacing = 0.26;
        const coilCount = Math.max(2, Math.floor(span / coilSpacing));
        const coils = new THREE.InstancedMesh(razorCoilGeo, razorCoilMat, coilCount);
        coils.name = `fence-razorwire-${w.id}`;
        coils.castShadow = false;
        coils.receiveShadow = false;
        for (let i = 0; i < coilCount; i++) {
          const t = (i + 0.5) / coilCount - 0.5;
          const along = t * span;
          const alt = i % 2 === 0 ? 1 : -1;
          dummy.position.set(
            w.x + (longAlongX ? along : 0),
            topY + 0.14,
            w.z + (longAlongX ? 0 : along),
          );
          if (longAlongX) {
            dummy.rotation.set(0.28 * alt, Math.PI * 0.5 + 0.48 * alt, 0.12 * alt);
          } else {
            dummy.rotation.set(0.12 * alt, 0.48 * alt, 0.28 * alt);
          }
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          coils.setMatrixAt(i, dummy.matrix);
        }
        coils.instanceMatrix.needsUpdate = true;
        root.add(coils);
        trackWallObj(w.id, coils);

        const bracketCount = Math.max(2, Math.floor(span / 3.5) + 1);
        const brackets = new THREE.InstancedMesh(
          razorBracketGeo,
          razorBracketMat,
          bracketCount * 2,
        );
        brackets.name = `fence-brackets-${w.id}`;
        brackets.castShadow = false;
        brackets.receiveShadow = false;
        for (let i = 0; i < bracketCount; i++) {
          const t = bracketCount === 1 ? 0 : i / (bracketCount - 1) - 0.5;
          const along = t * (span - 0.2);
          for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
            const sideSign = sideIdx === 0 ? -1 : 1;
            dummy.position.set(
              w.x + (longAlongX ? along : sideSign * 0.08),
              topY + 0.08,
              w.z + (longAlongX ? sideSign * 0.08 : along),
            );
            dummy.rotation.set(
              longAlongX ? sideSign * 0.52 : 0,
              0,
              longAlongX ? 0 : -sideSign * 0.52,
            );
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            brackets.setMatrixAt(i * 2 + sideIdx, dummy.matrix);
          }
        }
        brackets.instanceMatrix.needsUpdate = true;
        root.add(brackets);
        trackWallObj(w.id, brackets);
      }
      return;
    }

    const upperLift = baseY > 0.1 ? 0.022 : 0;
    const effectiveBaseY = baseY + upperLift;
    const capHeight = w.blackCap ? 0.06 : 0;
    const bodyHeight = Math.max(0.1, w.height - upperLift - capHeight);

    const mat = w.isRailing
      ? new THREE.MeshStandardMaterial({
          color: w.color ?? '#455763',
          roughness: 0.55,
          metalness: 0.45,
        })
      : materials.createSurfaceMaterial(w.material ?? 'corrugatedSteel', {
          color: w.color ?? '#2f3d48',
          repeatX: Math.max(1, Math.round(Math.max(w.width, w.depth) / 4)),
          repeatY: 1,
          roughness: 0.76,
          metalness: 0.18,
          bumpScale: 0.032,
          shared: !isCutaway,
        });

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w.width, bodyHeight, w.depth),
      mat,
    );
    mesh.name = `wall-${w.id}`;
    mesh.position.set(w.x, effectiveBaseY + bodyHeight / 2, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    registerCutaway(mesh, mat, w.buildingId, w.cutawayLayer, 1);
    addInkEdges(mesh, w.buildingId, w.cutawayLayer, 0.85);
    root.add(mesh);
    trackWallObj(w.id, mesh);

    if (w.blackCap) {
      const capMat = new THREE.MeshBasicMaterial({
        color: 0x06080b,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w.width + 0.01, capHeight, w.depth + 0.01),
        capMat,
      );
      cap.name = `wall-cap-${w.id}`;
      cap.position.set(w.x, baseY + w.height - capHeight / 2, w.z);
      registerCutaway(cap, capMat, w.buildingId, w.cutawayLayer, 1);
      root.add(cap);
      trackWallObj(w.id, cap);
    }
  };

  for (const w of compound.walls) {
    buildWall(w);
  }
  if (glassBarMatrices.length > 0 && glassBarGeo && glassFrameMat) {
    const glassFrameBars = new THREE.InstancedMesh(
      glassBarGeo,
      glassFrameMat,
      glassBarMatrices.length,
    );
    glassFrameBars.name = 'glass-frame-bars';
    glassFrameBars.castShadow = false;
    glassFrameBars.receiveShadow = true;
    for (let i = 0; i < glassBarMatrices.length; i++) {
      glassFrameBars.setMatrixAt(i, glassBarMatrices[i]);
    }
    glassFrameBars.instanceMatrix.needsUpdate = true;
    root.add(glassFrameBars);
  }

  // --- SLABS (UPPER FLOORS, ROOFS & NON-CUTAWAY BRIDGES) ---
  const buildSlab = (s: SlabDef) => {
    const isAlways = s.cutawayLayer === 'always';
    const defaultMatKey =
      s.cutawayLayer === 'roof' ? 'corrugatedSteel' : 'pouredConcrete';
    const mat = materials.createSurfaceMaterial(s.material ?? defaultMatKey, {
      color: s.color,
      repeatX: Math.max(1, Math.round(s.width / 4)),
      repeatY: Math.max(1, Math.round(s.depth / 4)),
      roughness: s.cutawayLayer === 'roof' ? 0.78 : 0.74,
      metalness: 0.18,
      bumpScale: 0.04,
      transparent: isAlways,
      opacity: 1,
    });

    const geo =
      s.cutawayLayer === 'roof'
        ? createRoofGeometry(s)
        : new THREE.BoxGeometry(s.width, s.thickness, s.depth);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `slab-${s.id}`;
    const centerY =
      s.cutawayLayer === 'roof'
        ? (s.roofProfile && s.roofProfile !== 'flat' ? s.y : s.y + s.thickness / 2)
        : s.y + 0.018 - s.thickness / 2;
    mesh.position.set(s.x, centerY, s.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    if (isAlways) {
      const edges = addInkEdges(mesh, undefined, 'always', 0.8);
      if (s.y >= 2.5) {
        const spanRuntime: OverheadSpanRuntime = {
          slab: s,
          entries: [
            { object: mesh, material: mat, baseOpacity: 1, baseCastShadow: true },
            { object: edges.lines, material: edges.mat, baseOpacity: 0.8, baseCastShadow: false },
          ],
          currentOpacity: 1,
        };
        overheadSpans.push(spanRuntime);
        overheadSpanMap.set(s.id, spanRuntime);
      }
    } else {
      registerCutaway(mesh, mat, s.buildingId, s.cutawayLayer, 1);
      addInkEdges(mesh, s.buildingId, s.cutawayLayer, 0.8);
    }

    root.add(mesh);
  };

  for (const s of compound.slabs) {
    buildSlab(s);
  }

  // --- LOCKED DOORS ---
  interface DoorRuntimeVisual {
    def: LockedDoorDef;
    panelGroup: THREE.Group;
    stripMat: THREE.MeshBasicMaterial;
    closedPos: THREE.Vector3;
    openPos: THREE.Vector3;
    unlocked: boolean;
  }
  const doorVisuals = new Map<string, DoorRuntimeVisual>();

  for (const d of compound.lockedDoors ?? []) {
    const baseY = (d.y ?? 0) + ((d.y ?? 0) > 0.1 ? 0.022 : 0);
    const doorH = Math.max(0.5, d.height - ((d.y ?? 0) > 0.1 ? 0.022 : 0));
    const panelGroup = new THREE.Group();
    panelGroup.name = `locked-door-${d.id}`;
    const closedPos = new THREE.Vector3(d.x, baseY, d.z);
    const alongZ = d.depth >= d.width;
    const openPos = new THREE.Vector3(
      d.x + (alongZ ? 0 : d.width * 0.92),
      baseY,
      d.z + (alongZ ? d.depth * 0.92 : 0),
    );
    panelGroup.position.copy(closedPos);

    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x26323c,
      roughness: 0.45,
      metalness: 0.55,
    });
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(d.width, doorH - 0.06, d.depth),
      doorMat,
    );
    panel.position.y = (doorH - 0.06) / 2;
    panel.castShadow = true;
    panel.receiveShadow = true;
    registerCutaway(panel, doorMat, d.buildingId, d.cutawayLayer, 1);
    addInkEdges(panel, d.buildingId, d.cutawayLayer, 0.9);
    panelGroup.add(panel);

    const stripMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(
        alongZ ? d.width + 0.06 : d.width * 0.65,
        0.16,
        alongZ ? d.depth * 0.65 : d.depth + 0.06,
      ),
      stripMat,
    );
    strip.position.y = 1.45;
    registerCutaway(strip, stripMat, d.buildingId, d.cutawayLayer, 1);
    panelGroup.add(strip);

    root.add(panelGroup);
    doorVisuals.set(d.id, {
      def: d,
      panelGroup,
      stripMat,
      closedPos,
      openPos,
      unlocked: false,
    });
  }

  // --- RAMPS / INTERIOR STAIRWAYS ---
  const buildRamp = (r: RampDef) => {
    const width = r.maxX - r.minX;
    const depth = r.maxZ - r.minZ;
    const steps = 10;
    const stepMat = materials.createSurfaceMaterial('metalGrating', {
      color: 0x566978,
      repeatX: 1,
      repeatY: 1,
      roughness: 0.56,
      metalness: 0.48,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xc98b2c,
      roughness: 0.75,
    });

    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const tMid = (t0 + t1) / 2;
      const stepTopY = r.startY + t1 * (r.endY - r.startY);
      const stepHeight = Math.max(0.18, stepTopY);

      let sx = (r.minX + r.maxX) / 2;
      let sz = (r.minZ + r.maxZ) / 2;
      let sw = width;
      let sd = depth;

      if (r.axis === 'z') {
        sz = r.direction === -1 ? r.maxZ - tMid * depth : r.minZ + tMid * depth;
        sd = depth / steps + 0.04;
      } else {
        sx = r.direction === 1 ? r.minX + tMid * width : r.maxX - tMid * width;
        sw = width / steps + 0.04;
      }

      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(sw, stepHeight, sd),
        stepMat,
      );
      tread.position.set(sx, stepHeight / 2, sz);
      tread.castShadow = false;
      tread.receiveShadow = true;
      addInkEdges(tread, undefined, undefined, 0.45);
      root.add(tread);

      if (i === 0 || i === steps - 1 || i % 3 === 0) {
        const nose = new THREE.Mesh(
          new THREE.BoxGeometry(sw * 0.94, 0.03, Math.min(0.12, sd)),
          stripeMat,
        );
        nose.position.set(sx, stepTopY + 0.015, sz);
        nose.castShadow = false;
        root.add(nose);
      }
    }
  };

  for (const r of compound.ramps) {
    buildRamp(r);
  }

  // --- PROPS (CONTACT SHADOWS + UPGRADED & TIER 1 BUILDERS) ---
  const contactShadowTex = materials.getContactShadowTexture();
  const contactShadowMat = new THREE.MeshBasicMaterial({
    color: 0x03060a,
    ...(contactShadowTex ? { map: contactShadowTex } : {}),
    transparent: true,
    opacity: contactShadowTex ? 0.92 : 0.45,
    depthWrite: false,
  });

  const addContactShadow = (p: PropDef) => {
    if (
      (p.y ?? 0) > 0.05 ||
      (p.kind !== 'car' &&
        p.kind !== 'van' &&
        p.kind !== 'dumpster' &&
        p.kind !== 'crate' &&
        p.kind !== 'container')
    ) {
      return;
    }
    const pad = p.kind === 'car' || p.kind === 'van' ? 0.95 : 0.65;
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(p.width + pad, p.depth + pad),
      contactShadowMat,
    );
    decal.name = `contact-shadow-${p.id}`;
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(p.x, 0.018, p.z);
    root.add(decal);
  };

  const propCtx = {
    materials,
    registerCutaway,
    addInkEdges,
    registerHidingDoor(propId: string, kind: 'lid' | 'door', pivots: THREE.Object3D[]) {
      hidingDoors.set(propId, { kind, pivots, timer: 0 });
    },
    registerGenerator(propId: string, bodyPivot: THREE.Object3D, exhaustLocalPos: THREE.Vector3) {
      const puffs: GeneratorAnim['puffs'] = [];
      const parentGroup = bodyPivot.parent;
      if (parentGroup) {
        for (let i = 0; i < 3; i++) {
          const mat = new THREE.MeshBasicMaterial({
            color: 0x62727e,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(exhaustPuffGeo, mat);
          mesh.position.copy(exhaustLocalPos);
          parentGroup.add(mesh);
          puffs.push({
            mesh,
            mat,
            origin: exhaustLocalPos.clone(),
            age: (i / 3) * 1.4,
            life: 1.4,
          });
        }
      }
      void propId;
      generators.push({ bodyPivot, phase: generators.length * 1.9, puffs });
    },
    registerBreaker(propId: string, leverPivot: THREE.Object3D, ledMat: THREE.MeshBasicMaterial) {
      breakers.set(propId, {
        leverPivot,
        ledMat,
        sabotaged: false,
        poweredColor: ledMat.color.clone(),
      });
    },
    registerSpinner(obj: THREE.Object3D, speed: number) {
      spinners.push({ obj, speed });
    },
    registerCandleFlame(obj: THREE.Object3D, baseY: number) {
      candleFlames.push({ obj, baseY, phase: candleFlames.length * 2.13 });
    },
  };
  const propMeshesById = new Map<string, THREE.Group>();
  const propBaseColliderActive = new Map<string, boolean>();
  for (const p of compound.props) {
    addContactShadow(p);
    const visual = buildPropVisual(p, propCtx);
    propMeshesById.set(p.id, visual);
    const col = colliders.find((c) => c.id === `prop-${p.id}`);
    if (col) {
      propBaseColliderActive.set(p.id, col.active !== false);
    }
    root.add(visual);
  }

  const decals = buildCompoundDecals(compound, materials);
  root.add(decals.root);

  // --- NOIR / ALPINE / CORPORATE LIGHTING RIG ---
  const hemi = new THREE.HemisphereLight(
    isSnowTheme ? 0x9abbe0 : isCorporateTheme ? 0x649ec0 : 0x3b7ca8,
    isSnowTheme ? 0x223850 : isCorporateTheme ? 0x162634 : 0x0d1b28,
    isSnowTheme ? 0.86 : isCorporateTheme ? 0.68 : 0.62,
  );
  root.add(hemi);

  const moonKey = new THREE.DirectionalLight(
    isSnowTheme ? 0xcde4ff : isCorporateTheme ? 0x9ec8e6 : 0x84b8da,
    isSnowTheme ? 0.92 : isCorporateTheme ? 0.78 : 0.7,
  );
  const halfSpan =
    Math.max(
      compound.bounds.maxX - compound.bounds.minX,
      compound.bounds.maxZ - compound.bounds.minZ,
    ) *
      0.5 +
    14;
  moonKey.position.set(centerX + 18, 42, centerZ + 28);
  moonKey.target.position.set(centerX, 0, centerZ);
  moonKey.castShadow = true;
  moonKey.shadow.mapSize.set(1024, 1024);
  moonKey.shadow.camera.near = 4;
  moonKey.shadow.camera.far = 140;
  moonKey.shadow.camera.left = -halfSpan;
  moonKey.shadow.camera.right = halfSpan;
  moonKey.shadow.camera.top = halfSpan;
  moonKey.shadow.camera.bottom = -halfSpan;
  moonKey.shadow.bias = -0.0005;
  moonKey.shadow.normalBias = 0.03;
  moonKey.shadow.radius = 2.0;
  root.add(moonKey, moonKey.target);

  // Cool Prussian-blue rim light opposite camera azimuth to separate dark matte silhouettes
  const rimLight = new THREE.DirectionalLight(
    isSnowTheme ? 0x8cc4f0 : isCorporateTheme ? 0x5cb0e2 : 0x4ea3d8,
    isSnowTheme ? 0.42 : isCorporateTheme ? 0.58 : 0.62,
  );
  rimLight.name = 'prussian-rim-light';
  rimLight.position.set(centerX - 24, 16, centerZ - 26);
  rimLight.target.position.set(centerX, 0, centerZ);
  rimLight.castShadow = false;
  root.add(rimLight, rimLight.target);

  // Soft edge-faded volumetric sodium halo cone (apex anchored directly at lamp bulb)
  const makeHaloMaterial = (colorHex: string) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          // Taper brightly from lamp apex (vUv.y = 1) down smoothly to floor (vUv.y = 0)
          float vert = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
          float apexBoost = 0.65 + 0.75 * pow(vUv.y, 1.6);
          float edge = pow(abs(dot(vNormalView, vViewDir)), 1.6);
          float alpha = vert * apexBoost * edge * 0.16;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

  // Soft radial diffused glow orb texture for lamp bulbs (08-bloom-diffusion inspo)
  const makeGlowOrbMaterial = (colorHex: string) => {
    const col = new THREE.Color(colorHex).multiplyScalar(1.8);
    return new THREE.ShaderMaterial({
      uniforms: { uColor: { value: col } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float d = distance(vUv, vec2(0.5)) * 2.0;
          float falloff = pow(clamp(1.0 - d, 0.0, 1.0), 2.4);
          gl_FragColor = vec4(uColor, falloff * 0.42);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  };

  const downVec = new THREE.Vector3(0, -1, 0);
  const beamDir = new THREE.Vector3();
  const originVec = new THREE.Vector3();
  const targetVec = new THREE.Vector3();

  // Subtle volumetric halo cone material shared per sodium lamp color
  const candlesByBuilding = new Map<string, LightDef[]>();
  let shadowSpotCount = 0;
  const addLight = (l: LightDef, idx: number) => {
    if (l.kind === 'searchlightWhite') {
      // Visual/detection handled by SearchlightVisual + SearchlightManager
      return;
    }

    if (l.kind === 'ledWhite') {
      const tx = l.targetX ?? l.x + 1.0;
      const tz = l.targetZ ?? l.z + 1.0;
      const col = l.color || '#e8f2ff';
      const spot = new THREE.SpotLight(
        col,
        l.intensity * 1.2,
        Math.min(30, Math.max(18, l.distance)),
        Math.PI * 0.36,
        0.72,
        l.decay ?? 1.55,
      );
      spot.name = `light-${l.id}`;
      spot.position.set(l.x, l.y, l.z);
      spot.target.position.set(tx, 0, tz);
      spot.castShadow = false;
      root.add(spot, spot.target);

      originVec.set(l.x, l.y, l.z);
      targetVec.set(tx, 0, tz);
      beamDir.subVectors(targetVec, originVec);
      const beamLen = Math.max(3.5, beamDir.length());
      beamDir.normalize();
      const haloGeo = new THREE.ConeGeometry(beamLen * 0.52, beamLen, 20, 1, true);
      haloGeo.translate(0, -beamLen * 0.5, 0);
      const halo = new THREE.Mesh(haloGeo, makeHaloMaterial(col));
      halo.name = `halo-${l.id}`;
      halo.position.copy(originVec);
      halo.quaternion.setFromUnitVectors(downVec, beamDir);
      root.add(halo);

      const orbMat = makeGlowOrbMaterial(col);
      const orb = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), orbMat);
      orb.name = `glow-orb-${l.id}`;
      orb.position.copy(originVec);
      orb.rotation.x = -Math.PI / 4;
      orb.rotation.y = Math.PI / 4;
      root.add(orb);

      const managed: ManagedLightRuntime = {
        light: spot,
        baseIntensity: l.intensity * 1.2,
        powered: true,
        flicker: Boolean(l.flicker),
        phase: idx * 1.73,
        kind: 'sodium',
        haloMesh: halo,
        orbMesh: orb,
        buildingId: l.buildingId,
        candleIndex: -1,
      };
      managedLights.set(l.id, managed);
      if (l.flicker) flickerLights.push(managed);
      return;
    }

    if (l.kind === 'sodium') {
      const tx = l.targetX ?? l.x + 1.4;
      const tz = l.targetZ ?? l.z + 1.0;

      const spot = new THREE.SpotLight(
        l.color,
        l.intensity * 1.35,
        Math.min(28, Math.max(20, l.distance)),
        Math.PI * 0.34,
        0.78,
        l.decay ?? 1.75,
      );
      spot.name = `light-${l.id}`;
      // Anchor SpotLight directly at the physical lamp head (no vertical offset)
      spot.position.set(l.x, l.y, l.z);
      spot.target.position.set(tx, 0, tz);
      // Cap shadow-casting SpotLights so shadow passes stay fast and under MAX_TEXTURE_IMAGE_UNITS(16)
      if (!isCorporateTheme && shadowSpotCount < MAX_SHADOW_SODIUM_LIGHTS) {
        shadowSpotCount += 1;
        spot.castShadow = true;
        spot.shadow.mapSize.set(512, 512);
        spot.shadow.bias = -0.0006;
        spot.shadow.normalBias = 0.025;
        spot.shadow.radius = 2.4;
      } else {
        spot.castShadow = false;
      }
      root.add(spot, spot.target);

      // Volumetric halo cone with apex pinned precisely to (l.x, l.y, l.z) aimed at (tx, 0, tz)
      originVec.set(l.x, l.y, l.z);
      targetVec.set(tx, 0, tz);
      beamDir.subVectors(targetVec, originVec);
      const beamLen = Math.max(3.5, beamDir.length());
      beamDir.normalize();

      const haloGeo = new THREE.ConeGeometry(beamLen * 0.56, beamLen, 24, 1, true);
      // Shift cone down by half-height so apex sits at local origin (0, 0, 0)
      haloGeo.translate(0, -beamLen * 0.5, 0);
      const halo = new THREE.Mesh(haloGeo, makeHaloMaterial(l.color));
      halo.name = `halo-${l.id}`;
      halo.position.copy(originVec);
      halo.quaternion.setFromUnitVectors(downVec, beamDir);
      root.add(halo);

      // Soft diffused bloom orb right at the lamp bulb (billboarded softly from top/front ortho angles)
      const orbMat = makeGlowOrbMaterial(l.color);
      const orbA = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), orbMat);
      orbA.name = `glow-orb-${l.id}`;
      orbA.position.copy(originVec);
      orbA.rotation.x = -Math.PI / 4;
      orbA.rotation.y = Math.PI / 4;
      root.add(orbA);

      const managed: ManagedLightRuntime = {
        light: spot,
        baseIntensity: l.intensity * 1.35,
        powered: true,
        flicker: Boolean(l.flicker),
        phase: idx * 1.73,
        kind: 'sodium',
        haloMesh: halo,
        orbMesh: orbA,
        buildingId: l.buildingId,
        candleIndex: -1,
      };
      managedLights.set(l.id, managed);
      if (l.flicker) {
        flickerLights.push(managed);
      }
      return;
    }

    if (l.kind === 'windowShaft') {
      const shaftMat = new THREE.MeshBasicMaterial({
        color: l.color,
        ...(shaftTexture ? { map: shaftTexture } : {}),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const len = Math.max(3.5, l.distance * 0.5);
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(2.2, len), shaftMat);
      shaft.name = `light-shaft-${l.id}`;
      shaft.rotation.x = -Math.PI / 2;
      shaft.rotation.z = Math.atan2(
        (l.targetX ?? l.x) - l.x,
        (l.targetZ ?? l.z + 1) - l.z,
      );
      shaft.position.set(l.x, 0.05, l.z + len * 0.35);
      registerCutaway(shaft, shaftMat, l.buildingId, l.cutawayLayer, 0.22);
      root.add(shaft);
      return;
    }

    const radius = l.radius ?? l.distance;
    const point = new THREE.PointLight(
      l.color,
      l.intensity,
      radius,
      l.decay ?? (l.kind === 'candle' ? 2.0 : 1.85),
    );
    point.name = `light-${l.id}`;
    point.position.set(l.x, l.y, l.z);
    root.add(point);

    if (l.buildingId && l.cutawayLayer === 'upperFloor') {
      const runtime = cutaways.get(l.buildingId);
      runtime?.lightsUpper.push({ light: point, baseIntensity: l.intensity });
    }

    let candleIndex = -1;
    if (l.kind === 'candle' && l.buildingId) {
      const list = candlesByBuilding.get(l.buildingId) ?? [];
      if (list.length < MAX_BLACKOUT_CANDLES) {
        candleIndex = list.length;
        list.push(l);
        candlesByBuilding.set(l.buildingId, list);
      }
    }

    const managed: ManagedLightRuntime = {
      light: point,
      baseIntensity: l.intensity,
      powered: true,
      flicker: Boolean(l.kind === 'candle' || l.flicker),
      phase: idx * 1.73,
      kind: l.kind === 'candle' ? 'candle' : 'lamp',
      buildingId: l.buildingId,
      candleIndex,
    };
    managedLights.set(l.id, managed);

    if (l.kind === 'candle' || l.flicker) {
      flickerLights.push(managed);
    }
  };

  for (let i = 0; i < compound.lights.length; i++) {
    addLight(compound.lights[i], i);
  }

  // --- PER-BUILDING BLACKOUT MASKS (DARK INTERIOR / ABANDONED CHAPEL) ---
  const buildBlackoutMask = (b: BuildingCutawayDef) => {
    const fp = b.footprint;
    const bw = fp.maxX - fp.minX;
    const bd = fp.maxZ - fp.minZ;
    const candles = candlesByBuilding.get(b.id) ?? [];
    const candleUniforms: THREE.Vector4[] = [];
    for (let i = 0; i < MAX_BLACKOUT_CANDLES; i++) {
      const c = candles[i];
      if (c) {
        candleUniforms.push(new THREE.Vector4(c.x, c.z, c.radius ?? c.distance ?? 3.0, 1.0));
      } else {
        candleUniforms.push(new THREE.Vector4(0, 0, 1, 0));
      }
    }

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uCandleCount: { value: candles.length },
        uCandles: { value: candleUniforms },
      },
      vertexShader: BLACKOUT_VERTEX_SHADER,
      fragmentShader: BLACKOUT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), mat);
    mesh.name = `blackout-mask-${b.id}`;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((fp.minX + fp.maxX) / 2, 0.09, (fp.minZ + fp.maxZ) / 2);
    mesh.renderOrder = 20;
    mesh.visible = false;
    root.add(mesh);

    blackoutMasks.set(b.id, { mesh, material: mat, currentOpacity: 0 });
  };

  for (const b of compound.buildings) {
    if (b.darkInterior) {
      buildBlackoutMask(b);
    }
  }

  // --- OPTIONAL MERCY NPC (slumped dying former Ghost in Cold Block Cell 4) ---
  let mercyHead: THREE.Mesh | null = null;
  let mercyTorso: THREE.Mesh | null = null;
  let mercyQuiet = false;
  if (compound.mercyNpc) {
    const npc = compound.mercyNpc;
    const g = new THREE.Group();
    g.name = `mercy-npc-${npc.id}`;
    g.position.set(npc.x, npc.floor === 1 ? 3.52 : 0, npc.z);
    const suitMat = new THREE.MeshStandardMaterial({ color: 0x202a34, roughness: 0.78 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x9aa9b6, roughness: 0.7 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.36), suitMat);
    torso.position.set(0, 0.32, 0);
    torso.rotation.x = 0.42;
    mercyTorso = torso;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), headMat);
    head.position.set(0, 0.62, 0.16);
    mercyHead = head;
    g.add(torso, head);
    root.add(g);
  }

  // --- FIRING RANGE MUZZLE FLASHES (visual cue for acousticMaskZones) ---
  const rangeFlashes: { light: THREE.PointLight; phase: number }[] = [];
  for (const zone of compound.acousticMaskZones ?? []) {
    if (zone.kind !== 'firingRange') continue;
    const fl = new THREE.PointLight(0xffcb78, 0, 12, 1.8);
    fl.castShadow = false;
    fl.position.set(zone.x + 1.5, 1.5, zone.z - 2.2);
    root.add(fl);
    rangeFlashes.push({ light: fl, phase: rangeFlashes.length * 1.9 });
  }

  const applyLayerOpacity = (entries: CutawayFadeEntry[], opacity: number) => {
    const clamped = Math.max(0, Math.min(1, opacity));
    const visible = clamped > 0.025;
    for (const entry of entries) {
      entry.object.visible = visible;
      entry.object.castShadow = entry.baseCastShadow && clamped > 0.45;
      entry.material.opacity = entry.baseOpacity * clamped;
      entry.material.depthWrite = clamped > 0.65;
    }
  };

  return {
    root,
    colliders,
    cutaways,
    overheadSpans,

    setCutawayOpacity(buildingId: string, roofOpacity: number, upperOpacity: number) {
      const runtime = cutaways.get(buildingId);
      if (!runtime) return;
      runtime.currentRoofOpacity = roofOpacity;
      runtime.currentUpperOpacity = upperOpacity;
      applyLayerOpacity(runtime.roof, roofOpacity);
      applyLayerOpacity(runtime.upperFloor, upperOpacity);
      for (const item of runtime.lightsUpper) {
        item.light.intensity = item.baseIntensity * upperOpacity;
      }
      for (const door of doorVisuals.values()) {
        if (door.unlocked) {
          door.panelGroup.visible = false;
        }
      }
    },

    setOverheadSpanOpacity(slabId: string, opacity: number) {
      const runtime = overheadSpanMap.get(slabId);
      if (!runtime) return;
      runtime.currentOpacity = opacity;
      applyLayerOpacity(runtime.entries, opacity);
    },

    setBlackoutOpacity(buildingId: string, opacity: number) {
      const mask = blackoutMasks.get(buildingId);
      if (!mask) return;
      const clamped = Math.max(0, Math.min(1, opacity));
      mask.currentOpacity = clamped;
      mask.material.uniforms.uOpacity.value = clamped;
      mask.mesh.visible = clamped > 0.02;
    },

    setDoorUnlocked(doorId: string, unlocked: boolean) {
      const col = colliders.find((c) => c.id === doorId);
      if (col) {
        col.active = !unlocked;
      }
      const visual = doorVisuals.get(doorId);
      if (visual) {
        visual.unlocked = unlocked;
        visual.panelGroup.position.copy(unlocked ? visual.openPos : visual.closedPos);
        visual.panelGroup.visible = !unlocked;
        visual.stripMat.color.setHex(unlocked ? 0x4cc9f0 : 0xff3b30);
      }
    },

    setBreachWallOpen(wallId: string, open: boolean) {
      const objs = wallMeshesById.get(wallId);
      if (objs) {
        for (const obj of objs) {
          obj.visible = !open;
        }
      }
      for (const c of colliders) {
        if (c.id === wallId) {
          c.active = !open;
        }
      }
    },

    setPropBlasted(propId: string, blasted: boolean) {
      const grp = propMeshesById.get(propId);
      if (grp) {
        grp.visible = !blasted;
      }
      const col = colliders.find((c) => c.id === `prop-${propId}`);
      if (col) {
        col.active = blasted ? false : (propBaseColliderActive.get(propId) ?? true);
      }
    },

    setMercyQuiet(quiet: boolean) {
      mercyQuiet = quiet;
      if (mercyHead && mercyTorso) {
        mercyHead.position.y = quiet ? 0.34 : 0.62;
        mercyHead.rotation.x = quiet ? 0.85 : 0.15;
        mercyTorso.rotation.x = quiet ? 1.15 : 0.42;
      }
    },

    setBreakerSabotaged(propId: string, sabotaged: boolean) {
      const b = breakers.get(propId);
      if (!b) return;
      b.sabotaged = sabotaged;
      if (sabotaged) {
        b.ledMat.color.setHex(0x8a1c1c);
      } else {
        b.ledMat.color.copy(b.poweredColor);
      }
    },

    setLightPowered(lightId: string, powered: boolean) {
      const m = managedLights.get(lightId);
      if (!m) return;
      m.powered = powered;
      if (!powered) {
        m.light.intensity = 0;
        if (m.haloMesh) m.haloMesh.visible = false;
        if (m.orbMesh) m.orbMesh.visible = false;
      } else {
        m.light.intensity = m.baseIntensity;
        if (m.haloMesh) m.haloMesh.visible = true;
        if (m.orbMesh) m.orbMesh.visible = true;
      }
    },

    triggerHidingSpotOpen(propId: string) {
      const anim = hidingDoors.get(propId);
      if (anim) {
        anim.timer = 1.09; // 0.22 open + 0.45 hold + 0.42 close
      }
    },

    updateProps(elapsedSeconds: number, dt: number) {
      const safeDt = Math.max(0, Math.min(0.1, dt));

      // 1. Swinging locker/wardrobe doors & flipping dumpster lids
      for (const anim of hidingDoors.values()) {
        if (anim.timer <= 0) continue;
        anim.timer = Math.max(0, anim.timer - safeDt);
        const elapsed = 1.09 - anim.timer;
        let openFrac = 0;
        if (elapsed < 0.22) {
          const u = elapsed / 0.22;
          // Crisp overshoot ease-out
          openFrac = 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.1;
        } else if (elapsed < 0.67) {
          openFrac = 1;
        } else {
          const u = Math.min(1, (elapsed - 0.67) / 0.42);
          openFrac = 1 - u * u;
        }
        if (anim.timer === 0) openFrac = 0;

        if (anim.kind === 'lid') {
          if (anim.pivots[0]) anim.pivots[0].rotation.z = openFrac * 1.35;
          if (anim.pivots[1]) anim.pivots[1].rotation.z = -openFrac * 1.35;
        } else if (anim.pivots[0]) {
          anim.pivots[0].rotation.y = -openFrac * 1.4;
        }
      }

      // 2. Humming diesel generators: subtle engine vibration + rising exhaust puffs
      for (const g of generators) {
        g.bodyPivot.position.x = Math.sin(elapsedSeconds * 41 + g.phase) * 0.011;
        g.bodyPivot.position.z = Math.cos(elapsedSeconds * 37 + g.phase) * 0.008;
        g.bodyPivot.position.y = Math.sin(elapsedSeconds * 53 + g.phase) * 0.007;

        for (const puff of g.puffs) {
          puff.age += safeDt;
          if (puff.age >= puff.life) puff.age -= puff.life;
          const t = puff.age / puff.life;
          puff.mesh.position.set(
            puff.origin.x - t * 0.48,
            puff.origin.y + t * 1.25,
            puff.origin.z + Math.sin(elapsedSeconds * 2.2 + g.phase + t * 4) * 0.12 + t * 0.25,
          );
          const s = 0.6 + t * 1.9;
          puff.mesh.scale.setScalar(s);
          puff.mat.opacity = Math.sin(t * Math.PI) * 0.26;
        }
      }

      // 3. Breaker lever interpolation
      const leverAlpha = 1 - Math.exp(-14 * Math.max(0.001, safeDt));
      for (const b of breakers.values()) {
        const targetRot = b.sabotaged ? -0.65 : 0.48;
        b.leverPivot.rotation.x += (targetRot - b.leverPivot.rotation.x) * leverAlpha;
      }

      // 4. Rooftop HVAC fan blades
      for (const sp of spinners) {
        sp.obj.rotation.y += sp.speed * safeDt;
      }

      // 5. Dancing candle flames
      for (const cf of candleFlames) {
        const flick =
          0.9 +
          0.16 * Math.sin(elapsedSeconds * 8.4 + cf.phase) +
          0.1 * Math.sin(elapsedSeconds * 15.1 + cf.phase * 1.3);
        cf.obj.scale.set(0.92 + (flick - 0.9) * 0.4, flick, 0.92 + (flick - 0.9) * 0.4);
        cf.obj.position.y = cf.baseY + (flick - 1.0) * 0.025;
        cf.obj.rotation.z = Math.sin(elapsedSeconds * 6.2 + cf.phase) * 0.12;
      }

      // 6. Subtle breathing on Cell 4 Mercy NPC until quieted
      if (mercyTorso && !mercyQuiet) {
        mercyTorso.scale.y = 1 + Math.sin(elapsedSeconds * 1.6) * 0.04;
      }

      // 7. Firing Range distant muzzle flash cues
      for (const rf of rangeFlashes) {
        const cyc = (elapsedSeconds * 1.35 + rf.phase) % 2.4;
        const firing = (cyc > 0.1 && cyc < 0.18) || (cyc > 0.48 && cyc < 0.56);
        rf.light.intensity = firing ? 24 : 0;
      }
    },

    resetDynamicProps() {
      for (const m of managedLights.values()) {
        m.powered = true;
        m.light.intensity = m.baseIntensity;
        if (m.haloMesh) m.haloMesh.visible = true;
        if (m.orbMesh) m.orbMesh.visible = true;
      }
      for (const b of breakers.values()) {
        b.sabotaged = false;
        b.leverPivot.rotation.x = 0.48;
        b.ledMat.color.copy(b.poweredColor);
      }
      for (const anim of hidingDoors.values()) {
        anim.timer = 0;
        for (const p of anim.pivots) {
          p.rotation.set(0, 0, 0);
        }
      }
      for (const [propId, grp] of propMeshesById.entries()) {
        grp.visible = true;
        const col = colliders.find((c) => c.id === `prop-${propId}`);
        if (col && propBaseColliderActive.has(propId)) {
          col.active = propBaseColliderActive.get(propId);
        }
      }
    },

    updateLights(elapsedSeconds: number) {
      materials.updateTime(elapsedSeconds);
      for (const f of flickerLights) {
        if (!f.powered) {
          f.light.intensity = 0;
          if (f.haloMesh) f.haloMesh.visible = false;
          if (f.orbMesh) f.orbMesh.visible = false;
          continue;
        }

        let factor = 1;
        if (f.kind === 'candle') {
          factor =
            0.9 +
            0.08 * Math.sin(elapsedSeconds * 5.7 + f.phase) +
            0.05 * Math.sin(elapsedSeconds * 11.3 + f.phase * 1.7);
        } else {
          // Eye-safe low-frequency fluorescent/sodium ballast dip (~every 4–6s, well under 3 Hz)
          const cycle = (elapsedSeconds * 0.24 + f.phase) % 1;
          const baseWave = 0.96 + 0.04 * Math.sin(elapsedSeconds * 2.1 + f.phase);
          const dipWindow = cycle > 0.78 && cycle < 0.86;
          const dip = dipWindow ? 0.52 + 0.18 * Math.sin(((cycle - 0.78) / 0.08) * Math.PI) : 1.0;
          factor = baseWave * dip;
        }
        f.light.intensity = f.baseIntensity * factor;
        if (f.haloMesh) f.haloMesh.visible = factor > 0.6;
        if (f.orbMesh) f.orbMesh.visible = factor > 0.55;

        if (f.buildingId && f.candleIndex >= 0) {
          const mask = blackoutMasks.get(f.buildingId);
          if (mask) {
            const arr = mask.material.uniforms.uCandles.value as THREE.Vector4[];
            arr[f.candleIndex].w = 0.92 + (factor - 0.9) * 0.55;
          }
        }
      }
    },

    whenTexturesReady() {
      return materials.whenReady();
    },

    dispose() {
      exhaustPuffGeo.dispose();
      for (const g of generators) {
        for (const p of g.puffs) p.mat.dispose();
      }
      for (const m of staticInkEdgeMats.values()) {
        m.dispose();
      }
      staticInkEdgeMats.clear();
      materials.dispose();
      decals.dispose();
      razorCoilGeo?.dispose();
      razorCoilMat?.dispose();
      razorBracketGeo?.dispose();
      razorBracketMat?.dispose();
      skylineUnitGeo?.dispose();
      skylineTowerMat?.dispose();
      skylineWindowMat?.dispose();
      glassBarGeo?.dispose();
      glassFrameMat?.dispose();
      sharedGlassPaneMat?.dispose();
      shaftTexture?.dispose();
      zoneAlphaMap?.dispose();
    },
  };
}
