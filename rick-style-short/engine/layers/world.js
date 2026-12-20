// Layer 01: THE WORLD — Wild Painted Gouache 3D Diorama
// 6 distinct story-ready biomes, chunky toybox props, glowing lanterns, and floating atmospheric particles.
import * as THREE from 'three';
import { createPaintedMaterial, createGouacheTexture, addIndigoOutline, INK_COLOR } from './paint.js';
import { createBloomHalo } from './light.js';

export const BIOMES = {
  autumn_valley: { ground: '#4D8F59', gAcc: '#366E43', gPop: '#87C96B', road: '#C99B6B', rAcc: '#9E7349', foliage: ['#FF922B', '#E8590C', '#FFD43B', '#D9480F'], hill: '#457557', rock: '#7A7691', particle: '#FFE58F' },
  snow_ridge:    { ground: '#DCE9F7', gAcc: '#B8CDE6', gPop: '#FFFFFF', road: '#8C99B0', rAcc: '#6B788F', foliage: ['#5E7F9E', '#A8C4DB', '#476480'], hill: '#8CA3BF', rock: '#69748F', particle: '#FFFFFF' },
  desert_canyon: { ground: '#E09F5A', gAcc: '#BA783A', gPop: '#F7C986', road: '#B56E3C', rAcc: '#8F5127', foliage: ['#6E9E47', '#94BA57'], hill: '#C97B4B', rock: '#A85F47', particle: '#FFD994' },
  harbor_deck:   { ground: '#8F5E3B', gAcc: '#6B4226', gPop: '#B58159', road: '#A8744B', rAcc: '#7D5131', foliage: ['#2B8A9E', '#49B4C9'], hill: '#2B5B84', rock: '#5A6D82', particle: '#C7F2FF' },
  grand_hall:    { ground: '#7A3E52', gAcc: '#5C2B3D', gPop: '#A6566E', road: '#D9A441', rAcc: '#B0802A', foliage: ['#F59F00', '#E8590C'], hill: '#4D2C4D', rock: '#856E80', particle: '#FFE699' },
  neon_alley:    { ground: '#2A2347', gAcc: '#1D1833', gPop: '#4B3E7A', road: '#3C3263', rAcc: '#2B234A', foliage: ['#FF5CB8', '#5CEEFF'], hill: '#231942', rock: '#4F4478', particle: '#75ECFF' },
};

function makeRand(seed = 101) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export function buildLanternPost(x, z, clayMode = false, glowColor = '#FFCE6E') {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.11, 2.35, 8),
    createPaintedMaterial('#3B314F', { clayMode })
  );
  pole.position.y = 1.18;
  pole.castShadow = true;
  addIndigoOutline(pole, 0.05, clayMode);
  g.add(pole);

  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.36, 0.32),
    clayMode ? createPaintedMaterial('#c4c2cf', { clayMode: true }) : new THREE.MeshBasicMaterial({ color: glowColor })
  );
  bulb.position.y = 2.48;
  addIndigoOutline(bulb, 0.045, clayMode);
  g.add(bulb);

  if (!clayMode) {
    const halo = createBloomHalo(glowColor, 2.4);
    halo.position.set(0, 2.48, 0);
    g.add(halo);
  }
  g.position.set(x, 0, z);
  return g;
}

export function buildStorySign(labelText = 'MARKET', x = 2.5, z = -1.6, clayMode = false) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.09, 1.55, 6),
    createPaintedMaterial('#6E4730', { clayMode })
  );
  post.position.y = 0.78;
  post.castShadow = true;
  addIndigoOutline(post, 0.05, clayMode);
  g.add(post);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFEBC2';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = INK_COLOR;
  ctx.font = '900 34px "DejaVu Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText.toUpperCase().slice(0, 14), 128, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.56, 0.1),
    clayMode ? createPaintedMaterial('#c4c2cf', { clayMode: true }) : new THREE.MeshToonMaterial({ map: tex })
  );
  board.position.y = 1.65;
  board.castShadow = true;
  addIndigoOutline(board, 0.035, clayMode);
  g.add(board);

  g.position.set(x, 0, z);
  g.rotation.y = -0.28;
  return g;
}

function buildTree(color, scale = 1, clayMode = false) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * scale, 0.17 * scale, 1.5 * scale, 7),
    createPaintedMaterial('#6E4730', { clayMode })
  );
  trunk.position.y = 0.75 * scale;
  trunk.castShadow = true;
  addIndigoOutline(trunk, 0.038, clayMode);
  g.add(trunk);

  const mat = createPaintedMaterial(color, { clayMode });
  for (const [x, y, z, r] of [[0, 1.95, 0, 0.72], [0.38, 1.65, 0.2, 0.5], [-0.36, 1.6, -0.18, 0.52], [0.1, 2.45, -0.08, 0.45]]) {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), mat);
    p.position.set(x * scale, y * scale, z * scale);
    p.castShadow = true;
    addIndigoOutline(p, 0.022, clayMode);
    g.add(p);
  }
  return g;
}

function buildBuilding(roofCol = '#C9424B', wallCol = '#FFE9C7', clayMode = false) {
  const g = new THREE.Group();
  const wTex = clayMode ? null : createGouacheTexture('wood', wallCol, '#E0C39A', '#FFF4E0');
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 2.2, 2.3),
    createPaintedMaterial('#FFFFFF', { clayMode, texture: wTex, repeat: [2, 1] })
  );
  body.position.y = 1.1;
  body.castShadow = true;
  body.receiveShadow = true;
  addIndigoOutline(body, 0.026, clayMode);
  g.add(body);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.35, 1.45, 4),
    createPaintedMaterial(roofCol, { clayMode })
  );
  roof.position.y = 2.9;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  addIndigoOutline(roof, 0.024, clayMode);
  g.add(roof);
  return g;
}

function buildParticles(color = '#FFE58F', count = 48) {
  const positions = new Float32Array(count * 3);
  const rand = makeRand(909);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * 14;
    positions[i * 3 + 1] = 0.5 + rand() * 7.5;
    positions[i * 3 + 2] = 4 - rand() * 14;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color, size: 0.14, transparent: true, opacity: 0.78, depthWrite: false });
  return new THREE.Points(geo, mat);
}

export function buildDioramaWorld(scene, cfg = {}) {
  const biome = BIOMES[cfg.biome || 'autumn_valley'] || BIOMES.autumn_valley;
  const clayMode = Boolean(cfg.clayMode);
  const rand = makeRand(cfg.seed || 77);
  const group = new THREE.Group();

  // Gouache terrain
  const gTex = clayMode ? null : createGouacheTexture('grass', biome.ground, biome.gAcc, biome.gPop);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    createPaintedMaterial(clayMode ? '#c4c2cf' : '#FFFFFF', { clayMode, texture: gTex, repeat: [12, 12] })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  if (clayMode) {
    const grid = new THREE.GridHelper(60, 60, '#4E4B61', '#9592A8');
    grid.position.y = 0.015;
    group.add(grid);
  }

  // Painted winding path / focus axis
  const rTex = clayMode ? null : createGouacheTexture('stone', biome.road, biome.rAcc, biome.gPop);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 44),
    createPaintedMaterial(clayMode ? '#aba8ba' : '#FFFFFF', { clayMode, texture: rTex, repeat: [2, 10] })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, -4);
  road.receiveShadow = true;
  group.add(road);

  // Rolling distant hills (NO outline — preserves crisp depth hierarchy!)
  const hMat = createPaintedMaterial(biome.hill, { clayMode });
  for (const [x, z, r, h] of [[-12, -22, 11, 5.2], [11, -25, 13, 6.0], [0, -34, 18, 7.6], [-22, -28, 12, 5.4], [22, -29, 12, 5.2]]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), hMat);
    hill.position.set(x, -r * 0.45 + h * 0.55, z);
    hill.scale.set(1.4, h / r, 0.9);
    hill.receiveShadow = true;
    group.add(hill);
  }

  // Stylized trees framing the action
  for (let i = 0; i < 12; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const col = biome.foliage[Math.floor(rand() * biome.foliage.length)];
    const tree = buildTree(col, 0.85 + rand() * 0.7, clayMode);
    tree.position.set(side * (3.8 + rand() * 8.2), 0, -1.5 - rand() * 17);
    group.add(tree);
  }

  // Chunky rocks
  const rMat = createPaintedMaterial(biome.rock, { clayMode });
  for (let i = 0; i < 10; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + rand() * 0.25, 0), rMat);
    rock.position.set(side * (2.3 + rand() * 4.2), 0.14, 3.6 - rand() * 11);
    rock.rotation.set(rand(), rand(), rand());
    rock.castShadow = true;
    addIndigoOutline(rock, 0.042, clayMode);
    group.add(rock);
  }

  // Story building + painted sign + glowing lantern posts
  const hut = buildBuilding('#C9424B', '#FFE9C7', clayMode);
  hut.position.set(-4.3, 0, -5.6);
  hut.rotation.y = 0.42;
  group.add(hut);

  if (cfg.signText) {
    group.add(buildStorySign(cfg.signText, 2.35, -1.8, clayMode));
  }
  group.add(buildLanternPost(-2.45, -1.2, clayMode));
  group.add(buildLanternPost(2.9, -6.2, clayMode));

  // Floating atmospheric particles (keeps every frame alive!)
  const particles = clayMode ? null : buildParticles(biome.particle, 48);
  if (particles) group.add(particles);

  scene.add(group);

  return {
    group,
    update(t) {
      if (particles) {
        particles.position.y = Math.sin(t * 0.55) * 0.28;
        particles.rotation.y = t * 0.03;
      }
    },
  };
}
