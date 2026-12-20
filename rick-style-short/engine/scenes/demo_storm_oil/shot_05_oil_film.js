// Shot 05 — Macro animated cutaway: rough bouncing water waves on the left vs flattened golden oil monolayer on the right.
export function buildScene({ THREE, scene, paint, clayMode }) {
  const mat = (col) => paint.createPaintedMaterial(col, { clayMode });

  const water = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 4), mat('#245C84'));
  water.position.set(0, -1.1, -1.2);
  paint.addIndigoOutline(water, 0.02, clayMode);
  scene.add(water);

  // Expanding thin golden oil film layer gliding left-to-right across the surface
  const film = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 4.1), new THREE.MeshBasicMaterial({ color: '#F4C430' }));
  film.position.set(1.6, 0.08, -1.2);
  scene.add(film);

  // Animated wave bumps on the uncovered left side
  const bumps = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), mat('#5DA9E9'));
    b.position.set(-4.6 + i * 0.72, 0.12, -0.6);
    scene.add(b);
    bumps.push({ mesh: b, phase: i * 1.1 });
  }

  return {
    update(t, localT, localU) {
      film.scale.x = 0.25 + localU * 0.9;
      film.position.x = 4.6 - film.scale.x * 3.1;
      bumps.forEach((b, i) => {
        const covered = b.mesh.position.x > film.position.x - film.scale.x * 3.4;
        b.mesh.position.y = covered ? -0.1 : 0.18 + Math.sin(t * 4.5 + b.phase) * 0.36;
      });
    },
  };
}
