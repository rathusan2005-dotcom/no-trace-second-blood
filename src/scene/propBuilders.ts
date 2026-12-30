import * as THREE from 'three';
import type { CutawayLayer, PropDef, PropKind } from '../types/compound';
import { PBR_EXTRA_ASSETS, type MaterialRegistry } from './materials';

export function isExplosiveDrumProp(
  p: Pick<PropDef, 'kind' | 'color' | 'explosive'>,
): boolean {
  if (p.kind === 'propaneTank') return true;
  if (p.kind !== 'oilDrum') return false;
  if (p.explosive === true) return true;
  if (p.explosive === false) return false;
  const hex = (p.color || '').replace('#', '');
  if (hex.length !== 6) return false;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;
  return r >= 85 && r > g * 1.25 && r > b * 1.25;
}

export const ALL_PROP_KINDS: readonly PropKind[] = [
  'container',
  'car',
  'van',
  'dumpster',
  'locker',
  'crate',
  'desk',
  'fencePost',
  'lightPole',
  'roofUnit',
  'pew',
  'altar',
  'pillar',
  'candleCluster',
  'confessional',
  'woodenWardrobe',
  'jerseyBarrier',
  'serverRack',
  'bayShutter',
  'boardedWindow',
  'pillarRail',
  'bridgeRail',
  'oilDrum',
  'palletStack',
  'bollard',
  'hazardDecal',
  'rug',
  'paperScatter',
  'oilStain',
  'generator',
  'breaker',
  'bodyBag',
  'cellSlab',
  'snowDrift',
  'pineTree',
  'snowplow',
  'snowcat',
  'propaneTank',
  'corkboard',
  'rangeTarget',
  'sandbagWall',
  'barbedWireFence',
  'weaponRack',
  'medKit',
  'tempDisplay',
  'guardBooth',
  'barrierArm',
  'oisSuv',
  'oisLogoWall',
  'receptionDesk',
  'turnstile',
  'cubicleDesk',
  'conferenceTable',
  'officeSofa',
  'vossDesk',
  'upsCore',
  'elevatorBank',
] as const;

const stencilTextureCache = new Map<string, THREE.CanvasTexture>();
let cachedBayHazardTexture: THREE.CanvasTexture | null = null;
let cachedBayHeaderTexture: THREE.CanvasTexture | null = null;
let cachedCrateLabelTexture: THREE.CanvasTexture | null = null;
let cachedOisLogoTexture: THREE.CanvasTexture | null = null;

function getOisLogoTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedOisLogoTexture) return cachedOisLogoTexture;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const cx = c.getContext('2d');
  if (cx) {
    cx.clearRect(0, 0, 512, 192);
    cx.fillStyle = '#e8fbff';
    cx.font = 'bold 132px ui-sans-serif, system-ui, sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText('OIS', 256, 88);
    cx.fillStyle = 'rgba(150, 232, 248, 0.85)';
    cx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    cx.fillText('LEVEL 42 · INTERNAL SECURITY', 256, 158);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cachedOisLogoTexture = t;
  return t;
}

const STENCIL_SUBLINES: Record<string, string> = {
  'OIS-04': 'SECTOR 04 // RESTRICTED CARGO',
  SECURE: 'CLASS-A CONTAINMENT',
  'BERTH 04': 'HARBOR OPS // NO ACCESS',
  OIS: 'INTERNAL SECURITY',
};

function getStencilDecalTexture(text: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = stencilTextureCache.get(text);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 160);
    // Crisp corner tactical brackets
    ctx.strokeStyle = 'rgba(236, 246, 255, 0.86)';
    ctx.lineWidth = 4;
    const b = 18;
    const m = 12;
    ctx.beginPath();
    ctx.moveTo(m, m + b); ctx.lineTo(m, m); ctx.lineTo(m + b, m);
    ctx.moveTo(512 - m - b, m); ctx.lineTo(512 - m, m); ctx.lineTo(512 - m, m + b);
    ctx.moveTo(m, 160 - m - b); ctx.lineTo(m, 160 - m); ctx.lineTo(m + b, 160 - m);
    ctx.moveTo(512 - m - b, 160 - m); ctx.lineTo(512 - m, 160 - m); ctx.lineTo(512 - m, 160 - m - b);
    ctx.stroke();

    // Bold stenciled title
    ctx.fillStyle = 'rgba(244, 250, 255, 0.96)';
    ctx.font = 'bold 84px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 70);

    // Narrow horizontal stencil-bridge cut through letters for industrial realism
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(42, 67, 428, 5);
    ctx.globalCompositeOperation = 'source-over';

    // Divider bar & micro-code subline
    ctx.fillStyle = 'rgba(232, 244, 252, 0.78)';
    ctx.fillRect(58, 114, 396, 3);
    ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(224, 238, 248, 0.84)';
    ctx.fillText(STENCIL_SUBLINES[text] ?? 'RESTRICTED // OIS LOGISTICS', 256, 136);

    // Subtle weathered paint distress flecks
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 48; i++) {
      const fx = ((i * 73 + text.length * 19) % 440) + 36;
      const fy = ((i * 41 + text.length * 37) % 120) + 20;
      ctx.fillRect(fx, fy, 3 + (i % 4), 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  stencilTextureCache.set(text, tex);
  return tex;
}

function getBayShutterHazardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedBayHazardTexture) return cachedBayHazardTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#12161b';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#e3a528';
    for (let i = -64; i < 576; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 64);
      ctx.lineTo(i + 22, 64);
      ctx.lineTo(i + 54, 0);
      ctx.lineTo(i + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
    // Crisp top safety border line
    ctx.fillStyle = '#f2c44c';
    ctx.fillRect(0, 0, 512, 5);
    ctx.fillStyle = 'rgba(12, 16, 20, 0.32)';
    for (let i = 0; i < 60; i++) {
      ctx.fillRect((i * 37) % 512, (i * 19) % 64, 5, 3);
    }
  }
  cachedBayHazardTexture = new THREE.CanvasTexture(canvas);
  cachedBayHazardTexture.colorSpace = THREE.SRGBColorSpace;
  cachedBayHazardTexture.wrapS = THREE.RepeatWrapping;
  cachedBayHazardTexture.anisotropy = 4;
  return cachedBayHazardTexture;
}

function getBayHeaderStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedBayHeaderTexture) return cachedBayHeaderTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 96);
    ctx.fillStyle = 'rgba(14, 19, 25, 0.72)';
    ctx.fillRect(36, 12, 440, 72);
    ctx.strokeStyle = 'rgba(240, 192, 64, 0.9)';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 12, 440, 72);
    ctx.fillStyle = 'rgba(244, 249, 255, 0.95)';
    ctx.font = 'bold 40px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BAY 04 // KEEP CLEAR', 256, 50);
  }
  cachedBayHeaderTexture = new THREE.CanvasTexture(canvas);
  cachedBayHeaderTexture.colorSpace = THREE.SRGBColorSpace;
  cachedBayHeaderTexture.anisotropy = 4;
  return cachedBayHeaderTexture;
}

function getCrateLabelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedCrateLabelTexture) return cachedCrateLabelTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    // Semi-translucent amber packing tape strips across center seam
    ctx.fillStyle = 'rgba(198, 152, 86, 0.72)';
    ctx.fillRect(0, 110, 256, 36);
    ctx.fillRect(112, 0, 32, 256);
    ctx.strokeStyle = 'rgba(128, 92, 42, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 110, 256, 36);

    // Off-white shipping manifest label
    ctx.fillStyle = 'rgba(232, 236, 240, 0.92)';
    ctx.fillRect(28, 22, 132, 78);
    ctx.strokeStyle = '#182026';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 22, 132, 78);

    // Label header & handling text
    ctx.fillStyle = '#14191e';
    ctx.font = 'bold 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('OIS CARGO', 38, 42);
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('FRAGILE // SEC-4', 38, 56);

    // Crisp barcode bars
    for (let x = 38; x < 148; x += 6) {
      const bw = x % 12 === 0 ? 4 : 2;
      ctx.fillRect(x, 64, bw, 28);
    }

    // Dual up-arrows stencil in lower corner
    ctx.fillStyle = 'rgba(236, 244, 248, 0.8)';
    for (const ax of [190, 218]) {
      ctx.beginPath();
      ctx.moveTo(ax, 178);
      ctx.lineTo(ax - 9, 194);
      ctx.lineTo(ax - 3, 194);
      ctx.lineTo(ax - 3, 214);
      ctx.lineTo(ax + 3, 214);
      ctx.lineTo(ax + 3, 194);
      ctx.lineTo(ax + 9, 194);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(178, 220, 52, 4);
  }
  cachedCrateLabelTexture = new THREE.CanvasTexture(canvas);
  cachedCrateLabelTexture.colorSpace = THREE.SRGBColorSpace;
  cachedCrateLabelTexture.anisotropy = 4;
  return cachedCrateLabelTexture;
}

function createSoftHeadlightConeMaterial(colorHex: number, opacity = 0.12): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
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
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float vert = smoothstep(0.0, 0.48, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.7);
        float alpha = vert * edge * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export interface PropBuildContext {
  materials: MaterialRegistry;
  registerCutaway: (
    obj: THREE.Object3D,
    mat: THREE.Material,
    buildingId?: string,
    layer?: CutawayLayer,
    baseOpacity?: number,
  ) => void;
  addInkEdges: (
    mesh: THREE.Mesh,
    buildingId?: string,
    layer?: CutawayLayer,
    opacity?: number,
  ) => void;
  registerHidingDoor?: (propId: string, kind: 'lid' | 'door', pivots: THREE.Object3D[]) => void;
  registerGenerator?: (propId: string, bodyPivot: THREE.Object3D, exhaustLocalPos: THREE.Vector3) => void;
  registerBreaker?: (
    propId: string,
    leverPivot: THREE.Object3D,
    ledMat: THREE.MeshBasicMaterial,
    sparkLocalPos: THREE.Vector3,
  ) => void;
  registerSpinner?: (obj: THREE.Object3D, speed: number) => void;
  registerCandleFlame?: (obj: THREE.Object3D, baseY: number) => void;
}

export function buildPropVisual(p: PropDef, ctx: PropBuildContext): THREE.Group {
  const baseY =
    (p.y ?? 0) + ((p.y ?? 0) > 0.1 && p.cutawayLayer === 'upperFloor' ? 0.02 : 0);

  const group = new THREE.Group();
  group.name = `prop-${p.id}`;
  group.position.set(p.x, baseY, p.z);
  group.rotation.y = p.rotationY ?? 0;

  const nonShadowKinds = new Set<PropKind>([
    'oilDrum',
    'palletStack',
    'pew',
    'candleCluster',
    'bollard',
    'hazardDecal',
    'bridgeRail',
    'pillarRail',
    'fencePost',
    'desk',
    'boardedWindow',
    'bayShutter',
    'roofUnit',
    'rug',
    'paperScatter',
    'oilStain',
    'bodyBag',
    'tempDisplay',
    'snowDrift',
    'oisLogoWall',
    'turnstile',
    'elevatorBank',
    'officeSofa',
  ]);
  const propCastsShadow = !nonShadowKinds.has(p.kind);
  const isStatic = !(p.buildingId && p.cutawayLayer && p.cutawayLayer !== 'always');

  const reg = (
    mesh: THREE.Mesh,
    mat: THREE.Material,
    inkOpacity = 0.86,
    baseOpacity = 1,
    castShadow = propCastsShadow,
    receiveShadow = true,
  ) => {
    mesh.castShadow = castShadow && propCastsShadow;
    mesh.receiveShadow = receiveShadow;
    ctx.registerCutaway(mesh, mat, p.buildingId, p.cutawayLayer, baseOpacity);
    if (inkOpacity > 0) {
      ctx.addInkEdges(mesh, p.buildingId, p.cutawayLayer, inkOpacity);
    }
    group.add(mesh);
    return mesh;
  };

  switch (p.kind) {
    case 'container': {
      const stacks = p.height > 3.5 ? 2 : 1;
      const singleH = p.height / stacks;
      const postMat = new THREE.MeshStandardMaterial({
        color: 0x161d24,
        roughness: 0.72,
        metalness: 0.45,
      });
      const bandMat = new THREE.MeshStandardMaterial({
        color: p.accentColor ?? 0xc8a464,
        roughness: 0.78,
        metalness: 0.15,
      });
      for (let i = 0; i < stacks; i++) {
        const y0 = i * singleH;
        const bodyMat = ctx.materials.createSurfaceMaterial(
          p.material ?? 'corrugatedSteel',
          {
            color: p.color,
            repeatX: Math.max(1, Math.round(Math.max(p.width, p.depth) / 3)),
            repeatY: 1,
            roughness: 0.68,
            metalness: 0.34,
            bumpScale: 0.08,
            shared: isStatic,
          },
        );
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(p.width, singleH - 0.04, p.depth),
          bodyMat,
        );
        body.position.y = y0 + singleH / 2;
        reg(body, bodyMat, 0.92);

        // Corner casting posts for crisp shipping-container silhouette
        const postSize = 0.22;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const post = new THREE.Mesh(
              new THREE.BoxGeometry(postSize, singleH - 0.02, postSize),
              postMat,
            );
            post.position.set(
              sx * (p.width / 2 - postSize * 0.4),
              y0 + singleH / 2,
              sz * (p.depth / 2 - postSize * 0.4),
            );
            reg(post, postMat, 0.5, 1, false, false);
          }
        }

        // Subtle horizontal stencil stripe
        const longAlongX = p.width >= p.depth;
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(
            longAlongX ? p.width * 0.52 : p.width + 0.03,
            0.22,
            longAlongX ? p.depth + 0.03 : p.depth * 0.52,
          ),
          bandMat,
        );
        stripe.position.y = y0 + singleH * 0.62;
        reg(stripe, bandMat, 0, 1, false, false);

        if (p.stencilText) {
          const stencilTex = getStencilDecalTexture(p.stencilText);
          if (stencilTex) {
            const decalMat = new THREE.MeshBasicMaterial({
              map: stencilTex,
              color: new THREE.Color(0xf0f7ff).multiplyScalar(1.18),
              transparent: true,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -2,
              polygonOffsetUnits: -2,
            });
            const span = longAlongX ? p.width : p.depth;
            const decalW = Math.min(span * 0.72, 4.6);
            const decalH = decalW * 0.3;
            const decalGeo = new THREE.PlaneGeometry(decalW, decalH);
            if (longAlongX) {
              const front = new THREE.Mesh(decalGeo, decalMat);
              front.position.set(0, y0 + singleH * 0.48, p.depth / 2 + 0.03);
              const back = new THREE.Mesh(decalGeo, decalMat);
              back.position.set(0, y0 + singleH * 0.48, -p.depth / 2 - 0.03);
              back.rotation.y = Math.PI;
              group.add(front, back);
            } else {
              const east = new THREE.Mesh(decalGeo, decalMat);
              east.position.set(p.width / 2 + 0.03, y0 + singleH * 0.48, 0);
              east.rotation.y = Math.PI / 2;
              const west = new THREE.Mesh(decalGeo, decalMat);
              west.position.set(-p.width / 2 - 0.03, y0 + singleH * 0.48, 0);
              west.rotation.y = -Math.PI / 2;
              group.add(east, west);
            }

            // Crisp roof-top stencil for top-down orthographic readability
            if (i === stacks - 1) {
              const topW = Math.min(span * 0.66, 4.2);
              const topH = Math.min((longAlongX ? p.depth : p.width) * 0.68, topW * 0.36);
              const topDecal = new THREE.Mesh(
                new THREE.PlaneGeometry(topW, topH),
                decalMat,
              );
              topDecal.rotation.x = -Math.PI / 2;
              if (!longAlongX) {
                topDecal.rotation.z = Math.PI / 2;
              }
              topDecal.position.set(0, y0 + singleH - 0.01, 0);
              topDecal.castShadow = false;
              group.add(topDecal);
            }
          }
        }
      }
      break;
    }

    case 'car': {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.26,
        metalness: 0.62,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x0c141c,
        roughness: 0.12,
        metalness: 0.88,
      });
      const wheelMat = new THREE.MeshStandardMaterial({
        color: 0x0d1014,
        roughness: 0.85,
        metalness: 0.15,
      });
      const longAlongX = p.width >= p.depth;
      const chassisH = p.height * 0.52;

      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, chassisH, p.depth),
        bodyMat,
      );
      chassis.position.y = 0.22 + chassisH / 2;
      reg(chassis, bodyMat, 0.9);

      // Hood & bumper trim
      const hood = new THREE.Mesh(
        new THREE.BoxGeometry(
          longAlongX ? p.width * 0.34 : p.width * 0.88,
          0.08,
          longAlongX ? p.depth * 0.88 : p.depth * 0.34,
        ),
        bodyMat,
      );
      hood.position.set(
        longAlongX ? -p.width * 0.3 : 0,
        0.22 + chassisH + 0.04,
        longAlongX ? 0 : -p.depth * 0.3,
      );
      reg(hood, bodyMat, 0.45, 1, false, false);

      // Tapered greenhouse cabin
      const cabinW = longAlongX ? p.width * 0.52 : p.width * 0.84;
      const cabinD = longAlongX ? p.depth * 0.84 : p.depth * 0.52;
      const cabinH = p.height * 0.42;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(cabinW, cabinH, cabinD),
        glassMat,
      );
      cabin.position.y = 0.22 + chassisH + cabinH / 2;
      reg(cabin, glassMat, 0.85, 1, true, false);

      // Subtle glossy roof cap
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(cabinW * 0.86, 0.06, cabinD * 0.9),
        bodyMat,
      );
      roof.position.y = 0.22 + chassisH + cabinH + 0.02;
      reg(roof, bodyMat, 0.5, 1, false, false);

      // Four wheel cylinders
      const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10);
      if (longAlongX) wheelGeo.rotateX(Math.PI / 2);
      else wheelGeo.rotateZ(Math.PI / 2);
      const axOff = (longAlongX ? p.width : p.depth) * 0.32;
      const trOff = (longAlongX ? p.depth : p.width) * 0.46;
      for (const s1 of [-1, 1]) {
        for (const s2 of [-1, 1]) {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(
            longAlongX ? s1 * axOff : s2 * trOff,
            0.28,
            longAlongX ? s2 * trOff : s1 * axOff,
          );
          reg(w, wheelMat, 0, 1, false, false);
        }
      }

      // Crimson brake bar + HDR warm headlights + subtle ground light spill
      const tailColor = new THREE.Color(p.accentColor ?? '#ff424e').multiplyScalar(1.9);
      const tailMat = new THREE.MeshBasicMaterial({ color: tailColor });
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(
          longAlongX ? 0.08 : p.width * 0.72,
          0.14,
          longAlongX ? p.depth * 0.72 : 0.08,
        ),
        tailMat,
      );
      tail.position.set(
        longAlongX ? p.width / 2 + 0.03 : 0,
        0.58,
        longAlongX ? 0 : p.depth / 2 + 0.03,
      );
      reg(tail, tailMat, 0, 1, false, false);

      const headColor = new THREE.Color(0xffd292).multiplyScalar(1.9);
      const headMat = new THREE.MeshBasicMaterial({ color: headColor });
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(
          longAlongX ? 0.07 : p.width * 0.66,
          0.11,
          longAlongX ? p.depth * 0.66 : 0.07,
        ),
        headMat,
      );
      head.position.set(
        longAlongX ? -p.width / 2 - 0.02 : 0,
        0.56,
        longAlongX ? 0 : -p.depth / 2 - 0.02,
      );
      reg(head, headMat, 0, 1, false, false);

      // Soft forward amber headlight spill decal on wet asphalt (06/board inspo)
      const beamMat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0xffb55e) } },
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
            float along = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
            float spread = 1.0 - abs(vUv.x - 0.5) * 2.0;
            float side = smoothstep(0.0, 0.45, spread);
            float alpha = along * side * 0.24;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beamLen = 5.4;
      const beamW = longAlongX ? p.depth * 1.9 : p.width * 1.9;
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(beamW, beamLen), beamMat);
      beam.rotation.x = -Math.PI / 2;
      if (longAlongX) {
        beam.rotation.z = -Math.PI / 2;
        beam.position.set(-p.width / 2 - beamLen * 0.5 + 0.2, 0.04, 0);
      } else {
        beam.position.set(0, 0.04, -p.depth / 2 - beamLen * 0.5 + 0.2);
      }
      group.add(beam);

      // Real non-shadow-casting SpotLight headlight (preserves 60 FPS budget)
      const headSpot = new THREE.SpotLight(
        0xffe0ad,
        38,
        14,
        Math.PI * 0.25,
        0.72,
        1.6,
      );
      headSpot.name = `headlight-spot-${p.id}`;
      headSpot.castShadow = false;
      const spotTarget = new THREE.Object3D();
      if (longAlongX) {
        headSpot.position.set(-p.width / 2 - 0.05, 0.58, 0);
        spotTarget.position.set(-p.width / 2 - 9.5, 0.05, 0);
      } else {
        headSpot.position.set(0, 0.58, -p.depth / 2 - 0.05);
        spotTarget.position.set(0, 0.05, -p.depth / 2 - 9.5);
      }
      group.add(headSpot, spotTarget);
      headSpot.target = spotTarget;

      // Two soft volumetric 3D headlight beam cones (left & right headlamps)
      const coneLen = 5.8;
      const coneGeo = new THREE.ConeGeometry(1.18, coneLen, 16, 1, true);
      coneGeo.translate(0, -coneLen * 0.5, 0);
      const coneMat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0xffd99c) } },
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
            float vert = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
            float edge = pow(abs(dot(vNormalView, vViewDir)), 1.7);
            float alpha = vert * edge * 0.12;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const coneDown = new THREE.Vector3(0, -1, 0);
      const coneDir = longAlongX
        ? new THREE.Vector3(-1, -0.1, 0).normalize()
        : new THREE.Vector3(0, -0.1, -1).normalize();
      const coneQuat = new THREE.Quaternion().setFromUnitVectors(coneDown, coneDir);
      const lampOffsets = [-0.26, 0.26];
      for (const frac of lampOffsets) {
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.quaternion.copy(coneQuat);
        if (longAlongX) {
          cone.position.set(-p.width / 2 - 0.04, 0.56, frac * p.depth);
        } else {
          cone.position.set(frac * p.width, 0.56, -p.depth / 2 - 0.04);
        }
        group.add(cone);
      }
      break;
    }

    case 'van': {
      const vanMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.48,
        metalness: 0.36,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x0c141c,
        roughness: 0.14,
        metalness: 0.85,
      });
      const rackMat = new THREE.MeshStandardMaterial({
        color: 0x161d24,
        roughness: 0.62,
        metalness: 0.55,
      });

      const bodyH = p.height - 0.24;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, bodyH, p.depth),
        vanMat,
      );
      body.position.y = 0.24 + bodyH / 2;
      reg(body, vanMat, 0.9);

      // Front windshield recess (along -X)
      const wind = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, bodyH * 0.4, p.depth * 0.82),
        glassMat,
      );
      wind.position.set(-p.width / 2 - 0.01, 0.24 + bodyH * 0.68, 0);
      reg(wind, glassMat, 0.5, 1, false, false);

      // Roof utility rack bars
      for (const rx of [-p.width * 0.22, 0, p.width * 0.22]) {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.12, p.depth * 0.82),
          rackMat,
        );
        bar.position.set(rx, p.height + 0.06, 0);
        reg(bar, rackMat, 0, 1, false, false);
      }

      // Dual bright crimson taillights (HDR triggers wide soft bloom diffusion)
      const tailMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xff3b47).multiplyScalar(1.9),
      });
      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.3), tailMat);
      tailL.position.set(p.width / 2 + 0.03, 0.88, -0.62);
      const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.3), tailMat);
      tailR.position.set(p.width / 2 + 0.03, 0.88, 0.62);
      reg(tailL, tailMat, 0, 1, false, false);
      reg(tailR, tailMat, 0, 1, false, false);
      break;
    }

    case 'dumpster': {
      const mat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'corrugatedSteel',
        { color: p.color, roughness: 0.78, metalness: 0.28, bumpScale: 0.035 },
      );
      const binH = p.height * 0.84;
      const bin = new THREE.Mesh(new THREE.BoxGeometry(p.width, binH, p.depth), mat);
      bin.position.y = binH / 2;
      reg(bin, mat, 0.9);

      // Top steel lip rim
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0x161f26,
        roughness: 0.72,
        metalness: 0.4,
      });
      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(p.width + 0.12, 0.1, p.depth + 0.12),
        rimMat,
      );
      rim.position.y = binH + 0.02;
      reg(rim, rimMat, 0.7, 1, false, false);

      // Split angled lids inside hinge pivots so they flip upward when hiding a body
      const lidMat = new THREE.MeshStandardMaterial({
        color: 0x11181e,
        roughness: 0.82,
      });
      const lidW = p.width * 0.48;
      const lidPivots: THREE.Object3D[] = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * p.width * 0.48, p.height * 0.92, 0);
        const lid = new THREE.Mesh(
          new THREE.BoxGeometry(lidW, p.height * 0.14, p.depth + 0.06),
          lidMat,
        );
        lid.position.set(-s * lidW * 0.5, 0, 0);
        lid.rotation.z = s * -0.05;
        lid.castShadow = false;
        lid.receiveShadow = true;
        ctx.registerCutaway(lid, lidMat, p.buildingId, p.cutawayLayer, 1);
        ctx.addInkEdges(lid, p.buildingId, p.cutawayLayer, 0.85);
        pivot.add(lid);
        group.add(pivot);
        lidPivots.push(pivot);
      }
      ctx.registerHidingDoor?.(p.id, 'lid', lidPivots);
      break;
    }

    case 'locker': {
      const mat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.54,
        metalness: 0.46,
      });
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        mat,
      );
      body.position.y = p.height / 2;
      reg(body, mat, 0.9);

      // Hinged front door pivoted along left vertical front edge
      const doorPivot = new THREE.Group();
      doorPivot.position.set(-p.width * 0.48, p.height / 2, p.depth / 2 + 0.015);
      const doorMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.48,
        metalness: 0.5,
      });
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.92, p.height * 0.92, 0.05),
        doorMat,
      );
      door.position.set(p.width * 0.46, 0, 0.01);
      door.castShadow = false;
      ctx.registerCutaway(door, doorMat, p.buildingId, p.cutawayLayer, 1);
      ctx.addInkEdges(door, p.buildingId, p.cutawayLayer, 0.72);
      doorPivot.add(door);

      // Louvered vent strip & handle recess attached to door
      const louverMat = new THREE.MeshStandardMaterial({
        color: 0x121920,
        roughness: 0.7,
        metalness: 0.4,
      });
      const louver = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.62, p.height * 0.18, 0.03),
        louverMat,
      );
      louver.position.set(p.width * 0.46, p.height * 0.22, 0.035);
      ctx.registerCutaway(louver, louverMat, p.buildingId, p.cutawayLayer, 1);
      doorPivot.add(louver);

      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.18, 0.05),
        louverMat,
      );
      handle.position.set(p.width * 0.82, -0.02, 0.045);
      doorPivot.add(handle);

      group.add(doorPivot);
      ctx.registerHidingDoor?.(p.id, 'door', [doorPivot]);

      // Hiding Spot teal status beacon bar
      const trimMat = new THREE.MeshBasicMaterial({
        color: p.accentColor ?? '#6ce0f5',
      });
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.72, 0.07, p.depth * 0.72),
        trimMat,
      );
      trim.position.y = p.height + 0.03;
      reg(trim, trimMat, 0, 1, false, false);
      break;
    }

    case 'crate': {
      const woodMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'wornWoodPlank',
        { color: p.color, roughness: 0.86, metalness: 0.06, shared: isStatic },
      );
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        woodMat,
      );
      body.position.y = p.height / 2;
      reg(body, woodMat, 0.88);

      // Corner reinforcement battens / metal strapping
      const strapMat = new THREE.MeshStandardMaterial({
        color: 0x1b2126,
        roughness: 0.65,
        metalness: 0.45,
      });
      const strapA = new THREE.Mesh(
        new THREE.BoxGeometry(p.width + 0.03, p.height + 0.02, 0.08),
        strapMat,
      );
      strapA.position.y = p.height / 2;
      const strapB = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, p.height + 0.02, p.depth + 0.03),
        strapMat,
      );
      strapB.position.y = p.height / 2;
      reg(strapA, strapMat, 0, 1, false, false);
      reg(strapB, strapMat, 0, 1, false, false);

      // Procedural packing tape & shipping manifest label decals
      const crateLabelTex = getCrateLabelTexture();
      if (crateLabelTex) {
        const labelMat = new THREE.MeshStandardMaterial({
          map: crateLabelTex,
          roughness: 0.72,
          metalness: 0.04,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const topLabel = new THREE.Mesh(
          new THREE.PlaneGeometry(p.width * 0.92, p.depth * 0.92),
          labelMat,
        );
        topLabel.rotation.x = -Math.PI / 2;
        topLabel.position.set(0, p.height + 0.012, 0);
        reg(topLabel, labelMat, 0, 1, false, true);

        const frontLabel = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(p.width * 0.85, 1.05), Math.min(p.height * 0.82, 0.9)),
          labelMat,
        );
        frontLabel.position.set(0, p.height * 0.52, p.depth / 2 + 0.016);
        reg(frontLabel, labelMat, 0, 1, false, false);
      }
      break;
    }

    case 'desk': {
      const deskMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.62,
        metalness: 0.26,
      });
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, 0.12, p.depth),
        deskMat,
      );
      top.position.y = p.height - 0.06;
      reg(top, deskMat, 0.85);

      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(p.width * 0.22, p.height - 0.12, p.depth * 0.86),
          deskMat,
        );
        leg.position.set(s * (p.width * 0.36), (p.height - 0.12) / 2, 0);
        reg(leg, deskMat, 0.72);
      }

      // Dual glowing monitors (03 inspo, HDR for soft screen glow)
      const screenMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#ff4238').multiplyScalar(1.9),
      });
      const mainScreen = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(0.95, p.width * 0.56), 0.42, 0.08),
        screenMat,
      );
      mainScreen.position.set(-p.width * 0.1, p.height + 0.26, -0.15);
      reg(mainScreen, screenMat, 0, 1, false, false);

      const sideMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x4cc9f0).multiplyScalar(1.8),
      });
      const sideScreen = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.32, 0.07),
        sideMat,
      );
      sideScreen.position.set(p.width * 0.26, p.height + 0.21, -0.12);
      sideScreen.rotation.y = -0.32;
      reg(sideScreen, sideMat, 0, 1, false, false);
      break;
    }

    case 'lightPole': {
      const poleMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.55,
        metalness: 0.56,
      });
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.16, p.height, 8),
        poleMat,
      );
      pole.position.y = p.height / 2;
      reg(pole, poleMat, 0, 1, true, false);

      // Cantilevered lamp arm & industrial hood
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.14), poleMat);
      arm.position.set(0.3, p.height - 0.08, 0.1);
      reg(arm, poleMat, 0.5, 1, false, false);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 0.46), poleMat);
      hood.position.set(0.55, p.height - 0.1, 0.1);
      reg(hood, poleMat, 0.65, 1, false, false);

      const bulbMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#ffd996').multiplyScalar(1.9),
      });
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.32), bulbMat);
      bulb.position.set(0.55, p.height - 0.18, 0.1);
      reg(bulb, bulbMat, 0, 1, false, false);
      break;
    }

    case 'fencePost': {
      const postMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.58,
        metalness: 0.55,
      });
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, p.height, 6),
        postMat,
      );
      post.position.y = p.height / 2;
      reg(post, postMat, 0.45);
      break;
    }

    case 'roofUnit': {
      const unitMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'corrugatedSteel',
        { color: p.color, roughness: 0.72, metalness: 0.32, bumpScale: 0.025 },
      );
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        unitMat,
      );
      box.position.y = p.height / 2;
      reg(box, unitMat, 0.85);

      const shroudMat = new THREE.MeshStandardMaterial({
        color: 0x151d24,
        roughness: 0.65,
        metalness: 0.5,
      });
      const shroud = new THREE.Mesh(
        new THREE.CylinderGeometry(
          Math.min(p.width, p.depth) * 0.28,
          Math.min(p.width, p.depth) * 0.3,
          0.14,
          12,
        ),
        shroudMat,
      );
      shroud.position.y = p.height + 0.07;
      reg(shroud, shroudMat, 0.6, 1, false, false);

      // Spinning cross-blade fan inside the rooftop HVAC shroud
      const fanGroup = new THREE.Group();
      fanGroup.position.y = p.height + 0.12;
      const fanRadius = Math.min(p.width, p.depth) * 0.24;
      const bladeMat = new THREE.MeshStandardMaterial({
        color: 0x0b1015,
        roughness: 0.6,
        metalness: 0.6,
      });
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(fanRadius * 2, 0.03, 0.08), bladeMat);
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, fanRadius * 2), bladeMat);
      fanGroup.add(bladeA, bladeB);
      group.add(fanGroup);
      ctx.registerSpinner?.(fanGroup, 2.2);
      break;
    }

    // --- TIER 1 KIT-OF-PARTS PROPS ---

    case 'pew': {
      const woodMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'wornWoodPlank',
        { color: p.color, roughness: 0.86, metalness: 0.04 },
      );
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, 0.1, p.depth * 0.72),
        woodMat,
      );
      seat.position.set(0, p.height * 0.46, 0.06);
      reg(seat, woodMat, 0.85);

      const back = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height * 0.56, 0.1),
        woodMat,
      );
      back.position.set(0, p.height * 0.72, -p.depth * 0.32);
      reg(back, woodMat, 0.85);

      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, p.height * 0.52, p.depth * 0.78),
          woodMat,
        );
        leg.position.set(sx * (p.width * 0.44), p.height * 0.26, 0);
        reg(leg, woodMat, 0.8);
      }
      break;
    }

    case 'altar': {
      const stoneMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'agedStone',
        { color: p.color, roughness: 0.9, metalness: 0.05 },
      );
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height * 0.22, p.depth),
        stoneMat,
      );
      base.position.y = p.height * 0.11;
      reg(base, stoneMat, 0.88);

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.86, p.height * 0.62, p.depth * 0.82),
        stoneMat,
      );
      plinth.position.y = p.height * 0.53;
      reg(plinth, stoneMat, 0.88);

      const clothMat = new THREE.MeshStandardMaterial({
        color: p.accentColor ?? '#6d1f26',
        roughness: 0.92,
      });
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.92, p.height * 0.16, p.depth * 0.88),
        clothMat,
      );
      cloth.position.y = p.height * 0.92;
      reg(cloth, clothMat, 0.7);
      break;
    }

    case 'pillar': {
      const mat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'agedStone',
        { color: p.color, roughness: 0.88, metalness: 0.06, shared: isStatic },
      );
      const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.86, p.height, p.depth * 0.86),
        mat,
      );
      shaft.position.y = p.height / 2;
      reg(shaft, mat, 0.9);

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, 0.28, p.depth),
        mat,
      );
      plinth.position.y = 0.14;
      reg(plinth, mat, 0.8);
      break;
    }

    case 'candleCluster': {
      const waxMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#ddd2b6',
        roughness: 0.7,
        metalness: 0.02,
      });
      const flameMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#ffb852').multiplyScalar(1.9),
      });
      const offsets: [number, number, number][] = [
        [0, 0.34, 0],
        [-0.14, 0.24, 0.1],
        [0.14, 0.28, -0.08],
      ];
      for (const [ox, ch, oz] of offsets) {
        const candle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.06, ch, 8),
          waxMat,
        );
        candle.position.set(ox, ch / 2, oz);
        reg(candle, waxMat, 0, 1, false, true);

        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.1, 6), flameMat);
        flame.position.set(ox, ch + 0.055, oz);
        reg(flame, flameMat, 0, 1, false, false);
        ctx.registerCandleFlame?.(flame, ch + 0.055);
      }
      break;
    }

    case 'confessional':
    case 'woodenWardrobe': {
      const woodMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'wornWoodPlank',
        { color: p.color, roughness: 0.84, metalness: 0.04, shared: isStatic },
      );
      const cabinet = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        woodMat,
      );
      cabinet.position.y = p.height / 2;
      reg(cabinet, woodMat, 0.9);

      // Hinged front door pivoted on left vertical edge
      const doorPivot = new THREE.Group();
      doorPivot.position.set(-p.width * 0.46, p.height / 2, p.depth / 2 + 0.015);
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.88, p.height * 0.88, 0.05),
        woodMat,
      );
      door.position.set(p.width * 0.44, 0, 0.01);
      door.castShadow = false;
      ctx.registerCutaway(door, woodMat, p.buildingId, p.cutawayLayer, 1);
      ctx.addInkEdges(door, p.buildingId, p.cutawayLayer, 0.72);
      doorPivot.add(door);

      const handleMat = new THREE.MeshStandardMaterial({
        color: 0x1e1812,
        roughness: 0.45,
        metalness: 0.7,
      });
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), handleMat);
      handle.position.set(p.width * 0.78, -0.04, 0.045);
      doorPivot.add(handle);

      group.add(doorPivot);
      ctx.registerHidingDoor?.(p.id, 'door', [doorPivot]);

      const trimMat = new THREE.MeshBasicMaterial({
        color: p.accentColor ?? '#6ce0f5',
      });
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.7, 0.06, p.depth * 0.7),
        trimMat,
      );
      trim.position.y = p.height + 0.03;
      reg(trim, trimMat, 0, 1, false, false);
      break;
    }

    case 'jerseyBarrier': {
      const mat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'pouredConcrete',
        { color: p.color, roughness: 0.88, metalness: 0.04 },
      );
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height * 0.44, p.depth),
        mat,
      );
      base.position.y = p.height * 0.22;
      reg(base, mat, 0.86);

      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height * 0.56, p.depth * 0.48),
        mat,
      );
      upper.position.y = p.height * 0.72;
      reg(upper, mat, 0.86);
      break;
    }

    case 'serverRack': {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.46,
        metalness: 0.58,
      });
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        bodyMat,
      );
      cab.position.y = p.height / 2;
      reg(cab, bodyMat, 0.9);

      const ledMat = new THREE.MeshBasicMaterial({
        color: p.accentColor ?? '#38d8f5',
      });
      for (const yFrac of [0.3, 0.52, 0.74]) {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(p.width * 0.72, 0.05, p.depth + 0.03),
          ledMat,
        );
        strip.position.y = p.height * yFrac;
        reg(strip, ledMat, 0, 1, false, false);
      }
      break;
    }

    case 'bayShutter': {
      const shutterMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'rollingShutter',
        {
          color: p.color,
          repeatX: Math.max(1, Math.round(p.width / 2)),
          repeatY: 1,
          roughness: 0.6,
          metalness: 0.42,
          shared: isStatic,
        },
      );
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        shutterMat,
      );
      panel.position.y = p.height / 2;
      reg(panel, shutterMat, 0.88, 1, true, true);

      // Side steel guide tracks
      const trackMat = new THREE.MeshStandardMaterial({
        color: 0x1e262d,
        roughness: 0.58,
        metalness: 0.55,
      });
      for (const sx of [-1, 1]) {
        const track = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, p.height + 0.12, p.depth + 0.06),
          trackMat,
        );
        track.position.set(sx * (p.width / 2 + 0.02), p.height / 2, 0);
        reg(track, trackMat, 0.65, 1, false, false);
      }

      // Procedural diagonal hazard stripe rail along lower lip & header stencil
      const hazTex = getBayShutterHazardTexture();
      if (hazTex) {
        const hazMat = new THREE.MeshStandardMaterial({
          map: hazTex,
          roughness: 0.62,
          metalness: 0.15,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const stripeH = Math.min(0.28, p.height * 0.34);
        const stripeGeo = new THREE.PlaneGeometry(p.width * 0.96, stripeH);
        const hazFront = new THREE.Mesh(stripeGeo, hazMat);
        hazFront.position.set(0, stripeH * 0.52, p.depth / 2 + 0.02);
        const hazBack = new THREE.Mesh(stripeGeo, hazMat);
        hazBack.position.set(0, stripeH * 0.52, -p.depth / 2 - 0.02);
        hazBack.rotation.y = Math.PI;
        reg(hazFront, hazMat, 0, 1, false, false);
        reg(hazBack, hazMat, 0, 1, false, false);
      }
      const headerTex = getBayHeaderStencilTexture();
      if (headerTex && p.height >= 0.65) {
        const headerMat = new THREE.MeshBasicMaterial({
          map: headerTex,
          color: new THREE.Color(0xf2f7fc).multiplyScalar(1.08),
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const headerW = Math.min(p.width * 0.78, 2.8);
        const headerH = Math.min(p.height * 0.44, headerW * 0.19);
        const headerFront = new THREE.Mesh(new THREE.PlaneGeometry(headerW, headerH), headerMat);
        headerFront.position.set(0, p.height * 0.74, p.depth / 2 + 0.025);
        reg(headerFront, headerMat, 0, 1, false, false);
      }
      break;
    }

    case 'boardedWindow': {
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x0b0f14,
        roughness: 0.9,
      });
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        frameMat,
      );
      frame.position.y = p.height / 2;
      reg(frame, frameMat, 0.8, 1, false, true);

      const plankMat = ctx.materials.createSurfaceMaterial('wornWoodPlank', {
        color: p.color,
      });
      for (let i = 0; i < 3; i++) {
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(p.width + 0.18, 0.22, p.depth + 0.08),
          plankMat,
        );
        plank.position.set(0, p.height * (0.24 + i * 0.26), 0.03);
        plank.rotation.z = (i - 1) * 0.07;
        reg(plank, plankMat, 0.72, 1, false, false);
      }
      break;
    }

    case 'pillarRail':
    case 'bridgeRail': {
      const railMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.55,
        metalness: 0.52,
      });
      const longAlongX = p.width >= p.depth;
      const span = longAlongX ? p.width : p.depth;
      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(
          longAlongX ? span : 0.08,
          0.08,
          longAlongX ? 0.08 : span,
        ),
        railMat,
      );
      topRail.position.y = p.height - 0.04;
      reg(topRail, railMat, 0.65);

      const midRail = new THREE.Mesh(
        new THREE.BoxGeometry(
          longAlongX ? span : 0.06,
          0.06,
          longAlongX ? 0.06 : span,
        ),
        railMat,
      );
      midRail.position.y = p.height * 0.52;
      reg(midRail, railMat, 0.5, 1, false, false);

      const postCount = Math.max(2, Math.round(span / 1.4) + 1);
      for (let i = 0; i < postCount; i++) {
        const t = postCount === 1 ? 0 : i / (postCount - 1) - 0.5;
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, p.height, 0.08),
          railMat,
        );
        post.position.set(
          longAlongX ? t * span : 0,
          p.height / 2,
          longAlongX ? 0 : t * span,
        );
        reg(post, railMat, 0.5, 1, false, false);
      }
      break;
    }

    case 'oilDrum': {
      const explosive = isExplosiveDrumProp(p);
      const drumMat = new THREE.MeshStandardMaterial({
        color: explosive ? (p.explosive ? p.color : '#b52a24') : p.color,
        emissive: explosive ? 0x3b0b08 : 0x000000,
        emissiveIntensity: explosive ? 0.25 : 0,
        roughness: explosive ? 0.45 : 0.58,
        metalness: 0.44,
      });
      const rad = Math.min(p.width, p.depth) * 0.48;
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad, p.height, 12),
        drumMat,
      );
      cyl.position.y = p.height / 2;
      reg(cyl, drumMat, 0.7);
      if (explosive) {
        const bandMat = new THREE.MeshBasicMaterial({ color: 0xf5c542 });
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(rad + 0.015, rad + 0.015, p.height * 0.14, 12),
          bandMat,
        );
        band.position.y = p.height * 0.56;
        reg(band, bandMat, 0, 1, false, false);

        const capMat = new THREE.MeshStandardMaterial({ color: 0xe03131, roughness: 0.4, metalness: 0.5 });
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(rad * 0.22, rad * 0.22, 0.09, 8),
          capMat,
        );
        cap.position.set(rad * 0.35, p.height + 0.04, 0);
        reg(cap, capMat, 0, 1, false, false);
      }
      break;
    }

    case 'palletStack': {
      const woodMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'wornWoodPlank',
        { color: p.color, roughness: 0.88, metalness: 0.02 },
      );
      const layers = Math.max(1, Math.min(5, Math.round(p.height / 0.18)));
      const lh = p.height / layers;
      for (let i = 0; i < layers; i++) {
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(p.width, lh * 0.72, p.depth),
          woodMat,
        );
        deck.position.y = i * lh + lh * 0.45;
        reg(deck, woodMat, 0.72);
      }
      break;
    }

    case 'bollard': {
      const ironMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.62,
        metalness: 0.62,
      });
      const rad = Math.min(p.width, p.depth) * 0.36;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.85, rad * 1.1, p.height, 10),
        ironMat,
      );
      post.position.y = p.height / 2;
      reg(post, ironMat, 0.75);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 1.25, rad * 1.0, 0.14, 10),
        ironMat,
      );
      cap.position.y = p.height - 0.07;
      reg(cap, ironMat, 0.65, 1, false, false);
      break;
    }

    case 'hazardDecal': {
      const hazMat = ctx.materials.createSurfaceMaterial('hazardTrim', {
        color: p.color ?? '#ffffff',
        repeatX: Math.max(1, Math.round(p.width / 1.4)),
        repeatY: 1,
        roughness: 0.84,
      });
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(p.width, p.depth),
        hazMat,
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.y = 0.022;
      reg(decal, hazMat, 0, 1, false, true);
      break;
    }

    case 'rug': {
      const rugMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#6d2e28',
        roughness: 0.94,
        metalness: 0.02,
      });
      const base = new THREE.Mesh(
        new THREE.PlaneGeometry(p.width, p.depth),
        rugMat,
      );
      base.rotation.x = -Math.PI / 2;
      base.position.y = 0.026;
      reg(base, rugMat, 0, 1, false, true);

      const borderMat = new THREE.MeshStandardMaterial({
        color: p.accentColor ?? '#c49658',
        roughness: 0.92,
        metalness: 0.04,
      });
      const inner = new THREE.Mesh(
        new THREE.PlaneGeometry(p.width * 0.82, p.depth * 0.78),
        borderMat,
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.029;
      reg(inner, borderMat, 0, 1, false, true);

      const center = new THREE.Mesh(
        new THREE.PlaneGeometry(p.width * 0.68, p.depth * 0.62),
        rugMat,
      );
      center.rotation.x = -Math.PI / 2;
      center.position.y = 0.031;
      reg(center, rugMat, 0, 1, false, true);
      break;
    }

    case 'paperScatter': {
      const paperMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#cfc7b4',
        roughness: 0.9,
        metalness: 0.0,
      });
      const sheetOffsets: [number, number, number, number, number][] = [
        [-0.32, -0.22, 0.32, 0.24, 0.28],
        [0.14, -0.28, 0.28, 0.22, -0.45],
        [-0.08, 0.06, 0.34, 0.24, 0.72],
        [0.3, 0.16, 0.26, 0.2, -0.18],
        [-0.26, 0.28, 0.3, 0.22, 1.12],
        [0.08, 0.3, 0.24, 0.18, -0.84],
      ];
      for (let i = 0; i < sheetOffsets.length; i++) {
        const [ox, oz, sw, sd, rot] = sheetOffsets[i];
        const sheet = new THREE.Mesh(
          new THREE.PlaneGeometry(sw, sd),
          paperMat,
        );
        sheet.rotation.x = -Math.PI / 2;
        sheet.rotation.z = rot;
        sheet.position.set(ox * p.width, 0.028 + i * 0.001, oz * p.depth);
        reg(sheet, paperMat, 0, 1, false, true);
      }
      break;
    }

    case 'oilStain': {
      const stainMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#0b1016',
        roughness: 0.16,
        metalness: 0.42,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      ctx.materials.applyPbrSet(stainMat, PBR_EXTRA_ASSETS.leak19, 1, 1, 0.5, false);
      const blobs: [number, number, number, number][] = [
        [0, 0, 0.48, 0.42],
        [0.24, -0.14, 0.3, 0.26],
        [-0.22, 0.18, 0.26, 0.22],
      ];
      for (const [ox, oz, rx, rz] of blobs) {
        const patch = new THREE.Mesh(new THREE.CircleGeometry(1, 10), stainMat);
        patch.rotation.x = -Math.PI / 2;
        patch.scale.set(p.width * rx, p.depth * rz, 1);
        patch.position.set(ox * p.width, 0.024, oz * p.depth);
        reg(patch, stainMat, 0, 0.68, false, true);
      }
      break;
    }

    case 'generator': {
      const skidMat = new THREE.MeshStandardMaterial({
        color: 0x161d22,
        roughness: 0.78,
        metalness: 0.45,
      });
      const skid = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, 0.14, p.depth),
        skidMat,
      );
      skid.position.y = 0.07;
      reg(skid, skidMat, 0.85);

      const bodyPivot = new THREE.Group();
      const bodyMat = ctx.materials.createSurfaceMaterial(
        p.material ?? 'corrugatedSteel',
        { color: p.color, roughness: 0.68, metalness: 0.4, bumpScale: 0.03 },
      );
      const bodyH = Math.max(0.5, p.height - 0.18);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.9, bodyH, p.depth * 0.9),
        bodyMat,
      );
      body.position.y = 0.14 + bodyH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      ctx.registerCutaway(body, bodyMat, p.buildingId, p.cutawayLayer, 1);
      ctx.addInkEdges(body, p.buildingId, p.cutawayLayer, 0.9);
      bodyPivot.add(body);

      const louverMat = new THREE.MeshStandardMaterial({
        color: 0x10161b,
        roughness: 0.8,
        metalness: 0.5,
      });
      const grille = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.72, bodyH * 0.46, p.depth * 0.94),
        louverMat,
      );
      grille.position.y = 0.14 + bodyH * 0.52;
      bodyPivot.add(grille);

      const pipeMat = new THREE.MeshStandardMaterial({
        color: 0x262f36,
        roughness: 0.5,
        metalness: 0.72,
      });
      const muffler = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, Math.min(p.width, p.depth) * 0.62, 10),
        pipeMat,
      );
      muffler.rotation.z = Math.PI / 2;
      muffler.position.set(0, 0.14 + bodyH + 0.12, -p.depth * 0.2);
      bodyPivot.add(muffler);

      const exhaustX = p.width * 0.22;
      const exhaustZ = -p.depth * 0.2;
      const exhaustTopY = 0.14 + bodyH + 0.58;
      const exhaustPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, 0.46, 8),
        pipeMat,
      );
      exhaustPipe.position.set(exhaustX, 0.14 + bodyH + 0.35, exhaustZ);
      bodyPivot.add(exhaustPipe);

      const ledMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#ffaa33').multiplyScalar(1.6),
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), ledMat);
      led.position.set(0, 0.14 + bodyH * 0.82, p.depth * 0.47);
      bodyPivot.add(led);

      group.add(bodyPivot);
      ctx.registerGenerator?.(p.id, bodyPivot, new THREE.Vector3(exhaustX, exhaustTopY, exhaustZ));
      break;
    }

    case 'breaker': {
      const boxMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.52,
        metalness: 0.58,
      });
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        boxMat,
      );
      box.position.y = p.height / 2;
      reg(box, boxMat, 0.9, 1, false, true);

      // Hazard yellow trim stripe across top edge
      const stripeMat = new THREE.MeshStandardMaterial({
        color: 0xd99b2e,
        roughness: 0.65,
      });
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(p.width + 0.02, 0.09, p.depth + 0.02),
        stripeMat,
      );
      stripe.position.y = p.height - 0.1;
      reg(stripe, stripeMat, 0, 1, false, false);

      // Conduit pipes top & bottom
      const pipeMat = new THREE.MeshStandardMaterial({
        color: 0x1a2229,
        roughness: 0.55,
        metalness: 0.65,
      });
      const conduit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6),
        pipeMat,
      );
      conduit.position.set(0, p.height + 0.25, 0);
      group.add(conduit);

      // Status LED (green powered -> dim red sabotaged)
      const ledMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#48e59a').multiplyScalar(1.6),
      });
      const alongX = p.width >= p.depth;
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? 0.14 : p.width + 0.05, 0.09, alongX ? p.depth + 0.05 : 0.14),
        ledMat,
      );
      led.position.set(0, p.height * 0.72, 0);
      group.add(led);

      // Pivoted heavy lever handle (starts angled UP +0.48 rad -> DOWN -0.65 rad when sabotaged)
      const leverPivot = new THREE.Group();
      leverPivot.position.set(
        alongX ? p.width * 0.34 : 0,
        p.height * 0.45,
        alongX ? 0 : p.depth * 0.34,
      );
      leverPivot.rotation.x = 0.48;
      const leverMat = new THREE.MeshStandardMaterial({
        color: 0xc83e3b,
        roughness: 0.45,
        metalness: 0.35,
      });
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), leverMat);
      lever.position.set(0, 0.14, 0);
      leverPivot.add(lever);
      group.add(leverPivot);

      ctx.registerBreaker?.(p.id, leverPivot, ledMat, new THREE.Vector3(0, p.height * 0.5, 0));
      break;
    }

    case 'bodyBag': {
      const bagMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#13181f',
        roughness: 0.42,
        metalness: 0.12,
      });
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, Math.max(0.18, p.height), p.depth),
        bagMat,
      );
      bag.position.y = Math.max(0.09, p.height * 0.5);
      reg(bag, bagMat, 0.85, 1, false, true);
      const zipMat = new THREE.MeshStandardMaterial({
        color: 0x6f7c88,
        roughness: 0.35,
        metalness: 0.72,
      });
      const zip = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.03, p.depth * 0.78),
        zipMat,
      );
      zip.position.set(0, Math.max(0.18, p.height) + 0.01, -p.depth * 0.06);
      reg(zip, zipMat, 0, 1, false, false);
      break;
    }

    case 'cellSlab': {
      const slabMat = ctx.materials.createSurfaceMaterial('frostedConcrete', {
        color: p.color ?? '#7d8fa2',
        roughness: 0.82,
      });
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        slabMat,
      );
      slab.position.y = p.height * 0.5;
      reg(slab, slabMat, 0.85);
      break;
    }

    case 'snowDrift': {
      const driftMat = ctx.materials.createSurfaceMaterial('snowDrift', {
        color: p.color ?? '#e8f1fa',
        roughness: 0.94,
        metalness: 0.02,
      });
      const mound = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        driftMat,
      );
      mound.position.y = p.height * 0.5;
      reg(mound, driftMat, 0, 1, false, true);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.76, p.height * 0.45, p.depth * 0.72),
        driftMat,
      );
      cap.position.y = p.height * 0.95;
      reg(cap, driftMat, 0, 1, false, true);
      break;
    }

    case 'pineTree': {
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x3b2c22,
        roughness: 0.92,
      });
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.24, Math.min(1.6, p.height * 0.3), 7),
        trunkMat,
      );
      trunk.position.y = Math.min(0.8, p.height * 0.15);
      reg(trunk, trunkMat, 0.7);

      const foliageMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#1e3536',
        roughness: 0.86,
      });
      const snowCapMat = new THREE.MeshStandardMaterial({
        color: 0xe2edf8,
        roughness: 0.92,
      });
      const radius = Math.max(0.9, Math.min(p.width, p.depth) * 0.5);
      const tiers = 3;
      for (let i = 0; i < tiers; i++) {
        const tierR = radius * (1 - i * 0.22);
        const tierH = p.height * (0.42 - i * 0.06);
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(tierR, tierH, 7),
          foliageMat,
        );
        const ty = p.height * (0.34 + i * 0.22);
        cone.position.y = ty;
        reg(cone, foliageMat, 0, 1, i === 0, true);

        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(tierR * 0.72, tierH * 0.34, 7),
          snowCapMat,
        );
        cap.position.y = ty + tierH * 0.34;
        reg(cap, snowCapMat, 0, 1, false, true);
      }
      break;
    }

    case 'snowplow': {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#d28a24',
        roughness: 0.58,
        metalness: 0.38,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x161d24,
        roughness: 0.7,
        metalness: 0.5,
      });
      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.82, p.height * 0.5, p.depth * 0.8),
        bodyMat,
      );
      chassis.position.y = p.height * 0.35;
      reg(chassis, bodyMat, 0.88);
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.72, p.height * 0.42, p.depth * 0.42),
        bodyMat,
      );
      cab.position.set(0, p.height * 0.78, -p.depth * 0.08);
      reg(cab, bodyMat, 0.88);
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 1.05, p.height * 0.38, 0.28),
        darkMat,
      );
      blade.position.set(0, p.height * 0.24, p.depth * 0.48);
      blade.rotation.y = 0.22;
      reg(blade, darkMat, 0.9);
      break;
    }

    case 'snowcat': {
      const hullMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#c8cfd6',
        roughness: 0.52,
        metalness: 0.35,
      });
      const treadMat = new THREE.MeshStandardMaterial({
        color: 0x141a20,
        roughness: 0.85,
        metalness: 0.4,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x8cc2e0,
        emissive: 0x2a4e66,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.6,
      });
      for (const sx of [-1, 1]) {
        const tread = new THREE.Mesh(
          new THREE.BoxGeometry(p.width * 0.24, p.height * 0.28, p.depth * 0.92),
          treadMat,
        );
        tread.position.set(sx * p.width * 0.38, p.height * 0.14, 0);
        reg(tread, treadMat, 0.9);
      }
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.72, p.height * 0.52, p.depth * 0.88),
        hullMat,
      );
      hull.position.y = p.height * 0.52;
      reg(hull, hullMat, 0.9);
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.66, p.height * 0.32, p.depth * 0.45),
        glassMat,
      );
      cab.position.set(0, p.height * 0.82, p.depth * 0.12);
      reg(cab, glassMat, 0.75);

      // Lightweight idling white headlights (emissive lenses + soft fresnel gradient cones; zero global SpotLight cost)
      const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf4f9ff).multiplyScalar(1.4) });
      const beamMat = createSoftHeadlightConeMaterial(0xe6f3ff, 0.16);
      for (const sx of [-0.62, 0.62]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), lensMat);
        lens.position.set(sx, p.height * 0.5, p.depth * 0.45);
        group.add(lens);

        const beamGeo = new THREE.ConeGeometry(1.1, 6.5, 10, 1, true);
        beamGeo.translate(0, -3.25, 0);
        beamGeo.rotateX(-Math.PI * 0.5);
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(sx, p.height * 0.48, p.depth * 0.46);
        beam.rotation.x = 0.12;
        group.add(beam);
      }
      break;
    }

    case 'propaneTank': {
      const tankMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#e03131',
        emissive: 0x6b1010,
        emissiveIntensity: 0.55,
        roughness: 0.36,
        metalness: 0.48,
      });
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(p.width * 0.46, p.width * 0.46, p.height * 0.86, 12),
        tankMat,
      );
      tank.position.y = p.height * 0.43;
      reg(tank, tankMat, 0.88);
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf5c542 });
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(p.width * 0.478, p.width * 0.478, p.height * 0.14, 12),
        stripeMat,
      );
      stripe.position.y = p.height * 0.56;
      reg(stripe, stripeMat, 0, 1, false, false);
      const hazardRingMat = new THREE.MeshBasicMaterial({
        color: 0xff6b2b,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const hazardRing = new THREE.Mesh(
        new THREE.RingGeometry(p.width * 0.58, p.width * 0.74, 24).rotateX(-Math.PI / 2),
        hazardRingMat,
      );
      hazardRing.position.y = 0.04;
      group.add(hazardRing);
      const collarMat = new THREE.MeshStandardMaterial({
        color: 0xd9a13a,
        roughness: 0.4,
        metalness: 0.6,
      });
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(p.width * 0.24, p.width * 0.24, p.height * 0.18, 8),
        collarMat,
      );
      collar.position.y = p.height * 0.9;
      reg(collar, collarMat, 0.75);
      break;
    }

    case 'corkboard': {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x2f251c, roughness: 0.75 });
      const corkMat = new THREE.MeshStandardMaterial({ color: p.color ?? '#8b633c', roughness: 0.92 });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth), frameMat);
      frame.position.y = p.height * 0.5;
      reg(frame, frameMat, 0.8, 1, false, true);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.9, p.height * 0.84, p.depth + 0.02),
        corkMat,
      );
      board.position.y = p.height * 0.5;
      reg(board, corkMat, 0, 1, false, true);
      const pinMat = new THREE.MeshBasicMaterial({ color: 0xe63946 });
      const redline = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.45, 0.04, p.depth + 0.04),
        pinMat,
      );
      redline.position.set(0.08, p.height * 0.56, 0);
      redline.rotation.z = 0.22;
      group.add(redline);
      break;
    }

    case 'rangeTarget': {
      const postMat = new THREE.MeshStandardMaterial({ color: 0x222930, roughness: 0.7 });
      const cardMat = new THREE.MeshStandardMaterial({ color: p.color ?? '#dfd8c8', roughness: 0.9 });
      const target = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, Math.max(0.08, p.depth)), cardMat);
      target.position.y = p.height * 0.55;
      reg(target, cardMat, 0.8);
      const bullMat = new THREE.MeshBasicMaterial({ color: 0xc92a2a });
      const bull = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.36, p.height * 0.24, Math.max(0.11, p.depth + 0.03)), bullMat);
      bull.position.y = p.height * 0.62;
      group.add(bull);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.85, 0.14, 0.25), postMat);
      stand.position.y = 0.07;
      reg(stand, postMat, 0.7);
      break;
    }

    case 'sandbagWall': {
      const bagMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#7d7764',
        roughness: 0.94,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height * 0.55, p.depth), bagMat);
      base.position.y = p.height * 0.275;
      reg(base, bagMat, 0.78);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.94, p.height * 0.45, p.depth * 0.82),
        bagMat,
      );
      top.position.y = p.height * 0.76;
      reg(top, bagMat, 0.78);
      break;
    }

    case 'barbedWireFence': {
      const wireMat = ctx.materials.createSurfaceMaterial('chainLink', {
        color: p.color ?? '#9bb0c2',
        repeatX: Math.max(1, Math.round(Math.max(p.width, p.depth) / 2)),
        repeatY: 1,
        opacity: 0.86,
      });
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, Math.max(0.1, p.depth)),
        wireMat,
      );
      panel.position.y = p.height * 0.5;
      reg(panel, wireMat, 0.55, 0.86, false, true);
      break;
    }

    case 'weaponRack': {
      const rackMat = new THREE.MeshStandardMaterial({ color: 0x222c36, roughness: 0.52, metalness: 0.58 });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth), rackMat);
      frame.position.y = p.height * 0.5;
      reg(frame, rackMat, 0.88);
      const accentMat = new THREE.MeshStandardMaterial({ color: 0x6c8094, roughness: 0.4, metalness: 0.75 });
      for (let i = -1; i <= 1; i++) {
        const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, p.height * 0.62, 0.1), accentMat);
        gun.position.set(i * p.width * 0.26, p.height * 0.55, p.depth * 0.52);
        reg(gun, accentMat, 0.6, 1, false, false);
      }
      break;
    }

    case 'medKit': {
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0xeaf0f5,
        emissive: 0x1a382c,
        emissiveIntensity: 0.3,
        roughness: 0.45,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth), boxMat);
      box.position.y = p.height * 0.5;
      reg(box, boxMat, 0.82, 1, false, true);
      const crossMat = new THREE.MeshBasicMaterial({ color: 0x38d97c });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.45, 0.04, p.depth * 0.16), crossMat);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.16, 0.04, p.depth * 0.45), crossMat);
      c1.position.y = p.height + 0.02;
      c2.position.y = p.height + 0.02;
      group.add(c1, c2);
      break;
    }

    case 'tempDisplay': {
      const bezelMat = new THREE.MeshStandardMaterial({ color: 0x10161e, roughness: 0.5, metalness: 0.6 });
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth), bezelMat);
      bezel.position.y = p.height * 0.5;
      reg(bezel, bezelMat, 0.8, 1, false, false);
      const screenMat = new THREE.MeshBasicMaterial({ color: 0x5be7ff });
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.82, p.height * 0.62, p.depth + 0.02),
        screenMat,
      );
      screen.position.y = p.height * 0.5;
      group.add(screen);
      break;
    }

    case 'guardBooth': {
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x3b4752, roughness: 0.85, metalness: 0.12 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(p.width, 0.24, p.depth), baseMat);
      base.position.y = 0.12;
      reg(base, baseMat, 0.85);

      const frameMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.62, metalness: 0.42 });
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.94, 0.96, p.depth * 0.94), frameMat);
      lowerWall.position.y = 0.72;
      reg(lowerWall, frameMat, 0.88);

      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x305868,
        emissive: 0xffb357,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.72,
      });
      const glass = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.88, 0.92, p.depth * 0.88), glassMat);
      glass.position.y = 1.66;
      reg(glass, glassMat, 0.78, 1, false, false);

      const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e2830, roughness: 0.7, metalness: 0.35 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(p.width + 0.36, 0.22, p.depth + 0.36), roofMat);
      roof.position.y = p.height - 0.11;
      reg(roof, roofMat, 0.92);

      const beaconMat = new THREE.MeshBasicMaterial({ color: p.accentColor ?? 0xff3b30 });
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), beaconMat);
      beacon.position.y = p.height + 0.08;
      group.add(beacon);
      break;
    }

    case 'barrierArm': {
      const pedMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.55, metalness: 0.35 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x161d24, roughness: 0.68, metalness: 0.45 });
      const longAlongX = p.width >= p.depth;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.08, 0.46), pedMat);
      ped.position.set(longAlongX ? -p.width * 0.44 : 0, 0.54, longAlongX ? 0 : -p.depth * 0.44);
      reg(ped, pedMat, 0.88, 1, false, true);

      const armSpan = longAlongX ? p.width : p.depth;
      const armSegments = Math.max(4, Math.round(armSpan / 0.7));
      const segLen = armSpan / armSegments;
      for (let i = 0; i < armSegments; i++) {
        const segMat = i % 2 === 0 ? pedMat : darkMat;
        const offset = -armSpan * 0.5 + segLen * (i + 0.5);
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(
            longAlongX ? segLen - 0.02 : 0.14,
            0.16,
            longAlongX ? 0.14 : segLen - 0.02,
          ),
          segMat,
        );
        seg.position.set(longAlongX ? offset : 0, 0.96, longAlongX ? 0 : offset);
        reg(seg, segMat, 0, 1, false, false);
      }
      break;
    }

    case 'oisSuv': {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: p.color,
        roughness: 0.34,
        metalness: 0.52,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x0b1219,
        roughness: 0.14,
        metalness: 0.86,
      });
      const wheelMat = new THREE.MeshStandardMaterial({
        color: 0x0c0f14,
        roughness: 0.88,
        metalness: 0.15,
      });
      const longAlongX = p.width >= p.depth;
      const chassisH = p.height * 0.48;
      const cabinH = p.height * 0.44;
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(p.width, chassisH, p.depth), bodyMat);
      chassis.position.y = 0.28 + chassisH * 0.5;
      reg(chassis, bodyMat, 0.92);

      const cabinW = longAlongX ? p.width * 0.68 : p.width * 0.88;
      const cabinD = longAlongX ? p.depth * 0.88 : p.depth * 0.68;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinD), glassMat);
      cabin.position.set(
        longAlongX ? -p.width * 0.08 : 0,
        0.28 + chassisH + cabinH * 0.5,
        longAlongX ? 0 : -p.depth * 0.08,
      );
      reg(cabin, glassMat, 0.86);

      const roofCap = new THREE.Mesh(
        new THREE.BoxGeometry(cabinW + 0.06, 0.12, cabinD + 0.06),
        bodyMat,
      );
      roofCap.position.set(
        cabin.position.x,
        0.28 + chassisH + cabinH + 0.05,
        cabin.position.z,
      );
      reg(roofCap, bodyMat, 0.84, 1, false, true);

      // Chunky tires
      const wxOff = longAlongX ? p.width * 0.34 : p.width * 0.46;
      const wzOff = longAlongX ? p.depth * 0.46 : p.depth * 0.34;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const w = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.46), wheelMat);
          w.position.set(sx * wxOff, 0.24, sz * wzOff);
          reg(w, wheelMat, 0.6, 1, false, true);
        }
      }

      // Headlights & taillights + soft volumetric fresnel headlight cones
      const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeef6ff).multiplyScalar(1.5) });
      const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd93232).multiplyScalar(1.7) });
      const coneGeo = new THREE.ConeGeometry(1.15, 4.6, 16, 1, true);
      const coneMat = createSoftHeadlightConeMaterial(0xdceeff, 0.13);
      for (const side of [-1, 1]) {
        const hl = new THREE.Mesh(
          new THREE.BoxGeometry(longAlongX ? 0.08 : 0.28, 0.16, longAlongX ? 0.28 : 0.08),
          headMat,
        );
        const tl = new THREE.Mesh(
          new THREE.BoxGeometry(longAlongX ? 0.08 : 0.3, 0.16, longAlongX ? 0.3 : 0.08),
          tailMat,
        );
        const cone = new THREE.Mesh(coneGeo, coneMat);
        if (longAlongX) {
          hl.position.set(p.width * 0.5 + 0.02, 0.56, side * p.depth * 0.3);
          tl.position.set(-p.width * 0.5 - 0.02, 0.62, side * p.depth * 0.32);
          cone.rotation.z = Math.PI / 2;
          cone.position.set(p.width * 0.5 + 2.3, 0.48, side * p.depth * 0.3);
        } else {
          hl.position.set(side * p.width * 0.3, 0.56, p.depth * 0.5 + 0.02);
          tl.position.set(side * p.width * 0.32, 0.62, -p.depth * 0.5 - 0.02);
          cone.rotation.x = -Math.PI / 2;
          cone.position.set(side * p.width * 0.3, 0.48, p.depth * 0.5 + 2.3);
        }
        group.add(hl, tl, cone);
      }

      // Crisp white OIS side stencil
      const stencilTex = getStencilDecalTexture(p.stencilText ?? 'OIS');
      if (stencilTex) {
        const dm = new THREE.MeshBasicMaterial({
          map: stencilTex,
          color: new THREE.Color(0xf0f7ff).multiplyScalar(1.18),
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const dg = new THREE.PlaneGeometry(1.5, 0.44);
        if (longAlongX) {
          const s1 = new THREE.Mesh(dg, dm);
          s1.position.set(-0.2, 0.68, p.depth / 2 + 0.03);
          const s2 = new THREE.Mesh(dg, dm);
          s2.position.set(-0.2, 0.68, -p.depth / 2 - 0.03);
          s2.rotation.y = Math.PI;
          group.add(s1, s2);
        } else {
          const s1 = new THREE.Mesh(dg, dm);
          s1.position.set(p.width / 2 + 0.03, 0.68, -0.2);
          s1.rotation.y = Math.PI / 2;
          const s2 = new THREE.Mesh(dg, dm);
          s2.position.set(-p.width / 2 - 0.03, 0.68, -0.2);
          s2.rotation.y = -Math.PI / 2;
          group.add(s1, s2);
        }
      }
      break;
    }

    case 'oisLogoWall': {
      const backMat = ctx.materials.createSurfaceMaterial('brushedMetal', {
        color: p.color ?? '#1e2833',
        roughness: 0.36,
        metalness: 0.72,
        shared: isStatic,
      });
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(p.width, p.height, p.depth),
        backMat,
      );
      back.position.y = p.height * 0.5;
      reg(back, backMat, 0.85, 1, false, true);

      const tex = getOisLogoTexture();
      if (tex) {
        const logoMat = new THREE.MeshBasicMaterial({
          map: tex,
          color: new THREE.Color(0x9eeeff).multiplyScalar(1.85),
          transparent: true,
          depthWrite: false,
        });
        const longAlongX = p.width >= p.depth;
        const signGeo = new THREE.PlaneGeometry(
          Math.max(1.8, (longAlongX ? p.width : p.depth) * 0.78),
          Math.max(0.9, p.height * 0.56),
        );
        const sign = new THREE.Mesh(signGeo, logoMat);
        if (longAlongX) {
          sign.position.set(0, p.height * 0.58, p.depth * 0.5 + 0.03);
        } else {
          sign.position.set(p.width * 0.5 + 0.03, p.height * 0.58, 0);
          sign.rotation.y = Math.PI / 2;
        }
        group.add(sign);
      }
      break;
    }

    case 'receptionDesk': {
      const counterMat = ctx.materials.createSurfaceMaterial('polishedSlate', {
        color: p.color ?? '#22303c',
        roughness: 0.25,
        metalness: 0.2,
        shared: isStatic,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth), counterMat);
      body.position.y = p.height * 0.5;
      reg(body, counterMat, 0.88);

      const ledMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#48e2f5').multiplyScalar(1.6),
      });
      const kick = new THREE.Mesh(
        new THREE.BoxGeometry(p.width + 0.04, 0.08, p.depth + 0.04),
        ledMat,
      );
      kick.position.y = 0.09;
      group.add(kick);

      const screenMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x52daf2).multiplyScalar(1.65),
      });
      for (const s of [-0.28, 0.28]) {
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.06), screenMat);
        mon.position.set(s * p.width, p.height + 0.22, -0.1);
        group.add(mon);
      }
      break;
    }

    case 'turnstile': {
      const steelMat = ctx.materials.createSurfaceMaterial('brushedMetal', {
        color: p.color ?? '#586c7e',
        roughness: 0.32,
        metalness: 0.82,
        shared: isStatic,
      });
      const padMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#48e2f5').multiplyScalar(1.65),
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x5ed2e8,
        roughness: 0.1,
        metalness: 0.5,
        transparent: true,
        opacity: 0.45,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth * 0.38), steelMat);
      base.position.y = p.height * 0.5;
      reg(base, steelMat, 0.82, 1, false, true);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.18), padMat);
      pad.position.set(p.width * 0.32, p.height + 0.02, 0);
      group.add(pad);
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.06, p.height * 0.72, p.depth * 0.55), glassMat);
      paddle.position.set(0, p.height * 0.44, p.depth * 0.34);
      group.add(paddle);
      break;
    }

    case 'cubicleDesk': {
      const partMat = ctx.materials.createSurfaceMaterial('officeCarpet', {
        color: p.color ?? '#3b4856',
        roughness: 0.92,
        metalness: 0.04,
        shared: isStatic,
      });
      const topMat = new THREE.MeshStandardMaterial({
        color: 0x687a8c,
        roughness: 0.58,
        metalness: 0.12,
      });
      // Opaque half-height divider wall (crouch cover)
      const divider = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, 0.14), partMat);
      divider.position.set(0, p.height * 0.5, -p.depth * 0.42);
      reg(divider, partMat, 0.85);
      const sideDiv = new THREE.Mesh(new THREE.BoxGeometry(0.12, p.height, p.depth * 0.65), partMat);
      sideDiv.position.set(-p.width * 0.46, p.height * 0.5, -p.depth * 0.14);
      reg(sideDiv, partMat, 0.8);

      const desk = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.92, 0.09, p.depth * 0.52), topMat);
      desk.position.set(0, 0.76, -p.depth * 0.12);
      reg(desk, topMat, 0.65, 1, false, true);

      const screenMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#62d4f0').multiplyScalar(1.55),
      });
      for (const ox of [-0.26, 0.26]) {
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.05), screenMat);
        mon.position.set(ox, 1.0, -p.depth * 0.24);
        group.add(mon);
      }

      const chairMat = new THREE.MeshStandardMaterial({ color: 0x222c36, roughness: 0.8 });
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), chairMat);
      chair.position.set(0.08, 0.24, p.depth * 0.28);
      reg(chair, chairMat, 0.55, 1, false, true);
      break;
    }

    case 'conferenceTable': {
      const topMat = new THREE.MeshStandardMaterial({
        color: 0x2c3f50,
        roughness: 0.16,
        metalness: 0.62,
      });
      const legMat = ctx.materials.createSurfaceMaterial('brushedMetal', {
        color: 0x546676,
        roughness: 0.35,
        metalness: 0.78,
        shared: isStatic,
      });
      const top = new THREE.Mesh(new THREE.BoxGeometry(p.width, 0.1, p.depth), topMat);
      top.position.y = p.height;
      reg(top, topMat, 0.82, 1, true, true);
      for (const sx of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, p.height, p.depth * 0.6), legMat);
        leg.position.set(sx * p.width, p.height * 0.5, 0);
        reg(leg, legMat, 0.5, 1, false, true);
      }
      const chairMat = new THREE.MeshStandardMaterial({ color: 0x24303a, roughness: 0.78 });
      const count = Math.max(2, Math.round(p.width / 1.25));
      for (let i = 0; i < count; i++) {
        const cx = -p.width * 0.4 + (i / Math.max(1, count - 1)) * p.width * 0.8;
        for (const sz of [-1, 1]) {
          const ch = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.42), chairMat);
          ch.position.set(cx, 0.26, sz * (p.depth * 0.68));
          reg(ch, chairMat, 0.4, 1, false, true);
        }
      }
      break;
    }

    case 'officeSofa': {
      const leatherMat = new THREE.MeshStandardMaterial({
        color: p.color ?? '#222b34',
        roughness: 0.68,
        metalness: 0.12,
      });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height * 0.5, p.depth * 0.85), leatherMat);
      seat.position.y = p.height * 0.25;
      reg(seat, leatherMat, 0.78, 1, false, true);
      const back = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height * 0.88, p.depth * 0.24), leatherMat);
      back.position.set(0, p.height * 0.44, -p.depth * 0.34);
      reg(back, leatherMat, 0.78, 1, false, true);
      // Side architectural planter accent
      const potMat = new THREE.MeshStandardMaterial({ color: 0x2c363e, roughness: 0.7 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x2b5944, roughness: 0.86 });
      const pot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.55), potMat);
      pot.position.set(p.width * 0.62, 0.26, -p.depth * 0.1);
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 6), leafMat);
      leaf.position.set(p.width * 0.62, 0.92, -p.depth * 0.1);
      group.add(pot, leaf);
      break;
    }

    case 'vossDesk': {
      const woodMat = ctx.materials.createSurfaceMaterial('walnutWood', {
        color: p.color ?? '#7a4b2a',
        roughness: 0.48,
        metalness: 0.08,
        shared: isStatic,
      });
      const top = new THREE.Mesh(new THREE.BoxGeometry(p.width, 0.14, p.depth), woodMat);
      top.position.y = p.height - 0.07;
      reg(top, woodMat, 0.88);
      for (const sz of [-0.36, 0.36]) {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.78, p.height - 0.14, p.depth * 0.18), woodMat);
        ped.position.set(0, (p.height - 0.14) * 0.5, sz * p.depth);
        reg(ped, woodMat, 0.75);
      }

      // Warm glowing amber brass desk lamp (signature focal light of Layer 3!)
      const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.28, metalness: 0.85 });
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10), brassMat);
      lampBase.position.set(-p.width * 0.15, p.height + 0.03, p.depth * 0.28);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 8), brassMat);
      stem.position.set(-p.width * 0.15, p.height + 0.22, p.depth * 0.28);
      const shadeMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffbe55).multiplyScalar(2.0),
      });
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 12), shadeMat);
      shade.position.set(-p.width * 0.15, p.height + 0.46, p.depth * 0.28);
      group.add(lampBase, stem, shade);

      // Highlighted Fort Mercer dossier folder
      const folderMat = new THREE.MeshStandardMaterial({
        color: 0xe8d5a8,
        emissive: 0x3b2810,
        emissiveIntensity: 0.35,
        roughness: 0.75,
      });
      const folder = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.54), folderMat);
      folder.position.set(p.width * 0.12, p.height + 0.025, -p.depth * 0.18);
      folder.rotation.y = 0.22;
      group.add(folder);
      const tabMat = new THREE.MeshBasicMaterial({ color: 0xd93832 });
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.1), tabMat);
      tab.position.set(p.width * 0.12 + 0.16, p.height + 0.028, -p.depth * 0.18 - 0.18);
      group.add(tab);
      break;
    }

    case 'upsCore': {
      const bodyMat = ctx.materials.createSurfaceMaterial('brushedMetal', {
        color: p.color ?? '#2b1a1c',
        roughness: 0.4,
        metalness: 0.72,
        shared: isStatic,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth), bodyMat);
      body.position.y = p.height * 0.5;
      reg(body, bodyMat, 0.92);

      const pipeMat = new THREE.MeshStandardMaterial({ color: 0xb83028, roughness: 0.38, metalness: 0.58 });
      for (const ox of [-0.3, 0.3]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, p.height * 0.9, 10), pipeMat);
        tank.position.set(ox * p.width, p.height * 0.45, p.depth * 0.5 + 0.14);
        reg(tank, pipeMat, 0.65, 1, false, true);
      }

      const warnMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#ff5226').multiplyScalar(1.9),
      });
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.86, 0.12, p.depth + 0.04),
        warnMat,
      );
      strip.position.y = p.height * 0.78;
      group.add(strip);

      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.26), warnMat);
      beacon.position.y = p.height + 0.09;
      group.add(beacon);

      const hazMat = ctx.materials.createSurfaceMaterial('hazardTrim', {
        color: '#ffffff',
        repeatX: 2,
        repeatY: 1,
      });
      const trim = new THREE.Mesh(new THREE.BoxGeometry(p.width + 0.04, 0.18, p.depth + 0.04), hazMat);
      trim.position.y = 0.09;
      group.add(trim);
      break;
    }

    case 'elevatorBank': {
      const frameMat = ctx.materials.createSurfaceMaterial('brushedMetal', {
        color: p.color ?? '#40505e',
        roughness: 0.32,
        metalness: 0.82,
        shared: isStatic,
      });
      const doorMat = new THREE.MeshStandardMaterial({
        color: 0x3a4a58,
        roughness: 0.26,
        metalness: 0.88,
      });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(p.width, p.height, p.depth), frameMat);
      frame.position.y = p.height * 0.5;
      reg(frame, frameMat, 0.85, 1, false, true);

      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(p.width + 0.04, p.height * 0.82, p.depth * 0.06),
        doorMat,
      );
      seam.position.set(0, p.height * 0.42, 0);
      group.add(seam);

      const indicatorMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.accentColor ?? '#48e2f5').multiplyScalar(1.75),
      });
      const header = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.35, 0.16, p.depth * 0.46),
        indicatorMat,
      );
      header.position.y = p.height * 0.92;
      group.add(header);
      break;
    }
  }

  return group;
}
