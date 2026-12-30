export interface HoldResetState {
  progress: number;
  triggered: boolean;
  active: boolean;
}

export class HoldResetController {
  private readonly thresholdSec: number;
  private heldSec = 0;
  private consumedCurrentHold = false;

  constructor(thresholdSec = 0.6) {
    this.thresholdSec = Math.max(0.05, thresholdSec);
  }

  update(holding: boolean, dt: number): HoldResetState {
    if (!holding) {
      this.heldSec = 0;
      this.consumedCurrentHold = false;
      return { progress: 0, triggered: false, active: false };
    }

    if (this.consumedCurrentHold) {
      return { progress: 0, triggered: false, active: false };
    }

    const safeDt = Math.max(0, dt);
    this.heldSec += safeDt;

    if (this.heldSec >= this.thresholdSec) {
      this.consumedCurrentHold = true;
      this.heldSec = 0;
      return { progress: 1, triggered: true, active: false };
    }

    return {
      progress: Math.min(1, this.heldSec / this.thresholdSec),
      triggered: false,
      active: true,
    };
  }

  reset(): void {
    this.heldSec = 0;
    this.consumedCurrentHold = false;
  }
}
