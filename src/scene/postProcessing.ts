import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPixelatedPass } from 'three/examples/jsm/postprocessing/RenderPixelatedPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export type VisualStyleMode = 'retro' | 'cleanInk';

export const VISUAL_MODE_LABELS: Record<VisualStyleMode, string> = {
  retro: 'RETRO',
  cleanInk: 'CLEAN INK',
};

const VISUAL_MODE_CONFIG: Record<
  VisualStyleMode,
  {
    pixelSize: number;
    normalEdgeStrength: number;
    depthEdgeStrength: number;
    retroDither: number;
    colorSteps: number;
  }
> = {
  retro: {
    pixelSize: 2.6,
    normalEdgeStrength: 0.34,
    depthEdgeStrength: 0.44,
    retroDither: 0.5,
    colorSteps: 28.0,
  },
  cleanInk: {
    pixelSize: 1,
    normalEdgeStrength: 0.36,
    depthEdgeStrength: 0.5,
    retroDither: 0.18,
    colorSteps: 28.0,
  },
};

export const NOIR_BLOOM_CONFIG = {
  threshold: 0.92,
  strength: 0.4,
  radius: 0.72,
} as const;

export const NOIR_GRADE_DEFAULTS = {
  vignetteStrength: 0.27,
  grainStrength: 0.0095,
} as const;

export const NoirGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignetteStrength: { value: NOIR_GRADE_DEFAULTS.vignetteStrength },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.16 },
    uGrainStrength: { value: NOIR_GRADE_DEFAULTS.grainStrength },
    uTime: { value: 0 },
    uShadowTint: { value: new THREE.Vector3(0.82, 0.97, 1.08) },
    uShadowFloor: { value: new THREE.Vector3(0.0068, 0.0125, 0.021) },
    uPixelSize: { value: 2.6 },
    uRetroDither: { value: 0.5 },
    uColorSteps: { value: 28.0 },
    uImpactSinCity: { value: 0.0 },
    uImpactPunch: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignetteStrength;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uGrainStrength;
    uniform float uTime;
    uniform vec3 uShadowTint;
    uniform vec3 uShadowFloor;
    uniform float uPixelSize;
    uniform float uRetroDither;
    uniform float uColorSteps;
    uniform float uImpactSinCity;
    uniform float uImpactPunch;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float bayer4x4(ivec2 pos) {
      int x = pos.x & 3;
      int y = pos.y & 3;
      int idx = y * 4 + x;
      if (idx == 0) return 0.0 / 16.0;
      if (idx == 1) return 8.0 / 16.0;
      if (idx == 2) return 2.0 / 16.0;
      if (idx == 3) return 10.0 / 16.0;
      if (idx == 4) return 12.0 / 16.0;
      if (idx == 5) return 4.0 / 16.0;
      if (idx == 6) return 14.0 / 16.0;
      if (idx == 7) return 6.0 / 16.0;
      if (idx == 8) return 3.0 / 16.0;
      if (idx == 9) return 11.0 / 16.0;
      if (idx == 10) return 1.0 / 16.0;
      if (idx == 11) return 9.0 / 16.0;
      if (idx == 12) return 15.0 / 16.0;
      if (idx == 13) return 7.0 / 16.0;
      if (idx == 14) return 13.0 / 16.0;
      return 5.0 / 16.0;
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Scene-referred contrast preserving dark readability
      col = max(vec3(0.0), (col - 0.14) * uContrast + 0.14);

      // Richer color saturation (warm sodium amber, crimson room, Prussian-teal shadows)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(vec3(0.0), mix(vec3(luma), col, uSaturation));

      // Guaranteed Prussian-slate shadow floor so unlit areas never crush to pure black
      float toeMask = 1.0 - smoothstep(0.0, 0.24, luma);
      col = col + uShadowFloor * toeMask;

      // Deep cool Prussian-teal tint in shadows (06-alley-ambience-grading inspo)
      float shadowMask = clamp(1.0 - smoothstep(0.02, 0.42, luma), 0.0, 1.0);
      col *= mix(vec3(1.0), uShadowTint, shadowMask * 0.65);

      // Subtle 4x4 Bayer ordered dithering focused on lit transitions (clean deep shadows)
      ivec2 px = ivec2(floor(gl_FragCoord.xy / max(1.0, uPixelSize)));
      float bayer = bayer4x4(px) - 0.5;
      float steps = max(8.0, uColorSteps);
      float ditherGate = smoothstep(0.04, 0.18, luma);
      vec3 quantized = floor(max(vec3(0.0), col) * steps + bayer * uRetroDither * ditherGate + 0.5) / steps;
      col = mix(col, quantized, 0.38 * uRetroDither * ditherGate);

      // Lightweight live pixel-snapped film grain (~18 FPS step)
      float grainFrame = floor(uTime * 18.0);
      vec2 grainCoord = floor(gl_FragCoord.xy / max(1.0, uPixelSize)) + vec2(grainFrame * 17.3, grainFrame * 31.7);
      float grain = (hash12(grainCoord) - 0.5) * uGrainStrength;
      col = max(vec3(0.0), col + grain);

      // Tactile noir punch (silent takedowns & kill confirm follow-through)
      float punchAmt = clamp(uImpactPunch, 0.0, 1.0);
      if (punchAmt > 0.001) {
        col = max(vec3(0.0), (col - 0.16) * (1.0 + 0.24 * punchAmt) + 0.16);
      }

      // Sin City kill impact frame (stark ink B&W, keeping crimson reds blazing)
      float sinCityAmt = clamp(uImpactSinCity, 0.0, 1.0);
      if (sinCityAmt > 0.001) {
        float impactLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float inkBw = smoothstep(0.11, 0.58, impactLuma);
        vec3 bw = mix(vec3(0.025, 0.03, 0.04), vec3(0.92, 0.94, 0.95), inkBw);
        float redDom = smoothstep(0.07, 0.28, col.r - max(col.g, col.b));
        vec3 crimsonPop = vec3(max(col.r * 1.48, 0.76), col.g * 0.16, col.b * 0.16);
        col = mix(col, mix(bw, crimsonPop, redDom), sinCityAmt);
      }

      // Restrained noir radial vignette (tightens slightly during tactile punch)
      vec2 centered = vUv - 0.5;
      float dist = length(centered) * 1.4142;
      float vig = 1.0 - smoothstep(0.56 - punchAmt * 0.1, 1.12, dist) * (uVignetteStrength + punchAmt * 0.22);
      col *= vig;

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export interface NoirPostProcessor {
  render(elapsedTime?: number): void;
  setSize(width: number, height: number): void;
  setVisualMode(mode: VisualStyleMode): void;
  getVisualMode(): VisualStyleMode;
  setPostFxEnabled(enabled: boolean): void;
  isPostFxEnabled(): boolean;
  setImpactEffects(sinCity: number, punch: number): void;
  dispose(): void;
}

export function createNoirPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
): NoirPostProcessor {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  let activeMode: VisualStyleMode = 'retro';
  let postFxEnabled = true;

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(safeW, safeH);

  const initialCfg = VISUAL_MODE_CONFIG[activeMode];
  const pixelPass = new RenderPixelatedPass(
    initialCfg.pixelSize,
    scene,
    camera,
    {
      normalEdgeStrength: initialCfg.normalEdgeStrength,
      depthEdgeStrength: initialCfg.depthEdgeStrength,
    },
  );
  composer.addPass(pixelPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(
      Math.max(1, Math.floor(safeW / 4)),
      Math.max(1, Math.floor(safeH / 4)),
    ),
    NOIR_BLOOM_CONFIG.strength,
    NOIR_BLOOM_CONFIG.radius,
    NOIR_BLOOM_CONFIG.threshold,
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(NoirGradeShader);
  composer.addPass(gradePass);

  // Single AgXToneMapping + sRGB output conversion pass
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const applyMode = (mode: VisualStyleMode) => {
    activeMode = mode;
    const cfg = VISUAL_MODE_CONFIG[mode];
    pixelPass.normalEdgeStrength = cfg.normalEdgeStrength;
    pixelPass.depthEdgeStrength = cfg.depthEdgeStrength;
    pixelPass.setPixelSize(cfg.pixelSize);
    gradePass.uniforms.uPixelSize.value = cfg.pixelSize;
    gradePass.uniforms.uRetroDither.value = cfg.retroDither;
    gradePass.uniforms.uColorSteps.value = cfg.colorSteps;
  };

  pixelPass.setSize(safeW, safeH);
  applyMode(activeMode);

  return {
    render(elapsedTime?: number) {
      if (elapsedTime !== undefined) {
        gradePass.uniforms.uTime.value = elapsedTime;
      }
      composer.render();
    },
    setSize(nextW: number, nextH: number) {
      const w = Math.max(1, nextW);
      const h = Math.max(1, nextH);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(w / 4)),
        Math.max(1, Math.floor(h / 4)),
      );
    },
    setVisualMode(mode: VisualStyleMode) {
      applyMode(mode);
    },
    getVisualMode() {
      return activeMode;
    },
    setPostFxEnabled(enabled: boolean) {
      postFxEnabled = Boolean(enabled);
      bloomPass.enabled = postFxEnabled;
      gradePass.uniforms.uVignetteStrength.value = postFxEnabled
        ? NOIR_GRADE_DEFAULTS.vignetteStrength
        : 0;
      gradePass.uniforms.uGrainStrength.value = postFxEnabled
        ? NOIR_GRADE_DEFAULTS.grainStrength
        : 0;
    },
    isPostFxEnabled() {
      return postFxEnabled;
    },
    setImpactEffects(sinCity: number, punch: number) {
      gradePass.uniforms.uImpactSinCity.value = Math.max(0, Math.min(1, sinCity));
      gradePass.uniforms.uImpactPunch.value = Math.max(0, Math.min(1, punch));
    },
    dispose() {
      pixelPass.dispose();
      bloomPass.dispose();
      composer.dispose();
    },
  };
}
