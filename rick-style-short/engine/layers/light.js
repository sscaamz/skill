// Layer 04: THE LIGHT (v6 Final) — Act-Driven Moods, Tight Warm Bloom & Soft Bokeh Particles
// CPU-only SwiftShader friendly: all lighting is standard Three.js lights + sprites.
// No post-processing passes — keeps 2-core EPYC fast.
import * as THREE from 'three';

export const MOODS = {
  warm_day: {
    skyTop: '#2D6AD6', skyHorizon: '#FFE0B5', fog: '#F2D6B6', fogNear: 20, fogFar: 82,
    sun: '#FFE8BA', sunI: 2.35, sunPos: [14, 18, 12],
    hemiSky: '#A8D6FF', hemiGround: '#5F4375', hemiI: 1.12,
    rim: '#FFA266', rimI: 0.80, glow: '#FFD479',
  },
  amber_sunset: {
    skyTop: '#4A2C75', skyHorizon: '#FF9A66', fog: '#DD8669', fogNear: 16, fogFar: 70,
    sun: '#FFC07A', sunI: 2.55, sunPos: [-16, 11, 14],
    hemiSky: '#FFA28E', hemiGround: '#3E2B5C', hemiI: 1.02,
    rim: '#FFDF82', rimI: 0.95, glow: '#FFAB5E',
  },
  cobalt_night: {
    skyTop: '#111836', skyHorizon: '#2B3E73', fog: '#243360', fogNear: 14, fogFar: 60,
    sun: '#B2D2FF', sunI: 1.65, sunPos: [-11, 17, 13],
    hemiSky: '#5C7ED1', hemiGround: '#241B42', hemiI: 1.0,
    rim: '#FFC26B', rimI: 1.0, glow: '#FFE18A',
  },
  lantern_interior: {
    skyTop: '#2C1D3D', skyHorizon: '#5E3D52', fog: '#4A3045', fogNear: 13, fogFar: 55,
    sun: '#FFD391', sunI: 2.15, sunPos: [9, 13, 12],
    hemiSky: '#FFC080', hemiGround: '#2B1D3D', hemiI: 1.02,
    rim: '#7CCBFF', rimI: 0.72, glow: '#FFCE6E',
  },
  emerald_storm: {
    skyTop: '#123036', skyHorizon: '#3B706C', fog: '#305E5B', fogNear: 14, fogFar: 58,
    sun: '#C9FFF2', sunI: 1.85, sunPos: [12, 16, 10],
    hemiSky: '#6BB8AB', hemiGround: '#1F2F42', hemiI: 1.05,
    rim: '#FFE08A', rimI: 0.85, glow: '#78FFE3',
  },
  crimson_twist: {
    skyTop: '#33122B', skyHorizon: '#AD3B52', fog: '#852F47', fogNear: 15, fogFar: 62,
    sun: '#FFD6BC', sunI: 2.25, sunPos: [-13, 15, 11],
    hemiSky: '#FF8A9E', hemiGround: '#2B1738', hemiI: 1.0,
    rim: '#62EEFF', rimI: 0.95, glow: '#FF6B8A',
  },
  golden_payoff: {
    skyTop: '#2B56B2', skyHorizon: '#FFE699', fog: '#F2D68F', fogNear: 20, fogFar: 84,
    sun: '#FFF3BD', sunI: 2.6, sunPos: [13, 19, 12],
    hemiSky: '#A3E2FF', hemiGround: '#6B486E', hemiI: 1.15,
    rim: '#FFC25E', rimI: 0.92, glow: '#FFE573',
  },
  neon_alley: {
    skyTop: '#130D2B', skyHorizon: '#3F1C66', fog: '#2C164C', fogNear: 13, fogFar: 58,
    sun: '#75ECFF', sunI: 1.95, sunPos: [12, 14, 12],
    hemiSky: '#A85CFF', hemiGround: '#1E1538', hemiI: 1.0,
    rim: '#FF5CB8', rimI: 1.05, glow: '#66F0FF',
  },
  deep_forest: {
    skyTop: '#1B3A33', skyHorizon: '#4A7C59', fog: '#305E50', fogNear: 15, fogFar: 62,
    sun: '#8FE6AE', sunI: 1.55, sunPos: [10, 14, 8],
    hemiSky: '#9CCFA8', hemiGround: '#1F3A2E', hemiI: 0.95,
    rim: '#B8FFD0', rimI: 0.88, glow: '#6EBB6E',
  },
  arctic_dawn: {
    skyTop: '#2B4A6E', skyHorizon: '#E0F0FF', fog: '#D0E8F8', fogNear: 18, fogFar: 78,
    sun: '#FFFFFF', sunI: 2.0, sunPos: [-8, 12, 10],
    hemiSky: '#BEE3F5', hemiGround: '#3D5A6E', hemiI: 1.0,
    rim: '#C2E8FF', rimI: 0.75, glow: '#E6F4FF',
  },
  volcanic_dusk: {
    skyTop: '#2A121E', skyHorizon: '#4A1C2E', fog: '#4A2A3A', fogNear: 14, fogFar: 58,
    sun: '#FF9A4A', sunI: 2.3, sunPos: [11, 13, 9],
    hemiSky: '#FF6B6B', hemiGround: '#2B1A2A', hemiI: 0.98,
    rim: '#FFD166', rimI: 0.98, glow: '#EF476F',
  },
};

function hexToRgba(hex, alpha = 1) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${alpha})`;
}

// -----------------------------------------------------------------------------
// Soft circular radial-gradient texture for snow, dust, sparks, embers
// -----------------------------------------------------------------------------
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

// -----------------------------------------------------------------------------
// Refined tight layered bloom halo (warm & cinematic, never blows out the frame!)
// -----------------------------------------------------------------------------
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

// -----------------------------------------------------------------------------
// applyLighting — mood-driven scene lighting
// -----------------------------------------------------------------------------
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
      new THREE.SphereGeometry(120, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    ));

    // Subtle distant sun/moon orb
    const orb = createBloomHalo(m.glow, 9, 0.4);
    orb.position.set(m.sunPos[0] * 1.8, m.sunPos[1] * 1.25, -46);
    scene.add(orb);
  }

  const hemi = new THREE.HemisphereLight(
    clayMode ? '#F4F3FA' : m.hemiSky,
    clayMode ? '#7C7A8C' : m.hemiGround,
    clayMode ? 1.1 : m.hemiI
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(clayMode ? '#FFFFFF' : m.sun, clayMode ? 2.0 : m.sunI);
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

  const rim = new THREE.DirectionalLight(clayMode ? '#ECEBF5' : m.rim, clayMode ? 0.4 : m.rimI);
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
    new THREE.ConeGeometry(radius, length, 10),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  );
  // Cone axis is local +Y; rotate so it points along local -Z (lookAt direction),
  // with its base at the source and apex `length` units forward.
  cone.rotation.x = -Math.PI / 2;
  cone.position.y = length * 0.5;
  const tip = new THREE.Sprite(
    new THREE.SpriteMaterial({ color: '#FFFFFF', transparent: true, opacity: opacity * 0.55, depthWrite: false })
  );
  tip.scale.set(radius * 1.8, radius * 1.8, 1);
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

/**
 * createPracticalLight — a lamp/lantern that emits light + bloom halo.
 * Returns { group, bulb, halo, update(t) }.
 */
export function createPracticalLight(opts = {}) {
  const { x = 0, y = 0, z = 0, color = '#FFD479', intensity = 1.2, glowColor = null, clayMode = false, paint } = opts;
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const glow = glowColor || color;
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.34, 0.3),
    clayMode ? paint.createPaintedMaterial('#dad8e6', { clayMode: true }) : new THREE.MeshBasicMaterial({ color: glow })
  );
  bulb.castShadow = true;
  g.add(bulb);

  let pointLight = null;
  let halo = null;
  if (!clayMode) {
    pointLight = new THREE.PointLight(color, intensity, 14);
    pointLight.position.set(0, 0, 0);
    pointLight.castShadow = true;
    pointLight.shadow.mapSize.set(512, 512);
    g.add(pointLight);

    halo = createBloomHalo(glow, 2.4, 0.6);
    halo.position.y = 0;
    g.add(halo);
  }

  return {
    group,
    bulb,
    pointLight,
    halo,
    update(t) {
      // Gentle flicker for practical lights
      const flicker = 1 + Math.sin(t * 11) * 0.06 + Math.sin(t * 17) * 0.04;
      if (halo) halo.scale.setScalar(flicker);
      if (pointLight) pointLight.intensity = intensity * flicker;
      if (bulb && !clayMode) {
        bulb.material.emissive = new THREE.Color(glow);
        bulb.material.emissiveIntensity = flicker;
      }
    },
  };
}
