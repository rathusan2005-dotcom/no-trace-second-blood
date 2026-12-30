import { describe, expect, it } from 'vitest';
import {
  createDroneController,
  DRONE_ALTITUDE_Y,
  DRONE_MAX_RANGE,
} from '../src/game/drone';

describe('Recon Drone controller', () => {
  it('activates cleanly, moves over terrain, clamps to 36m max range & bounds, computes signal falloff, and resets inactive', () => {
    const drone = createDroneController({ minX: -48, maxX: 48, minZ: -42, maxZ: 42 });
    expect(drone.state.active).toBe(false);

    drone.enter(0, 0, 0);
    expect(drone.state.active).toBe(true);
    expect(drone.state.y).toBe(DRONE_ALTITUDE_Y);
    expect(drone.state.signalStrength).toBe(1);

    // Fly far east past max range -> clamped to DRONE_MAX_RANGE
    for (let i = 0; i < 60; i++) {
      drone.update(0.1, 1, 0, 0, 0);
    }
    expect(Math.hypot(drone.state.x, drone.state.z)).toBeCloseTo(DRONE_MAX_RANGE, 2);
    expect(drone.state.signalStrength).toBeLessThan(0.5);

    drone.exit();
    expect(drone.state.active).toBe(false);

    drone.enter(0, 0, 0);
    drone.reset();
    expect(drone.state.active).toBe(false);
    expect(drone.state.signalStrength).toBe(1);
  });
});
