// Real position tracking from the camera picture, using the 8th Wall engine by Niantic Spatial.
// It works in iPhone Safari, which has no AR support of its own. Licence: vendor/8thwall/LICENSE
import * as THREE from './vendor/three.module.min.js';

export const EYE = 1.4;       // metres from the floor to a phone held at chest height; sets the scale
const LOAD_LIMIT = 40000;     // ms to download about 7 MB
const START_LIMIT = 20000;    // ms to open the camera and get a first position
const JUMP = .8;              // metres in one frame: a tracking slip, not a person
const Y = new THREE.Vector3(0, 1, 0);

export class Tracker {
  constructor(canvas) {
    this.canvas = canvas;
    this.live = false;
    this.position = new THREE.Vector3(0, EYE, 0);
    this.quaternion = new THREE.Quaternion();
    this.raw = new THREE.Vector3();
    this.rawTurn = new THREE.Quaternion();
    this.origin = new THREE.Vector3();
    this.turn = new THREE.Quaternion();
    this.fov = 60;
    this.markUntil = 0;
    this.onFrame = null;
  }

  // Start the download early, while people read the first screen
  load() {
    this.ready ??= new Promise(resolve => {
      const tag = document.createElement('script');
      tag.src = 'vendor/8thwall/xr.js';
      tag.async = true;
      tag.dataset.preloadChunks = 'slam';
      tag.onerror = () => resolve(null);
      addEventListener('xrloaded', () => window.XR8.loadChunk('slam').then(() => resolve(window.XR8), () => resolve(null)), { once: true });
      setTimeout(resolve, LOAD_LIMIT, null);
      document.head.append(tag);
    });
    return this.ready;
  }

  // Resolves to the camera's video element, or null when tracking can't run here
  async start() {
    const XR8 = await this.load();
    if (!XR8) return null;
    this.resize();
    return new Promise(resolve => {
      let video = null, done = false;
      const finish = ok => {
        if (done) return;
        done = true;
        clearTimeout(limit);
        this.live = ok;
        if (!ok) this.stop();
        resolve(ok ? video : null);
      };
      const limit = setTimeout(finish, START_LIMIT, false);
      XR8.XrController.configure({ scale: 'responsive' });
      XR8.XrController.updateCameraProjectionMatrix({
        cam: { pixelRectWidth: this.canvas.width, pixelRectHeight: this.canvas.height, nearClipPlane: .05, farClipPlane: 30 },
        origin: { x: 0, y: EYE, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 },
      });
      XR8.addCameraPipelineModules([
        XR8.GlTextureRenderer.pipelineModule(),
        XR8.XrController.pipelineModule(),
        {
          name: 'zombies',
          onCameraStatusChange: s => { if (s.video) video = s.video; if (s.status === 'failed') finish(false); },
          onException: () => finish(false),
          onUpdate: ({ processCpuResult: { reality } }) => {
            if (!reality?.position || !Number.isFinite(reality.intrinsics?.[5])) return;
            this.read(reality);
            finish(true);
          },
          onRender: () => { if (this.live) this.onFrame?.(performance.now()); },
        },
      ]);
      XR8.run({ canvas: this.canvas });
    });
  }
  stop() {
    this.live = false;
    try { window.XR8?.stop(); window.XR8?.clearCameraPipelineModules(); } catch { /* it was never running */ }
  }
  resize() {
    const ratio = Math.min(2, devicePixelRatio);
    this.canvas.width = Math.round(innerWidth * ratio);
    this.canvas.height = Math.round(innerHeight * ratio);
  }

  read({ position: p, rotation: r, intrinsics }) {
    const x = this.raw.x, z = this.raw.z;
    this.raw.set(p.x, p.y, p.z);
    this.rawTurn.set(r.x, r.y, r.z, r.w);
    this.fov = 2 * Math.atan(1 / intrinsics[5]) * 180 / Math.PI;
    if (performance.now() < this.markUntil) this.mark();
    else if (Math.hypot(p.x - x, p.z - z) > JUMP) { this.origin.x += p.x - x; this.origin.z += p.z - z; }
    this.position.copy(this.raw).sub(this.origin).applyQuaternion(this.turn);
    this.position.y = Math.max(.4, Math.min(2.4, p.y));
    this.quaternion.copy(this.turn).multiply(this.rawTurn);
  }
  mark() {
    const v = new THREE.Vector3(0, 0, -1).applyQuaternion(this.rawTurn);
    this.origin.set(this.raw.x, 0, this.raw.z);
    this.turn.setFromAxisAngle(Y, -Math.atan2(-v.x, -v.z));
  }
  // Restart from this spot. The engine needs a moment to begin again, so keep marking until it has.
  recenter() {
    window.XR8.XrController.recenter();
    this.markUntil = performance.now() + 600;
    this.mark();
  }
}
