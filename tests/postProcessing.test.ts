import { describe, expect, it } from 'vitest';
import {
  NOIR_BLOOM_CONFIG,
  NOIR_GRADE_DEFAULTS,
  NoirGradeShader,
} from '../src/scene/postProcessing';

describe('noir post-processing configuration', () => {
  it('configures wide soft bloom diffusion without washing out low-mid surfaces', () => {
    expect(NOIR_BLOOM_CONFIG.threshold).toBeGreaterThanOrEqual(0.85);
    expect(NOIR_BLOOM_CONFIG.strength).toBeLessThanOrEqual(0.55);
    expect(NOIR_BLOOM_CONFIG.strength).toBeGreaterThan(0);
    expect(NOIR_BLOOM_CONFIG.radius).toBeGreaterThanOrEqual(0.6);
  });

  it('defines NoirGradeShader uniforms and GLSL sources', () => {
    expect(typeof NoirGradeShader.vertexShader).toBe('string');
    expect(typeof NoirGradeShader.fragmentShader).toBe('string');
    expect(NoirGradeShader.uniforms.tDiffuse).toBeDefined();
    expect(NoirGradeShader.uniforms.uVignetteStrength).toBeDefined();
    expect(NoirGradeShader.uniforms.uContrast).toBeDefined();
    expect(NoirGradeShader.uniforms.uSaturation).toBeDefined();
    expect(NoirGradeShader.uniforms.uGrainStrength).toBeDefined();
    expect(NoirGradeShader.uniforms.uTime).toBeDefined();
    expect(NoirGradeShader.uniforms.uShadowTint).toBeDefined();
    expect(NoirGradeShader.uniforms.uShadowFloor).toBeDefined();
    expect(NoirGradeShader.uniforms.uShadowFloor.value.x).toBeLessThan(0.01);
    expect(NOIR_GRADE_DEFAULTS.vignetteStrength).toBeGreaterThan(0);
    expect(NOIR_GRADE_DEFAULTS.grainStrength).toBeGreaterThan(0);
  });
});
