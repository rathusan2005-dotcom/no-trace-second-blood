import * as THREE from 'three';
import type { SearchlightRuntime } from '../game/searchlights';

export interface SearchlightVisual {
  readonly root: THREE.Group;
  update(lights: readonly SearchlightRuntime[]): void;
  dispose(): void;
}

const SEARCHLIGHT_GROUND_VERT = /* glsl */ `
  varying vec2 vLocalXZ;
  void main() {
    vLocalXZ = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SEARCHLIGHT_GROUND_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uRange;
  uniform float uHalfFov;
  varying vec2 vLocalXZ;
  void main() {
    float dist = length(vLocalXZ);
    float rFrac = clamp(dist / max(0.001, uRange), 0.0, 1.0);
    vec2 dir = dist > 0.001 ? vLocalXZ / dist : vec2(0.0, 1.0);
    float cosAng = clamp(dot(dir, vec2(0.0, 1.0)), -1.0, 1.0);
    float angFrac = clamp(acos(cosAng) / max(0.001, uHalfFov), 0.0, 1.0);

    // Bright source wash + soft sweeping spotlight pool fading cleanly at rim
    float pool = exp(-pow((rFrac - 0.50) / 0.38, 2.0)) * 0.68 + pow(1.0 - rFrac, 1.45) * 0.62;
    float outerFade = smoothstep(1.0, 0.68, rFrac);
    float sideFade = 1.0 - smoothstep(0.46, 1.0, angFrac);
    float alpha = pool * outerFade * sideFade * uOpacity;
    gl_FragColor = vec4(uColor * (1.0 + 0.35 * (1.0 - rFrac)), alpha);
  }
`;

const SEARCHLIGHT_CONE_VERT = /* glsl */ `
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
`;

const SEARCHLIGHT_CONE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    float axial = smoothstep(0.0, 0.52, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float sourceBoost = 0.55 + 0.85 * pow(vUv.y, 1.5);
    float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.75);
    gl_FragColor = vec4(uColor, axial * sourceBoost * fresnel * uOpacity);
  }
`;

interface SearchlightEntry {
  id: string;
  pivot: THREE.Group;
  coneMat: THREE.ShaderMaterial;
  groundMat: THREE.ShaderMaterial;
  housingMat: THREE.MeshStandardMaterial;
  beamGroup: THREE.Group;
  spotLight: THREE.SpotLight;
}

export function createSearchlightVisual(
  lights: readonly SearchlightRuntime[],
): SearchlightVisual {
  const root = new THREE.Group();
  root.name = 'searchlights-root';

  const entries: SearchlightEntry[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const housingGeo = new THREE.BoxGeometry(0.65, 0.45, 0.8);
  disposableGeos.push(housingGeo);

  for (const l of lights) {
    const pivot = new THREE.Group();
    pivot.position.set(l.def.x, l.def.y, l.def.z);
    pivot.rotation.y = l.currentYaw;

    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x1b242d,
      emissive: 0xe6f2ff,
      emissiveIntensity: 0.9,
      roughness: 0.45,
      metalness: 0.6,
    });
    const housing = new THREE.Mesh(housingGeo, housingMat);
    pivot.add(housing);
    disposableMats.push(housingMat);

    const beamGroup = new THREE.Group();
    pivot.add(beamGroup);

    // Ground sweeping projection fan matching fovDeg and range with soft GLSL radial gradient
    const fanGeo = new THREE.CircleGeometry(
      l.def.range,
      28,
      Math.PI / 2 - l.fovRad * 0.5,
      l.fovRad,
    );
    fanGeo.rotateX(-Math.PI / 2);
    // Align circle's +Z axis with searchlight yaw=0 (+Z)
    fanGeo.rotateY(Math.PI);
    disposableGeos.push(fanGeo);

    const groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xe8f4ff) },
        uOpacity: { value: 0.24 },
        uRange: { value: l.def.range },
        uHalfFov: { value: l.fovRad * 0.5 },
      },
      vertexShader: SEARCHLIGHT_GROUND_VERT,
      fragmentShader: SEARCHLIGHT_GROUND_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const groundFan = new THREE.Mesh(fanGeo, groundMat);
    groundFan.position.y = -(l.def.y - (l.def.floor === 1 ? 3.55 : 0.06));
    groundFan.renderOrder = 6;
    beamGroup.add(groundFan);
    disposableMats.push(groundMat);

    // Soft volumetric white searchlight beam cone from housing down to ground
    const coneHeight = l.def.range * 0.85;
    const coneRadius = Math.tan(l.fovRad * 0.42) * coneHeight;
    const coneGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 20, 1, true);
    coneGeo.translate(0, -coneHeight * 0.5, 0);
    const dir = new THREE.Vector3(0, -l.def.y, l.def.range * 0.62).normalize();
    coneGeo.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir),
    );
    disposableGeos.push(coneGeo);

    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xdff0ff) },
        uOpacity: { value: 0.14 },
      },
      vertexShader: SEARCHLIGHT_CONE_VERT,
      fragmentShader: SEARCHLIGHT_CONE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    beamGroup.add(cone);
    disposableMats.push(coneMat);

    // Non-shadow white LED SpotLight attached directly to pivot so toggling beamGroup.visible
    // never changes NUM_SPOT_LIGHTS or triggers a shader recompile.
    const spotLight = new THREE.SpotLight(
      0xeef6ff,
      40,
      l.def.range + 6,
      Math.min(Math.PI * 0.35, l.fovRad * 0.8),
      0.7,
      1.3,
    );
    spotLight.castShadow = false;
    spotLight.visible = true;
    const targetObj = new THREE.Object3D();
    targetObj.position.set(0, -l.def.y, l.def.range * 0.65);
    pivot.add(spotLight, targetObj);
    spotLight.target = targetObj;

    root.add(pivot);
    entries.push({
      id: l.def.id,
      pivot,
      coneMat,
      groundMat,
      housingMat,
      beamGroup,
      spotLight,
    });
  }

  return {
    root,
    update(nextLights) {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const runtime = nextLights.find((l) => l.def.id === entry.id);
        if (!runtime) continue;
        entry.pivot.rotation.y = runtime.currentYaw;
        entry.beamGroup.visible = runtime.active;
        entry.spotLight.intensity = runtime.active ? 40 : 0;
        entry.housingMat.emissiveIntensity = runtime.active ? 0.9 : 0.05;

        if (runtime.active) {
          const det = runtime.detectionProgress;
          if (det > 0.7) {
            entry.groundMat.uniforms.uColor.value.setHex(0xff5252);
            entry.coneMat.uniforms.uColor.value.setHex(0xff7878);
            entry.groundMat.uniforms.uOpacity.value = 0.34 + det * 0.16;
            entry.coneMat.uniforms.uOpacity.value = 0.2;
          } else if (det > 0.1) {
            entry.groundMat.uniforms.uColor.value.setHex(0xffd66b);
            entry.coneMat.uniforms.uColor.value.setHex(0xffe190);
            entry.groundMat.uniforms.uOpacity.value = 0.28 + det * 0.14;
            entry.coneMat.uniforms.uOpacity.value = 0.17;
          } else {
            entry.groundMat.uniforms.uColor.value.setHex(0xe8f4ff);
            entry.coneMat.uniforms.uColor.value.setHex(0xdff0ff);
            entry.groundMat.uniforms.uOpacity.value = 0.24;
            entry.coneMat.uniforms.uOpacity.value = 0.14;
          }
        }
      }
    },
    dispose() {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
