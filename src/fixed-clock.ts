// One fixed 120 Hz clock for the bodies a field steps, whatever the
// display rate. Each frame adds its time, capped at twelve steps (the field
// loop clamps dt to 0.1 s), and runs at most twelve steps; time left over
// stays carried into the next frame. A tiny tolerance keeps 30, 60 and
// 120 Hz frames at exactly 4, 2 and 1 steps despite rounding.
export const fixedStep=1/120
export const maxSteps=12

export class FixedClock {
  // Display time not yet simulated, in seconds.
  carry=0
  private left=0

  // Start a frame. A negative or non-number dt adds nothing.
  add(dt:number) {
    this.carry+=dt>0?Math.min(dt,maxSteps*fixedStep):0
    this.left=maxSteps
  }

  // Take one step's worth of carried time, if this frame has one left.
  step() {
    if(this.left<=0 || this.carry<fixedStep-1e-9)return false
    this.carry-=fixedStep
    this.left--
    return true
  }

  // End a frame: rounding dust is not carried.
  settle() {
    if(this.carry<1e-9)this.carry=0
  }

  // Placing a body drops the time not yet simulated.
  drop() {
    this.carry=0
  }
}
