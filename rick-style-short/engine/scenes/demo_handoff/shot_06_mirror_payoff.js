// Shot 06 — Golden payoff: mirror-still sea, triumphant close.
// Demonstrates: golden hour liquid wave, secondary-motion poses (cheer/wave),
// warm lighting, per-character expressions.
export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, groundAtY, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  // Mirror-still golden water — layered Gerstner motion at low amplitude
  const wave = shapes.createLiquidWave({
    width: 44, height: 1.8, depth: 26,
    color: '#4A3B2E', deepColor: '#2B1E16', shallowColor: '#F0C98C', foamColor: '#FDF3DC',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.3;
  scene.add(wave.group);

  const captain = makeCharacter({ name: 'captain', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'cheer', expression: 'triumphant', scale: 0.95 }, 0);
  const mate = makeCharacter({ name: 'mate', outfit: 'civilian', pos: [1.6, 0, -0.9], pose: 'wave', expression: 'happy', scale: 0.9 }, 1);

  return {
    update(t, localT, localU) {
      wave.update(t);
      groundAtY(captain.group, 0, 0.03);
      groundAtY(mate.group, 0, 0.03);
    },
  };
}
