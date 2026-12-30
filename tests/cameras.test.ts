import { describe, expect, it } from 'vitest';
import {
  CAMERA_ALARM_COOLDOWN_SEC,
  CAMERA_LOCAL_SIREN_RADIUS,
  createCameraManager,
} from '../src/game/cameras';
import type { BodyRuntime } from '../src/game/bodies';
import type { SmokeOccluder } from '../src/game/visibility';
import type { CompoundData } from '../src/types/compound';

function makeCameraCompound(): CompoundData {
  return {
    id: 'cam-test',
    name: 'Camera Test',
    bounds: { minX: -15, maxX: 15, minZ: -15, maxZ: 15 },
    spawn: { x: 0, z: -10, floor: 0, yaw: 0 },
    buildings: [],
    walls: [],
    slabs: [],
    ramps: [],
    props: [],
    lights: [],
    guards: [],
    cameras: [
      {
        id: 'cam-1',
        x: 0,
        y: 3.05,
        z: 0,
        floor: 0,
        yaw: 0, // facing +Z
        sweepDeg: 60,
        range: 10,
        fovDeg: 56,
        sweepSpeedDeg: 30,
        terminalId: 'term-1',
      },
    ],
    hidingSpots: [],
    terminalLinks: [{ id: 'term-1', x: -5, z: -5, floor: 0, cameraIds: ['cam-1'] }],
    objective: null,
    extraction: null,
  };
}

describe('Security Cameras: sweeping, tracking, dual sirens, shooting & terminal disable', () => {
  it('tracks visible player, triggers global siren at 100%, and cools down after LOS breaks', () => {
    const cm = createCameraManager(makeCameraCompound());
    const cam = cm.cameras[0];

    // Stand in front of camera at (1.5, 4) -> camera tracks & escalates Active -> Suspicious -> Alarm
    let sawGlobalTrigger = false;
    for (let i = 0; i < 40; i++) {
      const res = cm.update(
        0.05,
        { x: 1.5, z: 4, floor: 0, crouched: false, alive: true },
        [],
      );
      if (res.globalAlarmTriggered) {
        sawGlobalTrigger = true;
      }
    }

    expect(sawGlobalTrigger).toBe(true);
    expect(cam.state).toBe('Alarm');
    expect(cm.globalAlarmActive).toBe(true);
    expect(cam.currentYaw).toBeGreaterThan(0.15); // pivoted toward x=1.5

    // Player leaves sight -> cools down back to Active after CAMERA_ALARM_COOLDOWN_SEC
    for (let i = 0; i < Math.ceil((CAMERA_ALARM_COOLDOWN_SEC + 0.5) / 0.1); i++) {
      cm.update(0.1, { x: 0, z: -10, floor: 0, crouched: false, alive: true }, []);
    }
    expect(cam.state).toBe('Active');
    expect(cm.globalAlarmActive).toBe(false);
  });

  it('triggers a one-time local siren and Security Room dispatch when an unhidden body enters view', () => {
    const cm = createCameraManager(makeCameraCompound());
    const body: BodyRuntime = {
      guardId: 'g1',
      name: 'Guard 1',
      x: 0,
      y: 0,
      z: 4,
      floor: 0,
      yaw: 0,
      hidden: false,
      hiddenInSpotId: null,
      beingDragged: false,
      fallProgress: 1,
      fallImpactTriggered: true,
      killedBy: 'takedown',
      lastTrailX: 0,
      lastTrailZ: 4,
    };

    const res1 = cm.update(
      0.05,
      { x: 0, z: -10, floor: 0, crouched: false, alive: true },
      [body],
    );
    expect(res1.localBodyAlarms.length).toBe(1);
    expect(res1.localBodyAlarms[0].sirenRadius).toBe(CAMERA_LOCAL_SIREN_RADIUS);
    expect(res1.securityDispatches.some((d) => d.reason === 'body')).toBe(true);

    // Next tick: same body does NOT re-trigger alarm spam
    const res2 = cm.update(
      0.05,
      { x: 0, z: -10, floor: 0, crouched: false, alive: true },
      [body],
    );
    expect(res2.localBodyAlarms.length).toBe(0);
  });

  it('leaves Broken Evidence + dispatch when shot, and zero Evidence when disabled at Security Terminal', () => {
    const cm = createCameraManager(makeCameraCompound());
    const dispatch = cm.shootCamera('cam-1');
    expect(dispatch?.reason).toBe('broken');
    expect(cm.cameras[0].state).toBe('Broken');
    expect(cm.getBrokenCameraEvidence().length).toBe(1);

    // Reset & disable via Security Terminal -> Disabled, zero Evidence
    cm.reset();
    const disabledCount = cm.disableTerminal('term-1');
    expect(disabledCount).toBe(1);
    expect(cm.cameras[0].state).toBe('Disabled');
    expect(cm.isTerminalDisabled('term-1')).toBe(true);
    expect(cm.getBrokenCameraEvidence().length).toBe(0);
  });

  it('EMP permanently loops a camera with zero Evidence and ignores player/bodies', () => {
    const cm = createCameraManager(makeCameraCompound());
    const cam = cm.cameras[0];

    expect(cm.loopCamera('cam-1')).toBe(true);
    expect(cam.state).toBe('Looped');
    expect(cm.getBrokenCameraEvidence().length).toBe(0);
    // Already looped -> rejects redundant loop
    expect(cm.loopCamera('cam-1')).toBe(false);

    // Player stands directly in front over long duration -> stays permanently Looped, zero detection
    for (let i = 0; i < 40; i++) {
      const during = cm.update(
        1.0,
        { x: 0, z: 4, floor: 0, crouched: false, alive: true },
        [],
      );
      expect(during.globalAlarmTriggered).toBe(false);
    }
    expect(cam.awareness).toBe(0);
    expect(cam.state).toBe('Looped');
    expect(cm.getBrokenCameraEvidence().length).toBe(0);
  });

  it('blinds active cameras to players and unhidden bodies behind smoke clouds', () => {
    const cm = createCameraManager(makeCameraCompound());
    const smoke: SmokeOccluder[] = [
      { x: 0, z: 2.5, radius: 2.0, floor: 0, active: true },
    ];
    const body: BodyRuntime = {
      guardId: 'g1',
      name: 'Guard 1',
      x: 0,
      y: 0,
      z: 5.5,
      floor: 0,
      yaw: 0,
      hidden: false,
      hiddenInSpotId: null,
      beingDragged: false,
      fallProgress: 1,
      fallImpactTriggered: true,
      killedBy: 'takedown',
      lastTrailX: 0,
      lastTrailZ: 5.5,
    };

    const res = cm.update(
      0.5,
      { x: 0, z: 5.5, floor: 0, crouched: false, alive: true },
      [body],
      smoke,
    );
    expect(res.globalAlarmTriggered).toBe(false);
    expect(res.localBodyAlarms.length).toBe(0);
    expect(cm.cameras[0].awareness).toBe(0);
  });
});
