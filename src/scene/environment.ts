import * as THREE from 'three';
import type { CompoundTheme } from '../types/compound';

export interface EnvironmentHandle {
  ready: Promise<void>;
  dispose(): void;
}

export const HDRI_ENVIRONMENT_ASSETS: Record<
  CompoundTheme,
  { url: string; intensity: number }
> = {
  noirRain: {
    url: '/textures/hdri/night-noir.jpg',
    intensity: 0.42,
  },
  alpineSnow: {
    url: '/textures/hdri/night-alpine.jpg',
    intensity: 0.48,
  },
  corporateHighrise: {
    url: '/textures/hdri/night-noir.jpg',
    intensity: 0.52,
  },
};

const envTextureCache = new Map<string, Promise<THREE.Texture | null>>();

function createProceduralNightEnv(theme: CompoundTheme): THREE.DataTexture {
  const w = 16;
  const h = 8;
  const data = new Uint8Array(w * h * 4);
  const isSnow = theme === 'alpineSnow';
  const isCorporate = theme === 'corporateHighrise';

  // Equirectangular vertical gradient: sky (top rows) -> horizon -> ground (bottom rows)
  const sky = isSnow ? [142, 178, 224] : isCorporate ? [74, 118, 156] : [58, 108, 148];
  const horizon = isSnow ? [78, 104, 138] : isCorporate ? [38, 62, 86] : [26, 46, 66];
  const ground = isSnow ? [42, 62, 84] : isCorporate ? [18, 28, 40] : [10, 20, 30];

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = bottom, 1 = top
    let r: number;
    let g: number;
    let b: number;
    if (v >= 0.5) {
      const t = (v - 0.5) * 2;
      r = Math.round(horizon[0] + (sky[0] - horizon[0]) * t);
      g = Math.round(horizon[1] + (sky[1] - horizon[1]) * t);
      b = Math.round(horizon[2] + (sky[2] - horizon[2]) * t);
    } else {
      const t = v * 2;
      r = Math.round(ground[0] + (horizon[0] - ground[0]) * t);
      g = Math.round(ground[1] + (horizon[1] - ground[1]) * t);
      b = Math.round(ground[2] + (horizon[2] - ground[2]) * t);
    }
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function loadCachedEnvTexture(url: string): Promise<THREE.Texture | null> {
  const existing = envTextureCache.get(url);
  if (existing) return existing;

  const loader = new THREE.TextureLoader();
  const promise = new Promise<THREE.Texture | null>((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => {
        resolve(null);
      },
    );
  });
  envTextureCache.set(url, promise);
  return promise;
}

export function loadCompoundEnvironment(
  scene: THREE.Scene,
  theme: CompoundTheme = 'noirRain',
): EnvironmentHandle {
  const asset = HDRI_ENVIRONMENT_ASSETS[theme] ?? HDRI_ENVIRONMENT_ASSETS.noirRain;
  // Populate scene.environment synchronously on frame 0 so USE_ENVMAP compiles ONCE
  const fallbackEnv = createProceduralNightEnv(theme);
  scene.environment = fallbackEnv;
  scene.environmentIntensity = asset.intensity;

  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return {
      ready: Promise.resolve(),
      dispose() {
        if (scene.environment === fallbackEnv) {
          scene.environment = null;
        }
        fallbackEnv.dispose();
      },
    };
  }

  let disposed = false;
  let activeTex: THREE.Texture = fallbackEnv;

  const ready = loadCachedEnvTexture(asset.url).then((loaded) => {
    if (disposed || !loaded) return;
    activeTex = loaded;
    scene.environment = loaded;
    scene.environmentIntensity = asset.intensity;
  });

  return {
    ready,
    dispose() {
      disposed = true;
      if (scene.environment === activeTex || scene.environment === fallbackEnv) {
        scene.environment = null;
      }
      fallbackEnv.dispose();
    },
  };
}
