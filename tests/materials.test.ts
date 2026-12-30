import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ALL_MATERIAL_KEYS,
  PBR_EXTRA_ASSETS,
  PBR_MATERIAL_ASSETS,
  createMaterialRegistry,
} from '../src/scene/materials';

describe('createMaterialRegistry', () => {
  it('exposes all 20 required MaterialKey entries', () => {
    expect(ALL_MATERIAL_KEYS.length).toBe(20);
    const expected = [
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
    ];
    for (const key of expected) {
      expect(ALL_MATERIAL_KEYS).toContain(key);
    }
  });

  it('builds valid MeshStandardMaterials safely in headless Node for every key', () => {
    const registry = createMaterialRegistry();
    for (const key of ALL_MATERIAL_KEYS) {
      const mat = registry.createSurfaceMaterial(key);
      expect(mat).toBeInstanceOf(THREE.MeshStandardMaterial);
      expect(Number.isFinite(mat.roughness)).toBe(true);
      expect(Number.isFinite(mat.metalness)).toBe(true);
    }
    expect(registry.getContactShadowTexture()).toBeNull();
    expect(() => registry.dispose()).not.toThrow();
  });

  it('honors color and opacity overrides and configures chainLink as transparent DoubleSide', () => {
    const registry = createMaterialRegistry();
    const tinted = registry.createSurfaceMaterial('corrugatedSteel', {
      color: '#aabbcc',
      opacity: 0.6,
      transparent: true,
      repeatX: 3,
      repeatY: 2,
    });
    expect(tinted.color.getHexString()).toBe('aabbcc');
    expect(tinted.opacity).toBeCloseTo(0.6, 4);
    expect(tinted.transparent).toBe(true);

    const fence = registry.createSurfaceMaterial('chainLink');
    expect(fence.transparent).toBe(true);
    expect(fence.side).toBe(THREE.DoubleSide);

    registry.dispose();
  });

  it('exposes PBR asset manifests and attaches wet-puddle shader cleanly in headless Node', () => {
    expect(PBR_MATERIAL_ASSETS.asphaltWet?.color).toBe('/textures/asphalt/color.jpg');
    expect(PBR_MATERIAL_ASSETS.corrugatedSteel?.normal).toBe('/textures/corrugated-steel/normal.jpg');
    expect(PBR_MATERIAL_ASSETS.chainLink?.opacity).toBe('/textures/chain-link/opacity.png');
    expect(PBR_MATERIAL_ASSETS.snowPacked?.color).toBe('/textures/snow/color.jpg');
    expect(PBR_EXTRA_ASSETS.manhole.opacity).toBe('/textures/decals/manhole/opacity.png');

    const registry = createMaterialRegistry();
    const puddleMat = registry.createSurfaceMaterial('asphaltWet', {
      wetPuddles: true,
      pbrVariant: 'asphaltCracked',
    });
    expect(puddleMat).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(puddleMat.customProgramCacheKey()).toBe('wet-puddle-asphalt-v1');
    expect(() => registry.updateTime(2.5)).not.toThrow();
    expect(() => registry.dispose()).not.toThrow();
  });

  it('resolves whenReady immediately in headless Node', async () => {
    const registry = createMaterialRegistry();
    registry.createSurfaceMaterial('asphaltWet');
    await expect(registry.whenReady()).resolves.toBeUndefined();
    registry.dispose();
  });
});
