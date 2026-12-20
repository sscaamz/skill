// Shot 05 — Back at the tower: the lens is cracked, no light, just rocks.
// Demonstrates: architectural building with depth, pointing/reaction body language,
// storm particles / embers in the air.
export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, groundAtY, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  const wave = shapes.createLiquidWave({
    width: 44, height: 2.6, depth: 26,
    color: '#123046', deepColor: '#0A1B2B', shallowColor: '#6FA8C8', foamColor: '#CDE7F6',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.4;
  scene.add(wave.group);

  // Lighthouse tower — real architectural depth, recessed windows, door, cornice, chimney
  const tower = shapes.createBeveledBuilding({ width: 3.6, height: 6.6, depth: 3.0, wallColor: '#9A7A5E', trimColor: '#E8DCC8', windowColor: '#FFE4A0', cols: 1, rows: 3, clayMode, paint });
  tower.position.set(-1.0, 0, -1.6);
  tower.rotation.y = 0.35;
  scene.add(tower);

  // Storm particles / embers in the air
  const embers = light.createSoftParticles(new Float32Array(40 * 3), { color: '#F4C430', size: 0.22, opacity: 0.7 });
  scene.add(embers);

  const captain = makeCharacter({ name: 'captain', outfit: 'sailor', pos: [-2.2, 0, 0.6], pose: 'point', expression: 'tense', scale: 0.95 }, 0);
  const mate = makeCharacter({ name: 'mate', outfit: 'civilian', pos: [-0.6, 0, 0.0], pose: 'idle', expression: 'worried', scale: 0.9 }, 1);

  return {
    update(t, localT, localU) {
      wave.update(t);
      embers.position.y = Math.sin(t * 1.1) * 0.3;
      embers.rotation.y = t * 0.05;
      groundAtY(captain.group, 0, 0.03);
      groundAtY(mate.group, 0, 0.03);
    },
  };
}
