// Layer 03: THE CHARACTERS (v6 Final) — Deterministic Sticker Rig
//
// Every animation, turn, expression, pose transition and prop motion is a
// 100% pure deterministic function of `t`. Nothing accumulates frame-to-frame,
// so render_frames.mjs may seek to arbitrary timestamps in any order and the
// result is identical.
//
// Optimized for CPU-only SwiftShader on 2-core AMD EPYC + 8 GB RAM:
// - Canvas-based vinyl cards (no expensive 3D skinning)
// - All motion is pure math of `t` — no per-frame geometry rebuilds
// - Simple two-segment limbs with grounded foot planting
//
// Features:
// - Real walk/run/march cycles with hip swing, knee bend, foot plant & roll
// - Arm counter-swing coordinated with legs
// - Pose-to-pose easing with anticipation, overshoot and settle
// - Deterministic left/right paper turns with lean
// - Per-character lip-sync: ONLY the speaking character moves their mouth
// - Viseme mouth shapes (open, closed, rounded, teeth) synced to frame
// - Secondary motion: scarf flutter, coat tails, head bob, hair sway
// - Squash and stretch on movement and weight shift
// - Proportionally scaled hand-held props locked to the hand
// - Hand-off system: props arc from hand A → hand B (see PropSprite)
// - 12 story-matched OUTFITS + custom color/hat overrides
import * as THREE from 'three';

const INK = '#1B1530';
const FPS = 24;

// -----------------------------------------------------------------------------
// Deterministic string -> [0,1) hash (no Math.random, so renders are identical
// across page loads and safe for arbitrary timestamp seeking).
// -----------------------------------------------------------------------------
function nameHash(s) {
  let h = 0;
  const str = String(s ?? 'hero');
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return (h >>> 0) / 0xFFFFFFFF;
}

// -----------------------------------------------------------------------------
// Easing (pure, deterministic)
// -----------------------------------------------------------------------------
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
// Anticipation + overshoot + settle for pose flips & turns.
function easeInOutBack(t) {
  const c1 = 1.70158, c2 = c1 * 1.525;
  return t < 0.5
    ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
    : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
}
function easeOutSine(t) { return Math.sin(t * Math.PI / 2); }
// Anticipation ease: pull back slightly before moving forward.
function easeAnticipate(t) {
  return t < 0.5 ? (2 * t) * (2 * t) : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

// -----------------------------------------------------------------------------
// Discrete state keys that snap (with anticipation at blend midpoint).
// -----------------------------------------------------------------------------
const DISCRETE = ['pose', 'expression', 'outfit', 'heldItem', 'heldItemColor', 'facing', 'talking', 'hat', 'glasses', 'mustache'];
// Continuous keys that blend smoothly.
const CONTINUOUS = ['lookX', 'lookY', 'lean', 'scale'];

export const OUTFITS = {
  soldier_1914: { headColor: '#FFF7EA', coatColor: '#6B6E4A', vestColor: '#4E5035', scarfColor: '#8B7355', hat: 'brodie', hatColor: '#56593C', bootColor: '#2E261E', gloveColor: '#FFF7EA' },
  sailor:       { headColor: '#FFF8EB', coatColor: '#3A5F7D', vestColor: '#F4F1EA', scarfColor: '#E63946', hat: 'sailor_cap', hatColor: '#F4F1EA', bootColor: '#2B2420', gloveColor: '#FFF8EB' },
  scientist:    { headColor: '#FFF8EB', coatColor: '#F1F3F5', vestColor: '#495057', scarfColor: '#339AF0', hat: 'none', glasses: true, hairColor: '#ADB5BD', bootColor: '#2B252E', gloveColor: '#FFF8EB' },
  pilot:        { headColor: '#FFF5E6', coatColor: '#7A4B2A', vestColor: '#E9DCC9', scarfColor: '#F4F1EA', hat: 'aviator', hatColor: '#5A351D', bootColor: '#332117', gloveColor: '#5A351D' },
  detective:    { headColor: '#FFF6E8', coatColor: '#C9A66B', vestColor: '#3D3B48', scarfColor: null, hat: 'fedora', hatColor: '#4A4036', bootColor: '#2A221C', gloveColor: '#FFF6E8' },
  chef:         { headColor: '#FFF7EB', coatColor: '#FFFFFF', vestColor: '#E03131', scarfColor: '#1971C2', hat: 'chef', hatColor: '#FFFFFF', mustache: true, hairColor: '#2B2118', bootColor: '#2B252E', gloveColor: '#FFF7EB' },
  king:         { headColor: '#FFF8EB', coatColor: '#9B1C31', vestColor: '#F59F00', scarfColor: '#FFF3BF', hat: 'crown', hatColor: '#FFCA28', bootColor: '#3E1C24', gloveColor: '#FFF8EB' },
  explorer:     { headColor: '#FFEFE0', coatColor: '#B88E56', vestColor: '#6D4C2F', scarfColor: '#D9480F', hat: 'pith', hatColor: '#D4B483', bootColor: '#4A311D', gloveColor: '#FFEFE0' },
  worker:       { headColor: '#FFF6E8', coatColor: '#2B6CB0', vestColor: '#E8833A', scarfColor: null, hat: 'hardhat', hatColor: '#FFCA28', bootColor: '#3A2C22', gloveColor: '#8C6239' },
  astronaut:    { headColor: '#FFF8EB', coatColor: '#E9ECEF', vestColor: '#E05A47', scarfColor: '#3B4252', hat: 'visor', hatColor: '#4EA8DE', bootColor: '#495057', gloveColor: '#E9ECEF' },
  medic:        { headColor: '#FFF8EB', coatColor: '#F8F9FA', vestColor: '#D64545', scarfColor: '#2B8A3E', hat: 'cap', hatColor: '#F8F9FA', bootColor: '#343A40', gloveColor: '#E7F5FF' },
  civilian:     { headColor: '#FFF8EB', coatColor: '#2A9D8F', vestColor: '#E9C46A', scarfColor: null, hat: 'beanie', hatColor: '#E76F51', bootColor: '#264653', gloveColor: '#FFF8EB' },
};

let _shadowTexCache = null;
function getSoftShadowTexture() {
  if (_shadowTexCache) return _shadowTexCache;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(30, 22, 54, 0.50)');
  g.addColorStop(0.55, 'rgba(30, 22, 54, 0.22)');
  g.addColorStop(1.0, 'rgba(30, 22, 54, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _shadowTexCache = tex;
  return tex;
}

// -----------------------------------------------------------------------------
// Head outline helper
// -----------------------------------------------------------------------------
export function traceHead(ctx, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
}

// -----------------------------------------------------------------------------
// Proportionally scaled, recognizable hand-held prop drawn centered at (0,0).
// Callers translate to the hand position first.
// -----------------------------------------------------------------------------
export function drawHeldItem(ctx, item, x, y, t, customColor = null) {
  if (!item) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (item === 'cigarette') {
    ctx.rotate(-0.22);
    ctx.fillStyle = '#F8F9FA';
    ctx.fillRect(0, -4, 30, 8);
    ctx.strokeRect(0, -4, 30, 8);
    ctx.fillStyle = '#D99B52';
    ctx.fillRect(0, -4, 9, 8);
    ctx.strokeRect(0, -4, 9, 8);
    ctx.fillStyle = '#FF6B35';
    ctx.fillRect(28, -4, 5, 8);
    ctx.strokeRect(28, -4, 5, 8);
    ctx.strokeStyle = 'rgba(235, 240, 250, 0.72)';
    ctx.lineWidth = 2.5;
    const s = Math.sin(t * 4.2) * 3;
    ctx.beginPath();
    ctx.moveTo(31, -6);
    ctx.quadraticCurveTo(34 + s, -16, 29 - s, -26);
    ctx.stroke();
  } else if (item === 'chocolate') {
    ctx.rotate(-0.1);
    ctx.fillStyle = '#5C3317';
    ctx.fillRect(-10, -14, 24, 28);
    ctx.strokeRect(-10, -14, 24, 28);
    ctx.fillStyle = '#C92A2A';
    ctx.fillRect(-10, 0, 24, 14);
    ctx.strokeRect(-10, 0, 24, 14);
    ctx.strokeStyle = '#3B1E0D'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, -14); ctx.lineTo(2, 0); ctx.stroke();
  } else if (item === 'letter' || item === 'paper') {
    ctx.rotate(-0.12);
    ctx.fillStyle = '#FFF7E0';
    ctx.fillRect(-12, -10, 28, 20);
    ctx.strokeRect(-12, -10, 28, 20);
    ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(2, 2); ctx.lineTo(16, -10); ctx.stroke();
    ctx.fillStyle = '#D64545';
    ctx.beginPath(); ctx.arc(2, 2, 4, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'cup' || item === 'mug') {
    ctx.fillStyle = customColor || '#F1F3F5';
    ctx.beginPath(); ctx.roundRect(-8, -12, 20, 22, 4); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(13, -1, 6, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,245,255,0.75)'; ctx.lineWidth = 2.5;
    const sw = Math.sin(t * 4) * 2.5;
    ctx.beginPath(); ctx.moveTo(2, -15); ctx.quadraticCurveTo(4 + sw, -23, 0 - sw, -30); ctx.stroke();
  } else if (item === 'lantern') {
    ctx.fillStyle = '#3B314F';
    ctx.beginPath(); ctx.arc(2, -18, 7, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#FFE082';
    ctx.fillRect(-7, -14, 18, 24);
    ctx.strokeRect(-7, -14, 18, 24);
    ctx.fillStyle = '#3B314F';
    ctx.fillRect(-9, -18, 22, 5);
    ctx.fillRect(-9, 10, 22, 5);
    // Glow inside lantern
    ctx.fillStyle = 'rgba(255, 224, 130, 0.6)';
    ctx.beginPath(); ctx.arc(2, -6, 5, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'coin') {
    ctx.fillStyle = '#FFCA28';
    ctx.beginPath(); ctx.arc(4, -2, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#B8860B'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(4, -2, 5.5, 0, Math.PI * 2); ctx.stroke();
  } else if (item === 'key') {
    ctx.rotate(0.35);
    ctx.fillStyle = '#F4B942';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillRect(7, -2.5, 20, 5); ctx.strokeRect(7, -2.5, 20, 5);
    ctx.fillRect(20, 2.5, 4, 6); ctx.fillRect(25, 2.5, 3, 4);
  } else if (item === 'apple') {
    ctx.fillStyle = customColor || '#E03131';
    ctx.beginPath(); ctx.arc(4, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#5C3A21'; ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(6, -18); ctx.stroke();
    ctx.fillStyle = '#40C057'; ctx.beginPath(); ctx.ellipse(10, -14, 5, 3, -0.4, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'flower') {
    ctx.strokeStyle = '#2B8A3E'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(2, 12); ctx.lineTo(4, -16); ctx.stroke();
    ctx.fillStyle = customColor || '#FF6B9D'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath(); ctx.arc(4 + Math.cos(a) * 6, -18 + Math.sin(a) * 6, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#FFD43B'; ctx.beginPath(); ctx.arc(4, -18, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'bottle') {
    ctx.fillStyle = customColor || '#B07239';
    ctx.beginPath(); ctx.roundRect(-6, -12, 16, 26, 5); ctx.fill(); ctx.stroke();
    ctx.fillRect(-2, -22, 8, 12); ctx.strokeRect(-2, -22, 8, 12);
    ctx.fillStyle = '#D9B382'; ctx.fillRect(-2, -26, 8, 5);
  } else if (item === 'spoon') {
    ctx.rotate(-0.45);
    ctx.strokeStyle = '#ADB5BD'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(24, -12); ctx.stroke();
    ctx.fillStyle = '#DEE2E6'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(27, -15, 7, 4.5, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (item === 'bread') {
    ctx.fillStyle = '#D4A359';
    ctx.beginPath(); ctx.ellipse(4, 0, 18, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8F5E3B'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(4, 0, 4, 0, Math.PI * 2); ctx.stroke();
  } else if (item === 'book') {
    ctx.fillStyle = customColor || '#3B5BDB';
    ctx.fillRect(-8, -14, 22, 28); ctx.strokeRect(-8, -14, 22, 28);
    ctx.fillStyle = '#F8F9FA'; ctx.fillRect(10, -12, 4, 24);
    ctx.fillStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-8, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -14); ctx.lineTo(14, 14); ctx.stroke();
  } else if (item === 'ball') {
    ctx.fillStyle = '#F8F9FA';
    ctx.beginPath(); ctx.arc(4, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(4, 0, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'flashlight') {
    ctx.fillStyle = '#495057';
    ctx.fillRect(-6, -5, 24, 10); ctx.strokeRect(-6, -5, 24, 10);
    ctx.fillStyle = '#FFE066';
    ctx.fillRect(16, -7, 6, 14); ctx.strokeRect(16, -7, 6, 14);
    // Beam hint
    ctx.fillStyle = 'rgba(255, 224, 102, 0.3)';
    ctx.beginPath(); ctx.moveTo(22, -3); ctx.lineTo(34, -12); ctx.lineTo(34, 12); ctx.closePath(); ctx.fill();
  } else if (item === 'box') {
    ctx.fillStyle = customColor || '#C99663';
    ctx.fillRect(-11, -11, 24, 22); ctx.strokeRect(-11, -11, 24, 22);
    ctx.strokeStyle = '#8F5E3B'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(13, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
  } else {
    ctx.fillStyle = customColor || '#FFD43B';
    ctx.beginPath(); ctx.arc(4, 0, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  ctx.restore();
}

// -----------------------------------------------------------------------------
// Two-segment limb: shoulder/hip -> elbow/knee -> hand/foot.
// -----------------------------------------------------------------------------
function drawLimb(ctx, from, to, bend, lineWidth = 10, jointRadius = 7) {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const joint = [mx + nx * bend, my + ny * bend];

  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(joint[0], joint[1]);
  ctx.lineTo(to[0], to[1]);
  ctx.stroke();

  ctx.fillStyle = '#E8E4DA';
  ctx.beginPath();
  ctx.arc(joint[0], joint[1], jointRadius * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(joint[0], joint[1], jointRadius * 0.85, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = lineWidth;
}

// -----------------------------------------------------------------------------
// Deterministic pose: every joint position is a pure function of (config, t).
// -----------------------------------------------------------------------------
export function computePose(cfg, t) {
  const preset = OUTFITS[cfg.outfit] || {};
  const scale = cfg.scale || 1.0;
  const ph = cfg.phaseOffset || 0;

  const pose = cfg.pose || 'idle';
  const expr = cfg.expression || 'neutral';
  const facing = cfg.facing >= 0 ? 1 : -1;
  const isMoving = pose === 'walk' || pose === 'run' || pose === 'march';

  // ---------- Breath & body sway ----------
  const breath = 1 + 0.015 * Math.sin((t * 2 * Math.PI) / 2.7 + ph);
  const bodySway = isMoving ? 0 : Math.sin(t * 1.9 + ph) * 0.015;
  const lean = cfg.lean ?? (
    pose === 'run' ? 0.12 :
    pose === 'give' ? 0.06 :
    pose === 'kick' ? -0.08 :
    pose === 'cheer' ? Math.sin(t * 6.5 + ph) * 0.04 :
    pose === 'panic' ? Math.sin(t * 14 + ph) * 0.08 :
    bodySway
  );

  let sy = breath;
  if (pose === 'shocked' || pose === 'panic') sy = 1.0 + 0.06 * Math.sin(t * 16);
  if (pose === 'cheer') sy = 1.0 + Math.abs(Math.sin(t * 5.2 + ph)) * 0.05;
  // Squash and stretch: when body goes down (sy up), width goes down (sx down) and vice versa
  const sx = 1 / Math.sqrt(sy);

  // ---------- Gait (walk / run / march) ----------
  const gaitSpeed = pose === 'run' ? 2.6 : pose === 'march' ? 1.9 : 1.4;
  const gaitPhase = ((t * gaitSpeed) % 1.0 + 1.0) % 1.0;
  const strideAmt = pose === 'run' ? 34 : pose === 'march' ? 20 : 16;
  const liftH = pose === 'run' ? 30 : pose === 'march' ? 22 : 14;
  const bobAmt = pose === 'run' ? 16 : pose === 'march' ? 10 : 0;
  // Double bounce for walk (down on each step), single for run
  const bob = isMoving
    ? (pose === 'walk'
       ? Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * bobAmt + Math.abs(Math.sin(gaitPhase * Math.PI * 4)) * bobAmt * 0.5
       : Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * bobAmt)
    : Math.sin(t * 2.2 + ph) * 2.5;

  const legTopY = 356 - bob;
  const footY = 474;
  const hipX = 23;
  const torsoTopY = 232 - bob;
  const shoulderY = 258 - bob;
  const headY = 152 - bob;
  const headRx = 76;
  const headRy = 71;

  // ---------- Legs (grounded, two-segment) ----------
  const p2 = gaitPhase * Math.PI * 2;
  // Left foot planted in first half, swings in second; right foot opposite.
  const leftPlanted = gaitPhase < 0.5;
  const rightPlanted = !leftPlanted;
  // Foot lift curve: ease up and down smoothly
  const leftLift = leftPlanted ? 0 : Math.sin((gaitPhase - 0.5) * 2 * Math.PI) * liftH;
  const rightLift = rightPlanted ? 0 : Math.sin(gaitPhase * 2 * Math.PI) * liftH;

  const leftFootX = -hipX - Math.cos(p2) * strideAmt;
  const rightFootX = hipX + Math.cos(p2) * strideAmt;
  const leftFootY = footY - leftLift;
  const rightFootY = footY - rightLift;

  const limbs = {
    leftFoot:  [leftFootX, leftFootY],
    rightFoot: [rightFootX, rightFootY],
    leftKnee:  null,
    rightKnee: null,
  };

  function knee(hip, foot, planted) {
    const mx = (hip[0] + foot[0]) / 2;
    const my = (hip[1] + foot[1]) / 2;
    const dx = foot[0] - hip[0];
    const dy = foot[1] - hip[1];
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    // Knee bends outward when swinging, soft when planted for stability
    const bend = planted ? 8 : (pose === 'run' ? 28 : 24);
    return [mx + nx * bend, my + ny * bend];
  }
  const lHip = [-hipX, legTopY];
  const rHip = [ hipX, legTopY];
  limbs.leftKnee = knee(lHip, limbs.leftFoot, leftPlanted);
  limbs.rightKnee = knee(rHip, limbs.rightFoot, rightPlanted);

  // ---------- Arms (two-segment, counter-swing with legs) ----------
  const drawArmTarget = (side, tx, ty, bend) => ({ side, tx, ty, bend });
  let armTargets = [];
  if (pose === 'give') {
    armTargets = [drawArmTarget(-1, -76, 330, -14), drawArmTarget(1, 134, 258, 14)];
  } else if (pose === 'receive') {
    armTargets = [drawArmTarget(-1, -68, 326, -12), drawArmTarget(1, 114, 266, 18)];
  } else if (pose === 'hold') {
    armTargets = [drawArmTarget(-1, -76, 332, -14), drawArmTarget(1, 96, 274 + Math.sin(t * 2.4 + ph) * 4, 24)];
  } else if (pose === 'wave') {
    armTargets = [drawArmTarget(-1, -76, 326 + Math.sin(t * 2.6 + ph) * 5, -18), drawArmTarget(1, 96 + Math.sin(t * 7.5 + ph) * 16, 178 + Math.cos(t * 7.5 + ph) * 10, 28)];
  } else if (pose === 'cheer') {
    const pump = Math.sin(t * 6.5 + ph) * 16;
    armTargets = [drawArmTarget(-1, -92, 168 + pump, -26), drawArmTarget(1, 92, 168 - pump, 26)];
  } else if (pose === 'salute') {
    armTargets = [drawArmTarget(-1, -72, 336, -14), drawArmTarget(1, 56, 134, 48)];
  } else if (pose === 'talk') {
    const gest = Math.sin(t * 5.2 + ph) * 18;
    armTargets = [drawArmTarget(-1, -86, 296 - gest * 0.5, -22), drawArmTarget(1, 94, 274 + gest, 24)];
  } else if (pose === 'point') {
    armTargets = [drawArmTarget(-1, -74, 332 + Math.sin(t * 2 + ph) * 4, -16), drawArmTarget(1, 130, 238 + Math.sin(t * 3.2 + ph) * 5, 20)];
  } else if (pose === 'pour') {
    armTargets = [drawArmTarget(-1, -74, 322, -14), drawArmTarget(1, 118, 270 + Math.sin(t * 4.2 + ph) * 7, 22)];
  } else if (pose === 'panic') {
    armTargets = [drawArmTarget(-1, -104, 180 + Math.sin(t * 14 + ph) * 14, -26), drawArmTarget(1, 104, 180 - Math.sin(t * 14 + ph) * 14, 26)];
  } else if (pose === 'shrug') {
    armTargets = [drawArmTarget(-1, -94, 244 + Math.sin(t * 2.5 + ph) * 4, -26), drawArmTarget(1, 94, 244 + Math.sin(t * 2.5 + ph) * 4, 26)];
  } else if (pose === 'kick') {
    armTargets = [drawArmTarget(-1, -92, 272, -20), drawArmTarget(1, 88, 296, 20)];
  } else if (pose === 'run' || pose === 'march') {
    // Counter-swing: left arm forward when right leg forward
    const swing = strideAmt * 1.25;
    const armLift = pose === 'run' ? 12 : 0;
    armTargets = [drawArmTarget(-1, -76 + swing, 304 + armLift, -22), drawArmTarget(1, 76 - swing, 304 - armLift, 22)];
  } else if (pose === 'walk') {
    // Gentle counter-swing walk
    const swing = strideAmt * 0.9;
    const armLift = Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * 6;
    armTargets = [drawArmTarget(-1, -76 + swing, 304 + armLift, -18), drawArmTarget(1, 76 - swing, 304 - armLift, 18)];
  } else {
    // Idle: gentle sway
    const swayX = Math.sin(t * 2.1 + ph) * 4;
    const swayY = Math.cos(t * 2.1 + ph) * 5;
    armTargets = [drawArmTarget(-1, -78 + swayX, 336 + swayY, -18), drawArmTarget(1, 78 - swayX, 336 - swayY, 18)];
  }

  // Resolve arm targets into canvas x (mirror for left side) + compute elbows.
  const arms = armTargets.map((a) => {
    const canvasX = a.side === 1 ? a.tx : -a.tx;
    return {
      side: a.side,
      hand: [canvasX, a.ty],
      shoulder: [a.side * 46, shoulderY],
      elbow: null,
      bend: a.bend * a.side,
    };
  });
  for (const arm of arms) {
    const mx = (arm.shoulder[0] + arm.hand[0]) / 2;
    const my = (arm.shoulder[1] + arm.hand[1]) / 2;
    const dx = arm.hand[0] - arm.shoulder[0];
    const dy = arm.hand[1] - arm.shoulder[1];
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    arm.elbow = [mx + nx * arm.bend, my + ny * arm.bend];
  }
  const rightHand = arms.find((a) => a.side === 1);
  const leftHand = arms.find((a) => a.side === -1);

  // ---------- Head / face ----------
  // Head nod: talking nods, laughing bobs, idle subtle nod
  const headNod = (cfg.talking === true || expr === 'laughing') ? Math.sin(t * 8 + ph) * 0.05 : Math.sin((t * 2 * Math.PI) / 3.4 + ph) * 0.03;
  // Head turn toward look direction
  const headTurn = (cfg.lookX ?? 0) * 0.15;
  const lookX = cfg.lookX ?? 0;
  const lookY = cfg.lookY ?? 0;
  const eyeY = -6 + lookY * 4;
  const eyeX = 24;
  const lx = lookX * 5;

  // ---------- Secondary motion: scarf ----------
  const scarfLag = t - 3 / 24;
  const scarfFlutter = Math.sin(scarfLag * 6 + ph) * 10;

  return {
    scale, facing, sx, sy, lean, breath,
    legTopY, footY, hipX, torsoTopY, shoulderY, headY, headRx, headRy,
    headNod, headTurn, lookX, lookY, eyeY, eyeX, lx,
    leftFoot: limbs.leftFoot, rightFoot: limbs.rightFoot,
    leftKnee: limbs.leftKnee, rightKnee: limbs.rightKnee,
    leftHip: lHip, rightHip: rHip,
    arms, rightHand: rightHand ? rightHand.hand : null, leftHand: leftHand ? leftHand.hand : null,
    isMoving, gaitPhase, scarfFlutter, ph,
  };
}

// -----------------------------------------------------------------------------
// Drawing
// -----------------------------------------------------------------------------
export function drawStickerCharacter(ctx, w, h, cfg, pose, t, opts) {
  const { blink, isSpeaking, frameIdx } = opts;
  ctx.clearRect(0, 0, w, h);

  const preset = OUTFITS[cfg.outfit] || {};
  const headColor = cfg.headColor || preset.headColor || '#FFF8EB';
  const coatColor = cfg.coatColor || preset.coatColor || '#2A9D8F';
  const vestColor = cfg.vestColor || preset.vestColor || '#E9C46A';
  const scarfColor = cfg.scarfColor !== undefined ? cfg.scarfColor : (preset.scarfColor ?? null);
  const hat = cfg.hat || preset.hat || 'none';
  const hatColor = cfg.hatColor || preset.hatColor || '#4A4036';
  const bootColor = cfg.bootColor || preset.bootColor || '#2E2633';
  const gloveColor = cfg.gloveColor || preset.gloveColor || headColor;
  const glasses = cfg.glasses ?? preset.glasses ?? false;
  const mustache = cfg.mustache ?? preset.mustache ?? false;
  const hairColor = cfg.hairColor || preset.hairColor || '#3B2F2F';

  const {
    sx, sy, lean, legTopY, footY, torsoTopY, shoulderY, headY,
    headRx, headRy, headNod, headTurn, eyeY, eyeX, lx, lookX, lookY,
    leftFoot, rightFoot, leftKnee, rightKnee, leftHip, rightHip,
    arms, rightHand, leftHand, isMoving, scarfFlutter, ph,
  } = pose;

  const heldItem = cfg.heldItem || null;
  const heldItemColor = cfg.heldItemColor || null;
  const expr = cfg.expression || 'neutral';

  ctx.save();
  ctx.translate(w * 0.5, 476);
  ctx.scale(sx, sy);
  ctx.rotate(lean);
  ctx.translate(0, -476);

  // ---------- Legs ----------
  ctx.strokeStyle = INK;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const drawLeg = (hip, knee, foot, bootOut) => {
    ctx.beginPath();
    ctx.moveTo(hip[0], hip[1]);
    ctx.lineTo(knee[0], knee[1]);
    ctx.lineTo(foot[0], foot[1]);
    ctx.stroke();
    ctx.fillStyle = bootColor;
    ctx.beginPath();
    ctx.ellipse(foot[0] + bootOut, foot[1], 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.ellipse(foot[0] + bootOut, foot[1], 20, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 10;
  };
  drawLeg(leftHip, leftKnee, leftFoot, -5);
  drawLeg(rightHip, rightKnee, rightFoot, 5);

  // ---------- Arms ----------
  const gloveFill = gloveColor;
  for (const arm of arms) {
    drawLimb(ctx, arm.shoulder, arm.elbow, 0, 10, 7);
    drawLimb(ctx, arm.elbow, arm.hand, 0, 10, 7);
    ctx.fillStyle = gloveFill;
    ctx.beginPath();
    ctx.arc(arm.hand[0], arm.hand[1], 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(arm.hand[0], arm.hand[1], 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 10;
  }

  // Hand-held prop locked inside the right hand.
  if (heldItem && rightHand) {
    drawHeldItem(ctx, heldItem, rightHand[0], rightHand[1], t, heldItemColor);
  }

  // ---------- Torso ----------
  ctx.beginPath();
  ctx.moveTo(-46, torsoTopY + 12);
  ctx.quadraticCurveTo(0, torsoTopY - 8, 46, torsoTopY + 12);
  ctx.lineTo(54, legTopY + 10);
  ctx.quadraticCurveTo(0, legTopY + 24, -54, legTopY + 10);
  ctx.closePath();
  ctx.fillStyle = coatColor;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(27, 21, 48, 0.16)';
  ctx.fillRect(10, torsoTopY - 12, 64, 165);
  ctx.fillStyle = vestColor;
  ctx.fillRect(-15, torsoTopY, 30, 145);
  ctx.fillStyle = 'rgba(27,21,48,0.45)';
  for (let by = torsoTopY + 28; by < legTopY - 10; by += 26) {
    ctx.beginPath(); ctx.arc(0, by, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(-46, torsoTopY + 12);
  ctx.quadraticCurveTo(0, torsoTopY - 8, 46, torsoTopY + 12);
  ctx.lineTo(54, legTopY + 10);
  ctx.quadraticCurveTo(0, legTopY + 24, -54, legTopY + 10);
  ctx.closePath();
  ctx.stroke();

  // ---------- Scarf (secondary motion, overlap lag) ----------
  if (scarfColor) {
    const flutter = scarfFlutter;
    ctx.fillStyle = scarfColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(-48, torsoTopY - 6, 96, 24, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(16, torsoTopY + 16);
    ctx.quadraticCurveTo(42 + flutter * 0.5, torsoTopY + 50, 32 + flutter, torsoTopY + 86);
    ctx.lineTo(12 + flutter, torsoTopY + 80);
    ctx.quadraticCurveTo(20 + flutter * 0.4, torsoTopY + 46, 2, torsoTopY + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // ---------- Head ----------
  ctx.save();
  ctx.translate(headTurn * 30, headY);
  ctx.rotate(headNod);

  for (const sSide of [-1, 1]) {
    ctx.fillStyle = headColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.ellipse(sSide * (headRx + 2), 6, 10, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  traceHead(ctx, headRx, headRy);
  ctx.fillStyle = headColor;
  ctx.fill();

  ctx.save();
  traceHead(ctx, headRx, headRy);
  ctx.clip();
  ctx.fillStyle = 'rgba(120, 108, 165, 0.14)';
  ctx.beginPath();
  ctx.ellipse(26, 30, headRx, headRy * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const cx of [-42, 42]) {
    const g = ctx.createRadialGradient(cx, 16, 1, cx, 16, 18);
    g.addColorStop(0, 'rgba(255, 126, 116, 0.36)');
    g.addColorStop(1, 'rgba(255, 126, 116, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 16, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  traceHead(ctx, headRx, headRy);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8.5;
  ctx.stroke();

  // ---------- Eyes ----------
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  // Eye dart: eyes look around slightly when idle
  const dart = isMoving ? 0 : Math.sin(t * 3.1 + ph) * 1.5;
  const erx = expr === 'shocked' ? 11 : 8.5;
  const ery = expr === 'shocked' ? 13 : 10.5;
  if (blink && expr !== 'shocked') {
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const sSide of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sSide * eyeX + lx + dart, eyeY + 2, 10, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    }
  } else {
    for (const sSide of [-1, 1]) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(sSide * eyeX + lx + dart, eyeY, erx, ery, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(sSide * eyeX + lx + dart - 2.6, eyeY - 3.6, 3.0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sSide * eyeX + lx + dart + 2.8, eyeY + 2.4, 1.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  if (glasses) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    for (const sSide of [-1, 1]) {
      ctx.beginPath(); ctx.arc(sSide * eyeX + lx + dart, eyeY, 17, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-7 + lx + dart, eyeY); ctx.lineTo(7 + lx + dart, eyeY); ctx.stroke();
  }

  // ---------- Eyebrows ----------
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  const browY = expr === 'angry' || expr === 'determined' ? -20 : expr === 'worried' || expr === 'sad' || expr === 'scared' ? -28 : expr === 'shocked' || expr === 'curious' ? -32 : -26;
  const browInner = expr === 'angry' || expr === 'determined' ? -16 : expr === 'worried' || expr === 'sad' || expr === 'scared' ? -24 : expr === 'shocked' || expr === 'curious' ? -10 : -14;
  if (expr === 'angry' || expr === 'determined') {
    ctx.beginPath(); ctx.moveTo(-42, browY - 4); ctx.lineTo(-14, browY + 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(42, browY - 4); ctx.lineTo(14, browY + 4); ctx.stroke();
  } else if (expr === 'worried' || expr === 'sad' || expr === 'scared') {
    ctx.beginPath(); ctx.moveTo(-40, browY); ctx.lineTo(-12, browY - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(40, browY); ctx.lineTo(12, browY - 8); ctx.stroke();
  } else if (expr === 'shocked' || expr === 'curious') {
    ctx.beginPath(); ctx.moveTo(-40, browY - 6); ctx.lineTo(-12, browY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(40, browY - 6); ctx.lineTo(12, browY); ctx.stroke();
  } else if (expr === 'smug') {
    ctx.beginPath(); ctx.moveTo(-36, browY + 2); ctx.lineTo(-14, browY + 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(38, browY - 8); ctx.lineTo(12, browY + 1); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-36, browY); ctx.lineTo(-14, browY + 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(36, browY); ctx.lineTo(14, browY + 1); ctx.stroke();
  }

  if (mustache) {
    ctx.fillStyle = hairColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(-12, 20, 14, 6, -0.2, 0, Math.PI * 2);
    ctx.ellipse(12, 20, 14, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // ---------- Mouth (ONLY this character's own speech chatters) ----------
  // Viseme-based mouth shapes: closed, open, rounded, teeth, smile, frown
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (isSpeaking && frameIdx % 4 !== 0) {
    const v = frameIdx % 8;
    if (v === 0 || v === 7) {
      // Closed (consonants like M, P, B)
      ctx.moveTo(-10, 28); ctx.quadraticCurveTo(0, 30, 10, 28); ctx.stroke();
    } else if (v === 1 || v === 2) {
      // Open wide (A, ah)
      ctx.ellipse(0, 28, 12, 11, 0, 0, Math.PI * 2); ctx.fill();
    } else if (v === 3 || v === 4) {
      // Rounded (O, U, W)
      ctx.ellipse(0, 28, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
    } else if (v === 5 || v === 6) {
      // Teeth showing (E, I)
      ctx.moveTo(-9, 26); ctx.lineTo(-9, 30); ctx.lineTo(9, 30); ctx.lineTo(9, 26); ctx.lineTo(0, 28); ctx.lineTo(-9, 26); ctx.stroke();
    }
  } else if (expr === 'shocked' || expr === 'scared') {
    ctx.ellipse(0, 30, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
  } else if (expr === 'laughing' || expr === 'happy') {
    ctx.arc(0, 22, 16, 0.1 * Math.PI, 0.9 * Math.PI); ctx.fill();
  } else if (expr === 'angry' || expr === 'sad' || expr === 'worried') {
    ctx.arc(0, 42, 14, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
  } else if (expr === 'smug') {
    ctx.moveTo(-12, 30); ctx.quadraticCurveTo(8, 36, 20, 22); ctx.stroke();
  } else if (expr === 'determined') {
    ctx.moveTo(-12, 28); ctx.lineTo(12, 28); ctx.stroke();
  } else {
    ctx.arc(0, 20, 13, 0.22 * Math.PI, 0.78 * Math.PI); ctx.stroke();
  }

  // ---------- Hat ----------
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  if (hat === 'brodie' || hat === 'pith') {
    ctx.fillStyle = hatColor;
    ctx.beginPath(); ctx.ellipse(0, -32, headRx * 1.24, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -32, headRx * 0.78, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (hat === 'sailor_cap') {
    ctx.fillStyle = hatColor;
    ctx.beginPath(); ctx.roundRect(-headRx * 0.82, -62, headRx * 1.64, 30, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2B5B84'; ctx.fillRect(-headRx * 0.74, -44, headRx * 1.48, 10);
  } else if (hat === 'hardhat') {
    ctx.fillStyle = hatColor;
    ctx.beginPath(); ctx.arc(0, -28, headRx * 0.94, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-headRx * 1.06, -34, headRx * 2.12, 14, 6); ctx.fill(); ctx.stroke();
  } else if (hat === 'aviator') {
    ctx.fillStyle = hatColor;
    ctx.beginPath(); ctx.arc(0, -14, headRx * 1.03, Math.PI * 0.96, Math.PI * 2.04); ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const gx of [-26, 26]) {
      ctx.fillStyle = '#3B314F'; ctx.beginPath(); ctx.arc(gx, -46, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7CE8FF'; ctx.beginPath(); ctx.arc(gx, -46, 11, 0, Math.PI * 2); ctx.fill();
    }
  } else if (hat === 'fedora') {
    ctx.fillStyle = hatColor;
    ctx.beginPath(); ctx.ellipse(0, -38, headRx * 1.24, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-headRx * 0.72, -84, headRx * 1.44, 48, 12); ctx.fill(); ctx.stroke();
  } else if (hat === 'beanie' || hat === 'cap') {
    ctx.fillStyle = hatColor;
    ctx.beginPath(); ctx.arc(0, -24, headRx * 0.96, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-headRx * 0.98, -34, headRx * 1.96, 20, 10); ctx.fill(); ctx.stroke();
  } else if (hat === 'crown') {
    ctx.fillStyle = hatColor;
    ctx.beginPath();
    ctx.moveTo(-48, -54); ctx.lineTo(-56, -108); ctx.lineTo(-20, -80);
    ctx.lineTo(0, -116); ctx.lineTo(20, -80); ctx.lineTo(56, -108); ctx.lineTo(48, -54);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (hat === 'chef') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(-26, -82, 28, 0, Math.PI * 2).arc(0, -94, 32, 0, Math.PI * 2).arc(26, -82, 28, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-50, -72, 100, 30, 8); ctx.fill(); ctx.stroke();
  } else if (hat === 'visor') {
    ctx.fillStyle = 'rgba(78, 168, 222, 0.28)';
    ctx.beginPath(); ctx.arc(0, -4, headRx * 1.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

// -----------------------------------------------------------------------------
// Prop sprite: renders any heldItem onto a canvas texture so a prop can travel
// through the 3D world (hand-off arc, world interaction) independent of cards.
// -----------------------------------------------------------------------------
export class PropSprite {
  constructor({ item = 'coin', size = 1.1, color = null, fps = FPS } = {}) {
    this.item = item;
    this.size = size;
    this.color = color;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.scale.set(size, size, 1);
    this.visible = false;
    this.t = 0;
  }
  update(t) {
    this.t = t;
    const { ctx } = this;
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    ctx.translate(128, 128);
    drawHeldItem(ctx, this.item, 0, 0, t, this.color);
    ctx.restore();
    this.texture.needsUpdate = true;
    this.sprite.visible = this.visible;
  }
}

export class VinylCardCharacter {
  constructor(cfg = {}) {
    this.config = {
      name: 'hero',
      outfit: 'civilian',
      expression: 'neutral',
      pose: 'idle',
      facing: 1,
      talking: false,
      heldItem: null,
      heldItemColor: null,
      scale: 1.0,
      // Deterministic per-character phase/blink derived from the name hash so
      // every render is identical across page loads and arbitrary seeks.
      phaseOffset: nameHash(cfg.name) * 6,
      blinkPeriod: 3.1 + nameHash(cfg.name + 'blink') * 1.8,
      lookX: 0,
      lookY: 0,
      lean: 0,
      ...cfg,
    };
    // Effective (blended) state used for drawing.
    this.eff = { ...this.config };

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    const h = 2.68 * this.config.scale;
    this.plane = new THREE.Mesh(
      new THREE.PlaneGeometry(h, h),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, alphaTest: 0.05, side: THREE.FrontSide })
    );
    // Front-facing vinyl card (no billboarding) so hand/world positions are
    // deterministic in t and props parent cleanly. Facing is handled by scale.x.
    this.plane.position.y = h * 0.48;
    this.plane.rotation.y = 0;

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45 * this.config.scale, 1.45 * this.config.scale),
      new THREE.MeshBasicMaterial({ map: getSoftShadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;

    this.group = new THREE.Group();
    this.group.add(shadow);
    this.group.add(this.plane);
    this.handCanvas = { '1': [0, 0], '-1': [0, 0] };
    this.lastT = 0;

    // Pose-blend segment (snapshot → target). Pure function of t.
    this.seg = { active: false, t0: 0, t1: 0, from: null, to: null };
    // Turn segment (facing flip). Pure function of t since flip.
    this.turn = { active: false, t0: 0, dur: 0.18, from: 1, to: 1 };
    this.currentTurn = this.config.facing >= 0 ? 1 : -1;

    this.update(0, null, false);
  }

  cloneCfg(cfg) {
    const out = {};
    for (const k of Object.keys(cfg)) out[k] = cfg[k];
    return out;
  }

  effectiveAt(t) {
    if (!this.seg.active) return this.cloneCfg(this.config);
    const s = clamp((t - this.seg.t0) / Math.max(this.seg.t1 - this.seg.t0, 1e-6), 0, 1);
    return blendConfig(this.seg.from, this.seg.to, s);
  }

  // Apply a state change at time t. Snapshots current effective state as 'from'
  // so the blend is seek-order independent (pure function of t).
  setState(st = {}, t = 0) {
    const from = this.effectiveAt(t);
    const to = { ...this.config, ...st };
    const dur = blendDuration(st);
    this.config = to;
    this.seg = { active: dur > 0, t0: t, t1: t + dur, from, to: this.cloneCfg(to) };

    if (st.facing !== undefined) {
      const targetTurn = st.facing >= 0 ? 1 : -1;
      if (targetTurn !== this.currentTurn) {
        this.turn = { active: true, t0: t, dur: 0.18, from: this.currentTurn, to: targetTurn };
      }
    }
  }

  faceToward(targetX, t = this.lastT) {
    const facing = targetX >= this.group.position.x ? 1 : -1;
    if (facing !== this.config.facing) this.setState({ facing }, t);
  }

  // World-space position of a hand (canvas space → plane local → world).
  // Deterministic in t because pose + group transform are deterministic in t.
  handWorldPos(side) {
    const h = 2.68 * (this.config.scale || 1);
    const k = h / 512;
    const hc = this.handCanvas[String(side)];
    if (!hc) return this.group.position.clone();
    const facingFlip = this.plane.scale.x < 0 ? -1 : 1;
    const lx = (hc[0] - 256) * k * facingFlip;
    const ly = (256 - hc[1]) * k;
    return new THREE.Vector3(lx, ly + h * 0.48, 0).add(this.group.position);
  }

  update(t, camera, isSpeaking = false) {
    this.lastT = t;
    const frameIdx = Math.round(t * FPS);
    const bp = this.config.blinkPeriod;
    const b = ((t + this.config.phaseOffset) % bp + bp) % bp;
    const blink = b > bp - 0.2;

    // Resolve effective (blended) config — pure function of t.
    const eff = this.seg.active
      ? blendConfig(this.seg.from, this.seg.to, clamp((t - this.seg.t0) / Math.max(this.seg.t1 - this.seg.t0, 1e-6), 0, 1))
      : this.cloneCfg(this.config);
    if (this.seg.active && t >= this.seg.t1) this.seg.active = false;
    this.eff = eff;

    // Deterministic paper turn (function of t since flip).
    if (this.turn.active) {
      const s = clamp((t - this.turn.t0) / this.turn.dur, 0, 1);
      this.currentTurn = this.turn.from + (this.turn.to - this.turn.from) * easeInOutBack(s);
      if (s >= 1) this.turn.active = false;
    }
    const mag = Math.max(0.08, Math.abs(this.currentTurn));
    this.plane.scale.x = this.currentTurn >= 0 ? mag : -mag;

    const pose = computePose(eff, t);
    drawStickerCharacter(this.ctx, 512, 512, eff, pose, t, { blink, isSpeaking, frameIdx });
    this.texture.needsUpdate = true;

    // Cache hand canvas positions (right hand side=1, left side=-1).
    const right = pose.arms.find((a) => a.side === 1);
    const left = pose.arms.find((a) => a.side === -1);
    this.handCanvas['1'] = right ? right.hand : [46, 258];
    this.handCanvas['-1'] = left ? left.hand : [-46, 258];
  }
}

function blendDuration(st) {
  if (!st) return 0.12;
  if (st.pose !== undefined) return 0.22;   // anticipation + settle on pose change
  if (st.expression !== undefined) return 0.14;
  if (st.facing !== undefined) return 0.18;  // paper turn
  // heldItem snaps instantly so a hand-off never shows the prop in two hands.
  if (st.heldItem !== undefined) return 0.0;
  return 0.12;
}

// blendConfig is used by VinylCardCharacter but defined after class; hoist via function declaration
function blendConfig(from, to, s) {
  const out = {};
  for (const k of Object.keys(to)) {
    if (DISCRETE.includes(k)) {
      out[k] = s >= 0.5 ? to[k] : from[k];
    } else if (CONTINUOUS.includes(k)) {
      out[k] = lerp(from[k] || 0, to[k] || 0, s);
    } else {
      out[k] = to[k];
    }
  }
  return out;
}
