import { describe, expect, it } from 'vitest';
import {
  createOrthoCameraRig,
  FOCUS_FRUSTUM_HALF_HEIGHT,
  KEYHOLDER_FRUSTUM_HALF_HEIGHT,
  NORMAL_FRUSTUM_HALF_HEIGHT,
  OVERVIEW_FRUSTUM_HALF_HEIGHT,
} from '../src/scene/cameraRig';

describe('createOrthoCameraRig', () => {
  it('preserves orthographic aspect ratio across window resizes', () => {
    const rig = createOrthoCameraRig(1600, 900);
    const cam = rig.camera;
    const aspect1 = (cam.right - cam.left) / (cam.top - cam.bottom);
    expect(aspect1).toBeCloseTo(1600 / 900, 4);

    rig.resize(800, 1000);
    const aspect2 = (cam.right - cam.left) / (cam.top - cam.bottom);
    expect(aspect2).toBeCloseTo(800 / 1000, 4);
  });

  it('intersects screen center NDC (0,0) with the target point at any floor elevation', () => {
    const rig = createOrthoCameraRig(1280, 720);
    rig.snapTo(4, 3.5, -8);

    const aim = rig.getAimPoint(0, 0, 3.5);
    expect(aim).not.toBeNull();
    expect(aim!.x).toBeCloseTo(4, 2);
    expect(aim!.z).toBeCloseTo(-8, 2);
  });

  it('provides orthogonal unit XZ movement basis vectors aligned with screen up/right', () => {
    const rig = createOrthoCameraRig(1280, 720);
    const { forward, right } = rig.getBasisXZ();
    expect(Math.hypot(forward.x, forward.z)).toBeCloseTo(1, 5);
    expect(Math.hypot(right.x, right.z)).toBeCloseTo(1, 5);
    expect(forward.x * right.x + forward.z * right.z).toBeCloseTo(0, 5);
  });

  it('runs 3-beat intro flyover (keyholder -> overview -> return) and supports instant skip', () => {
    const rig = createOrthoCameraRig(1280, 720);
    rig.startIntro(
      { x: 12.6, y: 3.5, z: -14.7, floor: 1 },
      { minX: -25, maxX: 25, minZ: -19, maxZ: 23 },
      { x: -15, y: 0, z: 20.6 },
    );

    expect(rig.isIntroActive()).toBe(true);
    expect(rig.getZoom()).toBeCloseTo(KEYHOLDER_FRUSTUM_HALF_HEIGHT, 2);

    const f1 = rig.updateIntro(0.5);
    expect(f1.phase).toBe('keyholder');
    expect(f1.cutawayFocus?.floor).toBe(1);

    const f2 = rig.updateIntro(2.0);
    expect(f2.phase).toBe('overview');
    expect(rig.getZoom()).toBeGreaterThan(NORMAL_FRUSTUM_HALF_HEIGHT);
    expect(rig.getZoom()).toBeLessThanOrEqual(OVERVIEW_FRUSTUM_HALF_HEIGHT + 0.1);

    // Skipping restores normal gameplay zoom immediately
    rig.skipIntro();
    expect(rig.isIntroActive()).toBe(false);
    expect(rig.getZoom()).toBeCloseTo(NORMAL_FRUSTUM_HALF_HEIGHT, 2);
  });

  it('scales intro overview frustum wider for large 92x68 compounds', () => {
    const rig = createOrthoCameraRig(1280, 720);
    rig.startIntro(
      { x: -30, y: 0, z: -20, floor: 0 },
      { minX: -46, maxX: 46, minZ: -34, maxZ: 34 },
      { x: -33, y: 0, z: 31 },
    );
    rig.updateIntro(2.8);
    expect(rig.getZoom()).toBeGreaterThan(OVERVIEW_FRUSTUM_HALF_HEIGHT);
  });

  it('zooms out smoothly in Focus mode, returns on release, and decays trauma shake', () => {
    const rig = createOrthoCameraRig(1280, 720);
    rig.snapTo(0, 0, 0);
    expect(rig.getZoom()).toBeCloseTo(NORMAL_FRUSTUM_HALF_HEIGHT, 2);

    // Hold Focus for ~1s -> zooms smoothly toward FOCUS_FRUSTUM_HALF_HEIGHT
    for (let i = 0; i < 60; i++) {
      rig.update(0, 0, 0, 1 / 60, 0, 0, 1);
    }
    expect(rig.getZoom()).toBeGreaterThan(NORMAL_FRUSTUM_HALF_HEIGHT + 1.8);
    expect(rig.getZoom()).toBeCloseTo(FOCUS_FRUSTUM_HALF_HEIGHT, 1);

    // Release Focus -> returns smoothly to NORMAL_FRUSTUM_HALF_HEIGHT
    for (let i = 0; i < 60; i++) {
      rig.update(0, 0, 0, 1 / 60, 0, 0, 0);
    }
    expect(rig.getZoom()).toBeCloseTo(NORMAL_FRUSTUM_HALF_HEIGHT, 1);

    // Trauma decays cleanly
    rig.addTrauma(0.6);
    for (let i = 0; i < 30; i++) {
      rig.update(0, 0, 0, 1 / 60, 0, 0, 1);
    }
    expect(Number.isFinite(rig.camera.position.x)).toBe(true);
    rig.clearTrauma();
  });
});
