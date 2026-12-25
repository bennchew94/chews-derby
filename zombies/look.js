// Where the phone is and points, and what its camera sees.
import * as THREE from './vendor/three.module.min.js';
import { Steps } from './steps.js';
import { Tracker, EYE } from './track.js';

const rad = Math.PI / 180;
const OUT_OF_SCREEN = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
const euler = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3();

export class Look {
  constructor(video, feed) {
    this.video = this.plainVideo = video;
    this.tracker = new Tracker(feed);
    this.sensor = new THREE.Quaternion();
    this.hasSensor = false;
    this.hasCamera = false;
    this.offset = 0;
    this.yaw = this.pitch = 0;
    this.goal = new THREE.Vector3();       // where the footsteps say the player is
    this.position = new THREE.Vector3(0, EYE, 0);   // the same, eased for drawing
    this.steps = new Steps(metres => this.walk(metres));
    this.light = new THREE.Color(1, 1, 1);
    this.probe = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
    this.onOrientation = e => {
      if (e.alpha == null || e.beta == null) return;
      this.hasSensor = true;
      euler.set(e.beta * rad, e.alpha * rad, -e.gamma * rad, 'YXZ');
      const turn = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
      this.sensor.setFromEuler(euler).multiply(OUT_OF_SCREEN).multiply(q.setFromAxisAngle(Z, -turn));
    };
  }

  get tracked() { return this.tracker.live; }
  get aims() { return this.tracked || this.hasSensor; }

  // Must be called straight from a tap: iPhones only show the motion prompt then.
  async start() {
    if (this.started) return;
    const motion = Promise.all([window.DeviceOrientationEvent, window.DeviceMotionEvent].map(e => e?.requestPermission?.().catch(() => 'denied')));
    if (window.claude?.use) {
      // This can take a minute to answer when it is unavailable, so don't wait for it
      const allow = await Promise.race([window.claude.use('permissions').catch(() => null), new Promise(r => setTimeout(r, 2500))]);
      await allow?.request?.(['camera', 'motion']).catch(() => {});
    }
    await motion;
    window.addEventListener('deviceorientation', this.onOrientation);
    // Best: real tracking. Claude's page frame can't run it, so there we count footsteps instead.
    const tracked = window.claude?.use ? null : await this.tracker.start();
    if (tracked) {
      this.video = tracked;
      this.ready();
      return;
    }
    this.video = this.plainVideo;
    this.steps.start();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      this.video.srcObject = stream;
      await this.video.play();
      this.ready();
    } catch { this.hasCamera = false; }
  }
  ready() {
    this.hasCamera = this.started = true;
    this.sampleTimer = setInterval(() => this.sampleLight(), 700);
    this.sampleLight();
  }
  stop() {
    this.tracker.stop();
    this.plainVideo.srcObject?.getTracks().forEach(t => t.stop());
    this.plainVideo.srcObject = null;
    this.hasCamera = this.started = false;
    clearInterval(this.sampleTimer);
    window.removeEventListener('deviceorientation', this.onOrientation);
    this.steps.stop();
  }

  // Average the picture so zombies are dim in a dark room and warm under warm lamps.
  sampleLight() {
    if (this.video.readyState < 2) return;
    this.probe.drawImage(this.video, 0, 0, 8, 8);
    const d = this.probe.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += d[i + c] / 64 / 255;
    const [r, g, b] = sum.map(c => Math.min(1.25, .38 + c * 1.25));
    this.light.setRGB(r, g, b);
  }

  // Lens angle: a phone's main camera covers about 65 degrees along the long side of its video.
  fov(width, height) {
    if (this.tracked) return this.tracker.fov;
    const vw = this.hasCamera && this.video.videoWidth || height, vh = this.hasCamera && this.video.videoHeight || width;
    const cover = Math.max(width / vw, height / vh), focal = Math.max(vw, vh) * cover / 2 / Math.tan(32.5 * rad);
    return 2 * Math.atan(height / 2 / focal) / rad;
  }

  heading() {
    v.set(0, 0, -1).applyQuaternion(this.tracked ? this.tracker.quaternion : this.sensor);
    return Math.atan2(-v.x, -v.z);
  }
  // Direction in the shared house: 0 is straight ahead at the start spot, positive is to the right
  get facing() {
    if (this.tracked) return -this.heading();
    return -(this.hasSensor ? this.heading() - this.offset : this.yaw);
  }
  walk(metres) {
    this.goal.x += Math.sin(this.facing) * metres;
    this.goal.z -= Math.cos(this.facing) * metres;
  }
  // Here is the start spot, and this way is the shared "straight ahead".
  recenter() {
    if (this.tracked) this.tracker.recenter();
    this.offset = this.hasSensor ? this.heading() : 0;
    this.yaw = 0;
    this.goal.set(0, 0, 0);
    this.position.set(0, EYE, 0);
  }
  drag(dx, dy) {
    this.yaw += dx * .005;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch + dy * .005));
  }
  apply(quaternion, dt) {
    if (this.tracked) {
      // Exactly the pose this camera picture was taken from, so zombies stay glued to the floor
      this.position.copy(this.tracker.position);
      this.goal.copy(this.position);
      quaternion.copy(this.tracker.quaternion);
      return;
    }
    this.position.lerp(this.goal, 1 - Math.exp(-dt * 5));
    this.position.y = EYE;
    if (this.hasSensor) {
      q.setFromAxisAngle(Y, -this.offset).multiply(this.sensor);
      quaternion.slerp(q, 1 - Math.exp(-dt * 35));
    } else quaternion.setFromEuler(euler.set(this.pitch, this.yaw, 0, 'YXZ'));
  }
}
