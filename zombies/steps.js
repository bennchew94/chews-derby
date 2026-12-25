// Fallback for phones where camera tracking (track.js) can't run. Counts footsteps from the motion
// sensor, so walking is estimated: each step moves the player a little way in the direction the phone faces.
const STEP = .55;            // metres, short indoor steps
const PEAK = 1.1;            // m/s² above the running average
const MIN_GAP = 280, MAX_GAP = 1100;   // ms between real footsteps
const TURNING = 150;         // degrees per second: a swinging phone is aiming, not walking

export class Steps {
  // onStep(metres)
  constructor(onStep) {
    this.onStep = onStep;
    this.mean = 9.8;
    this.smooth = 0;
    this.high = false;
    this.lastPeak = 0;
    this.streak = 0;
    this.quietUntil = 0;
    this.onMotion = this.onMotion.bind(this);
  }
  start() { window.addEventListener('devicemotion', this.onMotion); }
  stop() { window.removeEventListener('devicemotion', this.onMotion); }
  // Tapping to fire shakes the phone, so ignore the moment after a tap
  ignore(now, ms) { this.quietUntil = now + ms; }

  onMotion(e) {
    const a = e.accelerationIncludingGravity, r = e.rotationRate;
    if (!a || a.x == null) return;
    const turn = r && r.alpha != null ? Math.hypot(r.alpha, r.beta, r.gamma) : 0;
    this.sample(Math.hypot(a.x, a.y, a.z), turn, e.timeStamp);
  }
  sample(size, turn, now) {
    const dt = Math.min(.1, Math.max(.001, (now - (this.last ?? now - 16)) / 1000));
    this.last = now;
    this.mean += (size - this.mean) * (1 - Math.exp(-dt / .8));
    this.smooth += (size - this.mean - this.smooth) * (1 - Math.exp(-dt / .04));
    if (now < this.quietUntil || turn > TURNING) { this.high = true; return; }
    if (this.high) { if (this.smooth < PEAK * .3) this.high = false; return; }
    if (this.smooth < PEAK) return;
    this.high = true;
    const gap = now - this.lastPeak;
    if (gap < MIN_GAP) return;
    this.lastPeak = now;
    this.streak = gap < MAX_GAP ? this.streak + 1 : 1;
    // One bump alone is not walking. The second in rhythm counts for both.
    if (this.streak === 2) this.onStep(STEP * 2);
    else if (this.streak > 2) this.onStep(STEP);
  }
}
