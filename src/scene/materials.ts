import * as THREE from 'three';
import type { MaterialKey } from '../types/compound';

export const ALL_MATERIAL_KEYS: readonly MaterialKey[] = [
  'asphaltWet',
  'corrugatedSteel',
  'chainLink',
  'weatheredBrick',
  'peelingPlaster',
  'agedStone',
  'wornWoodPlank',
  'cobbleAlley',
  'pouredConcrete',
  'metalGrating',
  'rollingShutter',
  'hazardTrim',
  'tileInterior',
  'snowPacked',
  'snowDrift',
  'frostedConcrete',
  'polishedSlate',
  'officeCarpet',
  'walnutWood',
  'brushedMetal',
] as const;

export interface PbrAssetPaths {
  color: string;
  normal?: string;
  roughness?: string;
  metalness?: string;
  opacity?: string;
  defaultNormalScale?: number;
}

export const PBR_MATERIAL_ASSETS: Partial<Record<MaterialKey, PbrAssetPaths>> = {
  asphaltWet: {
    color: '/textures/asphalt/color.jpg',
    normal: '/textures/asphalt/normal.jpg',
    roughness: '/textures/asphalt/roughness.jpg',
    defaultNormalScale: 0.72,
  },
  corrugatedSteel: {
    color: '/textures/corrugated-steel/color.jpg',
    normal: '/textures/corrugated-steel/normal.jpg',
    roughness: '/textures/corrugated-steel/roughness.jpg',
    metalness: '/textures/corrugated-steel/metalness.jpg',
    defaultNormalScale: 0.85,
  },
  rollingShutter: {
    color: '/textures/shutter-steel/color.jpg',
    normal: '/textures/shutter-steel/normal.jpg',
    roughness: '/textures/shutter-steel/roughness.jpg',
    metalness: '/textures/shutter-steel/metalness.jpg',
    defaultNormalScale: 0.82,
  },
  chainLink: {
    color: '/textures/chain-link/color.jpg',
    normal: '/textures/chain-link/normal.jpg',
    roughness: '/textures/chain-link/roughness.jpg',
    metalness: '/textures/chain-link/metalness.jpg',
    opacity: '/textures/chain-link/opacity.png',
    defaultNormalScale: 0.6,
  },
  metalGrating: {
    color: '/textures/grating/color.jpg',
    normal: '/textures/grating/normal.jpg',
    roughness: '/textures/grating/roughness.jpg',
    metalness: '/textures/grating/metalness.jpg',
    defaultNormalScale: 0.85,
  },
  pouredConcrete: {
    color: '/textures/concrete/color.jpg',
    normal: '/textures/concrete/normal.jpg',
    roughness: '/textures/concrete/roughness.jpg',
    defaultNormalScale: 0.62,
  },
  frostedConcrete: {
    color: '/textures/concrete/color.jpg',
    normal: '/textures/concrete/normal.jpg',
    roughness: '/textures/concrete/roughness.jpg',
    defaultNormalScale: 0.58,
  },
  wornWoodPlank: {
    color: '/textures/planks/color.jpg',
    normal: '/textures/planks/normal.jpg',
    roughness: '/textures/planks/roughness.jpg',
    defaultNormalScale: 0.72,
  },
  tileInterior: {
    color: '/textures/tiles/color.jpg',
    normal: '/textures/tiles/normal.jpg',
    roughness: '/textures/tiles/roughness.jpg',
    defaultNormalScale: 0.62,
  },
  snowPacked: {
    color: '/textures/snow/color.jpg',
    normal: '/textures/snow/normal.jpg',
    roughness: '/textures/snow/roughness.jpg',
    defaultNormalScale: 0.68,
  },
  snowDrift: {
    color: '/textures/snow/color.jpg',
    normal: '/textures/snow/normal.jpg',
    roughness: '/textures/snow/roughness.jpg',
    defaultNormalScale: 0.65,
  },
  hazardTrim: {
    color: '/textures/hazard-sign/color.jpg',
    normal: '/textures/hazard-sign/normal.jpg',
    roughness: '/textures/hazard-sign/roughness.jpg',
    metalness: '/textures/hazard-sign/metalness.jpg',
    defaultNormalScale: 0.45,
  },
  polishedSlate: {
    color: '/textures/marble-slate/color.jpg',
    normal: '/textures/marble-slate/normal.jpg',
    roughness: '/textures/marble-slate/roughness.jpg',
    defaultNormalScale: 0.42,
  },
  officeCarpet: {
    color: '/textures/carpet/color.jpg',
    normal: '/textures/carpet/normal.jpg',
    roughness: '/textures/carpet/roughness.jpg',
    defaultNormalScale: 0.55,
  },
  walnutWood: {
    color: '/textures/walnut-wood/color.jpg',
    normal: '/textures/walnut-wood/normal.jpg',
    roughness: '/textures/walnut-wood/roughness.jpg',
    defaultNormalScale: 0.48,
  },
  brushedMetal: {
    color: '/textures/brushed-metal/color.jpg',
    normal: '/textures/brushed-metal/normal.jpg',
    roughness: '/textures/brushed-metal/roughness.jpg',
    metalness: '/textures/brushed-metal/metalness.jpg',
    defaultNormalScale: 0.38,
  },
};

export const PBR_EXTRA_ASSETS = {
  asphaltCracked: {
    color: '/textures/asphalt-cracked/color.jpg',
    normal: '/textures/asphalt-cracked/normal.jpg',
    roughness: '/textures/asphalt-cracked/roughness.jpg',
    defaultNormalScale: 0.85,
  },
  corrugatedRust: {
    color: '/textures/corrugated-rust/color.jpg',
    normal: '/textures/corrugated-rust/normal.jpg',
    roughness: '/textures/corrugated-rust/roughness.jpg',
    metalness: '/textures/corrugated-rust/metalness.jpg',
    defaultNormalScale: 0.9,
  },
  road: {
    color: '/textures/road/color.jpg',
    normal: '/textures/road/normal.jpg',
    roughness: '/textures/road/roughness.jpg',
    defaultNormalScale: 0.7,
  },
  manhole: {
    color: '/textures/decals/manhole/color.jpg',
    normal: '/textures/decals/manhole/normal.jpg',
    roughness: '/textures/decals/manhole/roughness.jpg',
    metalness: '/textures/decals/manhole/metalness.jpg',
    opacity: '/textures/decals/manhole/opacity.png',
    defaultNormalScale: 0.9,
  },
  roadStripes: {
    color: '/textures/decals/road-lines/stripes-color.jpg',
    normal: '/textures/decals/road-lines/stripes-normal.jpg',
    roughness: '/textures/decals/road-lines/stripes-roughness.jpg',
    opacity: '/textures/decals/road-lines/stripes-opacity.png',
    defaultNormalScale: 0.45,
  },
  roadAtlas: {
    color: '/textures/decals/road-lines/atlas-color.jpg',
    opacity: '/textures/decals/road-lines/atlas-opacity.png',
  },
  leak17: {
    color: '/textures/decals/leaks/leak17-color.jpg',
    normal: '/textures/decals/leaks/leak17-normal.jpg',
    roughness: '/textures/decals/leaks/leak17-roughness.jpg',
    defaultNormalScale: 0.55,
  },
  leak19: {
    color: '/textures/decals/leaks/leak19-color.jpg',
    normal: '/textures/decals/leaks/leak19-normal.jpg',
    roughness: '/textures/decals/leaks/leak19-roughness.jpg',
    defaultNormalScale: 0.55,
  },
} as const;

export type PbrVariantKey = 'asphaltCracked' | 'corrugatedRust';

export interface SurfaceMaterialOptions {
  color?: string | number;
  repeatX?: number;
  repeatY?: number;
  roughness?: number;
  metalness?: number;
  bumpScale?: number;
  normalScale?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  wetPuddles?: boolean;
  pbrVariant?: PbrVariantKey;
  shared?: boolean;
}

export interface MaterialRegistry {
  createSurfaceMaterial(
    key: MaterialKey,
    options?: SurfaceMaterialOptions,
  ): THREE.MeshStandardMaterial;
  applyPbrSet(
    mat: THREE.MeshStandardMaterial,
    assets: PbrAssetPaths,
    repeatX?: number,
    repeatY?: number,
    normalScale?: number,
    useAlphaMap?: boolean,
  ): void;
  getContactShadowTexture(): THREE.CanvasTexture | null;
  updateTime(elapsedSeconds: number): void;
  whenReady(): Promise<void>;
  dispose(): void;
}

interface TextureSet {
  map: THREE.CanvasTexture | null;
  bumpMap?: THREE.CanvasTexture | null;
  roughnessMap?: THREE.CanvasTexture | null;
  alphaMap?: THREE.CanvasTexture | null;
  defaultColor: number;
  defaultRoughness: number;
  defaultMetalness: number;
  defaultBumpScale?: number;
  transparent?: boolean;
  side?: THREE.Side;
}

function makeRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 2;
  tex.generateMipmaps = true;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

/**
 * Generates a seamlessly tileable [0, 1] periodic value-noise grid using bilinear smoothstep.
 */
function createPeriodicNoiseGrid(period: number, seed: number): Float32Array {
  const grid = new Float32Array(period * period);
  const rand = makeRng(seed);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  return grid;
}

function samplePeriodic(
  grid: Float32Array,
  period: number,
  u: number,
  v: number,
): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x) % period;
  const y0 = Math.floor(y) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = grid[y0 * period + x0];
  const n10 = grid[y0 * period + x1];
  const n01 = grid[y1 * period + x0];
  const n11 = grid[y1 * period + x1];
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function buildAsphaltWet(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const rough = createCanvas(size, size);
  const bump = createCanvas(size, size);
  const rand = makeRng(1337);

  if (base && rough && bump) {
    const [, ctx] = base;
    const [, rctx] = rough;
    const [, bctx] = bump;

    // Seamless periodic multi-octave noise (broad damp washes, mid wear, fine asphalt aggregate)
    const gMacro = createPeriodicNoiseGrid(4, 1001);
    const gMed = createPeriodicNoiseGrid(12, 2003);
    const gFine = createPeriodicNoiseGrid(48, 3007);
    const gMicro = createPeriodicNoiseGrid(128, 4019);

    const bImg = ctx.createImageData(size, size);
    const rImg = rctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const rd = rImg.data;
    const md = mImg.data;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const macro = samplePeriodic(gMacro, 4, u, v);
        const med = samplePeriodic(gMed, 12, u, v);
        const fine = samplePeriodic(gFine, 48, u, v);
        const micro = samplePeriodic(gMicro, 128, u, v);

        // Organic asphalt fBm height
        const fbm = macro * 0.42 + med * 0.30 + fine * 0.18 + micro * 0.10;
        // Soft damp sheen field (continuous, zero circular spots or blocky dots)
        const wet = Math.max(0, Math.min(1, (macro * 0.65 + med * 0.35 - 0.36) * 2.1));

        // Base color: rich cool Prussian-slate asphalt gently darkened in damp zones
        const grain = (fine - 0.5) * 14 + (micro - 0.5) * 16;
        const baseL = 44 + fbm * 22 - wet * 16 + grain;
        const r = Math.max(12, Math.min(140, Math.round(baseL * 0.88)));
        const g = Math.max(18, Math.min(155, Math.round(baseL * 1.02)));
        const b = Math.max(24, Math.min(170, Math.round(baseL * 1.15)));

        // Roughness: smooth continuous transition 0.34 (wet sheen) .. 0.86 (matte damp asphalt)
        const roughVal = Math.max(
          84,
          Math.min(226, Math.round((0.84 - wet * 0.44) * 255 + (micro - 0.5) * 24)),
        );

        // Subtle aggregate bump
        const bumpVal = Math.max(
          20,
          Math.min(235, Math.round(128 + (fine - 0.5) * 60 + (micro - 0.5) * 58)),
        );

        const idx = (y * size + x) * 4;
        bd[idx] = r;
        bd[idx + 1] = g;
        bd[idx + 2] = b;
        bd[idx + 3] = 255;

        rd[idx] = roughVal;
        rd[idx + 1] = roughVal;
        rd[idx + 2] = roughVal;
        rd[idx + 3] = 255;

        md[idx] = bumpVal;
        md[idx + 1] = bumpVal;
        md[idx + 2] = bumpVal;
        md[idx + 3] = 255;
      }
    }

    ctx.putImageData(bImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);

    // Subtle soft expansion seams (no stark grid cuts)
    const drawSeams = (target: CanvasRenderingContext2D, style: string, lw: number) => {
      target.strokeStyle = style;
      target.lineWidth = lw;
      for (let i = 0; i <= size; i += size / 2) {
        target.beginPath();
        target.moveTo(i, 0);
        target.lineTo(i, size);
        target.stroke();
        target.beginPath();
        target.moveTo(0, i);
        target.lineTo(size, i);
        target.stroke();
      }
    };
    drawSeams(ctx, 'rgba(6, 10, 14, 0.34)', 3);
    drawSeams(bctx, 'rgb(72, 72, 72)', 3.5);

    // Delicate organic hairline cracks (subtle, low contrast)
    ctx.strokeStyle = 'rgba(5, 9, 13, 0.42)';
    ctx.lineWidth = 1.6;
    bctx.strokeStyle = 'rgb(64, 64, 64)';
    bctx.lineWidth = 2.0;
    for (let c = 0; c < 10; c++) {
      let cx = 24 + rand() * (size - 48);
      let cy = 24 + rand() * (size - 48);
      ctx.beginPath();
      bctx.beginPath();
      ctx.moveTo(cx, cy);
      bctx.moveTo(cx, cy);
      for (let s = 0; s < 9; s++) {
        cx += (rand() - 0.5) * 14;
        cy += (rand() - 0.5) * 14;
        ctx.lineTo(cx, cy);
        bctx.lineTo(cx, cy);
      }
      ctx.stroke();
      bctx.stroke();
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    roughnessMap: rough ? toTexture(rough[0], false) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xc2d0da,
    defaultRoughness: 1.0,
    defaultMetalness: 0.14,
    defaultBumpScale: 0.032,
  };
}

function buildCorrugatedSteel(): TextureSet {
  const base = createCanvas(256, 256);
  const bump = createCanvas(256, 64);
  const rand = makeRng(2112);

  if (base) {
    const [, ctx] = base;
    ctx.fillStyle = '#c8d0d6';
    ctx.fillRect(0, 0, 256, 256);

    // Ribbed vertical shading with deeper noir groove contrast
    for (let x = 0; x < 256; x++) {
      const wave = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 16);
      const shade = Math.round(142 + wave * 96);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, 0, 1, 256);
    }

    // Heavier grime band near lower edge & top weather lip
    const botGrad = ctx.createLinearGradient(0, 150, 0, 256);
    botGrad.addColorStop(0, 'rgba(30,22,18,0)');
    botGrad.addColorStop(1, 'rgba(26,14,10,0.56)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 150, 256, 106);

    // Richer vertical rust/rain streaks
    for (let i = 0; i < 36; i++) {
      const sx = rand() * 256;
      const sh = 42 + rand() * 160;
      const sy = rand() * (256 - sh);
      ctx.fillStyle = rand() > 0.42 ? 'rgba(108,48,22,0.28)' : 'rgba(14,18,24,0.28)';
      ctx.fillRect(sx, sy, 2 + rand() * 4, sh);
    }

    // Panel seam
    ctx.strokeStyle = 'rgba(12,16,20,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
  }

  if (bump) {
    const [, bctx] = bump;
    for (let x = 0; x < 256; x++) {
      const wave = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 16);
      const val = Math.round(58 + wave * 185);
      bctx.fillStyle = `rgb(${val},${val},${val})`;
      bctx.fillRect(x, 0, 1, 64);
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x3f515e,
    defaultRoughness: 0.66,
    defaultMetalness: 0.34,
    defaultBumpScale: 0.055,
  };
}

function buildChainLink(): TextureSet {
  const alpha = createCanvas(64, 64);
  if (alpha) {
    const [, ctx] = alpha;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    for (let i = -64; i <= 128; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 64, 64);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 64, 0);
      ctx.lineTo(i, 64);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 5);
    ctx.fillRect(0, 56, 64, 8);
  }

  return {
    map: null,
    alphaMap: alpha ? toTexture(alpha[0], false) : null,
    defaultColor: 0x5c7486,
    defaultRoughness: 0.55,
    defaultMetalness: 0.45,
    transparent: true,
    side: THREE.DoubleSide,
  };
}

function buildWeatheredBrick(): TextureSet {
  const base = createCanvas(256, 256);
  const bump = createCanvas(256, 256);
  const rand = makeRng(3141);

  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    ctx.fillStyle = '#252629';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = 'rgb(45,45,45)';
    bctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const cols = 4;
    const bh = 256 / rows;
    const bw = 256 / cols;

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 1 ? bw * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const bx = c * bw + offset + 2;
        const by = r * bh + 2;
        const tone = rand();
        const red = Math.round(92 + tone * 34);
        const green = Math.round(52 + tone * 20);
        const blue = Math.round(44 + tone * 16);
        ctx.fillStyle = `rgb(${red},${green},${blue})`;
        ctx.fillRect(bx, by, bw - 4, bh - 4);

        const bv = Math.round(170 + rand() * 55);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(bx, by, bw - 4, bh - 4);
      }
    }

    // Damp soot stain at bottom
    const stain = ctx.createLinearGradient(0, 175, 0, 256);
    stain.addColorStop(0, 'rgba(10,12,14,0)');
    stain.addColorStop(1, 'rgba(10,12,14,0.48)');
    ctx.fillStyle = stain;
    ctx.fillRect(0, 175, 256, 81);
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xc2b8b2,
    defaultRoughness: 0.88,
    defaultMetalness: 0.04,
    defaultBumpScale: 0.06,
  };
}

function buildPeelingPlaster(): TextureSet {
  const base = createCanvas(256, 256);
  const bump = createCanvas(256, 256);
  const rand = makeRng(4119);

  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = 'rgb(195,195,195)';
    bctx.fillRect(0, 0, 256, 256);

    // Subtle weathered mottled washes
    for (let i = 0; i < 36; i++) {
      const px = rand() * 256;
      const py = rand() * 256;
      const rad = 18 + rand() * 42;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(62,56,48,0.16)' : 'rgba(182,174,158,0.12)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Exposed brick/concrete peel patches
    for (let i = 0; i < 5; i++) {
      const px = 20 + rand() * 180;
      const py = 20 + rand() * 180;
      const pw = 24 + rand() * 44;
      const ph = 18 + rand() * 34;
      ctx.fillStyle = '#5c4138';
      ctx.fillRect(px, py, pw, ph);
      bctx.fillStyle = 'rgb(95,95,95)';
      bctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = 'rgba(220,210,192,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, py, pw, ph);
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xbab4a8,
    defaultRoughness: 0.9,
    defaultMetalness: 0.02,
    defaultBumpScale: 0.045,
  };
}

function buildAgedStone(): TextureSet {
  const base = createCanvas(256, 256);
  const bump = createCanvas(256, 256);
  const rand = makeRng(5209);

  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    ctx.fillStyle = '#1b2124';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = 'rgb(40,40,40)';
    bctx.fillRect(0, 0, 256, 256);

    const rows = 6;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      let x = -8;
      while (x < 256) {
        const w = 38 + Math.round(rand() * 36);
        const shade = 68 + Math.round(rand() * 34);
        const moss = rand() > 0.72 ? 12 : 0;
        ctx.fillStyle = `rgb(${shade},${shade + 6 + moss},${shade + 8})`;
        ctx.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
        const bv = Math.round(150 + rand() * 70);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
        x += w;
      }
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xaab4b8,
    defaultRoughness: 0.9,
    defaultMetalness: 0.04,
    defaultBumpScale: 0.07,
  };
}

function buildWornWoodPlank(): TextureSet {
  const base = createCanvas(256, 256);
  const bump = createCanvas(256, 256);
  const rand = makeRng(6077);

  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    ctx.fillStyle = '#1c150f';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = 'rgb(50,50,50)';
    bctx.fillRect(0, 0, 256, 256);

    const planks = 6;
    const ph = 256 / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const baseR = 92 + Math.round(rand() * 28);
      const baseG = 68 + Math.round(rand() * 20);
      const baseB = 46 + Math.round(rand() * 14);
      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.fillRect(0, y + 2, 256, ph - 4);
      bctx.fillStyle = 'rgb(185,185,185)';
      bctx.fillRect(0, y + 2, 256, ph - 4);

      // Richer weathered grain streaks
      for (let g = 0; g < 26; g++) {
        const gy = y + 3 + rand() * (ph - 6);
        ctx.fillStyle = rand() > 0.48 ? 'rgba(24,14,8,0.32)' : 'rgba(195,152,102,0.16)';
        ctx.fillRect(0, gy, 256, 1.5);
      }
      // Subtle knot
      if (rand() > 0.45) {
        ctx.fillStyle = 'rgba(26,18,12,0.5)';
        ctx.beginPath();
        ctx.ellipse(24 + rand() * 208, y + ph * 0.5, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xc2b09c,
    defaultRoughness: 0.84,
    defaultMetalness: 0.03,
    defaultBumpScale: 0.04,
  };
}

function buildCobbleAlley(): TextureSet {
  const base = createCanvas(256, 256);
  const bump = createCanvas(256, 256);
  const rough = createCanvas(256, 256);
  const rand = makeRng(7331);

  if (base && bump && rough) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const [, rctx] = rough;
    ctx.fillStyle = '#182026';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = 'rgb(30,30,30)';
    bctx.fillRect(0, 0, 256, 256);
    // Wet mortar seams
    rctx.fillStyle = 'rgb(92,92,92)';
    rctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 === 0 ? 0 : -14;
      while (x < 256) {
        const w = 26 + Math.round(rand() * 14);
        const s = 56 + Math.round(rand() * 26);
        ctx.fillStyle = `rgb(${s},${s + 8},${s + 14})`;
        ctx.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
        const bv = Math.round(170 + rand() * 50);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
        const rv = Math.round(145 + rand() * 65);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
        x += w;
      }
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    roughnessMap: rough ? toTexture(rough[0], false) : null,
    defaultColor: 0xaabbc6,
    defaultRoughness: 0.95,
    defaultMetalness: 0.12,
    defaultBumpScale: 0.06,
  };
}

function buildPouredConcrete(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);

  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gMacro = createPeriodicNoiseGrid(4, 8101);
    const gMed = createPeriodicNoiseGrid(16, 8117);
    const gFine = createPeriodicNoiseGrid(64, 8147);

    const bImg = ctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const md = mImg.data;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n =
          samplePeriodic(gMacro, 4, u, v) * 0.45 +
          samplePeriodic(gMed, 16, u, v) * 0.32 +
          samplePeriodic(gFine, 64, u, v) * 0.23;
        const s = Math.max(46, Math.min(138, Math.round(68 + n * 42)));
        const idx = (y * size + x) * 4;
        bd[idx] = Math.round(s * 0.9);
        bd[idx + 1] = Math.round(s * 1.0);
        bd[idx + 2] = Math.round(s * 1.09);
        bd[idx + 3] = 255;
        const mv = Math.round(100 + n * 90);
        md[idx] = mv;
        md[idx + 1] = mv;
        md[idx + 2] = mv;
        md[idx + 3] = 255;
      }
    }
    ctx.putImageData(bImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);

    // Subtle formwork control joints
    ctx.strokeStyle = 'rgba(10,16,22,0.34)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size / 2 - 2, size / 2 - 2);
    ctx.strokeRect(size / 2 + 1, 1, size / 2 - 2, size / 2 - 2);
    ctx.strokeRect(1, size / 2 + 1, size / 2 - 2, size / 2 - 2);
    ctx.strokeRect(size / 2 + 1, size / 2 + 1, size / 2 - 2, size / 2 - 2);
    bctx.strokeStyle = 'rgb(75,75,75)';
    bctx.lineWidth = 2;
    bctx.strokeRect(1, 1, size - 2, size - 2);
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x9cb0bd,
    defaultRoughness: 0.78,
    defaultMetalness: 0.08,
    defaultBumpScale: 0.028,
  };
}

function buildMetalGrating(): TextureSet {
  const base = createCanvas(128, 128);
  const bump = createCanvas(128, 128);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    ctx.fillStyle = '#1b242c';
    ctx.fillRect(0, 0, 128, 128);
    bctx.fillStyle = 'rgb(30,30,30)';
    bctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = '#607484';
    ctx.lineWidth = 3;
    bctx.strokeStyle = 'rgb(215,215,215)';
    bctx.lineWidth = 3;
    for (let i = 0; i <= 128; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();

      bctx.beginPath();
      bctx.moveTo(i, 0);
      bctx.lineTo(i, 128);
      bctx.stroke();
      bctx.beginPath();
      bctx.moveTo(0, i);
      bctx.lineTo(128, i);
      bctx.stroke();
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x8ca0b0,
    defaultRoughness: 0.44,
    defaultMetalness: 0.65,
    defaultBumpScale: 0.06,
  };
}

function buildRollingShutter(): TextureSet {
  const base = createCanvas(128, 128);
  const bump = createCanvas(128, 128);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    for (let y = 0; y < 128; y++) {
      const wave = 0.5 + 0.5 * Math.sin((y / 128) * Math.PI * 2 * 14);
      const v = Math.round(92 + wave * 96);
      ctx.fillStyle = `rgb(${v},${v + 12},${v + 20})`;
      ctx.fillRect(0, y, 128, 1);
      const bv = Math.round(60 + wave * 180);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, 128, 1);
    }
    const grime = ctx.createLinearGradient(0, 86, 0, 128);
    grime.addColorStop(0, 'rgba(34,20,14,0)');
    grime.addColorStop(1, 'rgba(34,20,14,0.5)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 86, 128, 42);
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x738896,
    defaultRoughness: 0.58,
    defaultMetalness: 0.48,
    defaultBumpScale: 0.06,
  };
}

function buildHazardTrim(): TextureSet {
  const base = createCanvas(128, 128);
  const rand = makeRng(9911);
  if (base) {
    const [, ctx] = base;
    ctx.fillStyle = '#181c20';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#d4902a';
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i - 48, 128);
      ctx.lineTo(i - 64, 128);
      ctx.closePath();
      ctx.fill();
    }
    // Chipped weathering dots
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = 'rgba(18,22,26,0.45)';
      ctx.fillRect(rand() * 128, rand() * 128, 2 + rand() * 4, 2 + rand() * 3);
    }
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    defaultColor: 0xffffff,
    defaultRoughness: 0.78,
    defaultMetalness: 0.12,
  };
}

function buildTileInterior(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);

  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gNoise = createPeriodicNoiseGrid(32, 5521);
    const tile = 64;

    ctx.fillStyle = '#182026';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = 'rgb(60,60,60)';
    bctx.fillRect(0, 0, size, size);

    const bImg = ctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const md = mImg.data;

    for (let y = 0; y < size; y++) {
      const ly = y % tile;
      const ty = Math.floor(y / tile);
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const lx = x % tile;
        const tx = Math.floor(x / tile);
        const u = x / size;
        const isGrout = lx < 2 || lx >= tile - 2 || ly < 2 || ly >= tile - 2;
        const idx = (y * size + x) * 4;
        if (isGrout) {
          bd[idx] = 22;
          bd[idx + 1] = 28;
          bd[idx + 2] = 34;
          bd[idx + 3] = 255;
          md[idx] = 60;
          md[idx + 1] = 60;
          md[idx + 2] = 60;
          md[idx + 3] = 255;
        } else {
          const alt = (tx + ty) % 2 === 0;
          const n = samplePeriodic(gNoise, 32, u, v);
          const s = (alt ? 54 : 66) + (n - 0.5) * 16;
          bd[idx] = Math.round(s * 0.92);
          bd[idx + 1] = Math.round(s * 1.04);
          bd[idx + 2] = Math.round(s * 1.12);
          bd[idx + 3] = 255;
          md[idx] = Math.round(180 + (n - 0.5) * 28);
          md[idx + 1] = Math.round(180 + (n - 0.5) * 28);
          md[idx + 2] = Math.round(180 + (n - 0.5) * 28);
          md[idx + 3] = 255;
        }
      }
    }
    ctx.putImageData(bImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);
  }

  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xb0c0cc,
    defaultRoughness: 0.54,
    defaultMetalness: 0.2,
    defaultBumpScale: 0.022,
  };
}

function buildContactShadow(): THREE.CanvasTexture | null {
  const c = createCanvas(128, 128);
  if (!c) return null;
  const [canvas, ctx] = c;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(3, 6, 10, 0.78)');
  grad.addColorStop(0.62, 'rgba(3, 6, 10, 0.38)');
  grad.addColorStop(1, 'rgba(3, 6, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function buildSnowPacked(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gA = createPeriodicNoiseGrid(16, 4111);
    const gB = createPeriodicNoiseGrid(32, 7717);
    const bImg = ctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const md = mImg.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n = samplePeriodic(gA, 16, u, v) * 0.65 + samplePeriodic(gB, 32, u, v) * 0.35;
        const wind = Math.sin((u * 3 + v * 1.4) * Math.PI * 2) * 0.04;
        const s = 178 + (n - 0.5 + wind) * 44;
        const idx = (y * size + x) * 4;
        bd[idx] = Math.round(Math.min(238, Math.max(128, s * 0.92)));
        bd[idx + 1] = Math.round(Math.min(244, Math.max(138, s * 0.97)));
        bd[idx + 2] = Math.round(Math.min(252, Math.max(154, s * 1.06)));
        bd[idx + 3] = 255;
        const bv = Math.round(Math.min(255, Math.max(0, 140 + (n - 0.5) * 90)));
        md[idx] = bv;
        md[idx + 1] = bv;
        md[idx + 2] = bv;
        md[idx + 3] = 255;
      }
    }
    ctx.putImageData(bImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);
  }
  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xdce8f4,
    defaultRoughness: 0.88,
    defaultMetalness: 0.04,
    defaultBumpScale: 0.032,
  };
}

function buildSnowDrift(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gA = createPeriodicNoiseGrid(12, 9103);
    const bImg = ctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const md = mImg.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n = samplePeriodic(gA, 12, u, v);
        const ridge = Math.sin((u * 2.0 + n * 0.6) * Math.PI * 2) * 0.5 + 0.5;
        const s = 198 + (ridge - 0.5) * 32 + (n - 0.5) * 18;
        const idx = (y * size + x) * 4;
        bd[idx] = Math.round(Math.min(246, Math.max(150, s * 0.94)));
        bd[idx + 1] = Math.round(Math.min(250, Math.max(162, s * 0.98)));
        bd[idx + 2] = Math.round(Math.min(255, Math.max(178, s * 1.04)));
        bd[idx + 3] = 255;
        const bv = Math.round(Math.min(255, Math.max(0, 128 + (ridge - 0.5) * 120)));
        md[idx] = bv;
        md[idx + 1] = bv;
        md[idx + 2] = bv;
        md[idx + 3] = 255;
      }
    }
    ctx.putImageData(bImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);
  }
  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xeaf2fa,
    defaultRoughness: 0.92,
    defaultMetalness: 0.02,
    defaultBumpScale: 0.04,
  };
}

function buildFrostedConcrete(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gA = createPeriodicNoiseGrid(16, 2243);
    const gB = createPeriodicNoiseGrid(32, 6199);
    const bImg = ctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const md = mImg.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n = samplePeriodic(gA, 16, u, v) * 0.6 + samplePeriodic(gB, 32, u, v) * 0.4;
        const frost = n > 0.64 ? 38 : 0;
        const s = 92 + (n - 0.5) * 34 + frost;
        const seam = x % 64 < 2 || y % 64 < 2 ? -24 : 0;
        const idx = (y * size + x) * 4;
        bd[idx] = Math.round(Math.min(230, Math.max(30, (s + seam) * 0.88)));
        bd[idx + 1] = Math.round(Math.min(236, Math.max(36, (s + seam) * 0.96)));
        bd[idx + 2] = Math.round(Math.min(248, Math.max(46, (s + seam) * 1.08)));
        bd[idx + 3] = 255;
        const bv = Math.round(Math.min(255, Math.max(0, 128 + (n - 0.5) * 110 + seam)));
        md[idx] = bv;
        md[idx + 1] = bv;
        md[idx + 2] = bv;
        md[idx + 3] = 255;
      }
    }
    ctx.putImageData(bImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);
  }
  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x8ea2b6,
    defaultRoughness: 0.78,
    defaultMetalness: 0.12,
    defaultBumpScale: 0.036,
  };
}

function buildPolishedSlate(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gNoise = createPeriodicNoiseGrid(12, 9311);
    const bImg = ctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const md = mImg.data;
    const tile = 64;
    for (let y = 0; y < size; y++) {
      const ly = y % tile;
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const lx = x % tile;
        const u = x / size;
        const n = samplePeriodic(gNoise, 12, u, v);
        const vein = Math.pow(Math.max(0, Math.sin((u * 3.1 + v * 2.2 + n * 1.4) * Math.PI)), 8);
        const grout = lx < 2 || ly < 2;
        const s = grout ? 16 : 38 + n * 24 + vein * 34;
        const idx = (y * size + x) * 4;
        bd[idx] = Math.round(s * 0.85);
        bd[idx + 1] = Math.round(s * 0.98);
        bd[idx + 2] = Math.round(s * 1.08);
        bd[idx + 3] = 255;
        const mv = grout ? 60 : Math.round(170 + vein * 20);
        md[idx] = mv; md[idx + 1] = mv; md[idx + 2] = mv; md[idx + 3] = 255;
      }
    }
    ctx.putImageData(bImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);
  }
  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x7a92a4,
    defaultRoughness: 0.22,
    defaultMetalness: 0.14,
    defaultBumpScale: 0.015,
  };
}

function buildOfficeCarpet(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gFine = createPeriodicNoiseGrid(48, 7213);
    const gMacro = createPeriodicNoiseGrid(8, 3541);
    const bImg = ctx.createImageData(size, size);
    const mImg = bctx.createImageData(size, size);
    const bd = bImg.data;
    const md = mImg.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const n = samplePeriodic(gFine, 48, u, v) * 0.65 + samplePeriodic(gMacro, 8, u, v) * 0.35;
        const s = 42 + n * 24;
        const idx = (y * size + x) * 4;
        bd[idx] = Math.round(s * 0.9);
        bd[idx + 1] = Math.round(s * 0.98);
        bd[idx + 2] = Math.round(s * 1.1);
        bd[idx + 3] = 255;
        const mv = Math.round(110 + n * 70);
        md[idx] = mv; md[idx + 1] = mv; md[idx + 2] = mv; md[idx + 3] = 255;
      }
    }
    ctx.putImageData(bImg, 0, 0);
    bctx.putImageData(mImg, 0, 0);
  }
  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x627080,
    defaultRoughness: 0.94,
    defaultMetalness: 0.02,
    defaultBumpScale: 0.028,
  };
}

function buildWalnutWood(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const gGrain = createPeriodicNoiseGrid(16, 4871);
    const slats = 16;
    const sw = size / slats;
    for (let i = 0; i < slats; i++) {
      const shade = 0.85 + samplePeriodic(gGrain, 16, i / slats, 0.3) * 0.3;
      const r = Math.round(122 * shade);
      const g = Math.round(74 * shade);
      const b = Math.round(38 * shade);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(i * sw, 0, sw - 2, size);
      ctx.fillStyle = '#1d120a';
      ctx.fillRect(i * sw + sw - 2, 0, 2, size);
      bctx.fillStyle = 'rgb(200,200,200)';
      bctx.fillRect(i * sw, 0, sw - 2, size);
      bctx.fillStyle = 'rgb(40,40,40)';
      bctx.fillRect(i * sw + sw - 2, 0, 2, size);
    }
  }
  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0xd0a276,
    defaultRoughness: 0.58,
    defaultMetalness: 0.06,
    defaultBumpScale: 0.036,
  };
}

function buildBrushedMetal(): TextureSet {
  const size = 256;
  const base = createCanvas(size, size);
  const bump = createCanvas(size, size);
  if (base && bump) {
    const [, ctx] = base;
    const [, bctx] = bump;
    const rand = makeRng(6421);
    ctx.fillStyle = '#4e5b68';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = 'rgb(128,128,128)';
    bctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const v = Math.round(68 + rand() * 34);
      ctx.fillStyle = `rgba(${v},${v + 8},${v + 16},0.45)`;
      ctx.fillRect(0, y, size, 1);
      const bv = Math.round(108 + rand() * 44);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, size, 1);
    }
  }
  return {
    map: base ? toTexture(base[0], true) : null,
    bumpMap: bump ? toTexture(bump[0], false) : null,
    defaultColor: 0x8ea0b2,
    defaultRoughness: 0.34,
    defaultMetalness: 0.78,
    defaultBumpScale: 0.02,
  };
}

const BUILDERS: Record<MaterialKey, () => TextureSet> = {
  asphaltWet: buildAsphaltWet,
  corrugatedSteel: buildCorrugatedSteel,
  chainLink: buildChainLink,
  weatheredBrick: buildWeatheredBrick,
  peelingPlaster: buildPeelingPlaster,
  agedStone: buildAgedStone,
  wornWoodPlank: buildWornWoodPlank,
  cobbleAlley: buildCobbleAlley,
  pouredConcrete: buildPouredConcrete,
  metalGrating: buildMetalGrating,
  rollingShutter: buildRollingShutter,
  hazardTrim: buildHazardTrim,
  tileInterior: buildTileInterior,
  snowPacked: buildSnowPacked,
  snowDrift: buildSnowDrift,
  frostedConcrete: buildFrostedConcrete,
  polishedSlate: buildPolishedSlate,
  officeCarpet: buildOfficeCarpet,
  walnutWood: buildWalnutWood,
  brushedMetal: buildBrushedMetal,
};

function attachWetPuddleShader(
  mat: THREE.MeshStandardMaterial,
  timeUniform: { value: number },
): void {
  mat.customProgramCacheKey = () => 'wet-puddle-asphalt-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPuddleTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPuddleWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vPuddleWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uPuddleTime;
varying vec3 vPuddleWorldPos;

float puddleHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float puddleNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = puddleHash(i);
  float b = puddleHash(i + vec2(1.0, 0.0));
  float c = puddleHash(i + vec2(0.0, 1.0));
  float d = puddleHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float computePuddleMask(vec2 wp) {
  float n = puddleNoise(wp * 0.11) * 0.62 + puddleNoise(wp * 0.29 + vec2(13.7, 7.3)) * 0.28 + puddleNoise(wp * 0.64) * 0.10;
  return smoothstep(0.47, 0.69, n);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float wetPuddleMask = computePuddleMask(vPuddleWorldPos.xz);
diffuseColor.rgb *= mix(1.0, 0.56, wetPuddleMask * 0.86);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.06, wetPuddleMask);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (wetPuddleMask > 0.02) {
  vec2 cell = floor(vPuddleWorldPos.xz * 0.85);
  vec2 local = fract(vPuddleWorldPos.xz * 0.85) - 0.5;
  float seed = puddleHash(cell);
  float phase = fract(uPuddleTime * (0.48 + seed * 0.28) + seed * 6.2831);
  vec2 center = vec2(puddleHash(cell + 1.7) - 0.5, puddleHash(cell + 4.3) - 0.5) * 0.42;
  vec2 dVec = local - center;
  float dist = length(dVec) + 0.0001;
  float ring = sin((dist - phase * 0.55) * 34.0) * exp(-abs(dist - phase * 0.55) * 18.0) * (1.0 - phase);
  vec2 ripXZ = (dVec / dist) * ring * 0.095 * wetPuddleMask;
  vec3 ripView = normalize((viewMatrix * vec4(ripXZ.x, 1.0, ripXZ.y, 0.0)).xyz);
  vec3 flatNormal = normalize(mix(normal, nonPerturbedNormal, wetPuddleMask * 0.92));
  normal = normalize(mix(flatNormal, ripView, wetPuddleMask * 0.55));
}`,
      );
  };
}

// Module-level base texture cache shared across compound switches & mission restarts.
const globalPbrBaseCache = new Map<string, Promise<THREE.Texture | null>>();
let globalTextureLoader: THREE.TextureLoader | null = null;

function getGlobalTextureLoader(): THREE.TextureLoader | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (!globalTextureLoader) {
    globalTextureLoader = new THREE.TextureLoader();
  }
  return globalTextureLoader;
}

function loadGlobalBasePbrTexture(
  url: string,
  srgb: boolean,
): Promise<THREE.Texture | null> {
  const loader = getGlobalTextureLoader();
  if (!loader) return Promise.resolve(null);
  const existing = globalPbrBaseCache.get(url);
  if (existing) return existing;

  const promise = new Promise<THREE.Texture | null>((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 2;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        resolve(tex);
      },
      undefined,
      () => {
        // Graceful procedural fallback when texture file is unavailable
        resolve(null);
      },
    );
  });
  globalPbrBaseCache.set(url, promise);
  return promise;
}

export function createMaterialRegistry(): MaterialRegistry {
  const sets = new Map<MaterialKey, TextureSet>();
  const repeatCache = new Map<string, THREE.CanvasTexture>();
  const ownedTextures: THREE.Texture[] = [];
  const pbrRepeatCache = new Map<string, THREE.Texture>();
  const sharedMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const pendingLoads: Promise<void>[] = [];
  const contactShadow = buildContactShadow();
  if (contactShadow) ownedTextures.push(contactShadow);

  const timeUniform = { value: 0 };
  const loader = getGlobalTextureLoader();
  let disposed = false;

  const getPbrRepeatTexture = (
    url: string,
    base: THREE.Texture,
    rx: number,
    ry: number,
  ): THREE.Texture => {
    if (rx === 1 && ry === 1) return base;
    const key = `${url}:${rx}x${ry}`;
    const cached = pbrRepeatCache.get(key);
    if (cached) return cached;
    const clone = base.clone();
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.RepeatWrapping;
    clone.repeat.set(rx, ry);
    clone.needsUpdate = true;
    pbrRepeatCache.set(key, clone);
    ownedTextures.push(clone);
    return clone;
  };

  const applyPbrSet = (
    mat: THREE.MeshStandardMaterial,
    assets: PbrAssetPaths,
    repeatX = 1,
    repeatY = 1,
    normalScale = assets.defaultNormalScale ?? 0.72,
    useAlphaMap = Boolean(assets.opacity),
  ) => {
    if (!loader || disposed) return;

    const colorP = loadGlobalBasePbrTexture(assets.color, true);
    const normalP = assets.normal
      ? loadGlobalBasePbrTexture(assets.normal, false)
      : Promise.resolve(null);
    const roughP = assets.roughness
      ? loadGlobalBasePbrTexture(assets.roughness, false)
      : Promise.resolve(null);
    const metalP = assets.metalness
      ? loadGlobalBasePbrTexture(assets.metalness, false)
      : Promise.resolve(null);
    const alphaP =
      useAlphaMap && assets.opacity
        ? loadGlobalBasePbrTexture(assets.opacity, false)
        : Promise.resolve(null);

    // Apply all maps atomically so each material triggers at most ONE needsUpdate / recompile.
    const loadPromise = Promise.all([colorP, normalP, roughP, metalP, alphaP]).then(
      ([colorTex, normalTex, roughTex, metalTex, alphaTex]) => {
        if (disposed) return;
        let changed = false;
        if (colorTex) {
          mat.map = getPbrRepeatTexture(assets.color, colorTex, repeatX, repeatY);
          changed = true;
        }
        if (normalTex && assets.normal) {
          mat.normalMap = getPbrRepeatTexture(assets.normal, normalTex, repeatX, repeatY);
          mat.normalScale.set(normalScale, normalScale);
          mat.bumpMap = null;
          changed = true;
        }
        if (roughTex && assets.roughness) {
          mat.roughnessMap = getPbrRepeatTexture(assets.roughness, roughTex, repeatX, repeatY);
          mat.roughness = 1.0;
          changed = true;
        }
        if (metalTex && assets.metalness) {
          mat.metalnessMap = getPbrRepeatTexture(assets.metalness, metalTex, repeatX, repeatY);
          changed = true;
        }
        if (alphaTex && assets.opacity) {
          mat.alphaMap = getPbrRepeatTexture(assets.opacity, alphaTex, repeatX, repeatY);
          mat.alphaTest = 0.28;
          mat.transparent = true;
          changed = true;
        }
        if (changed) {
          mat.needsUpdate = true;
        }
      },
    );
    pendingLoads.push(loadPromise);
  };

  const getSet = (key: MaterialKey): TextureSet => {
    let set = sets.get(key);
    if (!set) {
      set = BUILDERS[key]();
      sets.set(key, set);
      if (set.map) ownedTextures.push(set.map);
      if (set.bumpMap) ownedTextures.push(set.bumpMap);
      if (set.roughnessMap) ownedTextures.push(set.roughnessMap);
      if (set.alphaMap) ownedTextures.push(set.alphaMap);
    }
    return set;
  };

  const withRepeat = (
    key: MaterialKey,
    slot: 'map' | 'bumpMap' | 'roughnessMap' | 'alphaMap',
    tex: THREE.CanvasTexture | null | undefined,
    rx: number,
    ry: number,
  ): THREE.CanvasTexture | null => {
    if (!tex) return null;
    if (rx === 1 && ry === 1) return tex;
    const cacheKey = `${key}:${slot}:${rx}x${ry}`;
    const cached = repeatCache.get(cacheKey);
    if (cached) return cached;
    const clone = tex.clone();
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.RepeatWrapping;
    clone.repeat.set(rx, ry);
    clone.needsUpdate = true;
    repeatCache.set(cacheKey, clone);
    ownedTextures.push(clone);
    return clone;
  };

  return {
    createSurfaceMaterial(
      key: MaterialKey,
      options: SurfaceMaterialOptions = {},
    ): THREE.MeshStandardMaterial {
      const set = getSet(key);
      const rx = options.repeatX ?? 1;
      const ry = options.repeatY ?? 1;
      const resolvedColor = options.color ?? set.defaultColor;
      const resolvedRoughness = options.roughness ?? set.defaultRoughness;
      const resolvedMetalness = options.metalness ?? set.defaultMetalness;
      const resolvedBump = options.bumpScale ?? set.defaultBumpScale ?? 0.04;
      const resolvedTransparent = options.transparent ?? set.transparent ?? false;
      const resolvedOpacity = options.opacity ?? 1;
      const resolvedSide = options.side ?? set.side ?? THREE.FrontSide;
      const assets = options.pbrVariant
        ? PBR_EXTRA_ASSETS[options.pbrVariant]
        : PBR_MATERIAL_ASSETS[key];
      const resolvedNormalScale = options.normalScale ?? assets?.defaultNormalScale ?? '';
      const sharedKey = options.shared
        ? `${key}|${String(resolvedColor)}|${rx}x${ry}|${resolvedRoughness}|${resolvedMetalness}|${resolvedBump}|${resolvedNormalScale}|${resolvedTransparent ? 1 : 0}|${resolvedOpacity}|${resolvedSide}|${options.wetPuddles ? 1 : 0}|${options.pbrVariant ?? ''}`
        : null;
      if (sharedKey) {
        const cached = sharedMatCache.get(sharedKey);
        if (cached) return cached;
      }

      const map = withRepeat(key, 'map', set.map, rx, ry);
      const bumpMap = withRepeat(key, 'bumpMap', set.bumpMap, rx, ry);
      const roughnessMap = withRepeat(key, 'roughnessMap', set.roughnessMap, rx, ry);
      const alphaMap = withRepeat(key, 'alphaMap', set.alphaMap, rx, ry);

      const mat = new THREE.MeshStandardMaterial({
        color: resolvedColor,
        ...(map ? { map } : {}),
        ...(bumpMap
          ? { bumpMap, bumpScale: resolvedBump }
          : {}),
        ...(roughnessMap ? { roughnessMap } : {}),
        ...(alphaMap ? { alphaMap } : {}),
        roughness: resolvedRoughness,
        metalness: resolvedMetalness,
        transparent: resolvedTransparent,
        opacity: resolvedOpacity,
        side: resolvedSide,
      });

      if (options.wetPuddles) {
        attachWetPuddleShader(mat, timeUniform);
      }

      if (assets) {
        const useAlpha = key === 'chainLink';
        applyPbrSet(mat, assets, rx, ry, options.normalScale ?? assets.defaultNormalScale, useAlpha);
      }

      if (sharedKey) {
        sharedMatCache.set(sharedKey, mat);
      }

      return mat;
    },

    applyPbrSet,

    getContactShadowTexture(): THREE.CanvasTexture | null {
      return contactShadow;
    },

    updateTime(elapsedSeconds: number): void {
      timeUniform.value = elapsedSeconds;
    },

    whenReady(): Promise<void> {
      if (pendingLoads.length === 0) return Promise.resolve();
      return Promise.all(pendingLoads).then(() => {});
    },

    dispose(): void {
      disposed = true;
      for (const tex of ownedTextures) {
        tex.dispose();
      }
      ownedTextures.length = 0;
      pendingLoads.length = 0;
      pbrRepeatCache.clear();
      sharedMatCache.clear();
      repeatCache.clear();
      sets.clear();
    },
  };
}
