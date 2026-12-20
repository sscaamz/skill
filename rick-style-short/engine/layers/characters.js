// Layer 03: THE CHARACTERS (v7 Final) — Real 3D Characters with Hands & Deterministic Animation
//
// Every animation is a 100% pure deterministic function of `t`. No frame-to-frame
// accumulation, no Math.random for motion. Safe for arbitrary timestamp seeking.
//
// Architecture: Each character is a THREE.Group with separate meshes:
//   group
//   ├── shadow (ground contact)
//   ├── body (torso)
//   ├── head (neck pivot)
//   │   ├── face (mouth, eyes, eyebrows)
//   │   └── hair/hat
//   ├── leftUpperArm → leftLowerArm → leftHand (props attach here)
//   ├── rightUpperArm → rightLowerArm → rightHand (props attach here)
//   ├── leftUpperLeg → leftLowerLeg → leftFoot
//   └── rightUpperLeg → rightLowerLeg → rightFoot
//
// All joint rotations are pure functions of (t, pose, expression).
import * as THREE from 'three';

const INK = 0x1B1530;
const FPS = 24;

// -----------------------------------------------------------------------------
// Deterministic hash (no Math.random)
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
// Easing
// -----------------------------------------------------------------------------
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function easeInOutBack(t) {
  const c1 = 1.70158, c2 = c1 * 1.525;
  return t < 0.5
    ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
    : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
}
function easeOutSine(t) { return Math.sin(t * Math.PI / 2); }

// -----------------------------------------------------------------------------
// Outfits (story-matched colors)
// -----------------------------------------------------------------------------
export const OUTFITS = {
  soldier_1914: { head: 0xFFF7EA, coat: 0x6B6E4A, vest: 0x4E5035, scarf: 0x8B7355, boot: 0x2E261E, glove: 0xFFF7EA, hat: 'brodie',  hatColor: 0x56593C },
  sailor:       { head: 0xFFF8EB, coat: 0x3A5F7D, vest: 0xF4F1EA, scarf: 0xE63946, boot: 0x2B2420, glove: 0xFFF8EB, hat: 'sailor_cap', hatColor: 0xF4F1EA },
  scientist:    { head: 0xFFF8EB, coat: 0xF1F3F5, vest: 0x495057, scarf: 0x339AF0, boot: 0x2B252E, glove: 0xFFF8EB, hat: 'none',   hatColor: 0xFFFFFF, glasses: true },
  pilot:        { head: 0xFFF5E6, coat: 0x7A4B2A, vest: 0xE9DCC9, scarf: 0xF4F1EA, boot: 0x332117, glove: 0x5A351D, hat: 'aviator', hatColor: 0x5A351D },
  detective:    { head: 0xFFF6E8, coat: 0xC9A66B, vest: 0x3D3B48, scarf: null,     boot: 0x2A221C, glove: 0xFFF6E8, hat: 'fedora', hatColor: 0x4A4036 },
  chef:         { head: 0xFFF7EB, coat: 0xFFFFFF, vest: 0xE03131, scarf: 0x1971C2, boot: 0x2B252E, glove: 0xFFF7EB, hat: 'chef',   hatColor: 0xFFFFFF, mustache: true },
  king:         { head: 0xFFF8EB, coat: 0x9B1C31, vest: 0xF59F00, scarf: 0xFFF3BF, boot: 0x3E1C24, glove: 0xFFF8EB, hat: 'crown',  hatColor: 0xFFCA28 },
  explorer:     { head: 0xFFEFE0, coat: 0xB88E56, vest: 0x6D4C2F, scarf: 0xD9480F, boot: 0x4A311D, glove: 0xFFEFE0, hat: 'pith',   hatColor: 0xD4B483 },
  worker:       { head: 0xFFF6E8, coat: 0x2B6CB0, vest: 0xE8833A, scarf: null,     boot: 0x3A2C22, glove: 0x8C6239, hat: 'hardhat',hatColor: 0xFFCA28 },
  astronaut:    { head: 0xFFF8EB, coat: 0xE9ECEF, vest: 0xE05A47, scarf: 0x3B4252, boot: 0x495057, glove: 0xE9ECEF, hat: 'visor',  hatColor: 0x4EA8DE },
  medic:        { head: 0xFFF8EB, coat: 0xF8F9FA, vest: 0xD64545, scarf: 0x2B8A3E, boot: 0x343A40, glove: 0xE7F5FF, hat: 'cap',    hatColor: 0xF8F9FA },
  civilian:     { head: 0xFFF8EB, coat: 0x2A9D8F, vest: 0xE9C46A, scarf: null,     boot: 0x264653, glove: 0xFFF8EB, hat: 'beanie', hatColor: 0xE76F51 },
};

// -----------------------------------------------------------------------------
// Ink outline helper (backface scaled mesh)
// -----------------------------------------------------------------------------
function addOutline(mesh, thickness = 0.02, color = INK) {
  const outlineMat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, transparent: true, opacity: 0.95 });
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(1 + thickness);
  outline.renderOrder = 1;
  mesh.add(outline);
  return outline;
}

// -----------------------------------------------------------------------------
// Face mesh: mouth, eyes, eyebrows drawn on a canvas texture mapped to head front
// -----------------------------------------------------------------------------
class FaceCanvas {
  constructor(size = 256) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.needsUpdate = false;
  }
  clear() {
    this.ctx.clearRect(0, 0, this.size, this.size);
    this.needsUpdate = true;
  }
  update() {
    this.texture.needsUpdate = true;
    this.needsUpdate = false;
  }
}

const faceCache = new WeakMap();
function getFace(character) {
  if (!faceCache.has(character)) faceCache.set(character, new FaceCanvas(256));
  return faceCache.get(character);
}

// -----------------------------------------------------------------------------
// Expression drawing on face canvas
// -----------------------------------------------------------------------------
function drawFace(face, expr, isTalking, frameIdx, lookX = 0, lookY = 0) {
  const { ctx, size } = face;
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const ink = '#1B1530';
  const white = '#FFFFFF';

  ctx.fillStyle = '#FFF8EB';
  ctx.fillRect(0, 0, size, size);

  // Head outline
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 10, 90, 100, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();

  // Eyes
  const eyeXOffset = lookX * 12;
  const eyeYOffset = lookY * 12;
  const blink = frameIdx % 24 > 22; // blink every ~1s for 2 frames
  const erx = expr === 'shocked' ? 14 : 10;
  const ery = expr === 'shocked' ? 16 : 12;

  if (blink && expr !== 'shocked') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sx * 28 + eyeXOffset, cy - 20 + eyeYOffset, 11, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = ink;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + sx * 28 + eyeXOffset, cy - 20 + eyeYOffset, erx, ery, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eye shine
      ctx.fillStyle = white;
      ctx.beginPath();
      ctx.arc(cx + sx * 28 + eyeXOffset - 3, cy - 23 + eyeYOffset, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
    }
  }

  // Eyebrows
  ctx.strokeStyle = ink;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  if (expr === 'angry' || expr === 'determined') {
    ctx.beginPath(); ctx.moveTo(cx - 40, cy - 45); ctx.lineTo(cx - 12, cy - 35); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 40, cy - 45); ctx.lineTo(cx + 12, cy - 35); ctx.stroke();
  } else if (expr === 'worried' || expr === 'sad' || expr === 'scared') {
    ctx.beginPath(); ctx.moveTo(cx - 36, cy - 32); ctx.lineTo(cx - 12, cy - 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 36, cy - 32); ctx.lineTo(cx + 12, cy - 44); ctx.stroke();
  } else if (expr === 'shocked' || expr === 'curious') {
    ctx.beginPath(); ctx.moveTo(cx - 34, cy - 52); ctx.lineTo(cx - 12, cy - 48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 34, cy - 52); ctx.lineTo(cx + 12, cy - 48); ctx.stroke();
  } else if (expr === 'smug') {
    ctx.beginPath(); ctx.moveTo(cx - 36, cy - 30); ctx.lineTo(cx - 14, cy - 29); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 38, cy - 41); ctx.lineTo(cx + 12, cy - 31); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(cx - 34, cy - 34); ctx.lineTo(cx - 14, cy - 35); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 34, cy - 34); ctx.lineTo(cx + 14, cy - 35); ctx.stroke();
  }

  // Mouth — only the speaking character chatters
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  if (isTalking && frameIdx % 4 !== 0) {
    const v = frameIdx % 8;
    if (v === 0 || v === 7) {
      ctx.beginPath(); ctx.moveTo(cx - 12, cy + 20); ctx.lineTo(cx + 12, cy + 20); ctx.stroke();
    } else if (v === 1 || v === 2) {
      ctx.beginPath(); ctx.ellipse(cx, cy + 22, 14, 16, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (v === 3 || v === 4) {
      ctx.beginPath(); ctx.ellipse(cx, cy + 20, 10, 12, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (v === 5 || v === 6) {
      ctx.beginPath(); ctx.moveTo(cx - 10, cy + 18); ctx.lineTo(cx - 10, cy + 24); ctx.lineTo(cx + 10, cy + 24); ctx.lineTo(cx + 10, cy + 18); ctx.lineTo(cx, cy + 20); ctx.lineTo(cx - 10, cy + 18); ctx.stroke();
    }
  } else if (expr === 'shocked' || expr === 'scared') {
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 12, 16, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (expr === 'laughing' || expr === 'happy') {
    ctx.beginPath(); ctx.arc(cx, cy + 18, 16, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  } else if (expr === 'angry' || expr === 'sad' || expr === 'worried') {
    ctx.beginPath(); ctx.arc(cx, cy + 32, 14, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
  } else if (expr === 'smug') {
    ctx.beginPath(); ctx.moveTo(cx - 12, cy + 26); ctx.quadraticCurveTo(cx, cy + 30, cx + 12, cy + 22); ctx.stroke();
  } else if (expr === 'determined') {
    ctx.beginPath(); ctx.moveTo(cx - 12, cy + 24); ctx.lineTo(cx + 12, cy + 24); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(cx, cy + 18, 14, 0.22 * Math.PI, 0.78 * Math.PI); ctx.stroke();
  }

  face.update();
}

// -----------------------------------------------------------------------------
// Hand mesh: simple 3D hand that props can attach to
// -----------------------------------------------------------------------------
function makeHand(color) {
  const group = new THREE.Group();
  // Palm
  const palm = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.16, 0.1),
    new THREE.MeshToonMaterial({ color })
  );
  palm.position.set(0, 0, 0.05);
  group.add(palm);
  // Fingers (simple stubs)
  const fingerMat = new THREE.MeshToonMaterial({ color });
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.04), fingerMat);
    finger.position.set(-0.06 + i * 0.04, 0.09, 0.08);
    finger.rotation.x = -0.3;
    group.add(finger);
  }
  // Thumb
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.04), fingerMat);
  thumb.position.set(-0.085, 0.04, 0.07);
  thumb.rotation.z = 0.4;
  group.add(thumb);
  return group;
}

// -----------------------------------------------------------------------------
// Build a full 3D character
// -----------------------------------------------------------------------------
export function makeCharacter3D(cfg = {}) {
  const {
    name = 'hero',
    outfit = 'civilian',
    expression = 'neutral',
    pose = 'idle',
    facing = 1,
    talking = false,
    heldItem = null,
    scale = 1.0,
    phaseOffset = nameHash(name) * 6,
  } = cfg;

  const o = OUTFITS[outfit] || OUTFITS.civilian;
  const headColor = o.head;
  const coatColor = o.coat;
  const vestColor = o.vest;
  const bootColor = o.boot;
  const gloveColor = o.glove;

  const group = new THREE.Group();
  group.name = name;

  // Materials
  const skinMat = new THREE.MeshToonMaterial({ color: headColor });
  const coatMat = new THREE.MeshToonMaterial({ color: coatColor });
  const vestMat = new THREE.MeshToonMaterial({ color: vestColor });
  const bootMat = new THREE.MeshToonMaterial({ color: bootColor });
  const gloveMat = new THREE.MeshToonMaterial({ color: gloveColor });
  const inkMat = new THREE.MeshBasicMaterial({ color: INK });

  // Shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.8),
    new THREE.MeshBasicMaterial({ color: 0x1B1530, transparent: true, opacity: 0.4, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  group.add(shadow);

  // Body (torso)
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.7, 0.28),
    coatMat
  );
  body.position.y = 0.85;
  body.castShadow = true;
  addOutline(body, 0.025);
  group.add(body);

  // Vest (front panel)
  const vest = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.55, 0.29),
    vestMat
  );
  vest.position.set(0, 0.85, 0.15);
  vest.renderOrder = 2;
  group.add(vest);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.18, 0.14),
    skinMat
  );
  neck.position.set(0, 1.32, 0);
  group.add(neck);

  // Head
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.42, 0.42),
    skinMat
  );
  head.position.set(0, 1.52, 0);
  head.castShadow = true;
  addOutline(head, 0.03);
  group.add(head);

  // Face (canvas on front of head)
  const face = getFace(group);
  const faceGeo = new THREE.PlaneGeometry(0.4, 0.4);
  const faceMat = new THREE.MeshBasicMaterial({ map: face.texture, transparent: true });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.set(0, 0, 0.215);
  faceMesh.renderOrder = 3;
  head.add(faceMesh);
  drawFace(face, expression, talking, 0);
  group.userData.face = face;

  // Arms (shoulder → elbow → hand)
  function makeArm(side) {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.28, 1.05, 0);

    const upperArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.34, 0.11),
      coatMat
    );
    upperArm.position.set(0, -0.17, 0);
    upperArm.castShadow = true;
    addOutline(upperArm, 0.025);
    armGroup.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.34, 0);
    upperArm.add(elbow);

    const lowerArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.3, 0.1),
      coatMat
    );
    lowerArm.position.set(0, -0.15, 0);
    lowerArm.castShadow = true;
    addOutline(lowerArm, 0.025);
    elbow.add(lowerArm);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.3, 0);
    lowerArm.add(wrist);

    const hand = makeHand(gloveColor);
    hand.position.set(0, -0.02, 0);
    wrist.add(hand);

    armGroup.userData = { upperArm, elbow, lowerArm, wrist, hand, side };
    return armGroup;
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  group.add(leftArm);
  group.add(rightArm);
  group.userData.leftArm = leftArm;
  group.userData.rightArm = rightArm;

  // Legs (hip → knee → foot)
  function makeLeg(side) {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.16, 0.45, 0);

    const upperLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.42, 0.14),
      coatMat
    );
    upperLeg.position.set(0, -0.21, 0);
    upperLeg.castShadow = true;
    addOutline(upperLeg, 0.025);
    legGroup.add(upperLeg);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    upperLeg.add(knee);

    const lowerLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.4, 0.13),
      coatMat
    );
    lowerLeg.position.set(0, -0.2, 0);
    lowerLeg.castShadow = true;
    addOutline(lowerLeg, 0.025);
    knee.add(lowerLeg);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.4, 0);
    lowerLeg.add(ankle);

    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.26),
      bootMat
    );
    foot.position.set(0, -0.05, 0.08);
    foot.castShadow = true;
    addOutline(foot, 0.025);
    ankle.add(foot);

    legGroup.userData = { upperLeg, knee, lowerLeg, ankle, foot, side };
    return legGroup;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg);
  group.add(rightLeg);
  group.userData.leftLeg = leftLeg;
  group.userData.rightLeg = rightLeg;

  // Hat (simple)
  if (o.hat && o.hat !== 'none') {
    const hatMat = new THREE.MeshToonMaterial({ color: o.hatColor });
    let hatMesh;
    if (o.hat === 'brodie' || o.hat === 'pith') {
      hatMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12),
        hatMat
      );
      hatMesh.position.set(0, 1.78, 0);
    } else if (o.hat === 'beanie' || o.hat === 'cap') {
      hatMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.18, 0.16, 12),
        hatMat
      );
      hatMesh.position.set(0, 1.7, 0);
    } else if (o.hat === 'fedora') {
      hatMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16),
        hatMat
      );
      hatMesh.position.set(0, 1.8, 0);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.26), new THREE.MeshBasicMaterial({ color: INK }));
      band.position.set(0, 1.76, 0);
      group.add(band);
    } else if (o.hat === 'chef') {
      hatMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12),
        hatMat
      );
      hatMesh.position.set(0, 1.9, 0);
    } else {
      hatMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12),
        hatMat
      );
      hatMesh.position.set(0, 1.75, 0);
    }
    hatMesh.castShadow = true;
    addOutline(hatMesh, 0.03);
    head.add(hatMesh);
    group.userData.hat = hatMesh;
  }

  // Scarf
  if (o.scarf) {
    const scarfMat = new THREE.MeshToonMaterial({ color: o.scarf });
    const scarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.18, 0.1),
      scarfMat
    );
    scarf.position.set(0, 1.25, 0.16);
    scarf.castShadow = true;
    addOutline(scarf, 0.025);
    group.add(scarf);
    group.userData.scarf = scarf;
  }

  // Held item (PropSprite → but as 3D mesh for v7)
  const heldItemGroup = new THREE.Group();
  heldItemGroup.position.set(0, -0.02, 0);
  rightArm.userData.wrist.add(heldItemGroup);
  group.userData.heldItemGroup = heldItemGroup;
  group.userData.heldItem = heldItem;
  group.userData.heldItemColor = null;

  // Pose / expression state
  group.userData.config = { name, outfit, expression, pose, facing, talking, heldItem, scale, phaseOffset };
  group.userData.seg = { active: false, t0: 0, t1: 0, from: null, to: null };
  group.userData.currentTurn = facing >= 0 ? 1 : -1;
  group.userData.lastT = 0;

  return group;
}

// -----------------------------------------------------------------------------
// Blend config (discrete + continuous)
// -----------------------------------------------------------------------------
const DISCRETE = ['pose', 'expression', 'outfit', 'heldItem', 'heldItemColor', 'facing', 'talking', 'hat', 'glasses', 'mustache'];
const CONTINUOUS = ['lookX', 'lookY', 'lean', 'scale'];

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

function blendDuration(st) {
  if (!st) return 0.12;
  if (st.pose !== undefined) return 0.22;
  if (st.expression !== undefined) return 0.14;
  if (st.facing !== undefined) return 0.20;
  if (st.heldItem !== undefined) return 0.0;
  return 0.12;
}

// -----------------------------------------------------------------------------
// Compute pose — pure function of (config, t)
// -----------------------------------------------------------------------------
export function computePose3D(cfg, t) {
  const pose = cfg.pose || 'idle';
  const expr = cfg.expression || 'neutral';
  const facing = cfg.facing >= 0 ? 1 : -1;
  const isMoving = pose === 'walk' || pose === 'run' || pose === 'march';
  const ph = cfg.phaseOffset || 0;

  // Breath
  const breath = 1 + 0.015 * Math.sin((t * 2 * Math.PI) / 2.7 + ph);
  const sy = breath;
  const sx = 1 / Math.sqrt(sy);

  // Lean
  const lean = cfg.lean ?? (
    pose === 'run' ? 0.12 :
    pose === 'give' ? 0.06 :
    pose === 'kick' ? -0.08 :
    pose === 'cheer' ? Math.sin(t * 6.5 + ph) * 0.04 :
    pose === 'panic' ? Math.sin(t * 14 + ph) * 0.08 :
    0.012 * Math.sin(t * 1.9 + ph)
  );

  // Gait
  const gaitSpeed = pose === 'run' ? 2.6 : pose === 'march' ? 1.9 : 1.4;
  const gaitPhase = ((t * gaitSpeed) % 1.0 + 1.0) % 1.0;
  const strideAmt = pose === 'run' ? 0.28 : pose === 'march' ? 0.2 : 0.16;
  const liftH = pose === 'run' ? 0.22 : pose === 'march' ? 0.18 : 0.12;
  const bobAmt = pose === 'run' ? 0.14 : pose === 'march' ? 0.09 : 0;
  const bob = isMoving
    ? (pose === 'walk'
       ? Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * bobAmt + Math.abs(Math.sin(gaitPhase * Math.PI * 4)) * bobAmt * 0.5
       : Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * bobAmt)
    : Math.sin(t * 2.2 + ph) * 0.025;

  const p2 = gaitPhase * Math.PI * 2;
  const leftPlanted = gaitPhase < 0.5;
  const rightPlanted = !leftPlanted;
  const leftLift = leftPlanted ? 0 : Math.sin((gaitPhase - 0.5) * 2 * Math.PI) * liftH;
  const rightLift = rightPlanted ? 0 : Math.sin(gaitPhase * 2 * Math.PI) * liftH;

  const leftFootZ = -Math.cos(p2) * strideAmt;
  const rightFootZ = Math.cos(p2) * strideAmt;

  // Arm counter-swing
  let leftArmSwing, rightArmSwing, leftArmLift, rightArmLift;
  if (pose === 'run' || pose === 'march') {
    const swing = strideAmt * 1.1;
    leftArmSwing = swing;
    rightArmSwing = -swing;
    leftArmLift = pose === 'run' ? 0.12 : 0;
    rightArmLift = pose === 'run' ? -0.12 : 0;
  } else if (pose === 'walk') {
    const swing = strideAmt * 0.9;
    leftArmSwing = swing;
    rightArmSwing = -swing;
    leftArmLift = Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * 0.08;
    rightArmLift = -Math.abs(Math.sin(gaitPhase * Math.PI * 2)) * 0.08;
  } else if (pose === 'give') {
    leftArmSwing = -0.15; rightArmSwing = 0.25;
    leftArmLift = -0.05; rightArmLift = 0.05;
  } else if (pose === 'receive') {
    leftArmSwing = -0.12; rightArmSwing = 0.18;
    leftArmLift = -0.04; rightArmLift = 0.06;
  } else if (pose === 'hold') {
    leftArmSwing = -0.14; rightArmSwing = 0.14;
    leftArmLift = -0.04 + Math.sin(t * 2.4 + ph) * 0.02;
    rightArmLift = 0.04;
  } else if (pose === 'wave') {
    leftArmSwing = -0.16; rightArmSwing = 0.3 + Math.sin(t * 7.5 + ph) * 0.15;
    leftArmLift = -0.04; rightArmLift = -0.05 + Math.cos(t * 7.5 + ph) * 0.08;
  } else if (pose === 'cheer') {
    const pump = Math.sin(t * 6.5 + ph) * 0.15;
    leftArmSwing = -0.25; rightArmSwing = 0.25;
    leftArmLift = -0.1 + pump;
    rightArmLift = -0.1 - pump;
  } else if (pose === 'talk') {
    const gest = Math.sin(t * 5.2 + ph) * 0.12;
    leftArmSwing = -0.18 - gest * 0.5;
    rightArmSwing = 0.18 + gest;
    leftArmLift = -0.04; rightArmLift = 0.04;
  } else if (pose === 'point') {
    leftArmSwing = -0.14; rightArmSwing = 0.22;
    leftArmLift = -0.04; rightArmLift = -0.02;
  } else if (pose === 'panic') {
    leftArmSwing = -0.25; rightArmSwing = 0.25;
    leftArmLift = -0.1 + Math.sin(t * 14 + ph) * 0.1;
    rightArmLift = -0.1 - Math.sin(t * 14 + ph) * 0.1;
  } else {
    const swayX = Math.sin(t * 2.1 + ph) * 0.04;
    leftArmSwing = -0.12 + swayX;
    rightArmSwing = 0.12 - swayX;
    leftArmLift = 0; rightArmLift = 0;
  }

  // Head nod
  const headNod = (cfg.talking === true || expr === 'laughing') ? Math.sin(t * 8 + ph) * 0.05 : Math.sin((t * 2 * Math.PI) / 3.4 + ph) * 0.03;
  const headTurn = (cfg.lookX ?? 0) * 0.2;

  return {
    sx, sy, lean, breath,
    bob, leftFootZ, rightFootZ, leftLift, rightLift,
    leftArmSwing, rightArmSwing, leftArmLift, rightArmLift,
    headNod, headTurn,
    isMoving, gaitPhase,
  };
}

// -----------------------------------------------------------------------------
// Apply pose to character group
// -----------------------------------------------------------------------------
export function applyPose3D(group, cfg, t, isSpeaking) {
  if (!cfg) return;

  // Update face
  const face = group.userData.face;
  if (face) {
    const frameIdx = Math.round(t * FPS);
    drawFace(face, cfg.expression, isSpeaking, frameIdx, cfg.lookX || 0, cfg.lookY || 0);
  }

  const pose = computePose3D(cfg, t);

  // Body squash/stretch + lean
  group.scale.set(pose.sx, pose.sy, 1);
  group.rotation.z = pose.lean;
  group.position.y = pose.bob;

  // Head nod + turn
  const head = group.children.find(c => c.name === 'head') || group.children[5];
  if (head) {
    head.rotation.x = pose.headNod;
    head.rotation.y = pose.headTurn;
  }

  // Arms
  for (const arm of [group.userData.leftArm, group.userData.rightArm]) {
    if (!arm) continue;
    const side = arm.userData.side;
    const isRight = side === 1;
    const swing = isRight ? pose.rightArmSwing : pose.leftArmSwing;
    const lift = isRight ? pose.rightArmLift : pose.leftArmLift;

    // Shoulder rotation
    arm.rotation.z = swing * 0.6;
    arm.rotation.x = lift * 0.8;

    // Elbow bend (pose-dependent)
    const elbow = arm.userData.elbow;
    const wrist = arm.userData.wrist;
    const hand = arm.userData.hand;

    let elbowBend = 0;
    let wristRot = 0;
    if (isRight && cfg.pose === 'hold' && cfg.heldItem) {
      elbowBend = 0.5;
      wristRot = -0.3;
    } else if (!isRight && cfg.pose === 'hold' && cfg.heldItem) {
      elbowBend = 0.5;
      wristRot = 0.3;
    } else if (cfg.pose === 'run' || cfg.pose === 'march') {
      elbowBend = 0.8;
    } else if (cfg.pose === 'give' && isRight) {
      elbowBend = 0.6;
      wristRot = -0.2;
    } else if (cfg.pose === 'receive' && isRight) {
      elbowBend = 0.6;
      wristRot = 0.2;
    } else if (cfg.pose === 'wave' && isRight) {
      elbowBend = 0.4;
    } else if (cfg.pose === 'cheer') {
      elbowBend = 0.5;
    } else if (cfg.pose === 'talk') {
      elbowBend = 0.4;
    } else if (cfg.pose === 'point' && isRight) {
      elbowBend = 0.1;
      wristRot = 0.5;
    } else {
      elbowBend = 0.3;
    }

    elbow.rotation.z = elbowBend;
    wrist.rotation.z = wristRot;

    // Hand rotation (follow arm)
    hand.rotation.z = -wristRot * 0.5;
  }

  // Legs
  for (const leg of [group.userData.leftLeg, group.userData.rightLeg]) {
    if (!leg) continue;
    const side = leg.userData.side;
    const isRight = side === 1;
    const footZ = isRight ? pose.rightFootZ : pose.leftFootZ;
    const lift = isRight ? pose.rightLift : pose.leftLift;
    const gaitSpeed = cfg.pose === 'run' ? 2.6 : cfg.pose === 'march' ? 1.9 : 1.4;
    const gaitPhase = ((t * gaitSpeed) % 1.0 + 1.0) % 1.0;
    const planted = isRight ? gaitPhase >= 0.5 : gaitPhase < 0.5;

    leg.position.z = footZ;
    leg.position.y = -lift;

    const upperLeg = leg.userData.upperLeg;
    const knee = leg.userData.knee;
    const ankle = leg.userData.ankle;
    const foot = leg.userData.foot;

    // Hip swing
    upperLeg.rotation.x = planted ? 0 : -0.3;
    upperLeg.rotation.z = side * 0.1;

    // Knee bend
    let kneeBend = planted ? 0 : 0.8;
    if (cfg.pose === 'run') kneeBend = planted ? 0 : 1.2;
    if (cfg.pose === 'march') kneeBend = planted ? 0 : 0.6;
    knee.rotation.x = kneeBend;

    // Ankle (foot roll when walking)
    let ankleRot = 0;
    if (!planted && cfg.pose === 'walk') ankleRot = 0.3;
    ankle.rotation.x = ankleRot;

    // Foot flat on ground
    foot.rotation.x = 0;
  }

  // Turn (body rotation)
  group.rotation.y = (cfg.facing >= 0 ? 0 : Math.PI);

  // Held item visibility
  const hit = group.userData.heldItemGroup;
  if (hit) {
    hit.visible = !!cfg.heldItem;
  }

  return pose;
}

// -----------------------------------------------------------------------------
// State change (snapshot → target, pure function of t)
// -----------------------------------------------------------------------------
export function setState3D(group, st = {}, t = 0) {
  const cfg = group.userData.config;
  if (!cfg) return;
  const from = { ...cfg };
  const to = { ...cfg, ...st };
  const dur = blendDuration(st);
  group.userData.config = to;
  group.userData.seg = { active: dur > 0, t0: t, t1: t + dur, from, to };
  if (st.facing !== undefined) {
    group.userData.currentTurn = st.facing >= 0 ? 1 : -1;
  }
}

// -----------------------------------------------------------------------------
// Get effective config at time t
// -----------------------------------------------------------------------------
export function getEffectiveConfig3D(group, t) {
  const cfg = group.userData.config;
  const seg = group.userData.seg;
  if (!seg.active) return cfg;
  const s = clamp((t - seg.t0) / Math.max(seg.t1 - seg.t0, 1e-6), 0, 1);
  return blendConfig(seg.from, seg.to, s);
}

// -----------------------------------------------------------------------------
// Hand world position (for prop attachment / hand-off)
// -----------------------------------------------------------------------------
export function handWorldPos3D(group, side) {
  const arm = side === 1 ? group.userData.rightArm : group.userData.leftArm;
  if (!arm || !arm.userData.hand) return group.position.clone();
  const hand = arm.userData.hand;
  const worldPos = new THREE.Vector3();
  hand.getWorldPosition(worldPos);
  return worldPos;
}

// -----------------------------------------------------------------------------
// Create 3D prop mesh (for held items)
// -----------------------------------------------------------------------------
export function makeProp3D(item, color = null) {
  const group = new THREE.Group();
  const ink = 0x1B1530;

  if (item === 'lantern') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.2, 12),
      new THREE.MeshToonMaterial({ color: 0x3B314F })
    );
    body.position.y = 0;
    group.add(body);
    const light = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshBasicMaterial({ color: color || 0xFFE082 })
    );
    light.position.y = 0.1;
    group.add(light);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.12, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x3B314F })
    );
    handle.position.set(0, 0.16, 0);
    group.add(handle);
  } else if (item === 'coin') {
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.02, 0.09, 16),
      new THREE.MeshToonMaterial({ color: 0xFFCA28 })
    );
    coin.rotation.x = Math.PI / 2;
    group.add(coin);
  } else if (item === 'letter' || item === 'paper') {
    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.22, 0.02),
      new THREE.MeshToonMaterial({ color: 0xFFF7E0 })
    );
    paper.rotation.z = 0.1;
    group.add(paper);
    const seal = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xD64545 })
    );
    seal.position.set(0.04, 0.06, 0.015);
    group.add(seal);
  } else if (item === 'apple') {
    const apple = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshToonMaterial({ color: color || 0xE03131 })
    );
    group.add(apple);
    const stem = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.04, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x5C3A21 })
    );
    stem.position.set(0, 0.07, 0);
    group.add(stem);
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshToonMaterial({ color: 0x40C057 })
    );
    leaf.position.set(0.04, 0.08, 0);
    group.add(leaf);
  } else if (item === 'book') {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.24, 0.04),
      new THREE.MeshToonMaterial({ color: color || 0x3B5BDB })
    );
    book.rotation.z = 0.05;
    group.add(book);
  } else if (item === 'flashlight') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.07, 0.2),
      new THREE.MeshToonMaterial({ color: 0x495057 })
    );
    body.position.z = 0.1;
    group.add(body);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10),
      new THREE.MeshBasicMaterial({ color: 0xFFE066 })
    );
    lens.position.z = 0.22;
    group.add(lens);
  } else if (item === 'key') {
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 8),
      new THREE.MeshToonMaterial({ color: 0xF4B942 })
    );
    head.position.set(0.04, 0, 0);
    group.add(head);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.02, 0.02),
      new THREE.MeshToonMaterial({ color: 0xF4B942 })
    );
    blade.position.set(0.1, 0, 0);
    group.add(blade);
  } else {
    // Default: colored sphere
    const def = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 12),
      new THREE.MeshToonMaterial({ color: color || 0xFFD43B })
    );
    group.add(def);
  }

  group.position.set(0, 0, 0);
  return group;
}
