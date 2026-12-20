// Shot 04 — 1773 London park pond: scientist drops 1 teaspoon of oil and golden slick expands across the water.
export function buildScene({ THREE, scene, paint, light, makeCharacter, clayMode }) {
  const mat = (col) => paint.createPaintedMaterial(col, { clayMode });

  const grass = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat('#3E6B4F'));
  grass.rotation.x = -Math.PI / 2;
  scene.add(grass);

  const pond = new THREE.Mesh(new THREE.CircleGeometry(4.6, 36), mat('#244B68'));
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(0, 0.03, -2.0);
  scene.add(pond);

  // Expanding iridescent golden oil slick
  const slick = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32), new THREE.MeshBasicMaterial({ color: '#F4C430', transparent: true, opacity: 0.48 }));
  slick.rotation.x = -Math.PI / 2;
  slick.position.set(0.2, 0.05, -2.0);
  scene.add(slick);

  // Warm park lamp
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 8), mat('#3B314F'));
  pole.position.set(-3.4, 1.25, -1.6);
  scene.add(pole);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), new THREE.MeshBasicMaterial({ color: '#FFD166' }));
  bulb.position.set(-3.4, 2.6, -1.6);
  scene.add(bulb);
  if (!clayMode) {
    const halo = light.createBloomHalo('#FFD166', 2.4);
    halo.position.set(-3.4, 2.6, -1.6);
    scene.add(halo);
  }

  // Stylized park trees
  for (const [tx, tz, col] of [[4.2, -3.5, '#D9A441'], [-4.5, -5.8, '#4A7C59'], [2.8, -7.2, '#5F8D4E']]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.8, 7), mat('#6E4730'));
    trunk.position.set(tx, 0.9, tz);
    scene.add(trunk);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 1), mat(col));
    crown.position.set(tx, 2.4, tz);
    paint.addIndigoOutline(crown, 0.025, clayMode);
    scene.add(crown);
  }

  // Falling spoon drop
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: '#F4C430' }));
  scene.add(drop);

  makeCharacter({ name: 'franklin', outfit: 'scientist', pos: [-1.4, 0.0, 0.6], pose: 'pour', expression: 'smug' }, 0);

  return {
    update(t, localT, localU) {
      const s = 1.0 + localU * 5.2;
      slick.scale.set(s, s, 1);
      const dp = (localT * 1.6) % 1.0;
      drop.position.set(-0.3, 1.5 - dp * 1.45, -1.2);
    },
  };
}
