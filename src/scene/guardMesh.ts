import * as THREE from 'three';
import type { GuardRuntime } from '../game/guards';
import { computeVisionConeSamples, type SmokeOccluder } from '../game/visibility';
import type { AABBCollider, EscalationState } from '../types/compound';

export interface GuardVisual {
  readonly guardId: string;
  readonly root: THREE.Group;
  triggerRecoil(): void;
  update(
    guard: GuardRuntime,
    colliders: readonly AABBCollider[],
    focusBlend: number,
    cutawayOpacity: number,
    dt: number,
    playerX?: number,
    playerZ?: number,
    highlightKeyholder?: boolean,
    allowInstinct?: boolean,
    smokeClouds?: readonly SmokeOccluder[],
  ): void;
  dispose(): void;
}

const CONE_SEGMENTS = 44;

const COLOR_PATROL = new THREE.Color(0x5ec2d4);
const COLOR_SUSPICIOUS = new THREE.Color(0xffaa33);
const COLOR_ALERT = new THREE.Color(0xff2e38);

const CONE_VERT_SHADER = /* glsl */ `
  attribute float aDistFrac;
  varying float vFrac;
  varying vec2 vWorldXZ;
  void main() {
    vFrac = aDistFrac;
    vWorldXZ = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CONE_FRAG_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFocus;
  uniform float uAlertBoost;
  uniform float uCutaway;
  uniform vec2 uOrigin;
  uniform vec2 uForward;
  uniform float uRange;
  uniform float uHalfFov;
  varying float vFrac;
  varying vec2 vWorldXZ;
  void main() {
    vec2 rel = vWorldXZ - uOrigin;
    float dist = length(rel);
    float rFrac = clamp(max(vFrac, dist / max(0.001, uRange)), 0.0, 1.0);
    vec2 dir = dist > 0.001 ? rel / dist : uForward;
    float cosAng = clamp(dot(dir, uForward), -1.0, 1.0);
    float angFrac = clamp(acos(cosAng) / max(0.001, uHalfFov), 0.0, 1.0);

    // Smooth radial brightness: luminous core near guard fading cleanly to rim
    float coreGlow = exp(-rFrac * 2.5) * 0.45 + pow(1.0 - rFrac, 1.55) * 0.72;
    float outerFade = smoothstep(1.0, 0.70, rFrac);
    float normalSide = 1.0 - smoothstep(0.58, 1.0, angFrac);
    float focusSide = 1.0 - smoothstep(0.84, 1.0, angFrac);
    float sideSoft = mix(normalSide, focusSide, uFocus);

    float normalPeak = mix(0.15, 0.42, uAlertBoost);
    float normalAlpha = normalPeak * coreGlow * outerFade * sideSoft;

    // Hold-Space Tactical Focus: readable translucent cones across full range
    float focusAlpha = mix(0.54, 0.36, rFrac * 0.55) * outerFade * sideSoft;

    vec3 col = uColor * (1.0 + 0.36 * exp(-rFrac * 3.0) * sideSoft);
    float alpha = mix(normalAlpha, focusAlpha, uFocus) * uCutaway;
    gl_FragColor = vec4(col, alpha);
  }
`;

interface StatusMarkerTextures {
  question: THREE.CanvasTexture | null;
  exclaim: THREE.CanvasTexture | null;
  cameraRole: THREE.CanvasTexture | null;
  keyRole: THREE.CanvasTexture | null;
  radioRole: THREE.CanvasTexture | null;
  dmsRole: THREE.CanvasTexture | null;
  commanderRole: THREE.CanvasTexture | null;
}

let cachedMarkers: StatusMarkerTextures | null = null;

function getStatusMarkerTextures(): StatusMarkerTextures {
  if (cachedMarkers) return cachedMarkers;
  if (typeof document === 'undefined') {
    cachedMarkers = {
      question: null,
      exclaim: null,
      cameraRole: null,
      keyRole: null,
      radioRole: null,
      dmsRole: null,
      commanderRole: null,
    };
    return cachedMarkers;
  }

  const makeBadge = (glyph: string, bg: string, border: string, fg: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 34, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = border;
      ctx.stroke();

      ctx.fillStyle = fg;
      ctx.font = 'bold 52px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, 48, 51);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const makeCameraBadge = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(26, 12, 18, 0.94)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ff575f';
      ctx.stroke();

      // CCTV camera silhouette
      ctx.fillStyle = '#ff9aa0';
      ctx.fillRect(26, 37, 30, 20);
      ctx.beginPath();
      ctx.moveTo(56, 42);
      ctx.lineTo(71, 34);
      ctx.lineTo(71, 60);
      ctx.lineTo(56, 52);
      ctx.closePath();
      ctx.fill();
      // Status dot
      ctx.fillStyle = '#ff2e38';
      ctx.beginPath();
      ctx.arc(33, 44, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const makeKeyBadge = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 36, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30, 22, 8, 0.95)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffbe44';
      ctx.stroke();

      // Crisp key silhouette
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(36, 48, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(46, 48);
      ctx.lineTo(70, 48);
      ctx.moveTo(60, 48);
      ctx.lineTo(60, 58);
      ctx.moveTo(68, 48);
      ctx.lineTo(68, 56);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const makeRadioBadge = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 28, 22, 0.94)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#47d996';
      ctx.stroke();

      // Radio handset + antenna + broadcast arcs
      ctx.fillStyle = '#9ef5cb';
      ctx.fillRect(36, 40, 20, 28);
      ctx.fillRect(42, 24, 5, 18);
      ctx.strokeStyle = '#47d996';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(54, 34, 9, -Math.PI * 0.4, Math.PI * 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(54, 34, 15, -Math.PI * 0.42, Math.PI * 0.38);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const makeDmsBadge = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 35, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(34, 18, 8, 0.94)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ff922e';
      ctx.stroke();

      ctx.fillStyle = '#ffd08a';
      ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DMS', 48, 49);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const makeCommanderBadge = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 36, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(42, 12, 16, 0.95)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffbe44';
      ctx.stroke();

      // Gold command chevrons
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(30, 50);
      ctx.lineTo(48, 34);
      ctx.lineTo(66, 50);
      ctx.moveTo(30, 64);
      ctx.lineTo(48, 48);
      ctx.lineTo(66, 64);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  cachedMarkers = {
    question: makeBadge('?', 'rgba(18, 22, 28, 0.9)', '#ffaa33', '#ffd27a'),
    exclaim: makeBadge('!', 'rgba(42, 10, 14, 0.94)', '#ff3540', '#ff6b72'),
    cameraRole: makeCameraBadge(),
    keyRole: makeKeyBadge(),
    radioRole: makeRadioBadge(),
    dmsRole: makeDmsBadge(),
    commanderRole: makeCommanderBadge(),
  };
  return cachedMarkers;
}

function addInkOutline(
  mesh: THREE.Mesh,
  trackedMaterials: { mat: THREE.Material; baseOpacity: number }[],
): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 25);
  const mat = new THREE.LineBasicMaterial({
    color: 0x05070a,
    transparent: true,
    opacity: 0.9,
  });
  const lines = new THREE.LineSegments(edges, mat);
  mesh.add(lines);
  trackedMaterials.push({ mat, baseOpacity: 0.9 });
}

function getStateColorTarget(state: EscalationState, awareness: number, out: THREE.Color): void {
  if (state === 'Alert') {
    out.copy(COLOR_ALERT);
    return;
  }
  if (state === 'Suspicious' || state === 'Investigating') {
    const t = Math.max(0, Math.min(1, (awareness - 40) / 60));
    out.copy(COLOR_SUSPICIOUS).lerp(COLOR_ALERT, t * 0.65);
    return;
  }
  const warmT = Math.max(0, Math.min(1, awareness / 40));
  out.copy(COLOR_PATROL).lerp(COLOR_SUSPICIOUS, warmT * 0.75);
}

function getAlertBoost(state: EscalationState, awareness: number): number {
  if (state === 'Alert') return 1.0;
  if (state === 'Suspicious' || state === 'Investigating') {
    return 0.55 + Math.max(0, Math.min(1, (awareness - 40) / 60)) * 0.35;
  }
  return Math.max(0, Math.min(1, awareness / 40)) * 0.3;
}

export function createGuardVisual(guardId: string): GuardVisual {
  const root = new THREE.Group();
  root.name = `guard-visual-${guardId}`;

  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const trackedMaterials: { mat: THREE.Material; baseOpacity: number }[] = [];
  const shadowMeshes: THREE.Mesh[] = [];

  const registerMat = <T extends THREE.Material>(mat: T, baseOpacity = 1): T => {
    mat.transparent = true;
    trackedMaterials.push({ mat, baseOpacity });
    return mat;
  };

  // --- GUARD BODY SILHOUETTE (distinct tactical armor + visor + rifle) ---
  const ringGeo = new THREE.RingGeometry(0.36, 0.44, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = registerMat(
    new THREE.MeshBasicMaterial({
      color: 0x5ec2d4,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    0.42,
  );
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.032;
  bodyRoot.add(ring);

  const legsMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: 0.78, metalness: 0.14 }),
  );
  const vestMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c343d,
      emissive: 0x162430,
      emissiveIntensity: 0.42,
      roughness: 0.68,
      metalness: 0.24,
    }),
  );
  const trimMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a3430,
      emissive: 0x2a1012,
      emissiveIntensity: 0.35,
      roughness: 0.62,
      metalness: 0.2,
    }),
  );
  const helmetMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x202730,
      emissive: 0x162430,
      emissiveIntensity: 0.38,
      roughness: 0.52,
      metalness: 0.35,
    }),
  );
  const visorMat = registerMat(
    new THREE.MeshBasicMaterial({ color: 0x7cc8d8 }),
  );
  const rifleMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: 0.42, metalness: 0.65 }),
  );

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.7, 0.34), legsMat);
  legs.position.y = 0.35;
  legs.castShadow = true;
  legs.receiveShadow = true;
  addInkOutline(legs, trackedMaterials);
  shadowMeshes.push(legs);
  bodyRoot.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.68, 0.4), vestMat);
  torso.position.y = 1.0;
  torso.castShadow = true;
  torso.receiveShadow = true;
  addInkOutline(torso, trackedMaterials);
  shadowMeshes.push(torso);
  bodyRoot.add(torso);

  // Subtle security shoulder badge stripe
  const shoulderBar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.42), trimMat);
  shoulderBar.position.y = 1.24;
  bodyRoot.add(shoulderBar);

  // Tactical helmet + glowing state visor facing +Z
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.38), helmetMat);
  helmet.position.y = 1.54;
  helmet.castShadow = true;
  addInkOutline(helmet, trackedMaterials);
  shadowMeshes.push(helmet);
  bodyRoot.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.08), visorMat);
  visor.position.set(0, 1.54, 0.18);
  bodyRoot.add(visor);

  // Patrol carbine held forward along +Z
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.72), rifleMat);
  rifle.position.set(0.24, 1.04, 0.46);
  rifle.castShadow = true;
  addInkOutline(rifle, trackedMaterials);
  shadowMeshes.push(rifle);
  bodyRoot.add(rifle);

  // --- RADIO OFFICER BACKPACK, WHIP ANTENNA & PULSE RING ---
  const radioPackGroup = new THREE.Group();
  radioPackGroup.visible = false;
  const radioPackMat = registerMat(
    new THREE.MeshStandardMaterial({ color: 0x1d2b26, roughness: 0.62, metalness: 0.38 }),
  );
  const radioPack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.18), radioPackMat);
  radioPack.position.set(0, 1.06, -0.26);
  addInkOutline(radioPack, trackedMaterials);
  const antenna = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.85, 0.04), rifleMat);
  antenna.position.set(-0.1, 1.62, -0.26);
  const radioLedMat = registerMat(new THREE.MeshBasicMaterial({ color: 0x47d996 }));
  const radioLed = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), radioLedMat);
  radioLed.position.set(-0.1, 2.06, -0.26);
  radioPackGroup.add(radioPack, antenna, radioLed);
  bodyRoot.add(radioPackGroup);

  // --- DMS OFFICER AMBER SHOULDER BEACON ---
  const dmsBeaconMat = registerMat(new THREE.MeshBasicMaterial({ color: 0xff922e }));
  const dmsBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), dmsBeaconMat);
  dmsBeacon.position.set(-0.28, 1.38, 0.04);
  dmsBeacon.visible = false;
  bodyRoot.add(dmsBeacon);

  // --- SITE COMMANDER GOLD/CRIMSON SHOULDER STRIPE ---
  const cmdTrimMat = registerMat(new THREE.MeshBasicMaterial({ color: 0xffbe44 }));
  const cmdTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.44), cmdTrimMat);
  cmdTrim.position.set(0, 1.33, 0);
  cmdTrim.visible = false;
  bodyRoot.add(cmdTrim);

  // --- DIRECTOR VOSS EXECUTIVE SUIT ACCENTS (white shirt collar, crimson tie, silver hair) ---
  const vossCollarMat = registerMat(new THREE.MeshBasicMaterial({ color: 0xecf0f4 }));
  const vossCollar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.1), vossCollarMat);
  vossCollar.position.set(0, 1.28, 0.18);
  vossCollar.visible = false;
  const vossTieMat = registerMat(new THREE.MeshBasicMaterial({ color: 0xa8262b }));
  const vossTie = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.06), vossTieMat);
  vossTie.position.set(0, 1.06, 0.21);
  vossTie.visible = false;
  const vossHairMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.75 }));
  const vossHair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.4), vossHairMat);
  vossHair.position.set(0, 1.72, -0.02);
  vossHair.visible = false;
  bodyRoot.add(vossCollar, vossTie, vossHair);

  const radioPulseGeo = new THREE.RingGeometry(0.38, 0.5, 28);
  radioPulseGeo.rotateX(-Math.PI / 2);
  const radioPulseMat = new THREE.MeshBasicMaterial({
    color: 0x47d996,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const radioPulseRing = new THREE.Mesh(radioPulseGeo, radioPulseMat);
  radioPulseRing.visible = false;
  radioPulseRing.renderOrder = 22;
  root.add(radioPulseRing);

  // --- FLOATING STATUS MARKER (? / !) ---
  const markers = getStatusMarkerTextures();
  const markerMat = new THREE.SpriteMaterial({
    map: markers.question ?? undefined,
    transparent: true,
    opacity: 0,
    depthTest: false,
  });
  const markerSprite = new THREE.Sprite(markerMat);
  markerSprite.position.set(0, 2.38, 0);
  markerSprite.scale.set(0.72, 0.72, 1);
  markerSprite.renderOrder = 20;
  markerSprite.visible = false;
  bodyRoot.add(markerSprite);

  // --- DIEGETIC ROLE BADGE (Camera Operator icon / Keyholder key icon) ---
  const roleMat = new THREE.SpriteMaterial({
    map: undefined,
    transparent: true,
    opacity: 0,
    depthTest: false,
  });
  const roleSprite = new THREE.Sprite(roleMat);
  roleSprite.position.set(0, 2.55, 0);
  roleSprite.scale.set(0.76, 0.76, 1);
  roleSprite.renderOrder = 24;
  roleSprite.visible = false;
  root.add(roleSprite);

  // --- DYNAMIC CLIPPED VISION CONE (world-space floor polygon) ---
  const vertexCount = CONE_SEGMENTS + 2; // 0 = origin, 1..N+1 = arc samples
  const conePositions = new Float32Array(vertexCount * 3);
  const coneDistFracs = new Float32Array(vertexCount);
  const coneIndices: number[] = [];
  for (let i = 0; i < CONE_SEGMENTS; i++) {
    coneIndices.push(0, i + 1, i + 2);
  }

  const coneGeo = new THREE.BufferGeometry();
  const conePosAttr = new THREE.BufferAttribute(conePositions, 3);
  conePosAttr.setUsage(THREE.DynamicDrawUsage);
  const coneFracAttr = new THREE.BufferAttribute(coneDistFracs, 1);
  coneFracAttr.setUsage(THREE.DynamicDrawUsage);
  coneGeo.setAttribute('position', conePosAttr);
  coneGeo.setAttribute('aDistFrac', coneFracAttr);
  coneGeo.setIndex(coneIndices);

  const coneColor = COLOR_PATROL.clone();
  const coneOrigin = new THREE.Vector2();
  const coneForward = new THREE.Vector2(0, 1);
  const coneMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: coneColor },
      uFocus: { value: 0 },
      uAlertBoost: { value: 0 },
      uCutaway: { value: 1 },
      uOrigin: { value: coneOrigin },
      uForward: { value: coneForward },
      uRange: { value: 10 },
      uHalfFov: { value: 0.6 },
    },
    vertexShader: CONE_VERT_SHADER,
    fragmentShader: CONE_FRAG_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.frustumCulled = false;
  coneMesh.renderOrder = 4;
  root.add(coneMesh);

  // Crisp perimeter arc + side-ray boundary line (highlighted in Focus & Alert)
  const edgePositions = new Float32Array((CONE_SEGMENTS + 3) * 3);
  const edgeGeo = new THREE.BufferGeometry();
  const edgePosAttr = new THREE.BufferAttribute(edgePositions, 3);
  edgePosAttr.setUsage(THREE.DynamicDrawUsage);
  edgeGeo.setAttribute('position', edgePosAttr);

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x5ec2d4,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const edgeLine = new THREE.Line(edgeGeo, edgeMat);
  edgeLine.frustumCulled = false;
  edgeLine.renderOrder = 5;
  root.add(edgeLine);

  // --- TELEGRAPH AIM LINE (crimson laser while charging shot in Alert) ---
  const aimPositions = new Float32Array(6);
  const aimGeo = new THREE.BufferGeometry();
  const aimPosAttr = new THREE.BufferAttribute(aimPositions, 3);
  aimPosAttr.setUsage(THREE.DynamicDrawUsage);
  aimGeo.setAttribute('position', aimPosAttr);

  const aimMat = new THREE.LineBasicMaterial({
    color: 0xff3540,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const aimLine = new THREE.Line(aimGeo, aimMat);
  aimLine.frustumCulled = false;
  aimLine.visible = false;
  aimLine.renderOrder = 15;
  root.add(aimLine);

  // --- FOCUS "INSTINCT" SONAR SILHOUETTE (visible through closed roofs / across floors while holding Space) ---
  const instinctGroup = new THREE.Group();
  instinctGroup.visible = false;
  root.add(instinctGroup);

  const instinctBodyGeo = new THREE.BoxGeometry(0.56, 1.48, 0.36);
  const instinctFillMat = new THREE.MeshBasicMaterial({
    color: 0x6ce0f0,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const instinctBody = new THREE.Mesh(instinctBodyGeo, instinctFillMat);
  instinctBody.position.y = 0.86;
  instinctBody.renderOrder = 12;
  instinctGroup.add(instinctBody);

  const instinctEdgeGeo = new THREE.EdgesGeometry(instinctBodyGeo, 20);
  const instinctEdgeMat = new THREE.LineBasicMaterial({
    color: 0x8ceeff,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const instinctEdges = new THREE.LineSegments(instinctEdgeGeo, instinctEdgeMat);
  instinctEdges.position.y = 0.86;
  instinctEdges.renderOrder = 13;
  instinctGroup.add(instinctEdges);

  const instinctRingGeo = new THREE.RingGeometry(0.42, 0.54, 28);
  instinctRingGeo.rotateX(-Math.PI / 2);
  const instinctRingMat = new THREE.MeshBasicMaterial({
    color: 0x8ceeff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const instinctRing = new THREE.Mesh(instinctRingGeo, instinctRingMat);
  instinctRing.position.y = 0.08;
  instinctRing.renderOrder = 13;
  instinctGroup.add(instinctRing);

  const chevShape = new THREE.Shape();
  chevShape.moveTo(0, 1.02);
  chevShape.lineTo(-0.24, 0.62);
  chevShape.lineTo(0.24, 0.62);
  chevShape.closePath();
  const instinctChevGeo = new THREE.ShapeGeometry(chevShape);
  instinctChevGeo.rotateX(Math.PI / 2);
  const instinctChev = new THREE.Mesh(instinctChevGeo, instinctRingMat);
  instinctChev.position.y = 0.085;
  instinctChev.renderOrder = 13;
  instinctGroup.add(instinctChev);

  const targetColor = new THREE.Color();
  let pulsePhase = 0;
  let lastGuardX = 0;
  let lastGuardZ = 0;
  let hasLastPos = false;
  let stridePhase = Math.random() * Math.PI * 2;
  let recoil = 0;
  let coneDirty = true;
  let lastConeX = NaN;
  let lastConeZ = NaN;
  let lastConeYaw = NaN;
  let lastConeRange = NaN;
  let lastConeFov = NaN;
  let lastConeSmokeCount = -1;
  let lastConeColliderLen = -1;

  return {
    guardId,
    root,

    triggerRecoil() {
      recoil = 1;
    },

    update(
      guard,
      colliders,
      focusBlend,
      cutawayOpacity,
      dt,
      playerX = 0,
      playerZ = 0,
      highlightKeyholder = false,
      allowInstinct = true,
      smokeClouds = undefined,
    ) {
      if (!guard.alive) {
        root.visible = false;
        return;
      }

      const clampedCut = Math.max(0, Math.min(1, cutawayOpacity));
      const distToPlayer = Math.hypot(guard.x - playerX, guard.z - playerZ);
      const distFade = Math.max(0, Math.min(1, 1 - (distToPlayer - 14) / 14));
      const instinctStrength = allowInstinct
        ? focusBlend * (1 - clampedCut) * distFade
        : 0;

      const isSpecialIntro = highlightKeyholder && guard.isKeyholder;
      const showReal = clampedCut > 0.03;
      const showInstinct = instinctStrength > 0.025;
      root.visible = showReal || showInstinct || isSpecialIntro;
      if (!root.visible) return;

      pulsePhase += Math.max(0, dt) * 6;

      // Radio Officer equipment & expanding emerald radio-wave pulse
      const isRadio = guard.role === 'radio';
      const isDms = guard.dmsOfficer;
      const isCommander = guard.commander;
      const isVoss = guard.vossTarget;
      radioPackGroup.visible = isRadio && showReal && !isVoss;
      dmsBeacon.visible = isDms && showReal && !isVoss;
      cmdTrim.visible = isCommander && showReal && !isVoss;
      vossCollar.visible = isVoss && showReal;
      vossTie.visible = isVoss && showReal;
      vossHair.visible = isVoss && showReal;
      visor.visible = !isVoss;
      ring.visible = !isVoss;
      if (isDms && showReal) {
        dmsBeaconMat.color.setHex(Math.sin(pulsePhase * 1.6) > 0 ? 0xffa838 : 0xcc4e12);
      }
      if (isRadio && guard.radioTransmitPulse > 0 && showReal) {
        const t = 1 - Math.max(0, Math.min(1, guard.radioTransmitPulse / 1.4));
        radioPulseRing.visible = true;
        radioPulseRing.position.set(guard.x, guard.y + 2.05, guard.z);
        radioPulseRing.scale.setScalar(0.6 + t * 2.8);
        radioPulseMat.opacity = (1 - t) * 0.82 * clampedCut;
      } else {
        radioPulseRing.visible = false;
      }

      // Role & status badges now render crisply in screen-space via worldMarkersOverlay
      roleSprite.visible = false;

      // Smooth color transition by Escalation State & awareness
      getStateColorTarget(guard.state, guard.awareness, targetColor);
      const colorAlpha = 1 - Math.exp(-10 * Math.max(0.001, dt));
      coneColor.lerp(targetColor, colorAlpha);

      // Update Focus Instinct ghost when guard is hidden behind roof / on another floor
      instinctGroup.visible = showInstinct;
      if (showInstinct) {
        instinctGroup.position.set(guard.x, guard.y, guard.z);
        instinctGroup.rotation.y = guard.yaw;
        const pulse = 0.86 + 0.14 * Math.sin(pulsePhase * 1.1);
        instinctFillMat.color.copy(coneColor);
        instinctEdgeMat.color.copy(coneColor);
        instinctRingMat.color.copy(coneColor);
        instinctFillMat.opacity = 0.18 * instinctStrength * pulse;
        instinctEdgeMat.opacity = 0.72 * instinctStrength * pulse;
        instinctRingMat.opacity = 0.78 * instinctStrength * pulse;
      }

      bodyRoot.visible = showReal;
      coneMesh.visible = showReal && !isVoss;
      edgeLine.visible = showReal && !isVoss;
      if (!showReal) {
        aimLine.visible = false;
        return;
      }

      // Position body with subtle patrolling walk bob, breathing, and rifle recoil
      const safeDt = Math.max(0.001, dt);
      let moveSpeed = 0;
      if (hasLastPos) {
        moveSpeed = Math.hypot(guard.x - lastGuardX, guard.z - lastGuardZ) / safeDt;
      }
      lastGuardX = guard.x;
      lastGuardZ = guard.z;
      hasLastPos = true;

      const isMoving = moveSpeed > 0.25;
      if (isMoving) {
        stridePhase += safeDt * Math.min(13, 5.5 + moveSpeed * 1.4);
      } else {
        stridePhase += safeDt * 1.8;
      }
      if (recoil > 0) {
        recoil = Math.max(0, recoil - safeDt * 6.5);
      }

      const isKneeling = guard.beingInterrogated || guard.interrogated;
      const walkBobY = isMoving && !isKneeling ? Math.abs(Math.sin(stridePhase)) * 0.032 : 0;
      const walkRollZ = isMoving && !isKneeling ? Math.sin(stridePhase) * 0.032 : 0;
      const breatheScale = isKneeling ? 0.72 : isMoving ? 1 : 1 + Math.sin(stridePhase) * 0.012;

      bodyRoot.position.set(guard.x, guard.y + walkBobY - (isKneeling ? 0.14 : 0), guard.z);
      bodyRoot.rotation.y = guard.yaw;
      bodyRoot.rotation.z = walkRollZ;
      bodyRoot.scale.set(1, breatheScale, 1);

      rifle.visible = !guard.unarmed && !isKneeling;
      rifle.position.set(0.24, 1.04 + recoil * 0.04, 0.46 - recoil * 0.14);
      rifle.rotation.x = -recoil * 0.22;

      ringMat.color.copy(coneColor);
      visorMat.color.copy(coneColor);
      edgeMat.color.copy(coneColor);

      const alertBoost = getAlertBoost(guard.state, guard.awareness);

      // Apply cutaway opacity to guard body meshes
      for (const entry of trackedMaterials) {
        entry.mat.opacity = entry.baseOpacity * clampedCut;
        entry.mat.depthWrite = clampedCut > 0.65 && entry.baseOpacity >= 0.99;
      }
      for (const m of shadowMeshes) {
        m.castShadow = clampedCut > 0.45;
      }

      if (isVoss) {
        vestMat.color.setHex(0x14181e);
        vestMat.emissiveIntensity = 0.14;
        helmetMat.color.setHex(0xd6bca6);
        helmetMat.emissiveIntensity = 0.08;
        coneMesh.visible = false;
        edgeLine.visible = false;
        aimLine.visible = false;
        return;
      }

      // Status marker (? / !) now renders crisply in screen-space via worldMarkersOverlay
      markerSprite.visible = false;

      // Rebuild clipped vision cone fan in world space only when guard or scene occluders change
      const smokeCount = smokeClouds ? smokeClouds.length : 0;
      const moved =
        Math.abs(guard.x - lastConeX) > 0.004 ||
        Math.abs(guard.z - lastConeZ) > 0.004 ||
        Math.abs(guard.yaw - lastConeYaw) > 0.002;
      if (
        coneDirty ||
        moved ||
        guard.sightRange !== lastConeRange ||
        guard.fovRad !== lastConeFov ||
        smokeCount > 0 ||
        smokeCount !== lastConeSmokeCount ||
        colliders.length !== lastConeColliderLen
      ) {
        coneDirty = false;
        lastConeX = guard.x;
        lastConeZ = guard.z;
        lastConeYaw = guard.yaw;
        lastConeRange = guard.sightRange;
        lastConeFov = guard.fovRad;
        lastConeSmokeCount = smokeCount;
        lastConeColliderLen = colliders.length;

        const samples = computeVisionConeSamples(
          guard.x,
          guard.z,
          guard.yaw,
          guard.fovRad,
          guard.sightRange,
          CONE_SEGMENTS,
          colliders,
          guard.floor,
          'full',
          smokeClouds,
        );
        const coneY = guard.y + 0.045;

        // Origin vertex
        conePositions[0] = guard.x;
        conePositions[1] = coneY;
        conePositions[2] = guard.z;
        coneDistFracs[0] = 0;

        // Edge line starts at origin
        edgePositions[0] = guard.x;
        edgePositions[1] = coneY + 0.008;
        edgePositions[2] = guard.z;

        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          const vi = (i + 1) * 3;
          conePositions[vi] = s.x;
          conePositions[vi + 1] = coneY;
          conePositions[vi + 2] = s.z;
          coneDistFracs[i + 1] = s.frac;

          edgePositions[vi] = s.x;
          edgePositions[vi + 1] = coneY + 0.008;
          edgePositions[vi + 2] = s.z;
        }

        // Close edge loop back to origin
        const closeIdx = (samples.length + 1) * 3;
        edgePositions[closeIdx] = guard.x;
        edgePositions[closeIdx + 1] = coneY + 0.008;
        edgePositions[closeIdx + 2] = guard.z;

        conePosAttr.needsUpdate = true;
        coneFracAttr.needsUpdate = true;
        edgePosAttr.needsUpdate = true;
      }

      coneOrigin.set(guard.x, guard.z);
      coneForward.set(Math.sin(guard.yaw), Math.cos(guard.yaw));
      coneMat.uniforms.uRange.value = guard.sightRange;
      coneMat.uniforms.uHalfFov.value = guard.fovRad * 0.5;
      coneMat.uniforms.uFocus.value = focusBlend;
      coneMat.uniforms.uAlertBoost.value = alertBoost;
      coneMat.uniforms.uCutaway.value = clampedCut;

      const normalEdgeOpacity = alertBoost * 0.34;
      const focusEdgeOpacity = 0.72;
      edgeMat.opacity =
        (normalEdgeOpacity + (focusEdgeOpacity - normalEdgeOpacity) * focusBlend) *
        clampedCut;

      // Aim telegraph line in Alert
      if (guard.state === 'Alert' && guard.aimProgress > 0.04 && guard.aimTarget) {
        aimLine.visible = true;
        const muzzleX = guard.x + Math.sin(guard.yaw) * 0.55;
        const muzzleZ = guard.z + Math.cos(guard.yaw) * 0.55;
        aimPositions[0] = muzzleX;
        aimPositions[1] = guard.y + 1.1;
        aimPositions[2] = muzzleZ;
        aimPositions[3] = guard.aimTarget.x;
        aimPositions[4] = guard.y + 0.95;
        aimPositions[5] = guard.aimTarget.z;
        aimPosAttr.needsUpdate = true;
        aimMat.opacity = (0.25 + guard.aimProgress * 0.72) * clampedCut;
      } else {
        aimLine.visible = false;
      }
    },

    dispose() {
      coneGeo.dispose();
      coneMat.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      aimGeo.dispose();
      aimMat.dispose();
      markerMat.dispose();
      roleMat.dispose();
      instinctBodyGeo.dispose();
      instinctFillMat.dispose();
      instinctEdgeGeo.dispose();
      instinctEdgeMat.dispose();
      instinctRingGeo.dispose();
      instinctRingMat.dispose();
      instinctChevGeo.dispose();
      radioPulseGeo.dispose();
      radioPulseMat.dispose();
    },
  };
}
