import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createMaterialRegistry } from '../src/scene/materials';
import {
  ALL_PROP_KINDS,
  buildPropVisual,
  type PropBuildContext,
} from '../src/scene/propBuilders';
import type { PropDef } from '../src/types/compound';

function makeContext(): PropBuildContext {
  const materials = createMaterialRegistry();
  return {
    materials,
    registerCutaway: () => {},
    addInkEdges: (mesh, _buildingId, _layer, opacity = 0.85) => {
      const edges = new THREE.EdgesGeometry(mesh.geometry, 24);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x06090d, transparent: true, opacity }),
      );
      mesh.add(line);
    },
  };
}

describe('buildPropVisual', () => {
  it('supports all 57 prop kinds (48 baseline + 9 OIS Level 42 corporate props)', () => {
    expect(ALL_PROP_KINDS.length).toBe(57);
    const ctx = makeContext();

    for (const kind of ALL_PROP_KINDS) {
      const prop: PropDef = {
        id: `test-${kind}`,
        kind,
        x: 3,
        y: 0,
        z: -2,
        width: 2.0,
        height: 1.5,
        depth: 1.2,
        color: '#3a4a55',
        floor: 0,
        rotationY: 0.45,
        stencilText: kind === 'container' ? 'OIS-04' : undefined,
      };
      const group = buildPropVisual(prop, ctx);
      expect(group).toBeInstanceOf(THREE.Group);
      expect(group.name).toBe(`prop-test-${kind}`);
      expect(group.position.x).toBeCloseTo(3, 4);
      expect(group.position.z).toBeCloseTo(-2, 4);
      expect(group.rotation.y).toBeCloseTo(0.45, 4);

      let meshCount = 0;
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) meshCount += 1;
      });
      expect(meshCount, `prop kind ${kind} produced no meshes`).toBeGreaterThanOrEqual(1);
    }

    ctx.materials.dispose();
  });

  it('places bayShutter and hazardDecal at exact world positions', () => {
    const ctx = makeContext();
    const shutter = buildPropVisual(
      {
        id: 'wh-bay-shutter',
        kind: 'bayShutter',
        x: 8.5,
        y: 2.6,
        z: 4.0,
        width: 4.1,
        height: 0.9,
        depth: 0.35,
        color: '#455561',
        floor: 0,
        solid: false,
      },
      ctx,
    );
    expect(shutter.position.x).toBeCloseTo(8.5, 4);
    expect(shutter.position.y).toBeCloseTo(2.6, 4);
    expect(shutter.position.z).toBeCloseTo(4.0, 4);

    const hazard = buildPropVisual(
      {
        id: 'wh-bay-hazard',
        kind: 'hazardDecal',
        x: 8.5,
        y: 0,
        z: 4.35,
        width: 4.2,
        height: 0.05,
        depth: 0.42,
        color: '#ffffff',
        floor: 0,
        solid: false,
      },
      ctx,
    );
    expect(hazard.position.x).toBeCloseTo(8.5, 4);
    expect(hazard.position.z).toBeCloseTo(4.35, 4);

    ctx.materials.dispose();
  });

  it('includes warm emissive flame meshes on candleCluster', () => {
    const ctx = makeContext();
    const cluster = buildPropVisual(
      {
        id: 'chapel-candles',
        kind: 'candleCluster',
        x: 0,
        z: 0,
        width: 0.6,
        height: 0.5,
        depth: 0.6,
        color: '#d8cfb8',
        floor: 0,
      },
      ctx,
    );

    const flameMeshes: THREE.Mesh[] = [];
    cluster.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
        flameMeshes.push(obj);
      }
    });
    expect(flameMeshes.length).toBeGreaterThanOrEqual(2);
    ctx.materials.dispose();
  });

  it('builds rug, paperScatter, and oilStain decals with castShadow disabled', () => {
    const ctx = makeContext();
    for (const kind of ['rug', 'paperScatter', 'oilStain'] as const) {
      const group = buildPropVisual(
        {
          id: `decal-${kind}`,
          kind,
          x: 2,
          z: -3,
          width: 2.2,
          height: 0.04,
          depth: 1.6,
          color: '#6d2e28',
          floor: 0,
        },
        ctx,
      );
      let count = 0;
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          count += 1;
          expect(obj.castShadow).toBe(false);
        }
      });
      expect(count).toBeGreaterThanOrEqual(1);
    }
    ctx.materials.dispose();
  });

  it('adds non-shadow headlight SpotLight + volumetric cones to cars and registers hinged doors, generators, and breakers', () => {
    let hidingReg = 0;
    let genReg = 0;
    let breakerReg = 0;
    const baseCtx = makeContext();
    const ctx: PropBuildContext = {
      ...baseCtx,
      registerHidingDoor: () => { hidingReg += 1; },
      registerGenerator: () => { genReg += 1; },
      registerBreaker: () => { breakerReg += 1; },
    };

    const car = buildPropVisual(
      {
        id: 'test-car',
        kind: 'car',
        x: 0,
        z: 0,
        width: 4.3,
        height: 1.42,
        depth: 1.95,
        color: '#1b2229',
        floor: 0,
      },
      ctx,
    );
    let headSpot: THREE.SpotLight | null = null;
    car.traverse((o) => {
      if (o instanceof THREE.SpotLight) headSpot = o;
    });
    expect(headSpot).not.toBeNull();
    expect(headSpot!.castShadow).toBe(false);
    expect(headSpot!.name).toBe('headlight-spot-test-car');

    buildPropVisual({ id: 'd', kind: 'dumpster', x: 0, z: 0, width: 2, height: 1.4, depth: 1.4, color: '#2b3b34', floor: 0 }, ctx);
    buildPropVisual({ id: 'l', kind: 'locker', x: 0, z: 0, width: 1.2, height: 2.0, depth: 0.8, color: '#334455', floor: 0 }, ctx);
    buildPropVisual({ id: 'g', kind: 'generator', x: 0, z: 0, width: 1.6, height: 1.25, depth: 2.0, color: '#3d4a3f', floor: 0 }, ctx);
    buildPropVisual({ id: 'b', kind: 'breaker', x: 0, z: 0, width: 0.7, height: 0.85, depth: 0.3, color: '#2b3640', floor: 0 }, ctx);

    expect(hidingReg).toBe(2);
    expect(genReg).toBe(1);
    expect(breakerReg).toBe(1);
    baseCtx.materials.dispose();
  });

  it('builds oisSuv and snowcat with soft ShaderMaterial headlight cones and stencil/label props cleanly', () => {
    const ctx = makeContext();
    for (const kind of ['oisSuv', 'snowcat'] as const) {
      const g = buildPropVisual(
        {
          id: `veh-${kind}`,
          kind,
          x: 0,
          z: 0,
          width: 2.2,
          height: 1.8,
          depth: 4.5,
          color: '#1b2229',
          floor: 0,
          stencilText: kind === 'oisSuv' ? 'OIS' : undefined,
        },
        ctx,
      );
      let shaderConeCount = 0;
      g.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) {
          shaderConeCount += 1;
          expect(o.castShadow).toBe(false);
        }
      });
      expect(shaderConeCount).toBe(2);
    }
    ctx.materials.dispose();
  });
});
