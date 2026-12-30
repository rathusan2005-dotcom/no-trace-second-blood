import * as THREE from 'three';
import type { CompoundData, PropDef, RectBounds } from '../types/compound';
import { PBR_EXTRA_ASSETS, type MaterialRegistry } from './materials';

export interface CompoundDecalsResult {
  root: THREE.Group;
  dispose(): void;
}

function makeRng(seedStr: string): () => number {
  let s = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    s ^= seedStr.charCodeAt(i);
    s = Math.imul(s, 16777619);
  }
  s = (s >>> 0) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildRadialFadeAlphaTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.82)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function buildFallbackManholeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#2c363f';
  ctx.fillRect(8, 8, size - 16, size - 16);
  ctx.strokeStyle = '#12181e';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  ctx.fillStyle = '#182026';
  for (let i = 20; i <= size - 28; i += 14) {
    ctx.fillRect(i, 12, 6, 8);
    ctx.fillRect(i, size - 20, 6, 8);
    ctx.fillRect(12, i, 8, 6);
    ctx.fillRect(size - 20, i, 8, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFallbackStripeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(220, 168, 56, 0.85)';
  for (let i = -64; i < 320; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 64);
    ctx.lineTo(i + 16, 64);
    ctx.lineTo(i + 48, 0);
    ctx.lineTo(i + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFallbackLeakTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(10,14,18,0.88)');
  grad.addColorStop(0.65, 'rgba(14,20,26,0.45)');
  grad.addColorStop(1, 'rgba(14,20,26,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function isInsideFootprint(
  x: number,
  z: number,
  fp: RectBounds,
  margin: number,
): boolean {
  return (
    x >= fp.minX - margin &&
    x <= fp.maxX + margin &&
    z >= fp.minZ - margin &&
    z <= fp.maxZ + margin
  );
}

function isPropBlocking(
  x: number,
  z: number,
  props: readonly PropDef[],
  pad: number,
): boolean {
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if ((p.y ?? 0) > 0.1 || p.floor === 1 || p.solid === false) continue;
    const hw = Math.max(p.width, p.depth) * 0.5 + pad;
    if (Math.abs(x - p.x) < hw && Math.abs(z - p.z) < hw) {
      return true;
    }
  }
  return false;
}

export function buildCompoundDecals(
  compound: CompoundData,
  materials: MaterialRegistry,
): CompoundDecalsResult {
  const root = new THREE.Group();
  root.name = 'decals-root';

  if (compound.theme === 'corporateHighrise') {
    return {
      root,
      dispose() {},
    };
  }

  const isSnow = compound.theme === 'alpineSnow';
  const rand = makeRng(`decals:${compound.id}`);
  const footprints = compound.buildings.map((b) => b.footprint);
  const b = compound.bounds;
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture | null>(t: T): T => {
    if (t) ownedTex.push(t);
    return t;
  };

  const isOpenExterior = (x: number, z: number, margin = 1.4, propPad = 0.5): boolean => {
    if (x < b.minX + 1.5 || x > b.maxX - 1.5 || z < b.minZ + 1.5 || z > b.maxZ - 1.5) {
      return false;
    }
    for (let i = 0; i < footprints.length; i++) {
      if (isInsideFootprint(x, z, footprints[i], margin)) return false;
    }
    return !isPropBlocking(x, z, compound.props, propPad);
  };

  const radialAlpha = trackTex(buildRadialFadeAlphaTexture());
  const manholeFallback = trackTex(buildFallbackManholeTexture());
  const stripeFallback = trackTex(buildFallbackStripeTexture());
  const leakFallback = trackTex(buildFallbackLeakTexture());

  // --- 1. MANHOLE COVERS (5-8 along open exterior lanes & loading aprons) ---
  const manholeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isSnow ? 0x7e92a4 : 0xaab6bf,
      ...(manholeFallback ? { map: manholeFallback } : {}),
      roughness: isSnow ? 0.85 : 0.48,
      metalness: 0.62,
      transparent: true,
      opacity: isSnow ? 0.58 : 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  materials.applyPbrSet(manholeMat, PBR_EXTRA_ASSETS.manhole, 1, 1, 0.9, true);

  const manholeGeo = trackGeo(new THREE.PlaneGeometry(1.15, 1.15));
  const targetManholes = isSnow ? 3 : 6;
  const placedManholes: { x: number; z: number }[] = [];
  for (let attempt = 0; attempt < 90 && placedManholes.length < targetManholes; attempt++) {
    const mx = b.minX + 3 + rand() * Math.max(4, b.maxX - b.minX - 6);
    const mz = b.minZ + 3 + rand() * Math.max(4, b.maxZ - b.minZ - 6);
    if (!isOpenExterior(mx, mz, 1.2, 0.85)) continue;
    if (placedManholes.some((p) => Math.hypot(p.x - mx, p.z - mz) < 9.5)) continue;
    placedManholes.push({ x: mx, z: mz });
    const mesh = new THREE.Mesh(manholeGeo, manholeMat);
    mesh.name = `decal-manhole-${placedManholes.length}`;
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.floor(rand() * 4) * (Math.PI / 2);
    mesh.position.set(mx, 0.023, mz);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // --- 2. ROAD MARKINGS & LOADING-ZONE HAZARD STRIPES (noirRain maps) ---
  if (!isSnow) {
    const stripeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf2c852,
        ...(stripeFallback ? { map: stripeFallback } : {}),
        roughness: 0.72,
        metalness: 0.08,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    materials.applyPbrSet(stripeMat, PBR_EXTRA_ASSETS.roadStripes, 2, 1, 0.4, true);

    const bayShutters = compound.props.filter((p) => p.kind === 'bayShutter' && p.floor === 0);
    for (let i = 0; i < bayShutters.length; i++) {
      const sh = bayShutters[i];
      const w = Math.max(2.6, sh.width + 0.6);
      const d = 1.65;
      const geo = trackGeo(new THREE.PlaneGeometry(w, d));
      const mesh = new THREE.Mesh(geo, stripeMat);
      mesh.name = `decal-bay-stripes-${sh.id}`;
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = sh.rotationY ?? 0;
      mesh.position.set(sh.x, 0.022, sh.z + 1.35);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    // Subtle secondary tarmac strip near spawn/entry lane using Road012A
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7e8f9e,
        roughness: 0.88,
        metalness: 0.06,
        ...(radialAlpha ? { alphaMap: radialAlpha } : {}),
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    materials.applyPbrSet(roadMat, PBR_EXTRA_ASSETS.road, 3, 2, 0.65, false);

    if (isOpenExterior(compound.spawn.x + 2, compound.spawn.z - 2.5, 0.5, -10)) {
      const roadPatch = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9.5, 5.2)), roadMat);
      roadPatch.name = 'decal-road-entry';
      roadPatch.rotation.x = -Math.PI / 2;
      roadPatch.position.set(compound.spawn.x + 2.5, 0.019, compound.spawn.z - 2.0);
      roadPatch.castShadow = false;
      roadPatch.receiveShadow = true;
      root.add(roadPatch);
    }

    // Single road-marking stencil decal from RoadLines019A atlas near main gate
    const atlasGeo = trackGeo(new THREE.PlaneGeometry(3.2, 2.2));
    // UV-crop to the "NO ENTRY" / directional arrows region of the atlas
    const uvAttr = atlasGeo.attributes.uv as THREE.BufferAttribute;
    uvAttr.setXY(0, 0.0, 0.55);
    uvAttr.setXY(1, 0.36, 0.55);
    uvAttr.setXY(2, 0.0, 0.35);
    uvAttr.setXY(3, 0.36, 0.35);
    uvAttr.needsUpdate = true;

    const atlasMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6be4c,
        roughness: 0.78,
        metalness: 0.05,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    materials.applyPbrSet(atlasMat, PBR_EXTRA_ASSETS.roadAtlas, 1, 1, 0.3, true);

    const gates = compound.props.filter((p) => p.kind === 'barrierArm' && p.floor === 0);
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const mark = new THREE.Mesh(atlasGeo, atlasMat);
      mark.name = `decal-road-mark-${g.id}`;
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(g.x, 0.024, g.z + 2.2);
      mark.castShadow = false;
      mark.receiveShadow = true;
      root.add(mark);
    }
  }

  // --- 3. OIL / WATER LEAK RUNOFF NEAR VEHICLES, GENERATORS & DRUMS ---
  const leak17Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b1118,
      ...(leakFallback ? { map: leakFallback } : {}),
      ...(radialAlpha ? { alphaMap: radialAlpha } : {}),
      roughness: 0.14,
      metalness: 0.42,
      transparent: true,
      opacity: isSnow ? 0.34 : 0.68,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  materials.applyPbrSet(leak17Mat, PBR_EXTRA_ASSETS.leak17, 1, 1, 0.5, false);

  const leak19Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x091016,
      ...(leakFallback ? { map: leakFallback } : {}),
      ...(radialAlpha ? { alphaMap: radialAlpha } : {}),
      roughness: 0.12,
      metalness: 0.45,
      transparent: true,
      opacity: isSnow ? 0.3 : 0.64,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  materials.applyPbrSet(leak19Mat, PBR_EXTRA_ASSETS.leak19, 1, 1, 0.5, false);

  const leakSources = compound.props.filter(
    (p) =>
      (p.y ?? 0) < 0.1 &&
      p.floor === 0 &&
      (p.kind === 'car' ||
        p.kind === 'van' ||
        p.kind === 'oisSuv' ||
        p.kind === 'generator' ||
        p.kind === 'oilDrum'),
  );
  const leakGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const maxLeaks = Math.min(12, leakSources.length);
  for (let i = 0; i < maxLeaks; i++) {
    const src = leakSources[i];
    const scaleX = src.kind === 'oilDrum' ? 1.45 + rand() * 0.5 : 2.2 + rand() * 1.1;
    const scaleZ = src.kind === 'oilDrum' ? 1.35 + rand() * 0.5 : 2.0 + rand() * 0.9;
    const mesh = new THREE.Mesh(leakGeo, i % 2 === 0 ? leak17Mat : leak19Mat);
    mesh.name = `decal-leak-${src.id}`;
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rand() * Math.PI * 2;
    mesh.scale.set(scaleX, scaleZ, 1);
    mesh.position.set(
      src.x + (rand() - 0.5) * 1.2,
      0.021,
      src.z + (rand() - 0.5) * 1.2,
    );
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // --- 4. CRACKED ASPHALT PATCHES IN EXTERIOR YARD CORNERS (noirRain) ---
  if (!isSnow) {
    const crackMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x738494,
        ...(radialAlpha ? { alphaMap: radialAlpha } : {}),
        roughness: 0.9,
        metalness: 0.08,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    materials.applyPbrSet(crackMat, PBR_EXTRA_ASSETS.asphaltCracked, 1.5, 1.5, 0.8, false);
    const crackGeo = trackGeo(new THREE.PlaneGeometry(5.5, 5.5));
    let placedCracks = 0;
    for (let attempt = 0; attempt < 50 && placedCracks < 5; attempt++) {
      const cx = b.minX + 3.5 + rand() * Math.max(4, b.maxX - b.minX - 7);
      const cz = b.minZ + 3.5 + rand() * Math.max(4, b.maxZ - b.minZ - 7);
      if (!isOpenExterior(cx, cz, 2.2, 0.3)) continue;
      placedCracks += 1;
      const patch = new THREE.Mesh(crackGeo, crackMat);
      patch.name = `decal-crack-${placedCracks}`;
      patch.rotation.x = -Math.PI / 2;
      patch.rotation.z = rand() * Math.PI * 2;
      patch.position.set(cx, 0.018, cz);
      patch.castShadow = false;
      patch.receiveShadow = true;
      root.add(patch);
    }
  }

  return {
    root,
    dispose() {
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
      for (const t of ownedTex) t.dispose();
    },
  };
}
