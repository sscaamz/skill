// Layer 04: THE LIGHT (v3) — Act-Driven Moods, Tight Warm Bloom & Soft Bokeh Particles
// Fixes harsh square PointsMaterial pixels and blown-out lantern bloom balls while staying CPU-fast.
import * as THREE from 'three';

export const MOODS = {
  warm_day: {
    skyTop: '#2D6AD6', skyHorizon: '#FFE0B5', fog: '#F2D6B6', fogNear: 20, fogFar: 82,
    sun: '#FFE8BA', sunI: 2.25, sunPos: [14, 18, 12],
    hemiSky: '#A8D6FF', hemiGround: '#5F4375', hemiI: 1.08,
    rim: '#FFA266', rimI: 0.72, glow: '#FFD479',
  },
  amber_sunset: {
    skyTop: '#4A2C75', skyHorizon: '#FF9A66', fog: '#DD8669', fogNear: 16, fogFar: 70,
    sun: '#FFC07A', sunI: 2.4, sunPos: [-16, 11, 14],
    hemiSky: '#FFA28E', hemiGround: '#3E2B5C', hemiI: 0.98,
    rim: '#FFDF82', rimI: 0.88, glow: '#FFAB5E',
  },
  cobalt_night: {
    skyTop: '#111836', skyHorizon: '#2B3E73', fog: '#243360', fogNear: 14, fogFar: 60,
    sun: '#B2D2FF', sunI: 1.5, sunPos: [-11, 17, 13],
    hemiSky: '#5C7ED1', hemiGround: '#241B42', hemiI: 0.95,
    rim: '#FFC26B', rimI: 0.92, glow: '#FFE18A',
  },
  lantern_interior: {
    skyTop: '#2C1D3D', skyHorizon: '#5E3D52', fog: '#4A3045', fogNear: 13, fogFar: 55,
    sun: '#FFD391', sunI: 2.05, sunPos: [9, 13, 12],
    hemiSky: '#FFC080', hemiGround: '#2B1D3D', hemiI: 0.98,
    rim: '#7CCBFF', rimI: 0.65, glow: '#FFCE6E',
  },
  emerald_storm: {
    skyTop: '#123036', skyHorizon: '#3B706C', fog: '#305E5B', fogNear: 14, fogFar: 58,
    sun: '#C9FFF2', sunI: 1.75, sunPos: [12, 16, 10],
    hemiSky: '#6BB8AB', hemiGround: '#1F2F42', hemiI: 1.0,
    rim: '#FFE08A', rimI: 0.78, glow: '#78FFE3',
  },
  crimson_twist: {
    skyTop: '#33122B', skyHorizon: '#AD3B52', fog: '#852F47', fogNear: 15, fogFar: 62,
    sun: '#FFD6BC', sunI: 2.15, sunPos: [-13, 15, 11],
    hemiSky: '#FF8A9E', hemiGround: '#2B1738', hemiI: 0.95,
    rim: '#62EEFF', rimI: 0.88, glow: '#FF6B8A',
  },
  golden_payoff: {
    skyTop: '#2B56B2', skyHorizon: '#FFE699', fog: '#F2D68F', fogNear: 20, fogFar: 84,
    sun: '#FFF3BD', sunI: 2.45, sunPos: [13, 19, 12],
    hemiSky: '#A3E2FF', hemiGround: '#6B486E', hemiI: 1.1,
    rim: '#FFC25E', rimI: 0.85, glow: '#FFE573',
  },
  neon_alley: {
    skyTop: '#130D2B', skyHorizon: '#3F1C66', fog: '#2C164C', fogNear: 13, fogFar: 58,
    sun: '#75ECFF', sunI: 1.85, sunPos: [12, 14, 12],
    hemiSky: '#A85CFF', hemiGround: '#1E1538', hemiI: 0.96,
    rim: '#FF5CB8', rimI: 0.98, glow: '#66F0FF',
  },
};

function hexToRgba(hex, alpha = 1) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${alpha})`;
}

// Soft circular radial-gradient texture for snow, dust, sparks, embers (NO ugly pixel squares!)
let _particleTexCache = null;
export function createSoftParticleTexture() {
  if (_particleTexCache) return _particleTexCache;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.18)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _particleTexCache = tex;
  return tex;
}

export function createSoftParticles(positions, opts = {}) {
  const { color = '#FFFFFF', size = 0.24, opacity = 0.85 } = opts;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map: createSoftParticleTexture(),
    transparent: true,
    opacity,
    alphaTest: 0.01,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

// Refined tight layered bloom halo (warm & cinematic, never blows out the frame!)
export function createBloomHalo(color = '#FFE08A', size = 1.9, opacity = 0.42) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255,252,240,0.92)');
  g.addColorStop(0.18, hexToRgba(color, 0.72));
  g.addColorStop(0.48, hexToRgba(color, 0.24));
  g.addColorStop(1.0, hexToRgba(color, 0.0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size, size, 1);
  return sp;
}

export function applyLighting(scene, moodName = 'warm_day', opts = {}) {
  const { clayMode = false, shadowSize = 1024 } = opts;
  const m = MOODS[moodName] || MOODS.warm_day;

  scene.background = new THREE.Color(clayMode ? '#D4D3DE' : m.skyHorizon);
  scene.fog = new THREE.Fog(
    clayMode ? '#D4D3DE' : m.fog,
    clayMode ? 22 : m.fogNear,
    clayMode ? 80 : m.fogFar
  );

  if (!clayMode) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const ctx = c.getContext('2d');
    const gr = ctx.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0.0, m.skyTop);
    gr.addColorStop(0.36, m.fog);
    gr.addColorStop(0.56, m.skyHorizon);
    gr.addColorStop(0.72, m.glow);
    gr.addColorStop(1.0, m.hemiGround);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(120, 20, 14),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    ));

    // Subtle distant sun/moon orb
    const orb = createBloomHalo(m.glow, 8.5, 0.36);
    orb.position.set(m.sunPos[0] * 1.8, m.sunPos[1] * 1.25, -46);
    scene.add(orb);
  }

  const hemi = new THREE.HemisphereLight(
    clayMode ? '#F4F3FA' : m.hemiSky,
    clayMode ? '#7C7A8C' : m.hemiGround,
    clayMode ? 1.1 : m.hemiI
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(clayMode ? '#FFFFFF' : m.sun, clayMode ? 1.9 : m.sunI);
  sun.position.set(...m.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 65;
  const d = 17;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(clayMode ? '#ECEBF5' : m.rim, clayMode ? 0.35 : m.rimI);
  rim.position.set(-m.sunPos[0] * 0.75, 8.5, -m.sunPos[2] * 0.75);
  scene.add(rim);

  return { mood: m, sun, hemi, rim };
}

/**
 * attachLightBeam — lock a visible light cone/beam to a world object (flashlight,
 * lamp, spotlight). The beam follows `sourceObj` and aims at `target` (world point
 * or Object3D) or along `dir`. Pure function of t when source/target are deterministic.
 * Returns { group, cone, tip, update(t) }. Caller adds `group` to the scene and calls
 * update(t) every frame.
 */
export function attachLightBeam(sourceObj, targetOrDir, opts = {}) {
  const { color = '#FFE08A', radius = 0.35, length = 10, opacity = 0.5, parent = null } = opts;
  const group = new THREE.Group();

  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(radius, length, 8),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  );
  // Cone axis is local +Y; rotate so it points along local -Z (lookAt direction),
  // with its base at the source and apex `length` units forward.
  cone.rotation.x = -Math.PI / 2;
  cone.position.y = length * 0.5;
  const tip = new THREE.Sprite(
    new THREE.SpriteMaterial({ color: '#FFFFFF', transparent: true, opacity: opacity * 0.55, depthWrite: false })
  );
  tip.scale.set(radius * 1.6, radius * 1.6, 1);
  tip.position.y = length;
  group.add(cone);
  group.add(tip);

  if (parent && parent.isObject3D) parent.add(group);

  let targetVec = null;
  let dirVec = null;
  if (Array.isArray(targetOrDir)) {
    targetVec = new THREE.Vector3(...targetOrDir);
  } else if (targetOrDir && targetOrDir.isObject3D) {
    targetVec = targetOrDir;
  } else if (targetOrDir && typeof targetOrDir.x === 'number') {
    dirVec = new THREE.Vector3(targetOrDir.x, targetOrDir.y, targetOrDir.z).normalize();
  }
  const _pos = new THREE.Vector3();
  const _aim = new THREE.Vector3();

  return {
    group,
    cone,
    tip,
    update(t) {
      if (sourceObj && sourceObj.isObject3D) {
        _pos.setFromMatrixPosition(sourceObj.matrixWorld);
        group.position.copy(_pos);
      }
      if (targetVec) {
        const tPos = targetVec.isObject3D
          ? _aim.setFromMatrixPosition(targetVec.matrixWorld)
          : targetVec.clone();
        group.lookAt(tPos);
      } else if (dirVec) {
        group.lookAt(_pos.clone().add(dirVec));
      }
    },
  };
}
