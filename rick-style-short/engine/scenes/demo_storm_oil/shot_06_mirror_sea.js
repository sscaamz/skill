// Shot 06 — Mirror-calm payoff: golden sunset reflection over glassy still water with celebrating scientist.
export function buildScene({ THREE, scene, paint, light, makeCharacter, clayMode }) {
  const mat = (col) => paint.createPaintedMaterial(col, { clayMode });

  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat('#3C6E91'));
  mirror.rotation.x = -Math.PI / 2;
  scene.add(mirror);

  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(3.8, 36), new THREE.MeshBasicMaterial({ color: '#FFCF6E', transparent: true, opacity: 0.45 }));
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.set(0, 0.03, -4.5);
  scene.add(glowDisc);

  // Big glowing sun sitting on horizon
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 16), new THREE.MeshBasicMaterial({ color: '#FFE08A' }));
  sun.position.set(0, 2.8, -16);
  scene.add(sun);
  if (!clayMode) {
    const halo = light.createBloomHalo('#FFE08A', 8.5);
    halo.position.set(0, 2.8, -16);
    scene.add(halo);
  }

  // Smooth shore rock pier
  const pier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.35, 3.6), mat('#8F5E3B'));
  pier.position.set(0, -0.05, 0.8);
  paint.addIndigoOutline(pier, 0.02, clayMode);
  scene.add(pier);

  makeCharacter({ name: 'franklin', outfit: 'scientist', pos: [0.0, 0.0, 0.6], pose: 'wave', expression: 'laughing' }, 0);

  return {
    update(t) {
      const s = 1.0 + Math.sin(t * 1.4) * 0.05;
      glowDisc.scale.set(s, s, 1);
    },
  };
}
