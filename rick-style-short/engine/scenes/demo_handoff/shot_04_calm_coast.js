// Shot 04 — The storm breaks; calm water at amber sunset.
// Demonstrates: calm vertex-displaced water, grounded characters on static ground,
// reactive body language, talk pose with gesturing arms.
export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, groundAtY, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  // Calm, gently rolling water — a mirror of glass
  const wave = shapes.createLiquidWave({
    width: 44, height: 2.6, depth: 26,
    color: '#2E5B6E', deepColor: '#1B354A', shallowColor: '#8FC2D9', foamColor: '#F2ECD9',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.35;
  scene.add(wave.group);

  // Distant headland (reusable building block as a coastal cliff)
  const cliff = shapes.createBeveledBuilding({ width: 5.0, height: 4.2, depth: 2.4, wallColor: '#7A5A42', trimColor: '#C9B18A', windowColor: '#2E3A2E', cols: 1, rows: 1, clayMode, paint });
  cliff.position.set(3.2, 0, -4.2);
  cliff.rotation.y = 0.25;
  scene.add(cliff);

  const captain = makeCharacter({ name: 'captain', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'talk', expression: 'happy', scale: 0.95 }, 0);
  const mate = makeCharacter({ name: 'mate', outfit: 'civilian', pos: [1.5, 0, -0.9], pose: 'idle', expression: 'happy', heldItem: 'lantern', scale: 0.9 }, 1);

  return {
    update(t, localT, localU) {
      wave.update(t);
      groundAtY(captain.group, 0, 0.03);
      groundAtY(mate.group, 0, 0.03);
    },
  };
}
