// Shot 03 — Sunny 1757 fleet of sailing ships cruising across bright blue ocean; two leave calm wakes.
export function buildScene({ THREE, scene, paint, makeCharacter, clayMode }) {
  const mat = (col) => paint.createPaintedMaterial(col, { clayMode });

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), mat('#2176AE'));
  sea.rotation.x = -Math.PI / 2;
  scene.add(sea);

  // Build animated fleet of 12 ships gliding across the water
  const ships = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const s = 0.7 + (i % 3) * 0.22;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 0.4 * s, 0.6 * s), mat('#6B4226'));
    hull.position.y = 0.2 * s;
    paint.addIndigoOutline(hull, 0.025, clayMode);
    g.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.05 * s, 1.45 * s, 6), mat('#4D301C'));
    mast.position.y = 0.9 * s;
    g.add(mast);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.75 * s, 0.85 * s, 0.06 * s), mat('#F7F3E9'));
    sail.position.set(0.04 * s, 1.0 * s, 0.06 * s);
    paint.addIndigoOutline(sail, 0.02, clayMode);
    g.add(sail);

    const row = Math.floor(i / 4);
    const col = i % 4;
    const baseX = -6.5 + col * 4.2 + (row % 2) * 1.4;
    const baseZ = -4.5 - row * 4.8;
    g.position.set(baseX, 0, baseZ);
    scene.add(g);
    ships.push({ group: g, baseX, baseZ, speed: 0.4 + (i % 3) * 0.12, phase: i * 0.7 });
  }

  // Calm golden oil wake behind front ship
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 7.5), new THREE.MeshBasicMaterial({ color: '#AEE6FF', transparent: true, opacity: 0.55 }));
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(-2.3, 0.04, -5.2);
  scene.add(wake);

  // Foreground wooden lookout ledge + scientist pointing
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 3.8), mat('#8F5E3B'));
  ledge.position.set(0, -0.1, 1.6);
  scene.add(ledge);

  makeCharacter({ name: 'franklin', outfit: 'scientist', pos: [0.0, 0.0, 0.8], pose: 'point', expression: 'curious' }, 0);

  return {
    update(t, localT) {
      ships.forEach((sh) => {
        sh.group.position.x = sh.baseX + localT * sh.speed;
        sh.group.position.y = Math.sin(t * 1.8 + sh.phase) * 0.1;
        sh.group.rotation.z = Math.sin(t * 1.5 + sh.phase) * 0.06;
      });
      wake.position.x = -2.3 + localT * 0.45;
    },
  };
}
