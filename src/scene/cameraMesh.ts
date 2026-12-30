import * as THREE from 'three';
import type { CameraRuntime } from '../game/cameras';
import { CAMERA_LOCAL_SIREN_RADIUS } from '../game/cameras';
import { computeVisionConeSamples, type SmokeOccluder } from '../game/visibility';
import type { AABBCollider, CompoundData } from '../types/compound';

export interface CameraVisual {
  readonly cameraId: string;
  readonly root: THREE.Group;
  update(
    cam: CameraRuntime,
    colliders: readonly AABBCollider[],
    focusBlend: number,
    cutawayOpacity: number,
    dt: number,
    smokeClouds?: readonly SmokeOccluder[],
  ): void;
  dispose(): void;
}

export interface GlobalAlarmBeaconsVisual {
  readonly root: THREE.Group;
  update(active: boolean, dt: number): void;
  dispose(): void;
}

const CONE_SEGMENTS = 36;
const COLOR_ACTIVE = new THREE.Color(0x5ec2d4);
const COLOR_SUSPICIOUS = new THREE.Color(0xffaa33);
const COLOR_ALARM = new THREE.Color(0xff2e38);
const COLOR_LOOPED = new THREE.Color(0x4ef2ff);

const CAM_CONE_VERT = /* glsl */ `
  attribute float aDistFrac;
  varying float vFrac;
  varying vec2 vWorldXZ;
  void main() {
    vFrac = aDistFrac;
    vWorldXZ = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CAM_CONE_FRAG = /* glsl */ `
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

    float coreGlow = exp(-rFrac * 2.4) * 0.45 + pow(1.0 - rFrac, 1.45) * 0.72;
    float outerFade = smoothstep(1.0, 0.70, rFrac);
    float normalSide = 1.0 - smoothstep(0.56, 1.0, angFrac);
    float focusSide = 1.0 - smoothstep(0.84, 1.0, angFrac);
    float sideSoft = mix(normalSide, focusSide, uFocus);

    float normalPeak = mix(0.16, 0.44, uAlertBoost);
    float normalAlpha = normalPeak * coreGlow * outerFade * sideSoft;
    float focusAlpha = mix(0.52, 0.34, rFrac * 0.55) * outerFade * sideSoft;
    vec3 col = uColor * (1.0 + 0.36 * exp(-rFrac * 2.9) * sideSoft);
    float alpha = mix(normalAlpha, focusAlpha, uFocus) * uCutaway;
    gl_FragColor = vec4(col, alpha);
  }
`;

let cachedAlarmIcon: THREE.CanvasTexture | null = null;
function getAlarmIconTexture(): THREE.CanvasTexture | null {
  if (cachedAlarmIcon) return cachedAlarmIcon;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 96, 96);
    ctx.beginPath();
    ctx.arc(48, 48, 35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(48, 8, 12, 0.95)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ff3540';
    ctx.stroke();

    // Inner ringing arcs + exclamation
    ctx.fillStyle = '#ff7b82';
    ctx.font = 'bold 48px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 48, 50);
  }
  cachedAlarmIcon = new THREE.CanvasTexture(canvas);
  cachedAlarmIcon.colorSpace = THREE.SRGBColorSpace;
  return cachedAlarmIcon;
}

let cachedLoopIcon: THREE.CanvasTexture | null = null;
function getLoopIconTexture(): THREE.CanvasTexture | null {
  if (cachedLoopIcon) return cachedLoopIcon;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 96, 96);
    ctx.beginPath();
    ctx.arc(48, 48, 35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 28, 36, 0.94)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#4ef2ff';
    ctx.stroke();

    // Pause / Loop bars glyph
    ctx.fillStyle = '#9cf8ff';
    ctx.fillRect(34, 31, 10, 34);
    ctx.fillRect(52, 31, 10, 34);
  }
  cachedLoopIcon = new THREE.CanvasTexture(canvas);
  cachedLoopIcon.colorSpace = THREE.SRGBColorSpace;
  return cachedLoopIcon;
}

export function createCameraVisual(camDef: CameraRuntime): CameraVisual {
  const root = new THREE.Group();
  root.name = `camera-visual-${camDef.id}`;

  // Mounted camera bracket & pivoting body
  const mountGroup = new THREE.Group();
  mountGroup.position.set(camDef.x, camDef.y, camDef.z);
  root.add(mountGroup);

  const bracketMat = new THREE.MeshStandardMaterial({
    color: 0x1b242d,
    roughness: 0.5,
    metalness: 0.65,
  });
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), bracketMat);
  mountGroup.add(bracket);

  const headPivot = new THREE.Group();
  mountGroup.add(headPivot);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x2c3844,
    roughness: 0.45,
    metalness: 0.5,
  });
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.46), housingMat);
  housing.position.set(0, -0.04, 0.22);
  housing.castShadow = true;
  headPivot.add(housing);

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x5ec2d4 });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.08), ledMat);
  led.position.set(0, -0.04, 0.46);
  headPivot.add(led);

  if (camDef.hardened) {
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xb82430,
      roughness: 0.4,
      metalness: 0.55,
      emissive: 0x4a0b10,
      emissiveIntensity: 0.85,
    });
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.25, 0.14), collarMat);
    collar.position.set(0, -0.04, 0.36);
    headPivot.add(collar);
    const led2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.05, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xff3540 }),
    );
    led2.position.set(0.09, 0.05, 0.45);
    headPivot.add(led2);
  }

  // Sparking broken-camera visual (6 glowing jittering shards + rising smoke puffs)
  const sparkGroup = new THREE.Group();
  sparkGroup.visible = false;
  mountGroup.add(sparkGroup);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.9,
  });
  const sparks: THREE.Mesh[] = [];
  const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(sparkGeo, sparkMat);
    sparkGroup.add(s);
    sparks.push(s);
  }

  const smokePuffGeo = new THREE.BoxGeometry(0.16, 0.14, 0.16);
  const smokePuffs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const smat = new THREE.MeshBasicMaterial({
      color: 0x3b444d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const smesh = new THREE.Mesh(smokePuffGeo, smat);
    sparkGroup.add(smesh);
    smokePuffs.push({ mesh: smesh, mat: smat, phase: i / 5 });
  }

  // Flashing alarm / loop icon sprite above camera
  const alarmTex = getAlarmIconTexture();
  const loopTex = getLoopIconTexture();
  const iconMat = new THREE.SpriteMaterial({
    map: alarmTex,
    transparent: true,
    opacity: 0,
    depthTest: false,
  });
  const iconSprite = new THREE.Sprite(iconMat);
  iconSprite.position.set(0, 0.72, 0);
  iconSprite.scale.set(0.75, 0.75, 1);
  iconSprite.renderOrder = 22;
  iconSprite.visible = false;
  mountGroup.add(iconSprite);

  // Pulsing red floor alarm ring when locally/globally alarmed
  const pulseRingGeo = new THREE.RingGeometry(0.93, 1.0, 48);
  pulseRingGeo.rotateX(-Math.PI / 2);
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: 0xff3540,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
  pulseRing.position.set(camDef.x, 0.065, camDef.z);
  pulseRing.visible = false;
  pulseRing.renderOrder = 9;
  root.add(pulseRing);

  // Clipped floor vision cone
  const vertexCount = CONE_SEGMENTS + 2;
  const conePositions = new Float32Array(vertexCount * 3);
  const coneFracs = new Float32Array(vertexCount);
  const coneIndices: number[] = [];
  for (let i = 0; i < CONE_SEGMENTS; i++) {
    coneIndices.push(0, i + 1, i + 2);
  }
  const coneGeo = new THREE.BufferGeometry();
  const conePosAttr = new THREE.BufferAttribute(conePositions, 3);
  conePosAttr.setUsage(THREE.DynamicDrawUsage);
  const coneFracAttr = new THREE.BufferAttribute(coneFracs, 1);
  coneFracAttr.setUsage(THREE.DynamicDrawUsage);
  coneGeo.setAttribute('position', conePosAttr);
  coneGeo.setAttribute('aDistFrac', coneFracAttr);
  coneGeo.setIndex(coneIndices);

  const coneColor = COLOR_ACTIVE.clone();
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
    vertexShader: CAM_CONE_VERT,
    fragmentShader: CAM_CONE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.frustumCulled = false;
  coneMesh.renderOrder = 4;
  root.add(coneMesh);

  const edgePositions = new Float32Array((CONE_SEGMENTS + 3) * 3);
  const edgeGeo = new THREE.BufferGeometry();
  const edgePosAttr = new THREE.BufferAttribute(edgePositions, 3);
  edgePosAttr.setUsage(THREE.DynamicDrawUsage);
  edgeGeo.setAttribute('position', edgePosAttr);
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x5ec2d4,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const edgeLine = new THREE.Line(edgeGeo, edgeMat);
  edgeLine.frustumCulled = false;
  edgeLine.renderOrder = 5;
  root.add(edgeLine);

  const targetColor = new THREE.Color();
  let animTime = 0;

  return {
    cameraId: camDef.id,
    root,

    update(cam, colliders, focusBlend, cutawayOpacity, dt, smokeClouds) {
      const clampedCut = Math.max(0, Math.min(1, cutawayOpacity));
      root.visible = clampedCut > 0.03;
      if (!root.visible) return;

      animTime += Math.max(0, dt);

      headPivot.rotation.y = cam.currentYaw;
      if (cam.state === 'Broken') {
        headPivot.rotation.x = 0.62;
        headPivot.rotation.z = 0.18 + Math.sin(animTime * 2.1) * 0.04;
      } else {
        headPivot.rotation.x = 0.22;
        headPivot.rotation.z = 0;
      }

      const isOffline = cam.state === 'Broken' || cam.state === 'Disabled';
      const isLooped = cam.state === 'Looped';
      coneMesh.visible = !isOffline;
      edgeLine.visible = !isOffline;

      // Sparking & continuous smoke fizzle on Broken cameras
      sparkGroup.visible = cam.state === 'Broken';
      if (cam.state === 'Broken') {
        const burst = (animTime * 1.9) % 1;
        const sparkFlash = burst < 0.28 ? 1 - burst / 0.28 : 0;
        ledMat.color.setHex(sparkFlash > 0.35 ? 0xffc864 : 0x201515);
        sparkMat.opacity = sparkFlash * 0.95 * clampedCut;
        for (let i = 0; i < sparks.length; i++) {
          const a = i * 1.15 + Math.floor(animTime * 1.9) * 2.3;
          const r = 0.08 + burst * 0.65;
          sparks[i].position.set(
            Math.cos(a) * r,
            -0.06 - burst * burst * 0.85,
            Math.sin(a) * r,
          );
        }
        for (const p of smokePuffs) {
          const t = (animTime * 0.68 + p.phase) % 1;
          p.mesh.position.set(
            -t * 0.42 + Math.sin(t * 5 + p.phase * 6) * 0.08,
            0.08 + t * 1.15,
            t * 0.24,
          );
          p.mesh.scale.setScalar(0.55 + t * 1.65);
          p.mat.opacity = Math.sin(t * Math.PI) * 0.34 * clampedCut;
        }
      } else if (cam.state === 'Disabled') {
        ledMat.color.setHex(0x1e2a32);
      }

      // Local or global alarm icon + pulsing red ring, OR steady cyan loop badge when permanently EMP'd
      const isAlarmVisual = cam.state === 'Alarm' || cam.localAlarmPulseTimer > 0;
      iconSprite.visible = (isAlarmVisual || isLooped) && !isOffline;
      pulseRing.visible = isAlarmVisual && !isOffline;
      if (isLooped) {
        if (loopTex && iconMat.map !== loopTex) {
          iconMat.map = loopTex;
          iconMat.needsUpdate = true;
        }
        iconMat.opacity = 0.9 * clampedCut;
        iconSprite.scale.set(0.72, 0.72, 1);
      } else if (isAlarmVisual && !isOffline) {
        if (alarmTex && iconMat.map !== alarmTex) {
          iconMat.map = alarmTex;
          iconMat.needsUpdate = true;
        }
        const flash = 0.55 + 0.45 * Math.sin(animTime * 14);
        iconMat.opacity = flash * clampedCut;
        const s = 0.74 + 0.14 * Math.sin(animTime * 10);
        iconSprite.scale.set(s, s, 1);

        const ringPhase = (animTime * 1.15) % 1;
        const maxRad =
          cam.state === 'Alarm'
            ? CAMERA_LOCAL_SIREN_RADIUS * 1.25
            : CAMERA_LOCAL_SIREN_RADIUS;
        pulseRing.scale.setScalar(Math.max(0.25, ringPhase * maxRad));
        pulseRingMat.opacity = (1 - ringPhase) * 0.72 * clampedCut;
      }

      if (isOffline) return;

      // Cyan (Looped) / Blue -> Amber -> Red matching guards
      if (isLooped) {
        targetColor.copy(COLOR_LOOPED);
      } else if (cam.state === 'Alarm' || cam.localAlarmPulseTimer > 0) {
        targetColor.copy(COLOR_ALARM);
      } else if (cam.state === 'Suspicious' || cam.awareness > 12) {
        const t = Math.min(1, cam.awareness / 85);
        targetColor.copy(COLOR_ACTIVE).lerp(COLOR_SUSPICIOUS, Math.max(0.45, t));
      } else {
        targetColor.copy(COLOR_ACTIVE);
      }
      const colorAlpha = 1 - Math.exp(-10 * Math.max(0.001, dt));
      coneColor.lerp(targetColor, colorAlpha);
      ledMat.color.copy(coneColor);
      edgeMat.color.copy(coneColor);

      const alertBoost = isLooped
        ? 0
        : cam.state === 'Alarm' || cam.localAlarmPulseTimer > 0
          ? 1
          : cam.state === 'Suspicious'
            ? 0.55
            : Math.min(0.4, cam.awareness / 100);

      // Rebuild floor-projected vision cone (clipped by cover and smoke clouds)
      const samples = computeVisionConeSamples(
        cam.x,
        cam.z,
        cam.currentYaw,
        cam.fovRad,
        cam.range,
        CONE_SEGMENTS,
        colliders,
        cam.floor,
        'full',
        smokeClouds,
      );
      const coneY = cam.floor === 1 ? 3.55 : 0.05;

      conePositions[0] = cam.x;
      conePositions[1] = coneY;
      conePositions[2] = cam.z;
      coneFracs[0] = 0;

      edgePositions[0] = cam.x;
      edgePositions[1] = coneY + 0.006;
      edgePositions[2] = cam.z;

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const vi = (i + 1) * 3;
        conePositions[vi] = s.x;
        conePositions[vi + 1] = coneY;
        conePositions[vi + 2] = s.z;
        coneFracs[i + 1] = s.frac;

        edgePositions[vi] = s.x;
        edgePositions[vi + 1] = coneY + 0.006;
        edgePositions[vi + 2] = s.z;
      }

      const closeIdx = (samples.length + 1) * 3;
      edgePositions[closeIdx] = cam.x;
      edgePositions[closeIdx + 1] = coneY + 0.006;
      edgePositions[closeIdx + 2] = cam.z;

      conePosAttr.needsUpdate = true;
      coneFracAttr.needsUpdate = true;
      edgePosAttr.needsUpdate = true;

      coneOrigin.set(cam.x, cam.z);
      coneForward.set(Math.sin(cam.currentYaw), Math.cos(cam.currentYaw));
      coneMat.uniforms.uRange.value = cam.range;
      coneMat.uniforms.uHalfFov.value = cam.fovRad * 0.5;
      coneMat.uniforms.uFocus.value = focusBlend;
      coneMat.uniforms.uAlertBoost.value = alertBoost;
      coneMat.uniforms.uCutaway.value = isLooped
        ? clampedCut * 0.35
        : clampedCut;

      const normalEdge = isLooped
        ? 0.32
        : alertBoost * 0.36;
      edgeMat.opacity = (normalEdge + (0.72 - normalEdge) * focusBlend) * clampedCut;
    },

    dispose() {
      coneGeo.dispose();
      coneMat.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      pulseRingGeo.dispose();
      pulseRingMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      smokePuffGeo.dispose();
      for (const p of smokePuffs) p.mat.dispose();
      iconMat.dispose();
      bracketMat.dispose();
      housingMat.dispose();
      ledMat.dispose();
    },
  };
}

/**
 * Sweeping red rotating warning beacons around the Compound during Global Alarm.
 */
export function createGlobalAlarmBeacons(compound: CompoundData): GlobalAlarmBeaconsVisual {
  const root = new THREE.Group();
  root.name = 'global-alarm-beacons';
  // Keep root & PointLights permanently visible so triggering Global Alarm never changes
  // NUM_POINT_LIGHTS or forces a synchronous shader recompile across the entire scene.
  root.visible = true;

  const anchorPositions: [number, number, number][] = [
    [-12.2, 5.2, 2.8],
    [8.5, 4.6, 4.5],
    [-4.0, 5.0, -10.0],
    [16.0, 5.4, -3.5],
  ];

  // Fallback to compound center if non-dockyard
  if (compound.id !== 'dockyard') {
    const cx = (compound.bounds.minX + compound.bounds.maxX) * 0.5;
    const cz = (compound.bounds.minZ + compound.bounds.maxZ) * 0.5;
    anchorPositions.length = 0;
    anchorPositions.push([cx, 5.2, cz]);
  }

  const beamGeo = new THREE.ConeGeometry(4.2, 14, 16, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 7);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xff2430,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const bulbGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const bulbMat = new THREE.MeshBasicMaterial({
    color: 0xff3b45,
    transparent: true,
    opacity: 0,
  });

  interface BeaconUnit {
    pivot: THREE.Group;
    visuals: THREE.Group;
    light: THREE.PointLight;
    phaseOffset: number;
  }

  const units: BeaconUnit[] = [];
  for (let i = 0; i < anchorPositions.length; i++) {
    const [x, y, z] = anchorPositions[i];
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);

    const visuals = new THREE.Group();
    visuals.visible = false;

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    visuals.add(bulb);

    const beamA = new THREE.Mesh(beamGeo, beamMat);
    beamA.rotation.x = 0.32;
    const beamB = new THREE.Mesh(beamGeo, beamMat);
    beamB.rotation.y = Math.PI;
    beamB.rotation.x = 0.32;
    visuals.add(beamA, beamB);

    const light = new THREE.PointLight(0xff202c, 0, 26, 1.5);
    light.visible = true;
    pivot.add(visuals, light);

    root.add(pivot);
    units.push({ pivot, visuals, light, phaseOffset: i * 1.4 });
  }

  let blend = 0;
  let angle = 0;

  return {
    root,

    update(active: boolean, dt: number) {
      const safeDt = Math.max(0, dt);
      const target = active ? 1 : 0;
      blend += (target - blend) * (1 - Math.exp(-5 * safeDt));
      if (blend < 0.01 && !active) {
        blend = 0;
        for (const u of units) {
          u.visuals.visible = false;
          u.light.intensity = 0;
        }
        return;
      }

      angle += safeDt * 2.85;
      const pulse = 0.72 + 0.28 * Math.sin(angle * 2.1);

      beamMat.opacity = 0.16 * blend * pulse;
      bulbMat.opacity = 0.92 * blend;

      for (const u of units) {
        u.visuals.visible = true;
        u.pivot.rotation.y = angle + u.phaseOffset;
        u.light.intensity = 62 * blend * pulse;
      }
    },

    dispose() {
      beamGeo.dispose();
      beamMat.dispose();
      bulbGeo.dispose();
      bulbMat.dispose();
    },
  };
}
