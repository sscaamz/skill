// Layer 02: PROCEDURAL STYLIZED 3D SHAPES (v6 Final)
// Fast on CPU-only SwiftShader (2-core AMD EPYC, 8 GB RAM). Every motion is a
// pure deterministic function of `t` so the renderer can seek to any timestamp.
//
// Building blocks:
// - createLiquidWave      real animated vertex-displaced water/liquid (cel shaded, foam, depth tint)
// - createBeveledBuilding brick/stone buildings with recessed windows, doors, cornices
// - createVehicle          boat / raft / cart with named attachment points for parenting
// - createFurniture        crate / barrel / bench / table props
// - createDoor / createVent / createPipes / createLadder  set dressing
// - createFlashlight       flashlight prop + attachLightBeam (in light.js)
// - createCloudBank        soft drifting storybook clouds
// - createSmokePlume       rising expanding smoke/steam/dust
// - createRivetedTank      smooth domed tank with rings
// - createStreetLamp       vintage lamp with bloom halo
// - createFogLayer         horizontal atmosphere layer
// - createCampfire         animated fire with glow and embers
import * as THREE from 'three';
import { createPaintedMaterial, createGouacheTexture, addIndigoOutline, getToonGradientMap, INK_COLOR } from './paint.js';
import { createBloomHalo, createSoftParticles } from './light.js';

/* ------------------------------------------------------------------ */
/* Deterministic seeded random (placement only — never for motion)    */
/* ------------------------------------------------------------------ */
export function makeRand(seed = 101) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/* ------------------------------------------------------------------ */
/* createLiquidWave — real animated vertex-displaced water/liquid     */
/* ------------------------------------------------------------------ */
const WATER_VS = `
  uniform float uTime;
  uniform vec3 uLightDir;
  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying vec3 vNormal;
  void main() {
    vec2 p = position.xz;
    vec3 w = position;

    // Layered Gerstner-style waves (spatial + temporal, all in uTime).
    // No fragment derivatives — SwiftShader / CPU WebGL safe.
    float k1 = 1.4,  w1 = 1.10, a1 = 0.22, q1 = 0.55;
    float k2 = 2.1,  w2 = 1.70, a2 = 0.14, q2 = 0.50;
    float k3 = 3.0,  w3 = 2.40, a3 = 0.09, q3 = 0.45;

    vec2 d1 = normalize(vec2( 1.0,  0.4));
    vec2 d2 = normalize(vec2(-0.6,  1.0));
    vec2 d3 = normalize(vec2( 0.8, -0.9));

    float f1 = dot(d1, p) * k1 - uTime * w1;
    float f2 = dot(d2, p) * k2 - uTime * w2;
    float f3 = dot(d3, p) * k3 - uTime * w3;

    w.x += (a1 / k1) * sin(f1) * q1 * d1.x + (a2 / k2) * sin(f2) * q2 * d2.x + (a3 / k3) * sin(f3) * q3 * d3.x;
    w.z += (a1 / k1) * sin(f1) * q1 * d1.y + (a2 / k2) * sin(f2) * q2 * d2.y + (a3 / k3) * sin(f3) * q3 * d3.y;
    w.y += a1 * cos(f1) + a2 * cos(f2) + a3 * cos(f3);

    // Analytic surface normal (cross of the two partial tangents)
    float c1 = cos(f1), c2 = cos(f2), c3 = cos(f3);
    float s1 = sin(f1), s2 = sin(f2), s3 = sin(f3);

    float tx = 1.0 + a1 * q1 * d1.x * d1.x * c1 + a2 * q2 * d2.x * d2.x * c2 + a3 * q3 * d3.x * d3.x * c3;
    float ty = -(a1 * k1 * d1.x * s1 + a2 * k2 * d2.x * s2 + a3 * k3 * d3.x * s3);
    float tz = a1 * q1 * d1.x * d1.y * c1 + a2 * q2 * d2.x * d2.y * c2 + a3 * q3 * d3.x * d3.y * c3;

    float bx = a1 * q1 * d1.x * d1.y * c1 + a2 * q2 * d2.x * d2.y * c2 + a3 * q3 * d3.x * d3.y * c3;
    float by = -(a1 * k1 * d1.y * s1 + a2 * k2 * d2.y * s2 + a3 * k3 * d3.y * s3);
    float bz = 1.0 + a1 * q1 * d1.y * d1.y * c1 + a2 * q2 * d2.y * d2.y * c2 + a3 * q3 * d3.y * d3.y * c3;

    vec3 n = normalize(cross(vec3(tx, ty, tz), vec3(bx, by, bz)));

    vec4 world = modelMatrix * vec4(w, 1.0);
    vWorldPos = world.xyz;
    vWaveHeight = w.y;
    vNormal = normalize(normalMatrix * n);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
  }
`;

const WATER_FS = `
  precision highp float;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uFoamColor;
  uniform vec3 uLightDir;
  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying vec3 vNormal;
  void main() {
    float shade = clamp(dot(normalize(uLightDir), vNormal), -0.2, 1.0);
    // 4-band cel ramp with a lifted shadow floor (no double-darkening).
    float band = floor(shade * 4.0 + 0.5) / 4.0;
    band = clamp(band, 0.15, 1.0);
    float depth = smoothstep(0.0, 0.7, vWaveHeight * 2.5);
    vec3 col = mix(uDeepColor, uShallowColor, depth);
    col = col * mix(0.50, 1.0, band);
    // Foam crests at the high points of the wave (no derivative slope needed).
    float foam = smoothstep(0.60, 0.98, vWaveHeight * 2.2);
    col = mix(col, uFoamColor, foam * 0.92);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createLiquidWave(opts = {}) {
  const {
    width = 26, height = 4.6, depth = 16,
    color = '#2E5B7A', deepColor = '#16334A', shallowColor = '#6EA8C8', foamColor = '#FFFFFF',
    clayMode = false, paint, light,
  } = opts;

  const group = new THREE.Group();
  const segsX = 64;
  const segsZ = 32;
  const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);
  geo.center();

  const lightDir = light ? new THREE.Vector3(14, 18, 12).normalize() : new THREE.Vector3(1, 1, 0).normalize();

  const mat = clayMode
    ? createPaintedMaterial('#c4c2cf', { clayMode: true })
    : new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uLightDir: { value: lightDir },
          uDeepColor: { value: new THREE.Color(deepColor) },
          uShallowColor: { value: new THREE.Color(shallowColor) },
          uFoamColor: { value: new THREE.Color(foamColor) },
        },
        vertexShader: WATER_VS,
        fragmentShader: WATER_FS,
        side: THREE.DoubleSide,
      });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = height * 0.12;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Foam stripe along the dominant wave crest (a thin sinuous ribbon on top)
  const foamGeo = new THREE.PlaneGeometry(width * 0.85, 0.12, 40, 2);
  foamGeo.rotateX(-Math.PI / 2);
  foamGeo.center();
  const foamMat = clayMode
    ? createPaintedMaterial('#e8e4da', { clayMode: true })
    : new THREE.MeshToonMaterial({ color: foamColor, gradientMap: getToonGradientMap() });
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.position.y = height * 0.12 + 0.05;
  foam.renderOrder = 2;
  group.add(foam);

  return {
    group,
    mesh,
    foam,
    update(t) {
      if (mat.uniforms) mat.uniforms.uTime.value = t;
      // Slow foam drift along the wave
      foam.position.z = Math.sin(t * 0.7) * 0.9;
      foam.rotation.z = Math.sin(t * 0.5) * 0.04;
    },
  };
}

/* ------------------------------------------------------------------ */
/* createBeveledBuilding — detailed brick/stone building              */
/* ------------------------------------------------------------------ */
export function createBeveledBuilding(opts = {}) {
  const {
    width = 3.4, height = 6.0, depth = 2.8,
    wallColor = '#B55239', trimColor = '#F0E2CC', windowColor = '#FFE4A0',
    doorColor = '#4A3428', roofColor = '#6E3B2E',
    cols = 2, rows = 3, clayMode = false, paint,
  } = opts;

  const g = new THREE.Group();
  const wTex = clayMode ? null : paint.createGouacheTexture('brick', wallColor, '#8F3C28', '#CC6B4E');
  const wallMat = paint.createPaintedMaterial(clayMode ? '#c4c2cf' : '#FFFFFF', { clayMode, texture: wTex, repeat: [2, 3] });

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  body.position.y = height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  paint.addIndigoOutline(body, 0.02, clayMode);
  g.add(body);

  // Cornice with overhang
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.5, 0.4, depth + 0.5),
    paint.createPaintedMaterial(trimColor, { clayMode })
  );
  cornice.position.y = height + 0.18;
  cornice.castShadow = true;
  paint.addIndigoOutline(cornice, 0.02, clayMode);
  g.add(cornice);

  // Roof
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.7, 0.55, depth + 0.7),
    paint.createPaintedMaterial(roofColor, { clayMode })
  );
  roof.position.y = height + 0.6;
  roof.castShadow = true;
  paint.addIndigoOutline(roof, 0.02, clayMode);
  g.add(roof);

  // Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.4), paint.createPaintedMaterial(trimColor, { clayMode }));
  chimney.position.set(width * 0.25, height + 1.3, depth * 0.15);
  chimney.castShadow = true;
  paint.addIndigoOutline(chimney, 0.02, clayMode);
  g.add(chimney);

  const frameMat = paint.createPaintedMaterial('#3B314F', { clayMode });
  const glassMat = clayMode ? paint.createPaintedMaterial('#d6d4e0', { clayMode: true }) : new THREE.MeshBasicMaterial({ color: windowColor });
  const sillMat = paint.createPaintedMaterial(trimColor, { clayMode });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = ((c + 0.5) / cols - 0.5) * (width * 0.78);
      const wy = 1.8 + r * ((height - 2.6) / Math.max(1, rows));
      const wz = depth * 0.5 + 0.025;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.0, 0.1), frameMat);
      frame.position.set(wx, wy, wz);
      g.add(frame);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.84, 0.11), glassMat);
      pane.position.set(wx, wy, wz + 0.015);
      g.add(pane);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.2), sillMat);
      sill.position.set(wx, wy - 0.55, wz + 0.06);
      g.add(sill);
    }
  }

  // Front door (architectural depth, not a flat decal)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.9, 0.14), paint.createPaintedMaterial(doorColor, { clayMode }));
  door.position.set(0, 0.95, depth * 0.5 + 0.08);
  door.castShadow = true;
  paint.addIndigoOutline(door, 0.025, clayMode);
  g.add(door);
  const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.05, 0.16), paint.createPaintedMaterial(trimColor, { clayMode }));
  doorTrim.position.set(0, 0.95, depth * 0.5 + 0.11);
  g.add(doorTrim);

  return g;
}

/* ------------------------------------------------------------------ */
/* createVehicle — boat / raft / cart with attachment points          */
/* ------------------------------------------------------------------ */
export function createVehicle(opts = {}) {
  const {
    kind = 'boat',       // boat | raft | cart
    color = '#8F5E3B', trimColor = '#6B4226', accent = '#F4C430',
    length = 4.6, width = 1.8, height = 1.1,
    seed = 101,          // stable seed so rebuilds are deterministic
    clayMode = false, paint, light,
  } = opts;
  const rv = makeRand(seed);

  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });
  const g = new THREE.Group();
  const s = kind === 'raft' ? 0.85 : kind === 'cart' ? 0.9 : 1.0;

  // Hull / body
  let body;
  if (kind === 'boat') {
    const shape = new THREE.Shape();
    shape.moveTo(-length * 0.5 * s, 0);
    shape.lineTo(length * 0.42 * s, 0);
    shape.lineTo(length * 0.3 * s, width * 0.4 * s);
    shape.lineTo(-length * 0.5 * s, width * 0.5 * s);
    shape.closePath();
    const extrude = new THREE.ExtrudeGeometry(shape, { depth: height * s, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 2, curveSegments: 8 });
    extrude.rotateX(Math.PI / 2);
    extrude.center();
    body = new THREE.Mesh(extrude, mat(color));
    body.rotation.z = Math.PI / 2;
    body.position.y = height * 0.5 * s;
  } else if (kind === 'cart') {
    body = new THREE.Mesh(new THREE.BoxGeometry(length * s, height * 0.6 * s, width * s), mat(color));
    body.position.y = height * 0.55 * s;
    // Wheels with spokes
    const wheelMat = paint.createPaintedMaterial('#3A3028', { clayMode });
    for (const zx of [-width * 0.42 * s, width * 0.42 * s]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.34 * s, height * 0.34 * s, 0.42 * s, 12), wheelMat);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(length * 0.32 * s, height * 0.34 * s, zx);
      wh.castShadow = true;
      paint.addIndigoOutline(wh, 0.03, clayMode);
      g.add(wh);
      // Spokes
      for (let sp = 0; sp < 6; sp++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02 * s, height * 0.32 * s, 0.02 * s), wheelMat);
        spoke.position.set(length * 0.32 * s, height * 0.34 * s, zx);
        spoke.rotation.z = (sp / 6) * Math.PI * 2;
        g.add(spoke);
      }
    }
  } else {
    body = new THREE.Mesh(new THREE.BoxGeometry(length * s, height * s, width * s), mat(color));
    body.position.y = height * 0.5 * s;
  }
  body.castShadow = true;
  body.receiveShadow = true;
  paint.addIndigoOutline(body, 0.025, clayMode);
  g.add(body);

  // Trim / gunwale
  const trim = new THREE.Mesh(new THREE.BoxGeometry(length * s + 0.12, 0.18 * s, width * s + 0.12), paint.createPaintedMaterial(trimColor, { clayMode }));
  trim.position.y = height * s + 0.05;
  trim.castShadow = true;
  paint.addIndigoOutline(trim, 0.02, clayMode);
  g.add(trim);

  // Mast + sail (boat)
  let mast, sail;
  if (kind === 'boat') {
    mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 3.2 * s, 8), mat(trimColor));
    mast.position.set(0, height * s + 1.6 * s, 0);
    g.add(mast);
    sail = new THREE.Mesh(new THREE.BoxGeometry(1.9 * s, 1.7 * s, 0.1 * s), paint.createPaintedMaterial('#F5F1E6', { clayMode }));
    sail.position.set(0, height * s + 2.45 * s, 0.05 * s);
    paint.addIndigoOutline(sail, 0.02, clayMode);
    g.add(sail);
  }

  // Named attachment points (local space) for parenting characters / props.
  const halfW = width * s * 0.45;
  const deckY = height * s + 0.02;
  g.attachmentPoints = {
    deck_center: [0, deckY, 0],
    bow: [0, deckY, length * 0.4 * s],
    stern: [0, deckY, -length * 0.4 * s],
    port: [-halfW, deckY, 0],
    starboard: [halfW, deckY, 0],
    port_front: [-halfW * 0.7, deckY, length * 0.25 * s],
    starboard_front: [halfW * 0.7, deckY, length * 0.25 * s],
  };

  // Gentle float on water (pure function of t; seeded so rebuilds are identical)
  g.userData.vehicle = { kind, floatPhase: rv() * 6 };

  return {
    group: g,
    body,
    mast,
    sail,
    update(t) {
      const float = Math.sin(t * 1.1 + g.userData.vehicle.floatPhase) * 0.18;
      const pitch = Math.sin(t * 0.9 + g.userData.vehicle.floatPhase) * 0.035;
      const roll = Math.cos(t * 0.7 + g.userData.vehicle.floatPhase) * 0.02;
      g.position.y = float;
      g.rotation.x = pitch;
      g.rotation.z = roll;
      if (sail) sail.rotation.z = Math.sin(t * 0.6 + g.userData.vehicle.floatPhase) * 0.1;
    },
  };
}

/* ------------------------------------------------------------------ */
/* createFurniture — crate / barrel / bench / table                   */
/* ------------------------------------------------------------------ */
export function createFurniture(opts = {}) {
  const {
    kind = 'crate', x = 0, y = 0, z = 0, color = '#8F5E3B', accent = '#6B4226',
    clayMode = false, paint,
  } = opts;
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });
  const g = new THREE.Group();
  const s = 1.0;
  if (kind === 'crate') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0 * s, 1.0 * s, 1.0 * s), mat(color));
    body.position.y = 0.5 * s;
    body.castShadow = true;
    paint.addIndigoOutline(body, 0.03, clayMode);
    g.add(body);
    // Slats on each face
    for (const yy of [0.35 * s, 0.65 * s]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.02 * s, 0.06 * s, 1.02 * s), mat(accent));
      slat.position.set(0, yy, 0.51 * s);
      g.add(slat);
    }
    // Corner reinforcements
    for (const cx of [-0.48, 0.48]) {
      for (const cz of [-0.48, 0.48]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 1.0 * s, 0.06 * s), mat(accent));
        post.position.set(cx, 0.5 * s, cz);
        g.add(post);
      }
    }
  } else if (kind === 'barrel') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * s, 0.42 * s, 0.85 * s, 16), mat(color));
    body.position.y = 0.425 * s;
    body.castShadow = true;
    paint.addIndigoOutline(body, 0.03, clayMode);
    g.add(body);
    for (const ry of [0.28 * s, 0.57 * s]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52 * s, 0.04 * s, 8, 32), mat(accent));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      g.add(ring);
    }
    // End caps
    const capMat = paint.createPaintedMaterial(accent, { clayMode });
    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.51 * s, 0.51 * s, 0.04 * s, 16), capMat);
    endCap.position.set(0, 0, 0.43 * s);
    g.add(endCap);
    const endCap2 = endCap.clone();
    endCap2.position.set(0, 0.85 * s, 0.43 * s);
    g.add(endCap2);
  } else if (kind === 'bench') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6 * s, 0.12 * s, 0.5 * s), mat(color));
    seat.position.y = 0.45 * s;
    seat.castShadow = true;
    paint.addIndigoOutline(seat, 0.03, clayMode);
    g.add(seat);
    for (const xx of [-0.65 * s, 0.65 * s]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.42 * s, 0.09 * s), mat(accent));
      leg.position.set(xx, 0.21 * s, 0);
      leg.castShadow = true;
      paint.addIndigoOutline(leg, 0.03, clayMode);
      g.add(leg);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6 * s, 0.6 * s, 0.08 * s), mat(color));
    back.position.set(0, 0.75 * s, -0.21 * s);
    back.castShadow = true;
    paint.addIndigoOutline(back, 0.03, clayMode);
    g.add(back);
  } else {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.2 * s, 0.1 * s, 0.7 * s), mat(color));
    top.position.y = 0.72 * s;
    top.castShadow = true;
    paint.addIndigoOutline(top, 0.03, clayMode);
    g.add(top);
    for (const xx of [-0.45 * s, 0.45 * s]) {
      for (const zz of [-0.25 * s, 0.25 * s]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.7 * s, 0.07 * s), mat(accent));
        leg.position.set(xx, 0.35 * s, zz);
        leg.castShadow = true;
        paint.addIndigoOutline(leg, 0.03, clayMode);
        g.add(leg);
      }
    }
  }
  g.position.set(x, y, z);
  return g;
}

/* ------------------------------------------------------------------ */
/* createCampfire — animated fire with glow and embers                */
/* ------------------------------------------------------------------ */
export function createCampfire(opts = {}) {
  const { x = 0, y = 0, z = 0, color = '#FFC430', glowColor = '#FF8C00', clayMode = false, paint } = opts;
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Logs at base
  const logMat = paint.createPaintedMaterial('#4A3428', { clayMode });
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.5, 8), logMat);
    log.position.set((i - 1) * 0.25, 0.25, 0);
    log.rotation.z = (i * 0.3) % Math.PI;
    log.castShadow = true;
    paint.addIndigoOutline(log, 0.03, clayMode);
    g.add(log);
  }

  // Fire glow sprite
  let fire = null;
  if (!clayMode) {
    fire = createBloomHalo(color, 1.4, 0.85);
    fire.position.y = 0.8;
    g.add(fire);
    g.userData.fire = fire;
  }

  // Embers rising — store base positions, compute fresh each frame (deterministic)
  const emberBase = new Float32Array(20 * 3);
  const emberRand = makeRand(4242);
  for (let i = 0; i < 20; i++) {
    emberBase[i * 3] = (emberRand() - 0.5) * 0.6;
    emberBase[i * 3 + 1] = emberRand() * 1.2;
    emberBase[i * 3 + 2] = (emberRand() - 0.5) * 0.6;
  }
  const embers = createSoftParticles(emberBase, { color: '#FFE066', size: 0.14, opacity: 0.9 });
  g.add(embers);
  g.userData.embers = embers;
  g.userData.emberBase = emberBase;

  return {
    group: g,
    update(t) {
      if (g.userData.fire) {
        g.userData.fire.position.y = 0.8 + Math.sin(t * 8) * 0.15;
        g.userData.fire.scale.setScalar(1 + Math.sin(t * 5) * 0.15);
      }
      if (g.userData.emberBase) {
        // Animate embers rising — compute fresh positions each frame (deterministic in t)
        const positions = g.userData.embers.geometry.attributes.position.array;
        const base = g.userData.emberBase;
        for (let i = 0; i < 20; i++) {
          positions[i * 3] = base[i * 3] + Math.sin(t * 2 + i) * 0.08;
          positions[i * 3 + 1] = (base[i * 3 + 1] + t * 0.5) % 1.6;
          positions[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 1.7 + i) * 0.06;
        }
        g.userData.embers.geometry.attributes.position.needsUpdate = true;
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* createDoor — door slab + frame (animate via door.open(u))          */
/* ------------------------------------------------------------------ */
export function createDoor(opts = {}) {
  const { x = 0, y = 0, z = 0, width = 1.0, height = 2.0, color = '#4A3428', frameColor = '#C99663', clayMode = false, paint } = opts;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, height + 0.14, 0.12), paint.createPaintedMaterial(frameColor, { clayMode }));
  frame.position.set(0, height * 0.5, 0.06);
  frame.castShadow = true;
  paint.addIndigoOutline(frame, 0.02, clayMode);
  g.add(frame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.1), paint.createPaintedMaterial(color, { clayMode }));
  door.position.set(0, height * 0.5, width * 0.5 + 0.06);
  door.castShadow = true;
  paint.addIndigoOutline(door, 0.025, clayMode);
  g.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), paint.createPaintedMaterial('#B8860B', { clayMode }));
  knob.position.set(width * 0.5 - 0.12, height * 0.45, width * 0.5 + 0.16);
  g.add(knob);
  g.doorMesh = door;
  g.doorWidth = width;
  g.open = (u) => {
    const angle = u * Math.PI / 2;
    door.rotation.y = angle;
    door.position.set(Math.sin(angle) * width * 0.5, height * 0.5, (width * 0.5 + 0.06) * Math.cos(angle));
  };
  g.open(0);
  return g;
}

/* ------------------------------------------------------------------ */
/* createVent / createPipes / createLadder — industrial set dressing   */
/* ------------------------------------------------------------------ */
export function createVent(opts = {}) {
  const { x = 0, y = 0, z = 0, w = 1.0, h = 0.6, color = '#6B4226', clayMode = false, paint } = opts;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), paint.createPaintedMaterial(color, { clayMode }));
  grille.castShadow = true;
  paint.addIndigoOutline(grille, 0.02, clayMode);
  g.add(grille);
  for (let i = 1; i <= 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, h * 0.9, 0.06), paint.createPaintedMaterial('#4A3428', { clayMode }));
    bar.position.set(-w * 0.5 + i * (w / 5), 0, 0.035);
    g.add(bar);
  }
  return g;
}

export function createPipes(opts = {}) {
  const { x = 0, y = 0, z = 0, color = '#4A3428', count = 3, clayMode = false, paint } = opts;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const mat = paint.createPaintedMaterial(color, { clayMode });
  for (let i = 0; i < count; i++) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), mat);
    pipe.position.set(i * 0.35 - (count - 1) * 0.175, 0.8, 0);
    pipe.castShadow = true;
    paint.addIndigoOutline(pipe, 0.02, clayMode);
    g.add(pipe);
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.4, 6), mat);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(i * 0.35 - (count - 1) * 0.175, 1.6, 0.2);
    g.add(elbow);
  }
  return g;
}

export function createLadder(opts = {}) {
  const { x = 0, y = 0, z = 0, height = 2.6, color = '#4A3428', clayMode = false, paint } = opts;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.09, height, 0.09), paint.createPaintedMaterial(color, { clayMode }));
  const sideR = sideL.clone();
  sideL.position.set(-0.35, height * 0.5, 0);
  sideR.position.set(0.35, height * 0.5, 0);
  sideL.castShadow = true; sideR.castShadow = true;
  paint.addIndigoOutline(sideL, 0.02, clayMode);
  paint.addIndigoOutline(sideR, 0.02, clayMode);
  g.add(sideL); g.add(sideR);
  const rungs = Math.max(3, Math.round(height / 0.4));
  for (let i = 0; i < rungs; i++) {
    const ry = (i / Math.max(1, rungs - 1)) * height;
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.05), paint.createPaintedMaterial(color, { clayMode }));
    rung.position.set(0, ry, 0);
    g.add(rung);
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* createFlashlight — handheld flashlight prop                        */
/* ------------------------------------------------------------------ */
export function createFlashlight(opts = {}) {
  const { color = '#495057', lensColor = '#FFE066', clayMode = false, paint } = opts;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.62), paint.createPaintedMaterial(color, { clayMode }));
  body.position.z = -0.31;
  body.castShadow = true;
  paint.addIndigoOutline(body, 0.03, clayMode);
  g.add(body);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10), paint.createPaintedMaterial(color, { clayMode }));
  head.position.z = -0.58;
  head.castShadow = true;
  paint.addIndigoOutline(head, 0.03, clayMode);
  g.add(head);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 10), paint.createPaintedMaterial(lensColor, { clayMode }));
  lens.position.z = -0.72;
  g.add(lens);
  // Local forward is -Z; beam attaches at lens position pointing -Z.
  g.userData.flashlight = { lensOffset: new THREE.Vector3(0, 0, -0.72), forward: new THREE.Vector3(0, 0, -1) };
  return g;
}

/* ------------------------------------------------------------------ */
/* createCloudBank — soft overlapping clouds                          */
/* ------------------------------------------------------------------ */
export function createCloudBank(opts = {}) {
  const { color = '#FFF5E8', count = 7, y = 9, z = -20, clayMode = false, paint } = opts;
  const group = new THREE.Group();
  const mat = paint.createPaintedMaterial(color, { clayMode });
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const cg = new THREE.Group();
    const puffs = [];
    const n = 3 + (i % 4);
    for (let j = 0; j < n; j++) {
      const r = 0.8 + (j % 3) * 0.45;
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
      p.position.set((j - n / 2) * 1.2, (j % 2) * 0.45, 0);
      p.castShadow = true;
      paint.addIndigoOutline(p, 0.015, clayMode);
      cg.add(p);
      puffs.push({ mesh: p, baseX: p.position.x, baseY: p.position.y });
    }
    const bx = (i - count * 0.5) * 8.5;
    cg.position.set(bx, y + (i % 3) * 1.4, z - (i % 5) * 4);
    group.add(cg);
    clouds.push({ mesh: cg, baseX: bx, speed: 0.05 + (i % 3) * 0.03 });
  }
  return {
    group,
    update(t) {
      clouds.forEach((c) => {
        c.mesh.position.x = c.baseX + Math.sin(t * 0.05 + c.speed * 4) * 2.5;
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* createSmokePlume — rising expanding smoke / steam / dust           */
/* ------------------------------------------------------------------ */
export function createSmokePlume(opts = {}) {
  const { x = 0, y = 0.5, z = 0, color = '#D9D2C5', count = 8, scale = 1.0, clayMode = false, paint } = opts;
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const puffs = [];
  const mat = clayMode
    ? paint.createPaintedMaterial('#cfcedb', { clayMode: true })
    : new THREE.MeshToonMaterial({ color, transparent: true, opacity: 0.72 });
  for (let i = 0; i < count; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.45 * scale, 14, 10), mat);
    group.add(p);
    puffs.push({ mesh: p, offset: i / count });
  }
  return {
    group,
    update(t) {
      puffs.forEach((p) => {
        const u = (t * 0.32 + p.offset) % 1.0;
        p.mesh.position.set(Math.sin(t * 1.3 + p.offset * 6) * 0.3, u * 4.0 * scale, Math.cos(t * 1.0 + p.offset * 5) * 0.15);
        p.mesh.scale.setScalar(0.5 + u * 1.5);
        p.mesh.material.opacity = clayMode ? 1 : 0.72 * (1 - u * 0.6);
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* createRivetedTank                                                  */
/* ------------------------------------------------------------------ */
export function createRivetedTank(opts = {}) {
  const { radius = 2.8, height = 7.4, color = '#6C737E', ringColor = '#464C54', clayMode = false, paint } = opts;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.02, height, 24), paint.createPaintedMaterial(color, { clayMode }));
  body.position.y = height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  paint.addIndigoOutline(body, 0.015, clayMode);
  g.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint.createPaintedMaterial(ringColor, { clayMode }));
  dome.position.y = height;
  dome.scale.y = 0.26;
  g.add(dome);
  for (let i = 1; i <= 5; i++) {
    const ry = (i / 6) * height;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.04, 0.08, 8, 32), paint.createPaintedMaterial(ringColor, { clayMode }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    g.add(ring);
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* createStreetLamp                                                   */
/* ------------------------------------------------------------------ */
export function createStreetLamp(opts = {}) {
  const { x = 0, z = 0, height = 3.2, glowColor = '#FFD479', clayMode = false, paint, light } = opts;
  const g = new THREE.Group();
  const iron = paint.createPaintedMaterial('#2E283D', { clayMode });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.65, 8), iron);
  base.position.y = 0.32;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, height, 8), iron);
  pole.position.y = height * 0.5;
  paint.addIndigoOutline(pole, 0.04, clayMode);
  g.add(pole);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.34, 0.28),
    clayMode ? paint.createPaintedMaterial('#dad8e6', { clayMode: true }) : new THREE.MeshBasicMaterial({ color: glowColor })
  );
  bulb.position.y = height + 0.16;
  g.add(bulb);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 6), iron);
  cap.position.y = height + 0.4;
  cap.rotation.y = Math.PI / 4;
  g.add(cap);
  if (!clayMode && light) {
    const halo = light.createBloomHalo(glowColor, 2.2, 0.55);
    halo.position.set(0, height + 0.16, 0);
    g.add(halo);
  }
  g.position.set(x, 0, z);
  return g;
}

/* ------------------------------------------------------------------ */
/* createFogLayer — horizontal atmosphere                             */
/* ------------------------------------------------------------------ */
export function createFogLayer(opts = {}) {
  const { y = 0.45, color = '#2A1F4D', opacity = 0.35, width = 120, clayMode = false, paint } = opts;
  const g = new THREE.Group();
  const mat = clayMode
    ? paint.createPaintedMaterial('#c4c2cf', { clayMode: true })
    : new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, width), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = y;
  g.add(plane);
  return {
    group: g,
    mesh: plane,
    update(t) {
      plane.material.opacity = opacity + Math.sin(t * 1.2) * 0.05;
    },
  };
}
