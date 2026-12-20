// Shot 01 — Ship deck at sunset: sailor tips a wooden barrel and oil pours off the rail into dark sea.
export function buildScene({ THREE, scene, paint, light, makeCharacter, clayMode }) {
  const mat = (col) => paint.createPaintedMaterial(col, { clayMode });

  // Rolling sea below
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat('#1D4E6E'));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.45;
  scene.add(sea);

  // Wooden ship deck
  const dTex = clayMode ? null : paint.createGouacheTexture('wood', '#8F5E3B', '#6B4226', '#B58159');
  const deck = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 9), paint.createPaintedMaterial('#FFFFFF', { clayMode, texture: dTex, repeat: [4, 4] }));
  deck.position.set(0, -0.25, 1.0);
  paint.addIndigoOutline(deck, 0.02, clayMode);
  scene.add(deck);

  // Timber rail
  for (let x = -4; x <= 4; x += 2) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, 0.22), mat('#5C3A21'));
    post.position.set(x, 0.62, -3.2);
    paint.addIndigoOutline(post, 0.03, clayMode);
    scene.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.2, 0.26), mat('#70482A'));
  rail.position.set(0, 1.22, -3.2);
  paint.addIndigoOutline(rail, 0.025, clayMode);
  scene.add(rail);

  // Hanging lantern with warm bloom
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 8), mat('#3B314F'));
  pole.position.set(-2.9, 1.4, -2.5);
  scene.add(pole);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), new THREE.MeshBasicMaterial({ color: '#FFCE6E' }));
  bulb.position.set(-2.9, 2.85, -2.5);
  scene.add(bulb);
  if (!clayMode) {
    const halo = light.createBloomHalo('#FFCE6E', 2.6);
    halo.position.set(-2.9, 2.85, -2.5);
    scene.add(halo);
  }

  // Animated tipping oil barrel
  const barrel = new THREE.Group();
  const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.95, 10), mat('#7F4A28'));
  paint.addIndigoOutline(bBody, 0.03, clayMode);
  barrel.add(bBody);
  barrel.position.set(1.2, 1.15, -2.7);
  scene.add(barrel);

  // Falling golden oil droplets
  const drops = [];
  const dropMat = new THREE.MeshBasicMaterial({ color: '#F4C430' });
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), dropMat);
    scene.add(d);
    drops.push(d);
  }

  // Sailor character (story-matched outfit!)
  makeCharacter({ name: 'sailor', outfit: 'sailor', pos: [0.0, 0.0, -0.4], pose: 'pour', expression: 'determined' }, 0);

  return {
    update(t, localT, localU) {
      barrel.rotation.x = -0.3 - Math.sin(localT * 1.4) * 0.45 - localU * 0.55;
      drops.forEach((d, i) => {
        const p = (localT * 2.2 + i * 0.17) % 1.0;
        d.position.set(1.2 + Math.sin(i + localT * 3) * 0.08, 1.1 - p * 1.65, -3.15 - p * 0.5);
        d.scale.setScalar(1.0 - p * 0.4);
      });
    },
  };
}
