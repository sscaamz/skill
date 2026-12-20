// Layer 05: THE CAMERA (v7 Final) — Cinematic Smooth Transitions
//
// Cinematic camera system with:
// - Catmull-Rom spline camera paths with easing
// - Shot-to-shot crossfade transitions
// - Push-ins, pans, tilts, orbits
// - Spring-based follow cam
// - Camera shake for impact moments
// - All motion is pure function of t (deterministic)
import * as THREE from 'three';

// -----------------------------------------------------------------------------
// Easing functions
// -----------------------------------------------------------------------------
function smootherstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (6 * x - 15) + 10);
}
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function easeOutBack(t) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeInOutBack(t) {
  const c1 = 1.70158, c2 = c1 * 1.525;
  return t < 0.5
    ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
    : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
}

// -----------------------------------------------------------------------------
// StorybookCameraRig — samples spline paths for position, target, FOV
// -----------------------------------------------------------------------------
export class StorybookCameraRig {
  constructor(camera, keyframes = [], opts = {}) {
    this.camera = camera;
    this.sway = opts.sway ?? 0.015;
    this.minY = opts.minY ?? 0.72;
    this.driftScale = opts.driftScale ?? 1.0;

    const pts = keyframes.length >= 2 ? keyframes : [
      { t: 0.0, pos: [0.8, 2.2, 8.0], target: [0, 1.4, -1.0], fov: 44 },
      { t: 0.5, pos: [-1.0, 2.4, 6.2], target: [0.25, 1.5, -1.8], fov: 40 },
      { t: 1.0, pos: [0.4, 2.0, 5.0], target: [0, 1.55, -0.8], fov: 36 },
    ];
    this.keyframes = pts;
    this.posCurve = new THREE.CatmullRomCurve3(pts.map((k) => new THREE.Vector3(...k.pos)), false, 'catmullrom', 0.45);
    this.tgtCurve = new THREE.CatmullRomCurve3(pts.map((k) => new THREE.Vector3(...k.target)), false, 'catmullrom', 0.45);
  }

  sampleFov(u) {
    const kfs = this.keyframes;
    if (kfs.length === 1) return kfs[0].fov ?? 44;
    const scaled = u * (kfs.length - 1);
    const i = Math.min(kfs.length - 2, Math.floor(scaled));
    const a = kfs[i].fov ?? 44;
    const b = kfs[i + 1].fov ?? 44;
    return a + (b - a) * smootherstep(scaled - i);
  }

  update(normalizedTime, elapsedSec = 0) {
    const u = Math.max(0, Math.min(1, normalizedTime));
    const p = this.posCurve.getPoint(u);
    const tgt = this.tgtCurve.getPoint(u);

    // Moving hold drift (incommensurate sines, never dead-still)
    const sx = Math.sin(elapsedSec * 0.92) * this.sway * this.driftScale + Math.cos(elapsedSec * 0.53) * this.sway * 0.45 * this.driftScale;
    const sy = Math.cos(elapsedSec * 0.77) * this.sway * 0.75 * this.driftScale;

    this.camera.position.set(p.x + sx, Math.max(this.minY, p.y + sy), p.z);

    const f = this.sampleFov(u);
    if (Math.abs(this.camera.fov - f) > 0.01) {
      this.camera.fov = f;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(tgt);
  }
}

// -----------------------------------------------------------------------------
// CameraMove — single camera move within a shot
// -----------------------------------------------------------------------------
export class CameraMove {
  constructor(opts = {}) {
    this.kind = opts.kind || 'push';
    this.start = opts.start || { pos: [0, 2.2, 8], target: [0, 1.4, -1], fov: 44 };
    this.end = opts.end || { pos: [0.3, 2.0, 6.5], target: [0.2, 1.4, -1.2], fov: 38 };
    this.ease = opts.ease || 'smootherstep';
    this.duration = opts.duration ?? 1.0;
  }

  easeFn(t) {
    switch (this.ease) {
      case 'easeInOutCubic': return easeInOutCubic(t);
      case 'easeOutBack': return easeOutBack(t);
      case 'easeInOutBack': return easeInOutBack(t);
      case 'linear': return t;
      default: return smootherstep(t);
    }
  }

  sample(u) {
    const e = this.easeFn(u);
    const pos = this.start.pos.map((v, i) => v + (this.end.pos[i] - v) * e);
    const tgt = this.start.target.map((v, i) => v + (this.end.target[i] - v) * e);
    const fov = this.start.fov + (this.end.fov - this.start.fov) * e;
    return { pos, tgt, fov };
  }
}

// -----------------------------------------------------------------------------
// applyCameraMove — apply a CameraMove to a camera
// -----------------------------------------------------------------------------
export function applyCameraMove(camera, move, normalizedTime, elapsedSec, sway = 0.015) {
  const { pos, tgt, fov } = move.sample(normalizedTime);

  const sx = Math.sin(elapsedSec * 0.92) * sway + Math.cos(elapsedSec * 0.53) * sway * 0.45;
  const sy = Math.cos(elapsedSec * 0.77) * sway * 0.75;

  camera.position.set(pos[0] + sx, Math.max(0.6, pos[1] + sy), pos[2]);
  camera.lookAt(tgt[0], tgt[1], tgt[2]);

  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

// -----------------------------------------------------------------------------
// cameraShake — impact shake offset
// -----------------------------------------------------------------------------
export function cameraShake(t, onset, intensity = 0.15, decay = 2.0) {
  const age = Math.max(0, t - onset);
  const amp = intensity * Math.exp(-age * decay);
  const x = Math.sin(t * 23) * amp;
  const y = Math.cos(t * 17) * amp * 0.6;
  const z = Math.sin(t * 19) * amp * 0.4;
  return new THREE.Vector3(x, y, z);
}

// -----------------------------------------------------------------------------
// CrossfadeManager — manages shot-to-shot crossfades
// -----------------------------------------------------------------------------
export class CrossfadeManager {
  constructor(domElement) {
    this.domElement = domElement;
    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '50';
    this.canvas.style.opacity = '0';
    this.canvas.style.transition = 'opacity 0.4s ease';
    domElement.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.active = false;
    this.startTime = 0;
    this.duration = 0.4;
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  start(t) {
    this.active = true;
    this.startTime = t;
    this.canvas.style.transition = 'none';
    this.canvas.style.opacity = '1';
    // Force reflow
    void this.canvas.offsetHeight;
    this.canvas.style.transition = `opacity ${this.duration}s ease`;
    this.canvas.style.opacity = '0';
  }

  update(t) {
    if (!this.active) return false;
    const age = t - this.startTime;
    if (age >= this.duration) {
      this.active = false;
      this.canvas.style.opacity = '0';
      return false;
    }
    return true;
  }

  // Draw a frame from a source canvas (for crossfade between renders)
  drawFrame(srcCanvas) {
    if (!this.ctx || !srcCanvas) return;
    this.ctx.drawImage(srcCanvas, 0, 0, this.canvas.width, this.canvas.height);
  }
}
