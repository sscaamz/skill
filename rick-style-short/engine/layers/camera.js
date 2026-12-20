// Layer 05: THE CAMERA — Continuous C1 Spline + Holden's Critically Damped Spring
// Implements the measured 813-framing move-land-hold rules at 24 fps.
import * as THREE from 'three';

function smootherstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (6 * x - 15) + 10);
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

export class StorybookCameraRig {
  constructor(camera, keyframes = [], opts = {}) {
    this.camera = camera;
    this.sway = opts.sway ?? 0.022;
    this.minY = opts.minY ?? 0.72;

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
    const sx = Math.sin(elapsedSec * 0.92) * this.sway + Math.cos(elapsedSec * 0.53) * this.sway * 0.45;
    const sy = Math.cos(elapsedSec * 0.77) * this.sway * 0.75;

    this.camera.position.set(p.x + sx, Math.max(this.minY, p.y + sy), p.z);

    const f = this.sampleFov(u);
    if (Math.abs(this.camera.fov - f) > 0.01) {
      this.camera.fov = f;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(tgt);
  }
}
