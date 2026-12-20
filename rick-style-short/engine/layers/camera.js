// Layer 05: THE CAMERA (v6 Final) — Dynamic Framing + Moves
// Implements cinematic framing: push-ins, pans, tilts, orbits, and dynamic
// easing between keyframes at 24 fps. CPU-safe: all math is pure `t` functions.
import * as THREE from 'three';

// -----------------------------------------------------------------------------
// Easing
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

/**
 * Holden's critically damped spring (from Cartoon_Shorts_System.pdf section 3.1).
 * Half-life 0.25-0.5s for follow cams, 0.6-1.0s for slow drifts.
 */
export function springStep(x, v, goal, halflife = 0.35, dt = 1 / 24) {
  const y = (2 * Math.LN2) / Math.max(halflife, 1e-5);
  const j0 = x - goal;
  const j1 = v + j0 * y;
  const e = Math.exp(-y * dt);
  return [e * (j0 + j1 * dt) + goal, e * (v - j1 * y * dt)];
}

// -----------------------------------------------------------------------------
// StorybookCameraRig — samples Catmull-Rom splines for position & target,
// interpolates FOV, adds subtle moving-hold drift.
// -----------------------------------------------------------------------------
export class StorybookCameraRig {
  constructor(camera, keyframes = [], opts = {}) {
    this.camera = camera;
    this.sway = opts.sway ?? 0.022;
    this.minY = opts.minY ?? 0.72;
    this.driftScale = opts.driftScale ?? 1.0;

    const pts = keyframes.length >= 2 ? keyframes : [
      { t: 0.0, pos: [0.8, 2.1, 8.2], target: [0, 1.45, -1.0], fov: 44 },
      { t: 0.5, pos: [-1.0, 2.35, 6.2], target: [0.25, 1.5, -1.8], fov: 40 },
      { t: 1.0, pos: [0.2, 1.95, 4.9], target: [0, 1.55, -0.8], fov: 36 },
    ];
    this.keyframes = pts;
    this.posCurve = new THREE.CatmullRomCurve3(pts.map((k) => new THREE.Vector3(...k.pos)), false, 'catmullrom', 0.45);
    this.tgtCurve = new THREE.CatmullRomCurve3(pts.map((k) => new THREE.Vector3(...k.target)), false, 'catmullrom', 0.45);
  }

  sampleFov(u) {
    const kfs = this.keyframes;
    if (kfs.length === 1) return kfs[0].fov ?? 42;
    const scaled = u * (kfs.length - 1);
    const i = Math.min(kfs.length - 2, Math.floor(scaled));
    const a = kfs[i].fov ?? 42;
    const b = kfs[i + 1].fov ?? 42;
    return a + (b - a) * smootherstep(scaled - i);
  }

  update(normalizedTime, elapsedSec = 0) {
    const u = Math.max(0, Math.min(1, normalizedTime));
    const p = this.posCurve.getPoint(u);
    const tgt = this.tgtCurve.getPoint(u);

    // Moving hold drift (two incommensurate sines, >= 1.5s period so never jerky or dead-still)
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
// CameraMove — describes a single camera move within a shot:
//   kind: 'push' | 'pull' | 'pan' | 'tilt' | 'orbit' | 'static'
//   start/end: camera state at normalized u=0 and u=1
//   ease: easing function name
// -----------------------------------------------------------------------------
export class CameraMove {
  constructor(opts = {}) {
    this.kind = opts.kind || 'push';
    this.start = opts.start || { pos: [0, 2.2, 8], target: [0, 1.4, -1], fov: 44 };
    this.end = opts.end || { pos: [0.3, 2.0, 6.5], target: [0.2, 1.4, -1.2], fov: 38 };
    this.ease = opts.ease || 'smootherstep';
    this.duration = opts.duration ?? 1.0; // seconds within the shot
  }

  easeFn(t) {
    switch (this.ease) {
      case 'easeInOutCubic': return easeInOutCubic(t);
      case 'easeOutBack': return easeOutBack(t);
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

export function applyCameraMove(camera, move, normalizedTime, elapsedSec, sway = 0.02) {
  const { pos, tgt, fov } = move.sample(normalizedTime);

  // Subtle moving-hold drift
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
// Camera shake — for impact moments (explosions, slams, etc.)
// Returns offset vector to add to camera position.
// -----------------------------------------------------------------------------
export function cameraShake(t, onset, intensity = 0.15, decay = 2.0) {
  const age = Math.max(0, t - onset);
  const amp = intensity * Math.exp(-age * decay);
  const x = Math.sin(t * 23) * amp;
  const y = Math.cos(t * 17) * amp * 0.6;
  const z = Math.sin(t * 19) * amp * 0.4;
  return new THREE.Vector3(x, y, z);
}
