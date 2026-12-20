// Shot 02 — Stormy open ocean: churning wave rollers, pitching ship, and soft bokeh rain.
export function buildScene({ THREE, scene, paint, light, clayMode }) {
  const mat = (col) => paint.createPaintedMaterial(col, { clayMode });

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat('#173C52'));
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);

  const waves = [];
  for (let i = 0; i < 8; i++) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 26, 8), mat(i % 2 === 0 ? '#2C6A88' : '#1F516B'));
    w.rotation.z = Math.PI / 2;
    w.position.set(0, -0.05, -2 - i * 3.0);
    scene.add(w);
    waves.push({ mesh: w, baseZ: -2 - i * 3.0, phase: i * 0.8 });
  }

  const ship = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 5.2), mat('#6E4427'));
  hull.position.y = 0.4;
  paint.addIndigoOutline(hull, 0.025, clayMode);
  ship.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.4, 8), mat('#4A2E1B'));
  mast.position.y = 2.6;
  ship.add(mast);
  const sail = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.3, 0.12), mat('#E9E2D2'));
  sail.position.set(0, 3.0, 0.25);
  paint.addIndigoOutline(sail, 0.02, clayMode);
  ship.add(sail);
  ship.position.set(0, 0.1, -5.5);
  scene.add(ship);

  // Soft circular rain droplets (NO pixel squares!) — seeded for determinism.
  const rainPos = new Float32Array(110 * 3);
  const rainRand = shapes.makeRand(777);
  for (let i = 0; i < 110; i++) {
    rainPos[i * 3] = (rainRand() - 0.5) * 14;
    rainPos[i * 3 + 1] = rainRand() * 10;
    rainPos[i * 3 + 2] = 4 - rainRand() * 16;
  }
  const rain = light.createSoftParticles(rainPos, { color: '#C2ECFF', size: 0.22, opacity: 0.65 });
  scene.add(rain);

  return {
    update(t) {
      ship.rotation.z = Math.sin(t * 2.1) * 0.18;
      ship.rotation.x = Math.cos(t * 1.6) * 0.09;
      ship.position.y = 0.2 + Math.sin(t * 2.1) * 0.35;
      waves.forEach((w) => {
        w.mesh.position.y = -0.05 + Math.sin(t * 2.6 + w.phase) * 0.28;
        w.mesh.position.z = w.baseZ + ((t * 1.8) % 3.0);
      });
      rain.position.y = -((t * 9) % 3.0);
    },
  };
}
